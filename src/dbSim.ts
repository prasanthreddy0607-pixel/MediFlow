/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { User, DoctorProfile, Appointment, Prescription, EncounterLog, DpdpaConsent, Hospital } from './types';
import crypto from 'crypto';

// ----------------------------------------------------
// HIGH-FIDELITY DATABASE TABLES (MUTABLE IN-MEMORY PERSISTENCE)
// ----------------------------------------------------
export const usersTable: User[] = [
  {
    id: "PATIENT-001",
    name: "Aarav Sharma",
    age: 29,
    gender: "Male",
    address: "H-43, Saket, New Delhi, Delhi - 110017",
    email: "aarav.sharma@example.in",
    phone: "+919876543210",
    role: "PATIENT",
    abhaId: "91-4523-8822-1109",
    abhaAddress: "aaravas@abdm",
    createdAt: new Date().toISOString()
  },
  {
    id: "PATIENT-002",
    name: "Priya Patel",
    age: 34,
    gender: "Female",
    address: "B-202, Shanti Nagar, Ahmedabad, Gujarat - 380013",
    email: "priya.patel@example.in",
    phone: "+919123456789",
    role: "PATIENT",
    abhaId: "44-1299-5500-2212",
    abhaAddress: "priyapat@abdm",
    createdAt: new Date().toISOString()
  },
  {
    id: "DOCTOR-001",
    name: "Dr. Ramesh Nair",
    age: 48,
    gender: "Male",
    address: "Apollo Clinic, Jubilee Hills, Hyderabad - 500033",
    email: "ramesh.nair@example.in",
    phone: "+919848022338",
    role: "DOCTOR",
    createdAt: new Date().toISOString()
  },
  {
    id: "DOCTOR-002",
    name: "Dr. Ananya Ray",
    age: 41,
    gender: "Female",
    address: "AMRI Hospital, Gariahat, Kolkata - 700029",
    email: "ananya.ray@example.in",
    phone: "+919830011223",
    role: "DOCTOR",
    createdAt: new Date().toISOString()
  },
  {
    id: "ADMIN-001",
    name: "Portal Admin Compliance Officer",
    age: 38,
    gender: "Other",
    address: "MoHFW Building, New Delhi",
    email: "compliance@ehealthportal.gov.in",
    phone: "+911123456781",
    role: "ADMIN",
    createdAt: new Date().toISOString()
  }
];

export const doctorProfilesTable: DoctorProfile[] = [
  {
    id: "PROFILE-001",
    userId: "DOCTOR-001",
    name: "Dr. Ramesh Nair",
    nmcNumber: "NMC-1998-004388",
    stateCouncil: "Telangana State Medical Council",
    specialization: "Cardiology & General Medicine",
    experienceYears: 22,
    consultationFee: 800,
    isApproved: true,
    rating: 4.9,
    // Daily slot increments
    availableSlots: [
      "2026-06-16T10:00:00.000Z",
      "2026-06-16T11:00:00.000Z",
      "2026-06-16T14:30:00.000Z",
      "2026-06-16T16:00:00.000Z",
      "2026-06-17T09:30:00.000Z",
      "2026-06-17T11:30:00.000Z"
    ],
    hospitalId: "HOSP-001"
  },
  {
    id: "PROFILE-002",
    userId: "DOCTOR-002",
    name: "Dr. Ananya Ray",
    nmcNumber: "WBMC-2005-9921",
    stateCouncil: "West Bengal Medical Council",
    specialization: "Paediatrics & Family Health",
    experienceYears: 16,
    consultationFee: 650,
    isApproved: true,
    rating: 4.8,
    availableSlots: [
      "2026-06-16T09:00:00.000Z",
      "2026-06-16T10:30:00.000Z",
      "2026-06-16T15:00:00.000Z",
      "2026-06-17T10:00:00.000Z",
      "2026-06-17T14:00:00.000Z"
    ],
    hospitalId: "HOSP-001"
  }
];

export const hospitalsTable: Hospital[] = [
  {
    id: "HOSP-001",
    name: "Apollo Hospitals, Hyderabad",
    licenseNumber: "AP-HOSP-2015-883",
    address: "Jubilee Hills, Hyderabad, Telangana",
    email: "apollo.jubilee@apollo.com",
    phone: "+914023607777",
    createdAt: new Date().toISOString()
  }
];

export const appointmentsTable: Appointment[] = [];
export const encounterLogsTable: EncounterLog[] = [];
export const prescriptionsTable: Prescription[] = [];
export const consentsTable: DpdpaConsent[] = [];

// ----------------------------------------------------
// REDIS LOCK SIMULATION ENGINE (CONCURRENCY MITIGATION)
// ----------------------------------------------------
export interface RedisLock {
  patientId: string;
  lockedAt: number;
  durationMs: number;
}

export class RedisSimulation {
  private static locks: Map<string, RedisLock> = new Map();

  // Emulates: SET doctor:{doctor_id}:slot:{timestamp} "{patient_id}" NX PX 900000
  public static setLockAndReserve(key: string, patientId: string, durationMs = 900000): boolean {
    const activeLock = this.locks.get(key);
    const now = Date.now();

    if (activeLock) {
      const isExpired = now > activeLock.lockedAt + activeLock.durationMs;
      if (!isExpired) {
        // Lock still active, reservation denied!
        return false;
      }
    }

    // Acquire lock
    this.locks.set(key, {
      patientId,
      lockedAt: now,
      durationMs
    });
    return true;
  }

  public static releaseLock(key: string): void {
    this.locks.delete(key);
  }

  public static getLock(key: string): RedisLock | undefined {
    const lock = this.locks.get(key);
    if (!lock) return undefined;
    if (Date.now() > lock.lockedAt + lock.durationMs) {
      this.locks.delete(key); // Lazy cleanup
      return undefined;
    }
    return lock;
  }

  public static getAllActiveLocks(): Array<{ key: string } & RedisLock> {
    const active: Array<{ key: string } & RedisLock> = [];
    const now = Date.now();
    for (const [key, lock] of this.locks.entries()) {
      if (now <= lock.lockedAt + lock.durationMs) {
        active.push({ key, ...lock });
      } else {
        this.locks.delete(key);
      }
    }
    return active;
  }
}

// ----------------------------------------------------
// BULLMQ SIMULATION ENGINE (BACKGROUND JOBS)
// ----------------------------------------------------
export interface QueueJob {
  id: string;
  name: string; // "send_appointment_sms" | "send_invoice_email"
  data: any;
  status: 'queued' | 'active' | 'completed' | 'failed';
  attempts: number;
  createdAt: string;
  processedAt?: string;
}

export class BullMqSimulation {
  private static jobs: QueueJob[] = [];
  private static listeners: Array<(job: QueueJob) => Promise<void>> = [];

  public static addJob(name: string, data: any): QueueJob {
    const job: QueueJob = {
      id: `job-${crypto.randomUUID()}`,
      name,
      data,
      status: 'queued',
      attempts: 0,
      createdAt: new Date().toISOString()
    };
    this.jobs.push(job);
    
    // Trigger asynchronous background processing mock
    setTimeout(() => {
      this.processJob(job);
    }, 1500);

    return job;
  }

  private static async processJob(job: QueueJob) {
    const existing = this.jobs.find(j => j.id === job.id);
    if (!existing) return;

    existing.status = 'active';
    existing.attempts += 1;

    try {
      console.log(`[BullMQ Simulator] Executing background job ${job.id} (${job.name})`);
      // Notify custom registered workers
      for (const handler of this.listeners) {
        await handler(existing);
      }
      existing.status = 'completed';
      existing.processedAt = new Date().toISOString();
      console.log(`[BullMQ Simulator] Job ${job.id} successfully completed.`);
    } catch (err: any) {
      console.error(`[BullMQ Simulator] Error processing job ${job.id}:`, err);
      existing.status = 'failed';
    }
  }

  public static subscribe(listener: (job: QueueJob) => Promise<void>) {
    this.listeners.push(listener);
  }

  public static getAllJobs(): QueueJob[] {
    return this.jobs;
  }
}

// ----------------------------------------------------
// DATABASE OCC HELPER
// ----------------------------------------------------
export class DatabaseController {
  
  // Implements Database Optimistic Concurrency Control (OCC)
  // UPDATE appointments SET status = 'booked', patient_id = $1, version_id = version_id + 1 WHERE id = $2 AND version_id = $3
  public static bookAppointmentOptimistic(
    appointmentId: string, 
    patientId: string, 
    clientVersion: number,
    paymentToken: string
  ): { success: boolean; appointment?: Appointment; error?: string } {
    const appIndex = appointmentsTable.findIndex(a => a.id === appointmentId);
    if (appIndex === -1) {
      return { success: false, error: "Appointment slot not found." };
    }

    const app = appointmentsTable[appIndex];
    
    // Check version match for OCC isolation
    if (app.version_id !== clientVersion) {
      return { 
        success: false, 
        error: "Optimistic lock error: This slot was updated or locked by another transaction. Please select another slot." 
      };
    }

    if (app.status === 'booked') {
      return { success: false, error: "Slot is already booked." };
    }

    // Apply updates atomically & increment version ID safely
    const cgst = Number((app.consultationFee * 0.09).toFixed(2));
    const sgst = Number((app.consultationFee * 0.09).toFixed(2));
    const totalPaid = Number((app.consultationFee + cgst + sgst).toFixed(2));
    
    const updatedApp: Appointment = {
      ...app,
      patientId,
      status: 'requested',
      paymentId: paymentToken,
      invoiceNumber: `INV-${new Date().getFullYear()}-${crypto.randomInt(100000, 999999)}`,
      cgst,
      sgst,
      totalPaid,
      version_id: app.version_id + 1,
      createdAt: new Date().toISOString()
    };

    appointmentsTable[appIndex] = updatedApp;

    // Trigger Notification Reminders to BullMQ Simulation
    BullMqSimulation.addJob("send_appointment_sms", {
      phone: usersTable.find(u => u.id === patientId)?.phone,
      message: `Confirmed booking with ${doctorProfilesTable.find(d => d.userId === app.doctorId)?.name} at ${new Date(app.slotTimestamp).toLocaleTimeString('en-IN')}`
    });

    BullMqSimulation.addJob("send_invoice_email", {
      email: usersTable.find(u => u.id === patientId)?.email,
      invoiceNumber: updatedApp.invoiceNumber,
      totalPaid: updatedApp.totalPaid
    });

    return { success: true, appointment: updatedApp };
  }
}
