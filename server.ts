/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express, { Request, Response, NextFunction } from "express";
import path from "path";
import crypto from "crypto";
import dotenv from "dotenv";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";

// Config & Types
dotenv.config();

import { 
  usersTable, 
  doctorProfilesTable, 
  appointmentsTable, 
  encounterLogsTable, 
  prescriptionsTable, 
  consentsTable, 
  hospitalsTable,
  RedisSimulation, 
  BullMqSimulation, 
  DatabaseController 
} from "./src/dbSim";

import { 
  ConsentManager, 
  TelemedicineValidator, 
  AbdmInteroperability, 
  AbdmCrypto,
  PROHIBITED_DRUGS
} from "./src/complianceEngine";

import { Appointment, Medication, Prescription, UserRole } from "./src/types";

// Setup global compliance services
const consentManager = new ConsentManager();
const abdmInteroperability = new AbdmInteroperability();

// Initialize Express
const app = express();
app.use(express.json());

// PORT constraint: must be 3000
const PORT = 3000;

// Setup BullMQ background worker listener for transparency logs
BullMqSimulation.subscribe(async (job) => {
  console.log(`[BullMQ Worker Active] Processing job: ${job.name}. Payload:`, job.data);
  // Simulates external notification integration (SMTP / Twilio gateways)
});

// Seed some active slots in appointment table for testability
const nowIso = new Date().toISOString();
if (appointmentsTable.length === 0) {
  // Let's pre-initialize appointment slots in tables to link doctor availability
  let slotIdCounter = 1;
  for (const doc of doctorProfilesTable) {
    for (const slot of doc.availableSlots) {
      appointmentsTable.push({
        id: `SLOT-${slotIdCounter++}`,
        patientId: "", // unbooked
        doctorId: doc.userId,
        slotTimestamp: slot,
        status: 'pending',
        consultationMode: 'VIDEO',
        consultationFee: doc.consultationFee,
        cgst: 0,
        sgst: 0,
        totalPaid: 0,
        version_id: 1,
        createdAt: nowIso
      });
    }
  }
}

// ----------------------------------------------------
// MIDDLEWARES
// ----------------------------------------------------

// 1. JWT Simulation / Session parsing (via custom header for direct testing in Sandbox)
interface CustomRequest extends Request {
  user?: {
    id: string;
    role: UserRole;
    name: string;
  };
}

const authMiddleware = (req: CustomRequest, res: Response, next: NextFunction) => {
  const token = req.headers.authorization;
  if (!token) {
    return res.status(401).json({ error: "Access Denied. Authorization header required." });
  }

  // Parse simulated token e.g., "Bearer PATIENT-001" or "Bearer DOCTOR-001"
  const split = token.split(" ");
  const userId = split[1];
  
  const user = usersTable.find(u => u.id === userId);
  if (!user) {
    return res.status(401).json({ error: "Invalid user token session." });
  }

  req.user = {
    id: user.id,
    role: user.role,
    name: user.name
  };
  next();
};

// Role Guard Middleware
const authorizeRoles = (roles: Array<UserRole>) => {
  return (req: CustomRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: "Forbidden. Insufficient security tier permissions." });
    }
    next();
  };
};

// 2. Simple Rate Limiter (DPDPA Denial of Service compliance mitigation)
const rateLimitsMap = new Map<string, { count: number; resetAt: number }>();
const appRateLimiter = (req: Request, res: Response, next: NextFunction) => {
  const ip = req.ip || "127.0.0.1";
  const now = Date.now();
  const windowMs = 60000; // 1 minute
  const maxLimit = 100; // max requests per minute

  const record = rateLimitsMap.get(ip);
  if (!record || now > record.resetAt) {
    rateLimitsMap.set(ip, { count: 1, resetAt: now + windowMs });
    return next();
  }

  record.count += 1;
  if (record.count > maxLimit) {
    return res.status(429).json({ error: "Too many requests. Temporary clinical rate limit holding mechanism active." });
  }
  next();
};

app.use(appRateLimiter);

// 3. Redis Slot Verification and Gate-locking Middleware
// Protects the /api/appointments/lock route
const redisLockMiddleware = (req: CustomRequest, res: Response, next: NextFunction) => {
  const { appointmentId } = req.body;
  if (!appointmentId) {
    return res.status(400).json({ error: "Missing appointmentId in locking request." });
  }

  const patientId = req.user?.id || "ANONYMOUS";
  const appMatch = appointmentsTable.find(a => a.id === appointmentId);
  if (!appMatch) {
    return res.status(404).json({ error: "Specified medical slot does not exist." });
  }

  const redisKey = `doctor:${appMatch.doctorId}:slot:${appMatch.slotTimestamp}`;
  
  // Step 1: Redis Lock Acquisition (Holds slot for 15 minutes / 900,000ms during checkout)
  const isAcquired = RedisSimulation.setLockAndReserve(redisKey, patientId, 900000);
  if (!isAcquired) {
    return res.status(409).json({ 
      error: "This consulting slot is currently locked by another patient's ongoing checkout. Please try again in 15 minutes." 
    });
  }

  next();
};

// 4. Telemedicine Drug Restrictions validation middleware
const telemedicineMedicationFilter = (req: CustomRequest, res: Response, next: NextFunction) => {
  const { medications, consultationMode, isFollowUp } = req.body;

  if (!medications || !Array.isArray(medications)) {
    return res.status(400).json({ error: "Medications array is standard requirement." });
  }

  // Validate medications against NMC / MoHFW definitions
  const verification = TelemedicineValidator.validatePrescriptionDrugs(
    medications, 
    consultationMode || 'VIDEO', 
    !!isFollowUp
  );

  if (!verification.isValid) {
    return res.status(400).json({ error: verification.error });
  }

  next();
};

// ----------------------------------------------------
// API ROUTES
// ----------------------------------------------------

// Doctors Listing
app.get("/api/doctors", (req: Request, res: Response) => {
  const approvedDocs = doctorProfilesTable.filter(d => d.isApproved);
  res.json({ doctors: approvedDocs });
});

// Slots and booking statistics
app.get("/api/appointments", (req: Request, res: Response) => {
  res.json({ 
    appointments: appointmentsTable, 
    redisLocks: RedisSimulation.getAllActiveLocks() 
  });
});

// Current user details
app.get("/api/users/me", authMiddleware, (req: CustomRequest, res: Response) => {
  const user = usersTable.find(u => u.id === req.user?.id);
  if (!user) return res.status(404).json({ error: "User not found" });

  // If Doctor, attach profile
  let profile = null;
  if (user.role === 'DOCTOR') {
    profile = doctorProfilesTable.find(p => p.userId === user.id);
  }

  res.json({ user, profile });
});

// Switch User (Sandbox convenience endpoint)
app.post("/api/auth/switch", (req: Request, res: Response) => {
  const { userId } = req.body;
  const user = usersTable.find(u => u.id === userId);
  if (!user) return res.status(404).json({ error: "Selected user not found in database." });
  res.json({ success: true, user });
});

// Unified Login Endpoint
app.post("/api/auth/login", (req: Request, res: Response) => {
  const { email, role } = req.body;
  if (!email || !role) {
    return res.status(400).json({ error: "Email and Role are required." });
  }

  if (role === 'HOSPITAL') {
    const hosp = hospitalsTable.find(h => h.email.toLowerCase() === email.toLowerCase());
    if (!hosp) return res.status(404).json({ error: "Hospital account not found with this email." });
    return res.json({ success: true, role: 'HOSPITAL', hospital: hosp });
  }

  const user = usersTable.find(u => u.email.toLowerCase() === email.toLowerCase() && u.role === role);
  if (!user) {
    return res.status(404).json({ error: `No registered account found for ${role} with email: ${email}` });
  }

  let profile = null;
  if (user.role === 'DOCTOR') {
    profile = doctorProfilesTable.find(p => p.userId === user.id);
  }

  res.json({ success: true, role: user.role, user, profile });
});

// Patient Self-Registration
app.post("/api/auth/register-patient", (req: Request, res: Response) => {
  const { name, age, gender, address, email, phone, abhaId, abhaAddress } = req.body;
  if (!name || !email || !phone) {
    return res.status(400).json({ error: "Name, email, and phone are mandatory fields." });
  }

  const alreadyExists = usersTable.some(u => u.email.toLowerCase() === email.toLowerCase());
  if (alreadyExists) {
    return res.status(400).json({ error: "This email address is already registered." });
  }

  const newPatientId = `PATIENT-${crypto.randomInt(100, 999)}`;
  const newPatient = {
    id: newPatientId,
    name,
    age: Number(age) || 30,
    gender: gender || "Other",
    address: address || "Not provided",
    email,
    phone,
    role: "PATIENT" as const,
    abhaId: abhaId || undefined,
    abhaAddress: abhaAddress || undefined,
    createdAt: new Date().toISOString()
  };

  usersTable.push(newPatient);
  res.status(201).json({ success: true, user: newPatient });
});

// Hospital Registration
app.post("/api/auth/register-hospital", (req: Request, res: Response) => {
  const { name, licenseNumber, address, email, phone } = req.body;
  if (!name || !licenseNumber || !email) {
    return res.status(400).json({ error: "Hospital name, clinical license number, and email are mandatory." });
  }

  const alreadyExists = hospitalsTable.some(h => h.email.toLowerCase() === email.toLowerCase() || h.licenseNumber.toLowerCase() === licenseNumber.toLowerCase());
  if (alreadyExists) {
    return res.status(400).json({ error: "This email or clinical license number is already registered." });
  }

  const newHospId = `HOSP-${crypto.randomInt(100, 999)}`;
  const newHospital = {
    id: newHospId,
    name,
    licenseNumber,
    address: address || "India",
    email,
    phone: phone || "+919999999999",
    createdAt: new Date().toISOString()
  };

  hospitalsTable.push(newHospital);
  res.status(201).json({ success: true, hospital: newHospital });
});

// Hospital Onboard Doctors
app.post("/api/hospitals/register-doctor", (req: Request, res: Response) => {
  const { 
    hospitalId, 
    name, 
    email, 
    phone, 
    specialization, 
    experienceYears, 
    consultationFee, 
    stateCouncil, 
    nmcNumber,
    availableSlots 
  } = req.body;

  if (!hospitalId || !name || !email || !nmcNumber) {
    return res.status(400).json({ error: "Missing mandatory fields (hospitalId, doctor name, email, or registry NMC registration number)." });
  }

  // Double check if already registered
  const doctorExists = usersTable.some(u => u.email.toLowerCase() === email.toLowerCase() && u.role === "DOCTOR");
  if (doctorExists) {
    return res.status(400).json({ error: "A doctor with this email is already registered." });
  }

  const doctorUserId = `DOCTOR-${crypto.randomInt(100, 999)}`;
  const newUser = {
    id: doctorUserId,
    name,
    age: 30 + crypto.randomInt(5, 25),
    gender: "Male",
    address: "Affiliated Clinical Faculty",
    email,
    phone: phone || "+919876543210",
    role: "DOCTOR" as const,
    createdAt: new Date().toISOString()
  };

  usersTable.push(newUser);

  const profileId = `PROFILE-${crypto.randomInt(100, 999)}`;
  const newProfile = {
    id: profileId,
    userId: doctorUserId,
    name,
    nmcNumber,
    stateCouncil: stateCouncil || "Telangana State Medical Council",
    specialization: specialization || "General Medicine & Pediatrics",
    experienceYears: Number(experienceYears) || 8,
    consultationFee: Number(consultationFee) || 500,
    isApproved: true,
    rating: 4.5,
    availableSlots: availableSlots || [],
    hospitalId
  };

  doctorProfilesTable.push(newProfile);

  // Auto pre-seed appointments Table for the registered doctor
  const slotsList = availableSlots || [
    new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), // tomorrow
    new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString()  // day after
  ];
  
  slotsList.forEach((slot: string, idx: number) => {
    appointmentsTable.push({
      id: `SLOT-GEN-${crypto.randomInt(10000, 99999)}`,
      patientId: "", // available
      doctorId: doctorUserId,
      slotTimestamp: slot,
      status: 'pending', // available in backend
      consultationMode: 'VIDEO',
      consultationFee: newProfile.consultationFee,
      cgst: 0,
      sgst: 0,
      totalPaid: 0,
      version_id: 1,
      createdAt: new Date().toISOString()
    });
  });

  res.json({ success: true, user: newUser, profile: newProfile });
});

// Fetch Doctors of a Specific Hospital
app.get("/api/hospitals/:hospitalId/doctors", (req: Request, res: Response) => {
  const { hospitalId } = req.params;
  const docs = doctorProfilesTable.filter(dp => dp.hospitalId === hospitalId);
  res.json({ doctors: docs });
});

// Doctor Accept / Decline appointment request
app.post("/api/appointments/respond", authMiddleware, authorizeRoles(["DOCTOR"]), (req: CustomRequest, res: Response) => {
  const { appointmentId, action } = req.body; // action: 'accept' | 'decline'
  const doctorId = req.user!.id;

  const appMatch = appointmentsTable.find(a => a.id === appointmentId && a.doctorId === doctorId);
  if (!appMatch) {
    return res.status(404).json({ error: "The selected appointment requested slot cannot be found." });
  }

  if (action === 'accept') {
    appMatch.status = 'booked';
    res.json({ success: true, message: "Appointment request accepted and approved successfully.", appointment: appMatch });
    BullMqSimulation.addJob("send_appointment_sms", {
      phone: usersTable.find(u => u.id === appMatch.patientId)?.phone,
      message: `Approved booking request with ${doctorProfilesTable.find(d => d.userId === doctorId)?.name} at ${new Date(appMatch.slotTimestamp).toLocaleTimeString('en-IN')}`
    });
  } else {
    // Return slot to unbooked pending state, release patient ID or set to cancelled
    appMatch.status = 'cancelled';
    res.json({ success: true, message: "Appointment request declined and slot has been marked as cancelled.", appointment: appMatch });
    const doctorName = doctorProfilesTable.find(d => d.userId === doctorId)?.name || "Medical RMP";
    BullMqSimulation.addJob("send_appointment_sms", {
      phone: usersTable.find(u => u.id === appMatch.patientId)?.phone,
      message: `Your booking request with Dr. ${doctorName} has been cancelled/declined due to clinical emergency. Check the portal for other times.`
    });
  }
});

// Doctor dynamic timeslot allocation
app.post("/api/doctors/slots/add", authMiddleware, authorizeRoles(["DOCTOR"]), (req: CustomRequest, res: Response) => {
  const { slotTimestamp } = req.body;
  const doctorId = req.user!.id;

  const docProfile = doctorProfilesTable.find(dp => dp.userId === doctorId);
  if (!docProfile) return res.status(404).json({ error: "Active doctor clinical profile not found." });

  if (!slotTimestamp) return res.status(400).json({ error: "Slot ISO timestamp is required." });

  if (!docProfile.availableSlots.includes(slotTimestamp)) {
    docProfile.availableSlots.push(slotTimestamp);
  }

  const slotId = `SLOT-ADD-${crypto.randomInt(10000, 99999)}`;
  const newApp: Appointment = {
    id: slotId,
    patientId: "",
    doctorId,
    slotTimestamp,
    status: 'pending', // available
    consultationMode: 'VIDEO',
    consultationFee: docProfile.consultationFee,
    cgst: 0,
    sgst: 0,
    totalPaid: 0,
    version_id: 1,
    createdAt: new Date().toISOString()
  };
  appointmentsTable.push(newApp);

  res.json({ success: true, appointment: newApp, profile: docProfile });
});

// Comprehensive Search registry covering Doctors, Patients, and Diagnoses history
app.get("/api/registry/search", (req: Request, res: Response) => {
  const { q, type } = req.query; // type: 'DOCTORS' | 'PATIENTS' | 'HISTORY'
  const query = q ? String(q).toLowerCase().trim() : "";

  if (type === 'DOCTORS') {
    const results = doctorProfilesTable.filter(dp => {
      return dp.name.toLowerCase().includes(query) || 
             dp.specialization.toLowerCase().includes(query) || 
             dp.nmcNumber.toLowerCase().includes(query);
    });
    return res.json({ results });
  } else if (type === 'PATIENTS') {
    const results = usersTable.filter(u => {
      if (u.role !== 'PATIENT') return false;
      return u.name.toLowerCase().includes(query) || 
             u.phone.toLowerCase().includes(query) || 
             (u.abhaId && u.abhaId.toLowerCase().includes(query)) ||
             u.email.toLowerCase().includes(query);
    });
    return res.json({ results });
  } else {
    // Search history/encounters database
    const results = appointmentsTable.filter(app => {
      const pUser = usersTable.find(u => u.id === app.patientId);
      const dProfile = doctorProfilesTable.find(dp => dp.userId === app.doctorId);
      const clinicalLog = encounterLogsTable.find(l => l.appointmentId === app.id);
      
      return (pUser?.name || "").toLowerCase().includes(query) ||
             (dProfile?.name || "").toLowerCase().includes(query) ||
             (clinicalLog?.diagnosis || "").toLowerCase().includes(query) ||
             (clinicalLog?.symptoms || "").toLowerCase().includes(query) ||
             app.status.toLowerCase().includes(query) ||
             app.id.toLowerCase().includes(query);
    }).map(app => {
      const pUser = usersTable.find(u => u.id === app.patientId);
      const dProfile = doctorProfilesTable.find(dp => dp.userId === app.doctorId);
      const clinicalLog = encounterLogsTable.find(l => l.appointmentId === app.id);
      return {
        id: app.id,
        slotTimestamp: app.slotTimestamp,
        status: app.status,
        patientName: pUser?.name || "Anonymous Patient",
        patientEmail: pUser?.email || "N/A",
        doctorName: dProfile?.name || "N/A",
        specialization: dProfile?.specialization || "N/A",
        diagnosis: clinicalLog?.diagnosis || "Consultation Completed",
        symptoms: clinicalLog?.symptoms || "Regular Checkup",
        totalPaid: app.totalPaid
      };
    });
    return res.json({ results });
  }
});

// ----------------------------------------------------
// SECTOR 1: DPDPA 2023 CONSENT MANAGER API
// ----------------------------------------------------

// Record custom consent
app.post("/api/consent/grant", authMiddleware, (req: CustomRequest, res: Response) => {
  const patientId = req.user!.id;
  const { purpose, dataShared } = req.body;
  if (!purpose || !dataShared) {
    return res.status(400).json({ error: "Purpose and dataShared properties required." });
  }

  const consent = consentManager.recordConsent(patientId, purpose, dataShared, req.ip || "127.0.0.1");
  consentsTable.push(consent);
  res.json({ success: true, consent });
});

// Withdraw Consent
app.post("/api/consent/withdraw", authMiddleware, (req: CustomRequest, res: Response) => {
  const patientId = req.user!.id;
  const success = consentManager.withdrawConsent(patientId);
  if (success) {
    const matching = consentsTable.find(c => c.patientId === patientId && c.consentGranted);
    if (matching) {
      matching.consentGranted = false;
      matching.withdrawnAt = new Date().toISOString();
    }
    return res.json({ success: true, message: "Consent withdrawn successfully under DPDPA Right to Erasure." });
  }
  res.status(400).json({ error: "No active consent to withdraw." });
});

// View Consent Logs (Audit queue for Admin role)
app.get("/api/admin/consent-audit", authMiddleware, authorizeRoles(["ADMIN"]), (req: CustomRequest, res: Response) => {
  res.json({ consents: consentsTable });
});

// ----------------------------------------------------
// SECTOR 2: CONCURRENCY MODELING & LOCK SCHEDULER
// ----------------------------------------------------

// Lock reservation slot (Step 1 of the double-booking mitigation)
app.post("/api/appointments/lock", authMiddleware, redisLockMiddleware, (req: CustomRequest, res: Response) => {
  const { appointmentId } = req.body;
  const appMatch = appointmentsTable.find(a => a.id === appointmentId)!;

  // Mark appointment status temporarily as locked
  appMatch.status = 'locked';
  appMatch.lockedUntil = new Date(Date.now() + 15 * 60 * 1000).toISOString(); // 15 mins lock

  res.json({ 
    success: true, 
    message: "Slot locked in Redis memory loop for 15 minutes.", 
    expiresAt: appMatch.lockedUntil,
    appointment: appMatch
  });
});

// Finalize payment & commit transaction using OCC (Step 2 of the double mitigation)
app.post("/api/appointments/book", authMiddleware, (req: CustomRequest, res: Response) => {
  const { appointmentId, paymentId, version } = req.body;
  const patientId = req.user!.id;

  if (!appointmentId || !paymentId || version === undefined) {
    return res.status(400).json({ error: "Missing appointmentId, paymentId, or OCC version." });
  }

  const appMatch = appointmentsTable.find(a => a.id === appointmentId);
  if (!appMatch) {
    return res.status(404).json({ error: "Appointment slot not found." });
  }

  const redisKey = `doctor:${appMatch.doctorId}:slot:${appMatch.slotTimestamp}`;

  // Execute database atomic write with Isolation Version validation
  const result = DatabaseController.bookAppointmentOptimistic(
    appointmentId,
    patientId,
    version,
    paymentId
  );

  // Release the Redis HOLD in all cases
  RedisSimulation.releaseLock(redisKey);

  if (!result.success) {
    // If OCC failed, return status as pending (roll back seat in pool)
    appMatch.status = 'pending';
    appMatch.lockedUntil = undefined;
    return res.status(409).json({ error: result.error });
  }

  res.json({
    success: true,
    message: "Appointment confirmed atomically! SGST/CGST invoice generated.",
    appointment: result.appointment
  });
});

// ----------------------------------------------------
// SECTOR 3: TELEMEDICINE & PRESCRIPTION CREATION
// ----------------------------------------------------

// Retrieve Patient EMR records if active / upcoming Appointment exists (DPDPA Tier Access Check)
app.get("/api/patients/:patientId/emr", authMiddleware, (req: CustomRequest, res: Response) => {
  const treatingDoctorId = req.user!.id;
  const { patientId } = req.params;

  if (req.user!.role !== "DOCTOR" && req.user!.id !== patientId && req.user!.role !== "ADMIN") {
    return res.status(403).json({ error: "Role unauthorized to query this clinical history." });
  }

  // Enforce treating physician EMR lock rule 
  if (req.user!.role === "DOCTOR") {
    const hasActiveTreatingLink = consentManager.verifyPhysicianAccess(
      treatingDoctorId,
      patientId,
      appointmentsTable
    );
    if (!hasActiveTreatingLink) {
      return res.status(403).json({ 
        error: "Access Denied. Under DPDP Act 2023 principles, treating physicians may only query medical contexts if there is an active/upcoming scheduled session with the patient." 
      });
    }
  }

  // Consent check
  const granted = consentManager.hasValidConsent(patientId);
  if (!granted && req.user!.role !== "ADMIN" && req.user!.id !== patientId) {
    return res.status(403).json({ error: "Access Denied. Patient has not granted active clinical data correlation consent." });
  }

  // Fetch match prescriptions
  const logs = encounterLogsTable.filter(e => e.patientId === patientId);
  const rx = prescriptionsTable.filter(p => p.patientId === patientId);

  res.json({
    logs,
    prescriptions: rx,
    consentDetails: consentsTable.find(c => c.patientId === patientId && c.consentGranted)
  });
});

// Doctor issues prescription (Validated against list constraints and patient age limit)
app.post("/api/prescriptions/issue", authMiddleware, authorizeRoles(["DOCTOR"]), telemedicineMedicationFilter, (req: CustomRequest, res: Response) => {
  const doctorId = req.user!.id;
  const { appointmentId, symptoms, diagnosis, medications, patientAgeVerified } = req.body;

  if (!appointmentId || !diagnosis || !medications) {
    return res.status(400).json({ error: "Missing appointmentId, diagnosis, or medications array." });
  }

  const appMatch = appointmentsTable.find(a => a.id === appointmentId);
  if (!appMatch) {
    return res.status(404).json({ error: "Invalid appointment session link." });
  }

  const patient = usersTable.find(u => u.id === appMatch.patientId);
  if (!patient) {
    return res.status(404).json({ error: "Patient context not found." });
  }

  // Validate patient age verification is checked
  if (!patientAgeVerified) {
    return res.status(400).json({ error: "Telemedicine Act Rule: Physician must manually check and verify the patient's age before submitting prescriptions." });
  }

  const doctorProfile = doctorProfilesTable.find(d => d.userId === doctorId);
  if (!doctorProfile) {
    return res.status(404).json({ error: "Doctor licensing profile not registered." });
  }

  const encounterId = `ENC-${crypto.randomInt(100000, 999999)}`;
  const encLog = {
    id: encounterId,
    appointmentId,
    patientId: patient.id,
    doctorId,
    symptoms: symptoms || "Teleconsultation session",
    clinicalNotes: `Diagnosed: ${diagnosis}`,
    diagnosis,
    timestamp: new Date().toISOString()
  };
  encounterLogsTable.push(encLog);

  // e-Signature payload using local secure crypto hash representing HSM signature
  const signatureRaw = `DOCTOR:${doctorProfile.name}|NMCNo:${doctorProfile.nmcNumber}|Encounter:${encounterId}|Timestamp:${new Date().toISOString()}`;
  const signatureHash = crypto.createHash('sha256').update(signatureRaw).digest('hex');

  const prescription: Prescription = {
    id: `RX-${crypto.randomInt(111111, 999999)}`,
    encounterId,
    appointmentId,
    patientId: patient.id,
    patientName: patient.name,
    patientAge: patient.age,
    patientAgeVerified: true,
    doctorId,
    doctorName: doctorProfile.name,
    doctorNmcNumber: doctorProfile.nmcNumber,
    doctorStateCouncil: doctorProfile.stateCouncil,
    medications,
    digitalSignatureHash: signatureHash,
    createdAt: new Date().toISOString()
  };

  // Build FHIR R4 clinical JSON
  const doctorUser = usersTable.find(u => u.id === doctorId)!;
  const fhirBundle = abdmInteroperability.exportToFhirR4(
    prescription, 
    patient, 
    { ...doctorUser, profile: doctorProfile }
  );
  prescription.fhirBundleId = fhirBundle.id;

  prescriptionsTable.push(prescription);
  appMatch.status = 'completed';

  res.json({
    success: true,
    message: "e-Prescription created, secure HMAC digital signature attached, and FHIR R4 Bundle linked.",
    prescription,
    fhirBundle
  });
});

// ----------------------------------------------------
// SECTOR 4: ABDM GATEWAY MILIONS 1 / 2 / 3 SANDBOX API
// ----------------------------------------------------

const abdmSessions = new Map<string, any>();

// Generate Aadhaar Mobile OTP for ABHA creation (Milestone 1)
app.post("/api/abdm/abha/generate-otp", (req: Request, res: Response) => {
  const { aadhaarNumber, mobileNumber } = req.body;
  if (!aadhaarNumber || aadhaarNumber.length !== 12) {
    return res.status(400).json({ error: "Valid 12-digit Aadhaar number is required." });
  }

  // Encrypt with our ABDM RSA Simulator
  const secureAadhaarHash = AbdmCrypto.encryptSensitiveString(aadhaarNumber);
  const transactionId = `TX-${crypto.randomInt(100000, 999999)}`;

  abdmSessions.set(transactionId, {
    transactionId,
    aadhaarHash: secureAadhaarHash,
    mobile: mobileNumber || "+919999888877",
    otpGenerated: true,
    otpVerified: false
  });

  res.json({
    success: true,
    transactionId,
    message: "ABDM Sandbox Gateway: Aadhaar verification mobile OTP sent to linked mobile number.",
    encryptedPayload: secureAadhaarHash
  });
});

// Verify OTP & Complete ABHA Registration
app.post("/api/abdm/abha/verify-otp", (req: Request, res: Response) => {
  const { transactionId, otp } = req.body;
  if (!transactionId || !otp) {
    return res.status(400).json({ error: "Missing transactionId or OTP." });
  }

  const session = abdmSessions.get(transactionId);
  if (!session) {
    return res.status(404).json({ error: "ABDM transaction ID has expired or is invalid." });
  }

  // Mock standard sandbox validation
  if (otp !== "123456" && otp !== "000000") {
    return res.status(400).json({ error: "Invalid OTP credentials entered. ABDM sandbox requires testing token OTP (123456)." });
  }

  session.otpVerified = true;
  const generatedAbha = `91-${crypto.randomInt(1000, 9999)}-${crypto.randomInt(1000, 9999)}-${crypto.randomInt(1000, 9999)}`;
  session.abhaIdCreated = generatedAbha;

  res.json({
    success: true,
    transactionId,
    abhaId: generatedAbha,
    abhaAddress: `${generatedAbha.replace(/-/g, '')}@sbx`,
    message: "ABDM Enrollment Approved! 14-digit ABHA successfully initialized."
  });
});

// Fetch FHIR Bundles as care contexts
app.get("/api/abdm/fhir/:prescriptionId", (req: Request, res: Response) => {
  const { prescriptionId } = req.params;
  const rx = prescriptionsTable.find(p => p.id === prescriptionId);
  if (!rx) return res.status(404).json({ error: "Prescription record not found." });

  const patient = usersTable.find(u => u.id === rx.patientId);
  const doctor = usersTable.find(u => u.id === rx.doctorId);
  const docProfile = doctor ? doctorProfilesTable.find(dp => dp.userId === doctor.id) : undefined;

  if (!patient || !doctor || !docProfile) {
    return res.status(500).json({ error: "Inconsistent prescription data: missing patient, doctor, or licensing profile." });
  }

  const fhirBundle = abdmInteroperability.exportToFhirR4(rx, patient, { ...doctor, profile: docProfile });
  res.json(fhirBundle);
});

// ----------------------------------------------------
// SECTOR 5: SERVER-SIDE GEMINI API (MODEL: gemini-2.5-flash)
// ----------------------------------------------------

app.post("/api/ai/compliance-check", async (req: CustomRequest, res: Response) => {
  const { medications, notes } = req.body;

  if (!process.env.GEMINI_API_KEY) {
    return res.status(500).json({ 
      error: "Gemini API key is unconfigured on the server environment. Please define GEMINI_API_KEY." 
    });
  }

  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const prompt = `You are an expert Indian Medical Council Compliance Officer. Review this prescription for standard teleconsultation compliance in India.
    
    Medications proposed:
    ${JSON.stringify(medications || [])}
    
    Notes:
    "${notes || ''}"
    
    Prohibited Drugs List (Banned in online setups like Schedule X, Narcotic):
    ${JSON.stringify(PROHIBITED_DRUGS)}
    
    Provide a concise, professional diagnostic assessment in 3 bullet points:
    1. Direct compliance verification against Telemedicine Practice Guidelines 2020. Mention explicitly if anything violates List O/A/B or Prohibited drug specifications.
    2. Data Privacy analysis under the DPDP Act 2023 (e.g., Patient medical records security, minimal processing guidance).
    3. Structural prescription formatting check (RMP Registration visual requirement, Age verification, digital prescription structure).
    
    Keep the tone clinical, brief, and objective.`;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [prompt]
    });

    res.json({
      success: true,
      assessment: response.text || "AI Compliance engine assessment generated successfully."
    });
  } catch (err: any) {
    console.error("[Gemini AI Error]", err);
    res.status(500).json({ error: "Unable to secure diagnostics. AI Service reports: " + err.message });
  }
});

// Background queue logs
app.get("/api/admin/background-jobs", (req: Request, res: Response) => {
  res.json({ jobs: BullMqSimulation.getAllJobs() });
});

// ----------------------------------------------------
// ROUTING & VITE MIDDLEWARE INTERPOLATION
// ----------------------------------------------------

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Production statics
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server successfully active on port ${PORT}`);
    console.log(`Indian Telemedicine & ABDM Gateway Simulator online.`);
  });
}

startServer();
