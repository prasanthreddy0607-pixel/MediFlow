import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { 
  RedisSimulation, 
  BullMqSimulation, 
  DatabaseController, 
  usersTable, 
  doctorProfilesTable, 
  appointmentsTable 
} from './dbSim';

describe('RedisSimulation', () => {
  beforeEach(() => {
    // Clear all active locks
    const activeLocks = RedisSimulation.getAllActiveLocks();
    for (const lock of activeLocks) {
      RedisSimulation.releaseLock(lock.key);
    }
  });

  it('should acquire, verify, and release locks', () => {
    const key = 'doctor:DOCTOR-001:slot:2026-06-16T10:00:00.000Z';
    const patientId = 'PATIENT-001';

    // Acquire lock
    const success = RedisSimulation.setLockAndReserve(key, patientId, 5000);
    expect(success).toBe(true);

    // Try to acquire again (should fail)
    const duplicate = RedisSimulation.setLockAndReserve(key, 'PATIENT-002', 5000);
    expect(duplicate).toBe(false);

    // Retrieve lock details
    const lock = RedisSimulation.getLock(key);
    expect(lock).toBeDefined();
    expect(lock?.patientId).toBe(patientId);

    // Release lock
    RedisSimulation.releaseLock(key);
    expect(RedisSimulation.getLock(key)).toBeUndefined();

    // Re-acquire lock (should succeed now)
    const successAfterRelease = RedisSimulation.setLockAndReserve(key, 'PATIENT-002', 5000);
    expect(successAfterRelease).toBe(true);
  });

  it('should handle expired locks lazily', () => {
    const key = 'doctor:DOCTOR-001:slot:2026-06-16T11:00:00.000Z';
    const patientId = 'PATIENT-001';

    // Acquire lock with short lease (negative or zero duration)
    RedisSimulation.setLockAndReserve(key, patientId, -1);

    // Retrieve lock (should be cleaned up automatically)
    const lock = RedisSimulation.getLock(key);
    expect(lock).toBeUndefined();
  });
});

describe('BullMqSimulation', () => {
  it('should add background jobs and notify worker subscribers', async () => {
    const jobName = 'send_appointment_sms';
    const jobData = { phone: '+919876543210', message: 'Test booking approved' };

    let receivedJob: any = null;
    const subscribePromise = new Promise<void>((resolve) => {
      BullMqSimulation.subscribe(async (job) => {
        if (job.name === jobName && job.data.phone === jobData.phone) {
          receivedJob = job;
          resolve();
        }
      });
    });

    const job = BullMqSimulation.addJob(jobName, jobData);
    expect(job.name).toBe(jobName);
    expect(job.status).toBe('queued');

    // Wait for the mock worker timeout to fire (1500ms in simulation)
    await subscribePromise;

    expect(receivedJob).toBeDefined();
    expect(receivedJob.status).toBe('active');
  });
});

describe('DatabaseController (OCC)', () => {
  const testSlotId = 'SLOT-TEST-OCC';
  const doctorId = 'DOCTOR-001';
  const patientId = 'PATIENT-001';

  beforeEach(() => {
    // Seed test slot
    appointmentsTable.push({
      id: testSlotId,
      patientId: '',
      doctorId: doctorId,
      slotTimestamp: '2026-06-16T14:30:00.000Z',
      status: 'pending',
      consultationMode: 'VIDEO',
      consultationFee: 800,
      cgst: 0,
      sgst: 0,
      totalPaid: 0,
      version_id: 1,
      createdAt: new Date().toISOString()
    });
  });

  afterEach(() => {
    // Clean up test slot
    const index = appointmentsTable.findIndex(a => a.id === testSlotId);
    if (index !== -1) {
      appointmentsTable.splice(index, 1);
    }
  });

  it('should book appointment using Optimistic Concurrency Control (OCC)', () => {
    // Attempt booking with matching version (version_id = 1)
    const result = DatabaseController.bookAppointmentOptimistic(testSlotId, patientId, 1, 'pay_token_123');
    expect(result.success).toBe(true);
    expect(result.appointment).toBeDefined();
    expect(result.appointment?.status).toBe('requested');
    expect(result.appointment?.version_id).toBe(2);
    expect(result.appointment?.totalPaid).toBe(944); // 800 + 72 (CGST 9%) + 72 (SGST 9%)
  });

  it('should reject booking if version mismatch occurs', () => {
    // Attempt booking with mismatched version (version_id = 2, but actual is 1)
    const result = DatabaseController.bookAppointmentOptimistic(testSlotId, patientId, 2, 'pay_token_123');
    expect(result.success).toBe(false);
    expect(result.error).toContain('Optimistic lock error');
  });

  it('should reject booking if slot is already booked', () => {
    // Book the slot first
    DatabaseController.bookAppointmentOptimistic(testSlotId, patientId, 1, 'pay_token_123');

    // Attempt to book it again (even with version 2)
    const appIndex = appointmentsTable.findIndex(a => a.id === testSlotId);
    appointmentsTable[appIndex].status = 'booked'; // force booked status

    const result = DatabaseController.bookAppointmentOptimistic(testSlotId, patientId, 2, 'pay_token_abc');
    expect(result.success).toBe(false);
    expect(result.error).toContain('already booked');
  });
});
