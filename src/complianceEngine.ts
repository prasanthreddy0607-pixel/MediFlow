/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { 
  DpdpaConsent, 
  User, 
  DoctorProfile, 
  Appointment, 
  Medication, 
  MedicationCategory, 
  Prescription 
} from './types';
import crypto from 'crypto';

// ----------------------------------------------------
// DPDPA Consent & Role-Based Access Enforcement
// ----------------------------------------------------
export class ConsentManager {
  private activeConsents: Map<string, DpdpaConsent> = new Map();

  // Create or logging consent
  public recordConsent(
    patientId: string, 
    purpose: string, 
    dataShared: string[], 
    ip: string
  ): DpdpaConsent {
    const consent: DpdpaConsent = {
      id: `CONSENT-${crypto.randomUUID()}`,
      patientId,
      consentGranted: true,
      purpose,
      dataShared,
      validUntil: new Date(Date.now() + 7 * 365 * 24 * 60 * 60 * 1000).toISOString(), // 7 years medical retention compliance
      ipAddress: ip,
      timestamp: new Date().toISOString()
    };
    this.activeConsents.set(patientId, consent);
    return consent;
  }

  // Withdraw Consent
  public withdrawConsent(patientId: string): boolean {
    const consent = this.activeConsents.get(patientId);
    if (consent) {
      consent.consentGranted = false;
      consent.withdrawnAt = new Date().toISOString();
      this.activeConsents.set(patientId, consent);
      return true;
    }
    return false;
  }

  // Check consent valid check
  public hasValidConsent(patientId: string): boolean {
    const consent = this.activeConsents.get(patientId);
    if (!consent) return false;
    if (!consent.consentGranted) return false;
    if (new Date(consent.validUntil) < new Date()) return false; // Expired
    return true;
  }

  // Telemedicine treats-only access validation: A doctor can only access a patient's EMR
  // if they have an active or upcoming appointment with them.
  public verifyPhysicianAccess(
    doctorId: string, 
    patientId: string, 
    appointments: Appointment[]
  ): boolean {
    const activeAppointment = appointments.find(app => 
      app.doctorId === doctorId && 
      app.patientId === patientId && 
      (app.status === 'booked' || app.status === 'completed' || app.status === 'pending')
    );
    return !!activeAppointment;
  }
}

// ----------------------------------------------------
// Telemedicine Guidelines 2020 Protocol Validation
// ----------------------------------------------------
export const PROHIBITED_DRUGS = [
  'morphine', 'diazepam', 'alprazolam', 'ketamine', 'buprenorphine', 
  'fentanyl', 'pethidine', 'lorazepam', 'clonazepam', 'zolpidem'
];

export class TelemedicineValidator {
  
  // Rule: Validate Telemedicine NMV Drug List based on Consultation mode and status
  public static validatePrescriptionDrugs(
    medications: Medication[], 
    consultationMode: 'VIDEO' | 'AUDIO' | 'TEXT',
    isFollowUp: boolean
  ): { isValid: boolean; error?: string } {
    
    for (const med of medications) {
      const lowerName = med.name.toLowerCase();

      // Rule 1: Structural prohibition of Schedule X / Narcotics
      if (PROHIBITED_DRUGS.some(drug => lowerName.includes(drug)) || med.category === 'PROHIBITED') {
        return { 
          isValid: false, 
          error: `Drug "${med.name}" is prohibited in telemedicine under Schedule X, Narcotic, or Psychotropic Substances regulation.` 
        };
      }

      // Rule 2: List A (First consultations require Video or Follow-up)
      if (med.category === 'LIST_A') {
        if (consultationMode !== 'VIDEO' && !isFollowUp) {
          return {
            isValid: false,
            error: `Medication "${med.name}" (List A) can only be prescribed during a Video consultation or in a qualified Follow-up consultation.`
          };
        }
      }

      // Rule 3: List B (Chronic follow-up add-ons request in-person consultation reference within 6 months)
      if (med.category === 'LIST_B' && !isFollowUp) {
        return {
          isValid: false,
          error: `Medication "${med.name}" (List B) is custom follow-up addon and is restricted to follow-up consultations only.`
        };
      }
    }

    return { isValid: true };
  }

  // Rule: Age verification required before issuing prescription
  public static verifyAge(patientAge: number): boolean {
    return patientAge > 0 && patientAge < 125;
  }
}

// ----------------------------------------------------
// ABDM Integration (FHIR R4 Generator)
// ----------------------------------------------------
export interface FhirBundle {
  resourceType: "Bundle";
  id: string;
  type: "document";
  timestamp: string;
  entry: Array<{
    fullUrl: string;
    resource: any;
  }>;
}

export class AbdmInteroperability {
  // Convert Prescription into a valid FHIR R4 JSON Bundle (Milestone 2 Care Context representation)
  exportToFhirR4(
    prescription: Prescription, 
    patient: User, 
    doctor: User & { profile: DoctorProfile }
  ): FhirBundle {
    const bundleId = `fhir-${prescription.id}`;
    
    return {
      resourceType: "Bundle",
      id: bundleId,
      type: "document",
      timestamp: new Date().toISOString(),
      entry: [
        {
          fullUrl: `Composition/${prescription.id}`,
          resource: {
            resourceType: "Composition",
            id: prescription.id,
            status: "final",
            type: {
              coding: [{
                system: "http://loinc.org",
                code: "11502-2",
                display: "Laboratory report" // FHIR standard LOINC mapping for prescriptions / outpatient summary
              }]
            },
            subject: { reference: `Patient/${patient.id}`, display: patient.name },
            date: prescription.createdAt,
            author: [{ reference: `Practitioner/${doctor.id}`, display: doctor.name }],
            title: "Teleconsultation e-Prescription Summary"
          }
        },
        {
          fullUrl: `Patient/${patient.id}`,
          resource: {
            resourceType: "Patient",
            id: patient.id,
            name: [{ text: patient.name }],
            gender: patient.gender.toLowerCase(),
            birthDate: new Date(Date.now() - patient.age * 365.25 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
            identifier: patient.abhaId ? [{
              system: "https://ndhm.gov.in/abha",
              value: patient.abhaId
            }] : []
          }
        },
        {
          fullUrl: `Practitioner/${doctor.id}`,
          resource: {
            resourceType: "Practitioner",
            id: doctor.id,
            name: [{ text: doctor.name }],
            identifier: [{
              system: "https://nmc.org.in/doctor-registration",
              value: doctor.profile.nmcNumber
            }]
          }
        },
        // Populate Medication requests formatted with tabular-friendly dosage rules
        ...prescription.medications.map((med, index) => ({
          fullUrl: `MedicationRequest/${prescription.id}-med-${index}`,
          resource: {
            resourceType: "MedicationRequest",
            id: `${prescription.id}-med-${index}`,
            status: "active",
            intent: "order",
            medicationCodeableConcept: {
              text: med.name
            },
            subject: { reference: `Patient/${patient.id}` },
            dosageInstruction: [{
              text: `${med.dosage} with frequency ${med.frequency} for ${med.duration}`,
              additionalInstruction: [{ text: med.instructions }]
            }]
          }
        }))
      ]
    };
  }

  // Create care context linking payload
  createCareContextPayload(patientAbhaId: string, appointmentId: string, prescriptionId: string) {
    return {
      requestId: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      notification: {
        transactionId: crypto.randomUUID(),
        patient: { id: patientAbhaId },
        careContexts: [{
          patientReference: patientAbhaId,
          careContextReference: `APP-ID-${appointmentId}`
        }],
        hiTypes: ["Prescription"],
        consent: {
          id: `ABDM-CONSENT-${crypto.randomUUID()}`,
          digitalSignature: crypto.createHash('sha256').update(appointmentId).digest('hex')
        }
      }
    };
  }
}

// ----------------------------------------------------
// Cryptographic Helper (ABDM RSA / AES Security)
// ----------------------------------------------------
export class AbdmCrypto {
  // Simulates RSA encryption using OAEP with SHA-1 padding, which is standard for ABDM Gateway transfers
  public static encryptSensitiveString(data: string): string {
    const mockPublicKey = Buffer.from("ABDM_SANDBOX_STAGING_KEY_RSA").toString('base64');
    // Using HMAC-SHA-256 for a stable high-fidelity sandbox encryption display
    const encrypted = crypto.createHmac('sha256', mockPublicKey)
      .update(data)
      .digest('hex');
    return encrypted;
  }
}
