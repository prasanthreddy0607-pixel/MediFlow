import { describe, it, expect } from 'vitest';
import { ConsentManager, TelemedicineValidator, AbdmInteroperability, AbdmCrypto } from './complianceEngine';
import { User, DoctorProfile, Appointment, Medication, Prescription } from './types';

describe('ConsentManager', () => {
  it('should record, check, and withdraw consent', () => {
    const manager = new ConsentManager();
    const patientId = 'PATIENT-001';
    
    // Initial check (no consent)
    expect(manager.hasValidConsent(patientId)).toBe(false);

    // Record consent
    const consent = manager.recordConsent(patientId, 'Test Purpose', ['demographics'], '127.0.0.1');
    expect(consent.patientId).toBe(patientId);
    expect(consent.consentGranted).toBe(true);
    expect(manager.hasValidConsent(patientId)).toBe(true);

    // Withdraw consent
    const withdrawSuccess = manager.withdrawConsent(patientId);
    expect(withdrawSuccess).toBe(true);
    expect(manager.hasValidConsent(patientId)).toBe(false);

    // Withdraw non-existent consent
    expect(manager.withdrawConsent('NON-EXISTENT')).toBe(false);
  });

  it('should verify physician access links based on appointments list', () => {
    const manager = new ConsentManager();
    const doctorId = 'DOCTOR-001';
    const patientId = 'PATIENT-001';
    
    const appointments: Appointment[] = [
      {
        id: 'APP-001',
        patientId: patientId,
        doctorId: doctorId,
        slotTimestamp: new Date().toISOString(),
        status: 'booked',
        consultationMode: 'VIDEO',
        consultationFee: 500,
        cgst: 45,
        sgst: 45,
        totalPaid: 590,
        version_id: 1,
        createdAt: new Date().toISOString()
      }
    ];

    expect(manager.verifyPhysicianAccess(doctorId, patientId, appointments)).toBe(true);
    expect(manager.verifyPhysicianAccess('DOCTOR-OTHER', patientId, appointments)).toBe(false);
    expect(manager.verifyPhysicianAccess(doctorId, 'PATIENT-OTHER', appointments)).toBe(false);
  });
});

describe('TelemedicineValidator', () => {
  it('should block prohibited drugs', () => {
    const meds: Medication[] = [
      {
        id: 'med-1',
        name: 'Tab. Paracetamol 650mg',
        category: 'LIST_O_OTC',
        dosage: '650mg',
        frequency: '1-0-1',
        duration: '5 days',
        instructions: 'Post meals'
      },
      {
        id: 'med-2',
        name: 'Tab. Alprazolam 0.5mg',
        category: 'PROHIBITED',
        dosage: '0.5mg',
        frequency: '0-0-1',
        duration: '3 days',
        instructions: 'At bedtime'
      }
    ];

    const result = TelemedicineValidator.validatePrescriptionDrugs(meds, 'VIDEO', false);
    expect(result.isValid).toBe(false);
    expect(result.error).toContain('prohibited');
  });

  it('should validate List A drug rules based on video/follow-up consults', () => {
    const meds: Medication[] = [
      {
        id: 'med-1',
        name: 'Tab. Amoxicillin 500mg',
        category: 'LIST_A',
        dosage: '500mg',
        frequency: '1-1-1',
        duration: '5 days',
        instructions: 'Post meals'
      }
    ];

    // Invalid: TEXT consultation and not a follow-up
    let result = TelemedicineValidator.validatePrescriptionDrugs(meds, 'TEXT', false);
    expect(result.isValid).toBe(false);
    expect(result.error).toContain('List A');

    // Valid: VIDEO consultation (even if not a follow-up)
    result = TelemedicineValidator.validatePrescriptionDrugs(meds, 'VIDEO', false);
    expect(result.isValid).toBe(true);

    // Valid: TEXT consultation if it is a follow-up
    result = TelemedicineValidator.validatePrescriptionDrugs(meds, 'TEXT', true);
    expect(result.isValid).toBe(true);
  });

  it('should validate List B chronic follow-up restrictions', () => {
    const meds: Medication[] = [
      {
        id: 'med-1',
        name: 'Tab. Amlodipine 5mg',
        category: 'LIST_B',
        dosage: '5mg',
        frequency: '1-0-0',
        duration: '30 days',
        instructions: 'Morning'
      }
    ];

    // Invalid: List B requires follow-up status
    let result = TelemedicineValidator.validatePrescriptionDrugs(meds, 'VIDEO', false);
    expect(result.isValid).toBe(false);
    expect(result.error).toContain('List B');

    // Valid: Follow-up consult
    result = TelemedicineValidator.validatePrescriptionDrugs(meds, 'VIDEO', true);
    expect(result.isValid).toBe(true);
  });

  it('should verify patient age is within standard human limits', () => {
    expect(TelemedicineValidator.verifyAge(29)).toBe(true);
    expect(TelemedicineValidator.verifyAge(0)).toBe(false);
    expect(TelemedicineValidator.verifyAge(150)).toBe(false);
    expect(TelemedicineValidator.verifyAge(-5)).toBe(false);
  });
});

describe('AbdmInteroperability & AbdmCrypto', () => {
  const patient: User = {
    id: 'PATIENT-001',
    name: 'Aarav Sharma',
    age: 29,
    gender: 'Male',
    address: 'Saket, New Delhi',
    email: 'aarav.sharma@example.in',
    phone: '+919876543210',
    role: 'PATIENT',
    abhaId: '91-4523-8822-1109',
    abhaAddress: 'aaravas@abdm',
    createdAt: new Date().toISOString()
  };

  const doctor: User & { profile: DoctorProfile } = {
    id: 'DOCTOR-001',
    name: 'Dr. Ramesh Nair',
    age: 48,
    gender: 'Male',
    address: 'Hyderabad',
    email: 'ramesh.nair@example.in',
    phone: '+919848022338',
    role: 'DOCTOR',
    createdAt: new Date().toISOString(),
    profile: {
      id: 'PROFILE-001',
      userId: 'DOCTOR-001',
      name: 'Dr. Ramesh Nair',
      nmcNumber: 'NMC-1998-004388',
      stateCouncil: 'Telangana State Medical Council',
      specialization: 'Cardiology & General Medicine',
      experienceYears: 22,
      consultationFee: 800,
      isApproved: true,
      rating: 4.9,
      availableSlots: []
    }
  };

  const prescription: Prescription = {
    id: 'RX-999',
    encounterId: 'ENC-111',
    appointmentId: 'APP-111',
    patientId: patient.id,
    patientName: patient.name,
    patientAge: patient.age,
    patientAgeVerified: true,
    doctorId: doctor.id,
    doctorName: doctor.name,
    doctorNmcNumber: doctor.profile.nmcNumber,
    doctorStateCouncil: doctor.profile.stateCouncil,
    medications: [
      {
        id: 'med-1',
        name: 'Tab. Paracetamol 650mg',
        category: 'LIST_O_OTC',
        dosage: '650 mg',
        frequency: '1-0-1',
        duration: '5 days',
        instructions: 'Post meals'
      }
    ],
    digitalSignatureHash: 'mock-sig-hash',
    createdAt: new Date().toISOString()
  };

  it('should export prescriptions to FHIR R4 document bundle representation', () => {
    const abdm = new AbdmInteroperability();
    const bundle = abdm.exportToFhirR4(prescription, patient, doctor);

    expect(bundle.resourceType).toBe('Bundle');
    expect(bundle.type).toBe('document');
    expect(bundle.entry.length).toBeGreaterThanOrEqual(3);

    const composition = bundle.entry[0].resource;
    expect(composition.resourceType).toBe('Composition');
    expect(composition.subject.display).toBe(patient.name);

    const patientResource = bundle.entry[1].resource;
    expect(patientResource.resourceType).toBe('Patient');
    expect(patientResource.name[0].text).toBe(patient.name);

    const practitioner = bundle.entry[2].resource;
    expect(practitioner.resourceType).toBe('Practitioner');
    expect(practitioner.identifier[0].value).toBe(doctor.profile.nmcNumber);
  });

  it('should generate care context linking payload', () => {
    const abdm = new AbdmInteroperability();
    const payload = abdm.createCareContextPayload('abha-123', 'app-123', 'rx-123');

    expect(payload.requestId).toBeDefined();
    expect(payload.notification.patient.id).toBe('abha-123');
    expect(payload.notification.careContexts[0].careContextReference).toBe('APP-ID-app-123');
  });

  it('should encrypt sensitive string securely using ABDM RSA mock simulator', () => {
    const sensitive = '123456789012';
    const encrypted = AbdmCrypto.encryptSensitiveString(sensitive);
    expect(encrypted).toBeDefined();
    expect(typeof encrypted).toBe('string');
    expect(encrypted.length).toBe(64); // SHA-256 hex output
  });
});
