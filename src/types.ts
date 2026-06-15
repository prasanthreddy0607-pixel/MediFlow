/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Types matching Indian Digital Health Ecosystem compliance standards (DPDPA 2023, ABDM, MoHFW Telemedicine Guidelines 2020)

export type UserRole = 'PATIENT' | 'DOCTOR' | 'ADMIN' | 'HOSPITAL';

export interface User {
  id: string;
  name: string;
  age: number;
  gender: string;
  address: string;
  email: string;
  phone: string;
  role: UserRole;
  abhaId?: string; // 14-digit ABDM Health ID
  abhaAddress?: string; // e.g., name@abdm
  createdAt: string;
}

export interface Hospital {
  id: string;
  name: string;
  licenseNumber: string;
  address: string;
  email: string;
  phone: string;
  createdAt: string;
}

export interface DoctorProfile {
  id: string;
  userId: string;
  name: string;
  nmcNumber: string; // National Medical Council (NMC) or State Medical Council Registration No.
  stateCouncil: string; // SMC/NMC name
  specialization: string;
  experienceYears: number;
  consultationFee: number; // In INR for SGST/CGST calculations
  isApproved: boolean; // Manual Admin Onboarding queue state
  rating: number;
  availableSlots: string[]; // ISO string timestamps
  hospitalId?: string; // Associated hospital
}

export interface DpdpaConsent {
  id: string;
  patientId: string;
  consentGranted: boolean;
  purpose: string; // e.g., "Teleconsultation & Health Record Coordination"
  dataShared: string[]; // e.g., ["demographics", "medical_history", "prescriptions"]
  validUntil: string; // Auto-expiring based on retention policies
  ipAddress: string;
  timestamp: string;
  withdrawnAt?: string;
}

export type MedicationCategory = 'LIST_O_OTC' | 'LIST_A' | 'LIST_B' | 'PROHIBITED';

export interface Medication {
  id: string;
  name: string;
  category: MedicationCategory; // List O, List A, List B, Prohibited (Schedule X / Narcotics)
  dosage: string; // e.g., "500 mg"
  frequency: string; // e.g., "1-0-1" (Tabular figure notation)
  duration: string; // e.g., "5 days"
  instructions: string; // e.g., "Post meals"
}

export interface EncounterLog {
  id: string;
  appointmentId: string;
  patientId: string;
  doctorId: string;
  symptoms: string;
  clinicalNotes: string;
  diagnosis: string;
  timestamp: string;
}

export interface Prescription {
  id: string;
  encounterId: string;
  appointmentId: string;
  patientId: string;
  patientName: string;
  patientAge: number;
  patientAgeVerified: boolean; // Mandated verification by RMP
  doctorId: string;
  doctorName: string;
  doctorNmcNumber: string; // Required visually on all digital prescriptions
  doctorStateCouncil: string;
  medications: Medication[];
  digitalSignatureHash: string; // Secure HSM / digital signature hash
  fhirBundleId?: string; // Linked ABHA Care Context FHIR R4 ID
  createdAt: string;
}

export type AppointmentStatus = 'pending' | 'locked' | 'booked' | 'completed' | 'cancelled' | 'requested';

export interface Appointment {
  id: string;
  patientId: string;
  doctorId: string;
  slotTimestamp: string; // ISO string
  status: AppointmentStatus;
  consultationMode: 'VIDEO' | 'AUDIO' | 'TEXT';
  paymentId?: string; // Razorpay transaction token
  invoiceNumber?: string;
  consultationFee: number;
  cgst: number; // 9% Central GST
  sgst: number; // 9% State GST
  totalPaid: number;
  version_id: number; // For Optimistic Concurrency Control (OCC)
  createdAt: string;
  lockedUntil?: string; // For distributed-locking emulation
}

// ABDM Sandbox Framework
export interface AbdmSession {
  transactionId: string;
  mobile?: string;
  aadhaar?: string;
  otpGenerated: boolean;
  otpVerified: boolean;
  abhaIdCreated?: string;
  linkedCareContextsCount: number;
}
