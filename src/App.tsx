/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/** @jsxImportSource react */

// @ts-nocheck

import React, { useState, useEffect, useRef } from "react";
import { 
  User, 
  DoctorProfile, 
  Appointment, 
  Prescription, 
  DpdpaConsent, 
  Medication, 
  MedicationCategory 
} from "./types";
import {
  Calendar,
  Lock,
  User as UserIcon,
  ShieldCheck,
  Activity,
  CheckCircle,
  FileText,
  AlertTriangle,
  Video,
  Clock,
  Server,
  Database,
  ArrowRight,
  Plus,
  Trash2,
  RefreshCw,
  Search,
  Check,
  FileCode,
  ShieldAlert,
  CreditCard,
  UserPlus
} from "lucide-react";

// Standard simulated accounts for client side DPDPA and ABDM metadata lookup
const CLIENT_USERS = [
  { id: "PATIENT-001", name: "Aarav Sharma", age: 29, gender: "Male", abhaId: "91-4523-8822-1109", abhaAddress: "aaravas@abdm", phone: "+919876543210", email: "aarav.sharma@example.in" },
  { id: "PATIENT-002", name: "Priya Patel", age: 34, gender: "Female", abhaId: undefined, abhaAddress: undefined, phone: "+919123456789", email: "priya.patel@example.in" },
  { id: "DOCTOR-001", name: "Dr. Ramesh Nair", age: 48, gender: "Male", phone: "+919848022338", email: "ramesh.nair@example.in" },
  { id: "DOCTOR-002", name: "Dr. Ananya Ray", age: 41, gender: "Female", phone: "+919830011223", email: "ananya.ray@example.in" },
  { id: "ADMIN-001", name: "Compliance Officer", age: 38, gender: "Other", phone: "+911123456781", email: "compliance@ehealthportal.gov.in" }
];

// Standard medical catalogs for our simulation prescription builder
const CLINICAL_CATALOG: Array<{ name: string; category: MedicationCategory; dosage: string; defaultInstructions: string }> = [
  { name: "Tab. Paracetamol 650mg", category: "LIST_O_OTC", dosage: "650 mg", defaultInstructions: "Post meals, SOS for fever" },
  { name: "Tab. Cetirizine 10mg", category: "LIST_O_OTC", dosage: "10 mg", defaultInstructions: "At bedtime, for allergy" },
  { name: "Tab. Amoxicillin 500mg", category: "LIST_A", dosage: "500 mg", defaultInstructions: "1 tab twice daily, 5 days" },
  { name: "Tab. Metformin 500mg SR", category: "LIST_A", dosage: "500 mg", defaultInstructions: "Once daily with breakfast" },
  { name: "Tab. Amlodipine 5mg", category: "LIST_B", dosage: "5 mg", defaultInstructions: "Once daily inside morning, chronic use" },
  { name: "Tab. Atorvastatin 10mg", category: "LIST_B", dosage: "10 mg", defaultInstructions: "Once daily at night, 6 months check required" },
  { name: "Tab. Alprazolam 0.5mg", category: "PROHIBITED", dosage: "0.5 mg", defaultInstructions: "PROHIBITED FROM ONLINE ISSUANCE" },
  { name: "Syp. Codeine Phosphate", category: "PROHIBITED", dosage: "10 ml", defaultInstructions: "PROHIBITED FROM ONLINE ISSUANCE" }
];

export default function App() {
  // Navigation tabs
  type Section = "DASHBOARD" | "ABHA_PORTAL" | "CONSENT_LIFECYCLE" | "COMPLIANCE_AUDIT" | "REGISTRY_SEARCH" | "HOSPITAL_DASHBOARD";
  const [activeTab, setActiveTab] = useState<Section>("DASHBOARD");

  // Launch and Gatekeeping parameters
  const [viewingLaunchPage, setViewingLaunchPage] = useState<boolean>(true);
  const [activeRoleChoice, setActiveRoleChoice] = useState<"PATIENT" | "HOSPITAL" | "DOCTOR" | "ADMIN" | null>(null);
  const [authMode, setAuthMode] = useState<"LOGIN" | "REGISTER">("LOGIN");

  // User input states (auth)
  const [loginEmail, setLoginEmail] = useState("");
  
  // Patient Registration fields
  const [pRegName, setPRegName] = useState("");
  const [pRegAge, setPRegAge] = useState("");
  const [pRegGender, setPRegGender] = useState("Male");
  const [pRegAddress, setPRegAddress] = useState("");
  const [pRegEmail, setPRegEmail] = useState("");
  const [pRegPhone, setPRegPhone] = useState("");
  const [pRegAbhaId, setPRegAbhaId] = useState("");
  const [pRegAbhaAddress, setPRegAbhaAddress] = useState("");

  // Hospital Onboarding State
  const [currentHospital, setCurrentHospital] = useState<any | null>(null);
  const [hRegName, setHRegName] = useState("");
  const [hRegLicense, setHRegLicense] = useState("");
  const [hRegAddress, setHRegAddress] = useState("");
  const [hRegEmail, setHRegEmail] = useState("");
  const [hRegPhone, setHRegPhone] = useState("");

  // Hospital Admin Workflows: Doctor Onboarding Form
  const [hospDoctors, setHospDoctors] = useState<any[]>([]);
  const [onboardDocName, setOnboardDocName] = useState("");
  const [onboardDocEmail, setOnboardDocEmail] = useState("");
  const [onboardDocPhone, setOnboardDocPhone] = useState("");
  const [onboardDocSpec, setOnboardDocSpec] = useState("Cardiology & General Medicine");
  const [onboardDocExp, setOnboardDocExp] = useState("5");
  const [onboardDocFee, setOnboardDocFee] = useState("500");
  const [onboardDocCouncil, setOnboardDocCouncil] = useState("Telangana State Medical Council");
  const [onboardDocNmc, setOnboardDocNmc] = useState("");
  const [onboardSlots, setOnboardSlots] = useState<string[]>([
    new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    new Date(Date.now() + 28 * 60 * 60 * 1000).toISOString(),
    new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString()
  ]);

  // Doctor dynamic slots
  const [newSlotTime, setNewSlotTime] = useState("");

  // Ecosystem Search Archive (Simple, fast queries)
  const [archiveQuery, setArchiveQuery] = useState("");
  const [archiveFilter, setArchiveFilter] = useState<"DOCTORS" | "PATIENTS" | "HISTORY">("DOCTORS");
  const [archiveResults, setArchiveResults] = useState<any[]>([]);
  const [archiveLoading, setArchiveLoading] = useState(false);

  // Auth Context Simulation
  const [sessionUsers, setSessionUsers] = useState<User[]>([]);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [currentProfile, setCurrentProfile] = useState<DoctorProfile | null>(null);
  
  // App Core State
  const [doctors, setDoctors] = useState<DoctorProfile[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [redisLocks, setRedisLocks] = useState<any[]>([]);
  const [backgroundJobs, setBackgroundJobs] = useState<any[]>([]);
  const [consentLogs, setConsentLogs] = useState<DpdpaConsent[]>([]);
  
  // UI selection triggers
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>("");
  const [bookingTimer, setBookingTimer] = useState<number | null>(null); // countdown seconds
  const [activeLock, setActiveLock] = useState<any>(null);
  
  // ABHA Form state
  const [aadhaarInput, setAadhaarInput] = useState("");
  const [mobileInput, setMobileInput] = useState("");
  const [abhaTxId, setAbhaTxId] = useState("");
  const [abhaOtp, setAbhaOtp] = useState("");
  const [abhaCreationStep, setAbhaCreationStep] = useState<"IDLE" | "OTP_SENT" | "COMPLETED">("IDLE");
  const [newAbhaId, setNewAbhaId] = useState("");
  const [newAbhaAddress, setNewAbhaAddress] = useState("");

  // Prescription builder state
  const [prescribeeId, setPrescribeeId] = useState("");
  const [prescribeeAppId, setPrescribeeAppId] = useState("");
  const [symptomsInput, setSymptomsInput] = useState("");
  const [diagnosisInput, setDiagnosisInput] = useState("");
  const [currentRxMeds, setCurrentRxMeds] = useState<Medication[]>([]);
  const [ageVerified, setAgeVerified] = useState(false);
  const [customMedName, setCustomMedName] = useState("");
  const [customMedCat, setCustomMedCat] = useState<MedicationCategory>("LIST_O_OTC");
  const [customMedDosage, setCustomMedDosage] = useState("1 tab");
  const [customMedFreq, setCustomMedFreq] = useState("1-0-1");
  const [customMedDur, setCustomMedDur] = useState("5 Days");
  const [customMedInst, setCustomMedInst] = useState("Post meals");

  // Razorpay Checkout Simulator state
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentAppId, setPaymentAppId] = useState("");
  const [paymentVersion, setPaymentVersion] = useState(1);
  const [paymentProcessing, setPaymentProcessing] = useState(false);
  
  // View states
  const [selectedFhirBundle, setSelectedFhirBundle] = useState<any | null>(null);
  const [consentGrantedPolicy, setConsentGrantedPolicy] = useState(false);
  const [activeClinicalLogs, setActiveClinicalLogs] = useState<any[]>([]);
  const [activeClinicalRx, setActiveClinicalRx] = useState<any[]>([]);
  const [accessViolationError, setAccessViolationError] = useState<string | null>(null);
  
  // Compliance analysis state
  const [analysis, setAnalysis] = useState("");
  const [analysisLoading, setAnalysisLoading] = useState(false);

  // WebRTC Stream emulation (Doctor side)
  const [videoCallActive, setVideoCallActive] = useState(false);
  const [peerConnected, setPeerConnected] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  
  // Core status alerts
  const [appAlert, setAppAlert] = useState<{ type: "success" | "error" | "info"; msg: string } | null>(null);

  // ----------------------------------------------------
  // LOADING CONTEXT & SEEDING
  // ----------------------------------------------------
  
  const fetchAllData = async () => {
    try {
      // Fetch approved doctors
      const docRes = await fetch("/api/doctors");
      const docData = await docRes.json();
      setDoctors(docData.doctors || []);

      // Fetch appointments / lock matrix
      const appRes = await fetch("/api/appointments");
      const appData = await appRes.json();
      setAppointments(appData.appointments || []);
      setRedisLocks(appData.redisLocks || []);

      // Retrieve backend logs
      const auditRes = await fetch("/api/admin/consent-audit", {
        headers: { "Authorization": `Bearer ${currentUser?.id || "ADMIN-001"}` }
      });
      if (auditRes.ok) {
        const auditData = await auditRes.json();
        setConsentLogs(auditData.consents || []);
      }

      // Fetch background BullMQ queues
      const queueRes = await fetch("/api/admin/background-jobs");
      if (queueRes.ok) {
        const queueData = await queueRes.json();
        setBackgroundJobs(queueData.jobs || []);
      }
    } catch (e) {
      console.error("Failed syncing telemetry state with Node simulator engine", e);
    }
  };

  // Switch identity context safely using our sandbox API
  const handleUserSwap = async (userId: string) => {
    try {
      const res = await fetch("/api/auth/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId })
      });
      const data = await res.json();
      if (data.success) {
        // Authenticate locally using the standard simulated gateway hook
        const meRes = await fetch("/api/users/me", {
          headers: { "Authorization": `Bearer ${userId}` }
        });
        const meData = await meRes.json();
        setCurrentUser(meData.user);
        setCurrentProfile(meData.profile);
        setAppAlert({ type: "success", msg: `Logged as ${meData.user.name} (${meData.user.role})` });
        
        // Reset role states to avoid bleed-through
        setSymptomsInput("");
        setDiagnosisInput("");
        setCurrentRxMeds([]);
        setAgeVerified(false);
        setVideoCallActive(false);
        setAccessViolationError(null);
        setSelectedFhirBundle(null);
        
        // Auto grant DPDPA UI checklist flag if patient has historical active consent
        if (meData.user.role === 'PATIENT') {
          setConsentGrantedPolicy(true);
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  // ----------------------------------------------------
  // ECOSYSTEM LIFECYCLE ACTION HANDLERS
  // ----------------------------------------------------

  // 1. Unified login for Patients, Hospitals, Doctors, and Compliances
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginEmail || !activeRoleChoice) {
      setAppAlert({ type: "error", msg: "Please enter your registered email address." });
      return;
    }
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail, role: activeRoleChoice })
      });
      const data = await res.json();
      if (res.ok) {
        if (data.role === 'HOSPITAL') {
          setCurrentHospital(data.hospital);
          setViewingLaunchPage(false);
          setActiveTab("HOSPITAL_DASHBOARD");
          setAppAlert({ type: "success", msg: `Successfully authorized as ${data.hospital.name} (Hospital Mode)` });
          
          // Fetch hospital doctors
          const hospDocRes = await fetch(`/api/hospitals/${data.hospital.id}/doctors`);
          const hospDocData = await hospDocRes.json();
          setHospDoctors(hospDocData.doctors || []);
        } else {
          setCurrentUser(data.user);
          setCurrentProfile(data.profile);
          setViewingLaunchPage(false);
          setActiveTab("DASHBOARD");
          setAppAlert({ type: "success", msg: `Logged in as ${data.user.name} (${data.user.role})` });
          
          if (data.user.role === 'PATIENT') {
            setConsentGrantedPolicy(true);
          }
        }
        fetchAllData();
      } else {
        setAppAlert({ type: "error", msg: data.error || "Login credentials failed." });
      }
    } catch (err: any) {
      setAppAlert({ type: "error", msg: err.message });
    }
  };

  // 2. Patient Registration
  const handleRegisterPatient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pRegName || !pRegEmail || !pRegPhone) {
      setAppAlert({ type: "error", msg: "Please fill out name, email, and phone contact details." });
      return;
    }
    try {
      const res = await fetch("/api/auth/register-patient", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: pRegName,
          age: Number(pRegAge) || 28,
          gender: pRegGender,
          address: pRegAddress,
          email: pRegEmail,
          phone: pRegPhone,
          abhaId: pRegAbhaId || undefined,
          abhaAddress: pRegAbhaAddress || undefined
        })
      });
      const data = await res.json();
      if (res.ok) {
        setAppAlert({ type: "success", msg: `Patient Registration successful! Login with email: ${pRegEmail}` });
        setAuthMode("LOGIN");
        setLoginEmail(pRegEmail);
      } else {
        setAppAlert({ type: "error", msg: data.error || "Registration failed." });
      }
    } catch (err: any) {
      setAppAlert({ type: "error", msg: err.message });
    }
  };

  // 3. Hospital Self-Registration
  const handleRegisterHospital = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hRegName || !hRegLicense || !hRegEmail) {
      setAppAlert({ type: "error", msg: "Hospital name, Clinical license and email are required." });
      return;
    }
    try {
      const res = await fetch("/api/auth/register-hospital", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: hRegName,
          licenseNumber: hRegLicense,
          address: hRegAddress,
          email: hRegEmail,
          phone: hRegPhone
        })
      });
      const data = await res.json();
      if (res.ok) {
        setAppAlert({ type: "success", msg: `Hospital registered! Login with email: ${hRegEmail}` });
        setAuthMode("LOGIN");
        setLoginEmail(hRegEmail);
      } else {
        setAppAlert({ type: "error", msg: data.error || "Hospital registration failed." });
      }
    } catch (err: any) {
      setAppAlert({ type: "error", msg: err.message });
    }
  };

  // 4. Hospital dynamic doctor onboarding registry
  const handleOnboardDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onboardDocName || !onboardDocEmail || !onboardDocNmc) {
      setAppAlert({ type: "error", msg: "Please fill out name, email, and NMC registration number." });
      return;
    }
    if (!currentHospital) {
      setAppAlert({ type: "error", msg: "Unauthorized. Hospital session missing." });
      return;
    }

    try {
      const res = await fetch("/api/hospitals/register-doctor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hospitalId: currentHospital.id,
          name: onboardDocName,
          email: onboardDocEmail,
          phone: onboardDocPhone,
          specialization: onboardDocSpec,
          experienceYears: Number(onboardDocExp),
          consultationFee: Number(onboardDocFee),
          stateCouncil: onboardDocCouncil,
          nmcNumber: onboardDocNmc,
          availableSlots: onboardSlots
        })
      });
      const data = await res.json();
      if (res.ok) {
        setAppAlert({ type: "success", msg: `Doctor ${onboardDocName} registered and licensed dynamically!` });
        // Reset form fields
        setOnboardDocName("");
        setOnboardDocEmail("");
        setOnboardDocPhone("");
        setOnboardDocNmc("");
        
        // Refresh hospital doctors
        const hospDocRes = await fetch(`/api/hospitals/${currentHospital.id}/doctors`);
        const hospDocData = await hospDocRes.json();
        setHospDoctors(hospDocData.doctors || []);
        fetchAllData();
      } else {
        setAppAlert({ type: "error", msg: data.error || "Failed onboarding doctor." });
      }
    } catch (err: any) {
      setAppAlert({ type: "error", msg: err.message });
    }
  };

  // 5. Doctor Accept / Decline Appointment Status response
  const handleAppointmentRespond = async (appointmentId: string, action: 'accept' | 'decline') => {
    try {
      const res = await fetch("/api/appointments/respond", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "Authorization": `Bearer ${currentUser?.id}`
        },
        body: JSON.stringify({ appointmentId, action })
      });
      const data = await res.json();
      if (res.ok) {
        setAppAlert({ type: "success", msg: data.message });
        fetchAllData();
      } else {
        setAppAlert({ type: "error", msg: data.error });
      }
    } catch (err: any) {
      setAppAlert({ type: "error", msg: err.message });
    }
  };

  // 6. Doctor dynamic slots addition
  const handleAddCustomDoctorSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSlotTime) {
      setAppAlert({ type: "error", msg: "Please choose a valid scheduling date & time." });
      return;
    }
    try {
      const isoTimestamp = new Date(newSlotTime).toISOString();
      const res = await fetch("/api/doctors/slots/add", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "Authorization": `Bearer ${currentUser?.id}`
        },
        body: JSON.stringify({ slotTimestamp: isoTimestamp })
      });
      const data = await res.json();
      if (res.ok) {
        setAppAlert({ type: "success", msg: "Successfully allocated new available consultation slot!" });
        setNewSlotTime("");
        fetchAllData();
      } else {
        setAppAlert({ type: "error", msg: data.error });
      }
    } catch (err: any) {
      setAppAlert({ type: "error", msg: err.message });
    }
  };

  // 7. Dynamic Registry Simple Search Engine (Archival Query)
  const handleRegistrySearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setArchiveLoading(true);
    try {
      const res = await fetch(`/api/registry/search?q=${encodeURIComponent(archiveQuery)}&type=${archiveFilter}`);
      const data = await res.json();
      if (res.ok) {
        setArchiveResults(data.results || []);
      } else {
        setAppAlert({ type: "error", msg: "Search indexing failed." });
      }
    } catch (err: any) {
      setAppAlert({ type: "error", msg: err.message });
    } finally {
      setArchiveLoading(false);
    }
  };

  // Auto trigger registry search whenever toggling different archival tables
  useEffect(() => {
    if (activeTab === "REGISTRY_SEARCH") {
      handleRegistrySearch();
    }
  }, [archiveFilter, activeTab]);

  // Initial fetch of active state values under anonymous Launch Page layout
  useEffect(() => {
    const seedInitial = async () => {
      await fetchAllData();
    };
    seedInitial();
  }, []);

  // Poll for background job sync
  useEffect(() => {
    const interval = setInterval(() => {
      fetchAllData();
    }, 4000);
    return () => clearInterval(interval);
  }, [currentUser]);

  // Handle local locking countdown sequence
  useEffect(() => {
    let interval: any;
    if (bookingTimer !== null && bookingTimer > 0) {
      interval = setInterval(() => {
        setBookingTimer(prev => (prev !== null && prev > 0 ? prev - 1 : null));
      }, 1000);
    } else if (bookingTimer === 0) {
      setBookingTimer(null);
      setActiveLock(null);
      setAppAlert({ type: "error", msg: "Redis seat locking reservation lease has expired." });
      fetchAllData();
    }
    return () => clearInterval(interval);
  }, [bookingTimer]);

  // ----------------------------------------------------
  // WEBRTC VIDEO PLAYBACK STREAM GENERATOR
  // ----------------------------------------------------
  useEffect(() => {
    let animFrame: number;
    if (videoCallActive && canvasRef.current) {
      const ctx = canvasRef.current.getContext("2d");
      if (ctx) {
        let frameCount = 0;
        const render = () => {
          frameCount++;
          const width = canvasRef.current!.width;
          const height = canvasRef.current!.height;
          
          // Clear styled slate background
          ctx.fillStyle = "#0f172a"; 
          ctx.fillRect(0, 0, width, height);

          // Simulated camera static particles (High tech)
          ctx.fillStyle = "rgba(13, 148, 136, 0.2)";
          ctx.beginPath();
          ctx.arc(width / 2 + Math.sin(frameCount * 0.05) * 40, height / 2 + Math.cos(frameCount * 0.03) * 20, 50, 0, Math.PI * 2);
          ctx.fill();

          // Patient wireframe profile mockup
          ctx.strokeStyle = "#0d9488";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(width / 2, height / 2 - 20, 35, 0, Math.PI * 2);
          ctx.stroke();

          ctx.beginPath();
          ctx.ellipse(width / 2, height / 2 + 50, 60, 30, 0, 0, Math.PI, true);
          ctx.stroke();

          // Grid and UI telemetry stats overlay standard
          ctx.fillStyle = "#10b981";
          ctx.font = "10px monospace";
          ctx.fillText("● TELE-RMP VIDEO ROOM ACTIVE", 15, 25);
          ctx.fillText(`LATENCY: ${14 + Math.round(Math.random() * 5)}ms | DPDPA SECURE`, 15, 40);
          ctx.fillText(`PEER: ${peerConnected ? "RESOLVED (WebRTC)" : "CONNECTING..."}`, 15, 55);

          // ECG wave display
          ctx.strokeStyle = "#10b981";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(15, height - 30);
          for (let x = 15; x < width - 15; x++) {
            let y = height - 30;
            const cycle = (x + frameCount * 3) % 120;
            if (cycle > 40 && cycle < 50) {
              y -= 25; // Sharp peak
            } else if (cycle >= 50 && cycle < 55) {
              y += 10;
            }
            ctx.lineTo(x, y);
          }
          ctx.stroke();

          animFrame = requestAnimationFrame(render);
        };
        render();
      }
    }
    return () => cancelAnimationFrame(animFrame);
  }, [videoCallActive, peerConnected]);

  // ----------------------------------------------------
  // PATIENT PROCEDURES
  // ----------------------------------------------------
  
  // 1. Consent management
  const handleConsentGrant = async (grant: boolean) => {
    try {
      if (grant) {
        const res = await fetch("/api/consent/grant", {
          method: "POST",
          headers: { 
            "Content-Type": "application/json",
            "Authorization": `Bearer ${currentUser?.id}`
          },
          body: JSON.stringify({
            purpose: "Teleconsultation & Health Record Coordination",
            dataShared: ["demographics", "medical_history", "prescriptions"]
          })
        });
        const data = await res.json();
        if (data.success) {
          setConsentGrantedPolicy(true);
          setAppAlert({ type: "success", msg: "DPDPA dynamic consent recorded on secure ledger!" });
          fetchAllData();
        }
      } else {
        const res = await fetch("/api/consent/withdraw", {
          method: "POST",
          headers: { 
            "Authorization": `Bearer ${currentUser?.id}`
          }
        });
        const data = await res.json();
        if (data.success) {
          setConsentGrantedPolicy(false);
          setAppAlert({ type: "info", msg: "Consent withdrawn under DPDPA Right to Erasure." });
          fetchAllData();
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  // 2. ABDM ABHA Milestone 1 OTP Request
  const handleRequestAbhaOtp = async () => {
    if (aadhaarInput.length !== 12) {
      setAppAlert({ type: "error", msg: "Please specify your real 12-digit UIDAI Aadhaar ID." });
      return;
    }
    try {
      const res = await fetch("/api/abdm/abha/generate-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          aadhaarNumber: aadhaarInput,
          mobileNumber: mobileInput || "+919876543210"
        })
      });
      const data = await res.json();
      if (data.success) {
        setAbhaTxId(data.transactionId);
        setAbhaCreationStep("OTP_SENT");
        setAppAlert({ type: "success", msg: "ABDM Sandbox: Aadhaar dynamic verification flow initiated. Put OTP 123456." });
      } else {
        setAppAlert({ type: "error", msg: data.error });
      }
    } catch (e: any) {
      setAppAlert({ type: "error", msg: e.message });
    }
  };

  // Verification step for OTP
  const handleVerifyAbhaOtp = async () => {
    try {
      const res = await fetch("/api/abdm/abha/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transactionId: abhaTxId,
          otp: abhaOtp
        })
      });
      const data = await res.json();
      if (data.success) {
        setNewAbhaId(data.abhaId);
        setNewAbhaAddress(data.abhaAddress);
        setAbhaCreationStep("COMPLETED");
        
        // Link ABHA directly to active user state
        if (currentUser) {
          currentUser.abhaId = data.abhaId;
          currentUser.abhaAddress = data.abhaAddress;
        }
        setAppAlert({ type: "success", msg: "ABHA creation confirmed dynamically. Recoding care contexts." });
        fetchAllData();
      } else {
        setAppAlert({ type: "error", msg: data.error });
      }
    } catch (e: any) {
      setAppAlert({ type: "error", msg: e.message });
    }
  };

  // 3. Selective concurrency Seat-Locking (Step 1)
  const handleLockSlot = async (appointmentId: string) => {
    try {
      const res = await fetch("/api/appointments/lock", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "Authorization": `Bearer ${currentUser?.id}`
        },
        body: JSON.stringify({ appointmentId })
      });
      const data = await res.json();
      if (res.ok) {
        setAppAlert({ type: "success", msg: "Lock successfully acquired in Redis NX memory pool!" });
        setActiveLock(data.appointment);
        setBookingTimer(900); // 15 mins (900 seconds)
        
        // Setup state for Checkout Invoice Modal
        const matched = appointments.find(a => a.id === appointmentId);
        if (matched) {
          setPaymentAppId(appointmentId);
          setPaymentVersion(matched.version_id);
          setShowPaymentModal(true);
        }
        fetchAllData();
      } else {
        setAppAlert({ type: "error", msg: data.error });
      }
    } catch (e: any) {
      setAppAlert({ type: "error", msg: e.message });
    }
  };

  // 4. Secure Payment and OCC Atomic Commit (Step 2)
  const handleFinalizeBooking = async () => {
    setPaymentProcessing(true);
    // Simulating Secure token callback transaction
    setTimeout(async () => {
      try {
        const fakePaymentId = `pay_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
        const res = await fetch("/api/appointments/book", {
          method: "POST",
          headers: { 
            "Content-Type": "application/json",
            "Authorization": `Bearer ${currentUser?.id}`
          },
          body: JSON.stringify({
            appointmentId: paymentAppId,
            paymentId: fakePaymentId,
            version: paymentVersion
          })
        });
        const data = await res.json();
        setPaymentProcessing(false);
        setShowPaymentModal(false);
        setBookingTimer(null);
        setActiveLock(null);

        if (res.ok) {
          setAppAlert({ type: "success", msg: "Payment confirmed via Razorpay. GST Invoice and receipt generated." });
          fetchAllData();
        } else {
          setAppAlert({ type: "error", msg: data.error || "OCC Version mismatch during payment finalize sequence." });
        }
      } catch (err: any) {
        setPaymentProcessing(false);
        setAppAlert({ type: "error", msg: err.message });
      }
    }, 1800);
  };

  // ----------------------------------------------------
  // DOCTOR ACTIONS
  // ----------------------------------------------------

  // 1. Treating physician clinical sandbox loader
  const handleQueryPatientEmr = async (patientId: string, appId: string) => {
    try {
      setAccessViolationError(null);
      setSelectedFhirBundle(null);
      const res = await fetch(`/api/patients/${patientId}/emr`, {
        headers: { "Authorization": `Bearer ${currentUser?.id}` }
      });
      const data = await res.json();
      if (res.ok) {
        setActiveClinicalLogs(data.logs || []);
        setActiveClinicalRx(data.prescriptions || []);
        setPrescribeeId(patientId);
        setPrescribeeAppId(appId);
        setSymptomsInput("");
        setDiagnosisInput("");
        setCurrentRxMeds([]);
        
        // Setup initial default video consult session WebRTC mock
        setVideoCallActive(true);
        setPeerConnected(true);
        setAppAlert({ type: "success", msg: "Linked to patient EMR and care contexts successfully." });
      } else {
        setAccessViolationError(data.error);
        setPrescribeeId("");
        setPrescribeeAppId("");
        setVideoCallActive(false);
      }
    } catch (e: any) {
      setAppAlert({ type: "error", msg: e.message });
    }
  };

  // 2. Prescription setup & Drug verification
  const handleAddMedToBuilder = (catalogIndex: number) => {
    const medPreset = CLINICAL_CATALOG[catalogIndex];
    
    // Safety check on client-side before sending to server
    if (medPreset.category === 'PROHIBITED') {
      setAppAlert({ 
        type: "error", 
        msg: `Safety Alert: "${medPreset.name}" contains Schedule X / Psychotropic substances banned for outline consultations by NMC.` 
      });
      return;
    }

    const newMed: Medication = {
      id: `med-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: medPreset.name,
      category: medPreset.category,
      dosage: medPreset.dosage,
      frequency: "1-0-1",
      duration: "5 Days",
      instructions: medPreset.defaultInstructions
    };

    setCurrentRxMeds([...currentRxMeds, newMed]);
  };

  const handleRemoveMedFromBuilder = (id: string) => {
    setCurrentRxMeds(currentRxMeds.filter(m => m.id !== id));
  };

  const handleIssuePrescription = async () => {
    if (!ageVerified) {
      setAppAlert({ type: "error", msg: "Compliance Alert: MoHFW Guidelines dictate the doctor must manually check & verify patient's age before submitting prescriptions." });
      return;
    }
    if (currentRxMeds.length === 0) {
      setAppAlert({ type: "error", msg: "Please select at least one compliant medication to prescribe." });
      return;
    }

    try {
      const res = await fetch("/api/prescriptions/issue", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "Authorization": `Bearer ${currentUser?.id}`
        },
        body: JSON.stringify({
          appointmentId: prescribeeAppId,
          symptoms: symptomsInput,
          diagnosis: diagnosisInput,
          medications: currentRxMeds,
          patientAgeVerified: ageVerified,
          // We suggest a video consult is active in our sandbox context
          consultationMode: "VIDEO",
          isFollowUp: false 
        })
      });
      const data = await res.json();
      if (res.ok) {
        setAppAlert({ type: "success", msg: "e-Prescription issued with HSM signature! Care Context and FHIR bundle generated." });
        setVideoCallActive(false);
        setPrescribeeId("");
        setPrescribeeAppId("");
        fetchAllData();
      } else {
        setAppAlert({ type: "error", msg: data.error || "Compliance validation failed." });
      }
    } catch (e: any) {
      setAppAlert({ type: "error", msg: e.message });
    }
  };

  // 3. Compliance review request (server-side review engine)
  const handleClinicalReview = async () => {
    setAnalysisLoading(true);
    setAnalysis("");
    try {
      const res = await fetch("/api/ai/compliance-check", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "Authorization": `Bearer ${currentUser?.id}`
        },
        body: JSON.stringify({
          medications: currentRxMeds,
          notes: `Symptoms: ${symptomsInput} | Diagnosed: ${diagnosisInput}`
        })
      });
      const data = await res.json();
      setAnalysisLoading(false);
      if (res.ok) {
        setAnalysis(data.assessment);
      } else {
        setAnalysis(`Review service reports: ${data.error}`);
      }
    } catch (err: any) {
      setAnalysisLoading(false);
      setAppAlert({ type: "error", msg: "Failed connecting to review service." });
    }
  };

  // 4. Fetch dynamic FHIR Bundle details for interactive review and code checks
  const handleInspectFhir = async (prescriptionId: string) => {
    try {
      const res = await fetch(`/api/abdm/fhir/${prescriptionId}`);
      if (res.ok) {
        const data = await res.json();
        setSelectedFhirBundle(data);
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Render Helpers
  const activePatientBookings = appointments.filter(a => a.patientId === currentUser?.id && a.status === 'booked');
  const availableSlots = appointments.filter(a => a.status === 'pending' || (a.status === 'locked' && new Date(a.lockedUntil || '') < new Date()));

  if (viewingLaunchPage) {
    return (
      <div className="min-h-screen w-full bg-slate-50 flex flex-col justify-between overflow-y-auto">
        {/* Top Navbar */}
        <header className="w-full bg-white border-b border-slate-200 px-8 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-teal-600 flex items-center justify-center text-white font-extrabold text-xl shadow-lg shadow-teal-100">H+</div>
            <div className="flex flex-col">
              <span className="text-lg font-black tracking-tight text-slate-800">MediFlow India</span>
              <span className="text-[10px] text-teal-600 font-extrabold uppercase tracking-widest leading-none">Digital Health Portal</span>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-widest bg-slate-100 px-3 py-1.5 rounded-full border border-slate-200">
              🇮🇳 ABDM v2.4 Sandbox Enabled
            </span>
          </div>
        </header>

        {/* Hero & Authentication Workspace split */}
        <main className="flex-1 max-w-7xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 px-6 lg:px-12 py-10 items-center">
          {/* Left Column: Visual description & compliant components */}
          <div className="lg:col-span-7 flex flex-col space-y-6">
            <span className="inline-flex max-w-max items-center gap-2 rounded-full bg-teal-50 px-3.5 py-1.5 text-xs font-bold text-teal-800 border border-teal-200 shadow-xs">
              <ShieldCheck className="h-4 w-4 shrink-0 text-teal-600" /> DPDPA Act 2023 &amp; ABDM 2.0 Compliant
            </span>
            <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-slate-900 leading-none">
              A Highly Concurrent <br/>
              <span className="text-teal-600 bg-gradient-to-r from-teal-600 to-emerald-600 bg-clip-text text-transparent">Digital Health Portal</span>
            </h1>
            <p className="text-sm text-slate-500 leading-relaxed max-w-2xl">
              MediFlow is India's premier high-fidelity telemedicine and EMR portal. Built on state-of-the-art architectures using 
              <strong> Redis Distributed Mutual Locks (Mutex)</strong> for slot reservation concurrency protection, and fully compliant with the 
              <strong> Digital Personal Data Protection (DPDP) Act, 2023</strong> consent workflow requirements.
            </p>

            {/* Compliant ecosystem features */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4">
              <div className="flex items-start gap-3 p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
                <div className="bg-teal-50 rounded-lg p-2 text-teal-600 shrink-0">
                  <FileText className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-800">Consent Ledger Engine</h4>
                  <p className="text-xs text-slate-500">Explicit, single-session user-withdrawable consent tracking with strict purpose limitation.</p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
                <div className="bg-emerald-50 rounded-lg p-2 text-emerald-600 shrink-0">
                  <Lock className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-800">Concurrency Locker</h4>
                  <p className="text-xs text-slate-500">Atomic Redis SETNX mutex locks prevent double timeslot bookings during payment steps.</p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
                <div className="bg-sky-50 rounded-lg p-2 text-sky-600 shrink-0">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-800">ABHA Locker Gateway</h4>
                  <p className="text-xs text-slate-500">Simulated health ID card generator with dynamic dynamic SMS OTP validation nodes.</p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
                <div className="bg-purple-50 rounded-lg p-2 text-purple-600 shrink-0">
                  <Activity className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-800">Dynamic Registry Search</h4>
                  <p className="text-xs text-slate-500 font-medium">Instantly index doctor tables, patient lists, or historical logs with dynamic queries.</p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Unified Authorization Gated Card */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-xl p-8 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between border-b border-slate-100 pb-5 mb-6">
                <h3 className="text-lg font-black text-slate-800 tracking-tight">
                  {authMode === "LOGIN" ? "Sign In to Portal" : "Join the Portal"}
                </h3>
                <div className="flex gap-2 text-xs">
                  <button
                    onClick={() => setAuthMode("LOGIN")}
                    className={`px-3 py-1.5 rounded-md font-bold transition-all ${
                      authMode === "LOGIN" ? "bg-slate-100 text-slate-800" : "text-slate-400 hover:text-slate-600"
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    onClick={() => setAuthMode("REGISTER")}
                    className={`px-3 py-1.5 rounded-md font-bold transition-all ${
                      authMode === "REGISTER" ? "bg-slate-100 text-slate-800" : "text-slate-400 hover:text-slate-600"
                    }`}
                  >
                    Register
                  </button>
                </div>
              </div>

              {/* Step 1: Active Role Choices */}
              <div className="mb-5">
                <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-2">
                  1. SELECT WORKSPACE MEMBER ROLE
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveRoleChoice("PATIENT");
                    }}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      activeRoleChoice === "PATIENT"
                        ? "border-teal-600 bg-teal-50 text-teal-800 shadow-xs"
                        : "border-slate-200 hover:bg-slate-50 text-slate-600"
                    }`}
                  >
                    <p className="font-bold text-xs">Patient</p>
                    <p className="text-[10px] leading-tight text-slate-500 mt-0.5">Consultations &amp; ABHA</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveRoleChoice("HOSPITAL");
                    }}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      activeRoleChoice === "HOSPITAL"
                        ? "border-teal-600 bg-teal-50 text-teal-800 shadow-xs"
                        : "border-slate-200 hover:bg-slate-50 text-slate-600"
                    }`}
                  >
                    <p className="font-bold text-xs">Licensed Hospital</p>
                    <p className="text-[10px] leading-tight text-slate-500 mt-0.5">Register doctors &amp; slots</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveRoleChoice("DOCTOR");
                    }}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      activeRoleChoice === "DOCTOR"
                        ? "border-teal-600 bg-teal-50 text-teal-800 shadow-xs"
                        : "border-slate-200 hover:bg-slate-50 text-slate-600"
                    }`}
                  >
                    <p className="font-bold text-xs">Certified Doctor</p>
                    <p className="text-[10px] leading-tight text-slate-500 mt-0.5">EMR &amp; Accept/Decline</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveRoleChoice("ADMIN");
                    }}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      activeRoleChoice === "ADMIN"
                        ? "border-teal-600 bg-teal-50 text-teal-800 shadow-xs"
                        : "border-slate-200 hover:bg-slate-50 text-slate-600"
                    }`}
                  >
                    <p className="font-bold text-xs">MoHFW Auditor</p>
                    <p className="text-[10px] leading-tight text-slate-500 mt-0.5">Develop logs &amp; audits</p>
                  </button>
                </div>
              </div>

              {/* Step 2: Render Auth Forms Based on chosen Mode & Role */}
              {activeRoleChoice === null ? (
                <div className="flex-1 flex flex-col items-center justify-center border-2 border-dashed border-slate-100 rounded-xl py-12 px-4 text-center bg-slate-50/50">
                  <Lock className="text-slate-300 h-8 w-8 mb-2" />
                  <p className="text-xs text-slate-400 font-bold uppercase tracking-wide">Please choose a role above to proceed</p>
                </div>
              ) : authMode === "LOGIN" ? (
                <form onSubmit={handleLogin} className="space-y-4">
                  <div>
                    <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">
                      Registered Email Address
                    </label>
                    <input
                      type="email"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="e.g. aarav.sharma@example.in"
                      className="w-full text-xs font-semibold rounded-lg border border-slate-200 p-3 leading-tight text-slate-800 placeholder-slate-400 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500"
                      required
                    />
                  </div>

                  {appAlert && (
                    <div className="p-3 text-xs bg-red-50 text-red-800 border border-red-200 rounded-lg">
                      {appAlert.msg}
                    </div>
                  )}

                  <button
                    type="submit"
                    className="w-full bg-teal-600 hover:bg-teal-700 font-extrabold text-sm text-white rounded-lg p-3 transition-colors flex items-center justify-center gap-2 shadow-md shadow-teal-50 cursor-pointer"
                  >
                    Sign In to Secure Workspace <ArrowRight className="h-4 w-4" />
                  </button>

                  {/* Quick Autofill Selector */}
                  <div className="rounded-xl border border-slate-200 p-4 bg-slate-50 mt-4">
                    <p className="text-[10px] font-black uppercase text-slate-500 mb-2 tracking-wider">Quick Fill Demo Roles:</p>
                    <div className="grid grid-cols-1 gap-2 text-xs">
                      {activeRoleChoice === 'PATIENT' && (
                        <>
                          <button
                            type="button"
                            onClick={() => { setLoginEmail("aarav.sharma@example.in"); }}
                            className="hover:underline p-1.5 text-left bg-white rounded border border-slate-200 font-medium text-slate-700 cursor-pointer"
                          >
                            Aarav Sharma (Patient): aarav.sharma@example.in
                          </button>
                          <button
                            type="button"
                            onClick={() => { setLoginEmail("priya.patel@example.in"); }}
                            className="hover:underline p-1.5 text-left bg-white rounded border border-slate-200 font-medium text-slate-700 cursor-pointer"
                          >
                            Priya Patel (Patient): priya.patel@example.in
                          </button>
                        </>
                      )}
                      {activeRoleChoice === 'HOSPITAL' && (
                        <button
                          type="button"
                          onClick={() => { setLoginEmail("apollo.jubilee@apollo.com"); }}
                          className="hover:underline p-1.5 text-left bg-white rounded border border-slate-200 font-medium text-slate-700 cursor-pointer"
                        >
                          Apollo Jubilee: apollo.jubilee@apollo.com
                        </button>
                      )}
                      {activeRoleChoice === 'DOCTOR' && (
                        <>
                          <button
                            type="button"
                            onClick={() => { setLoginEmail("ramesh.nair@example.in"); }}
                            className="hover:underline p-1.5 text-left bg-white rounded border border-slate-200 font-medium text-slate-700 cursor-pointer"
                          >
                            Dr. Ramesh Nair: ramesh.nair@example.in
                          </button>
                          <button
                            type="button"
                            onClick={() => { setLoginEmail("ananya.ray@example.in"); }}
                            className="hover:underline p-1.5 text-left bg-white rounded border border-slate-200 font-medium text-slate-700 cursor-pointer"
                          >
                            Dr. Ananya Ray: ananya.ray@example.in
                          </button>
                        </>
                      )}
                      {activeRoleChoice === 'ADMIN' && (
                        <button
                          type="button"
                          onClick={() => { setLoginEmail("compliance@ehealthportal.gov.in"); }}
                          className="hover:underline p-1.5 text-left bg-white rounded border border-slate-200 font-medium text-slate-700 cursor-pointer"
                        >
                          Auditor Lead: compliance@ehealthportal.gov.in
                        </button>
                      )}
                    </div>
                  </div>
                </form>
              ) : (
                /* Register Mode forms */
                activeRoleChoice === "PATIENT" ? (
                  <form onSubmit={handleRegisterPatient} className="space-y-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">PATIENT FULL NAME</label>
                      <input
                        type="text"
                        className="w-full text-xs rounded border border-slate-200 p-2 text-slate-800"
                        placeholder="e.g. Aarav Sharma"
                        value={pRegName}
                        onChange={(e) => setPRegName(e.target.value)}
                        required
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-1">AGE</label>
                        <input
                          type="number"
                          className="w-full text-xs rounded border border-slate-200 p-2 text-slate-800"
                          placeholder="e.g. 29"
                          value={pRegAge}
                          onChange={(e) => setPRegAge(e.target.value)}
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-1">GENDER</label>
                        <select
                          className="w-full text-xs rounded border border-slate-200 p-2 text-slate-800 bg-white"
                          value={pRegGender}
                          onChange={(e) => setPRegGender(e.target.value)}
                        >
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">EMAIL ID</label>
                      <input
                        type="email"
                        className="w-full text-xs rounded border border-slate-200 p-2 text-slate-800"
                        placeholder="aarav.sharma@example.in"
                        value={pRegEmail}
                        onChange={(e) => setPRegEmail(e.target.value)}
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">PHONE</label>
                      <input
                        type="text"
                        className="w-full text-xs rounded border border-slate-200 p-2 text-slate-800"
                        placeholder="+919876543210"
                        value={pRegPhone}
                        onChange={(e) => setPRegPhone(e.target.value)}
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">COMMUNICATION ADDRESS</label>
                      <input
                        type="text"
                        className="w-full text-xs rounded border border-slate-200 p-2 text-slate-800"
                        placeholder="e.g. Saket, New Delhi"
                        value={pRegAddress}
                        onChange={(e) => setPRegAddress(e.target.value)}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">ABHA ID (OPTIONAL)</label>
                        <input
                          type="text"
                          className="w-full text-xs rounded border border-slate-200 p-2 text-slate-800"
                          placeholder="e.g. 91-4523-8822-1109"
                          value={pRegAbhaId}
                          onChange={(e) => setPRegAbhaId(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase font-mono">ABHA Address</label>
                        <input
                          type="text"
                          className="w-full text-xs rounded border border-slate-200 p-2 text-slate-800"
                          placeholder="e.g. aarav@abdm"
                          value={pRegAbhaAddress}
                          onChange={(e) => setPRegAbhaAddress(e.target.value)}
                        />
                      </div>
                    </div>

                    <p className="text-[9px] text-slate-400 leading-normal border-t border-slate-100 pt-2">
                      🛡️ By registering, you explicitly agree to MediFlow tracking single-session clinical telemetry rules under DPDP consent provisions.
                    </p>

                    <button
                      type="submit"
                      className="w-full bg-teal-600 hover:bg-teal-700 font-extrabold text-xs text-white rounded p-2.5 transition-colors mt-2 cursor-pointer"
                    >
                      Register Patient Account
                    </button>
                  </form>
                ) : activeRoleChoice === "HOSPITAL" ? (
                  <form onSubmit={handleRegisterHospital} className="space-y-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">CLINICAL CENTER NAME</label>
                      <input
                        type="text"
                        className="w-full text-xs rounded border border-slate-200 p-2 text-slate-800"
                        placeholder="e.g. Apollo Hospitals, Hyderabad"
                        value={hRegName}
                        onChange={(e) => setHRegName(e.target.value)}
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">CLINICAL ESTABLISHMENT LICENSE NO</label>
                      <input
                        type="text"
                        className="w-full text-xs rounded border border-slate-200 p-2 text-slate-800"
                        placeholder="e.g. AP-HOSP-2015-883"
                        value={hRegLicense}
                        onChange={(e) => setHRegLicense(e.target.value)}
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">OFFICIAL EMAIL ID</label>
                      <input
                        type="email"
                        className="w-full text-xs rounded border border-slate-200 p-2 text-slate-800"
                        placeholder="e.g. apollo.jubilee@apollo.com"
                        value={hRegEmail}
                        onChange={(e) => setHRegEmail(e.target.value)}
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">CONTACT PHONE</label>
                      <input
                        type="text"
                        className="w-full text-xs rounded border border-slate-200 p-2 text-slate-800"
                        placeholder="e.g. +914023607777"
                        value={hRegPhone}
                        onChange={(e) => setHRegPhone(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">GEOGRAPHICAL HQ ADDRESS</label>
                      <input
                        type="text"
                        className="w-full text-xs rounded border border-slate-200 p-2 text-slate-800"
                        placeholder="e.g. Jubilee Hills, Hyderabad"
                        value={hRegAddress}
                        onChange={(e) => setHRegAddress(e.target.value)}
                      />
                    </div>

                    <p className="text-[9px] text-slate-400 leading-normal border-t border-slate-100 pt-2">
                      🏥 Licensed establishments gain dynamic permission to onboard NMC-practitioners &amp; generate digital consultation sessions.
                    </p>

                    <button
                      type="submit"
                      className="w-full bg-teal-600 hover:bg-teal-700 font-extrabold text-xs text-white rounded p-2.5 transition-colors mt-2 cursor-pointer"
                    >
                      Register Clinical Center
                    </button>
                  </form>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center border border-slate-200 bg-slate-50 text-center py-6 px-4 rounded-xl">
                    <ShieldAlert className="text-amber-500 h-6 w-6 mb-1" />
                    <p className="text-xs font-bold text-slate-700">Practitioners &amp; Governance Officers</p>
                    <p className="text-[10px] text-slate-500 mt-1">
                      To comply with Indian e-health sandbox standards, medical practitioners are onboarded by certified hospitals, and national portal auditors are pre-provisioned. Use **Sign In** to log in to those accounts.
                    </p>
                  </div>
                )
              )}
            </div>
          </div>
        </main>

        <footer className="w-full shrink-0 border-t border-slate-200 bg-white px-8 py-4 flex flex-col sm:flex-row justify-between items-center text-slate-400 text-[10px] font-semibold gap-3">
          <span>© 2026 MINISTRY OF HEALTH &amp; FAMILY WELFARE | GOVERNMENT OF INDIA</span>
          <span className="font-mono text-[9px]">SECURE SANDBOX STAGING INSTANCE: MediFlow v2.4</span>
        </footer>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-full overflow-hidden bg-slate-50 font-sans text-slate-900">
      {/* SIDEBAR NAVIGATION */}
      <aside className="flex w-72 flex-col border-r border-slate-200 bg-white shadow-sm shrink-0">
        <div className="flex h-16 items-center gap-3 border-b border-slate-200 px-6">
          <div className="h-9 w-9 rounded-lg bg-teal-600 flex items-center justify-center text-white font-bold text-lg shadow-md shadow-teal-100">H+</div>
          <div className="flex flex-col">
            <span className="text-base font-extrabold tracking-tight text-slate-800">MediFlow Portal</span>
            <span className="text-[10px] text-teal-600 font-bold uppercase tracking-wider">v2.4 ABDM Staging</span>
          </div>
        </div>

        {/* IDENTITY SELECTOR / SANDBOX CONTROL PANEL */}
        <div className="p-4 border-b border-slate-100 bg-slate-50">
          <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1">
            Sandbox User Identity Role
          </label>
          <select
            className="w-full rounded-md border border-slate-200 bg-white p-2 text-xs font-semibold text-slate-700 focus:border-teal-500 focus:ring-1 focus:ring-teal-500 cursor-pointer"
            value={currentUser?.id || ""}
            onChange={(e) => handleUserSwap(e.target.value)}
          >
            <option value="" disabled>Select Interactive Persona...</option>
            <optgroup label="Patients (DPDPA Consent Control)">
              <option value="PATIENT-001">Aarav Sharma (Patient, ABHA registered)</option>
              <option value="PATIENT-002">Priya Patel (Patient, No ABHA yet)</option>
            </optgroup>
            <optgroup label="Registered Practitioners (NMC Certified)">
              <option value="DOCTOR-001">Dr. Ramesh Nair (Cardiologist, Telangana)</option>
              <option value="DOCTOR-002">Dr. Ananya Ray (Paediatrician, West Bengal)</option>
            </optgroup>
            <optgroup label="Government Compliance Team">
              <option value="ADMIN-001">Compliance Administration Auditor</option>
            </optgroup>
          </select>
          {currentUser && (
            <div className="mt-2 flex items-center gap-2">
              <span className={`inline-block h-2 w-2 rounded-full ${
                currentUser.role === 'ADMIN' ? 'bg-indigo-500' : currentUser.role === 'DOCTOR' ? 'bg-teal-500' : 'bg-sky-500'
              }`} />
              <span className="text-[10px] font-bold uppercase text-slate-500">
                ACTIVE ROLE: {currentUser.role}
              </span>
            </div>
          )}
        </div>

        {/* NAVIGATION LINKS */}
        <nav className="flex-1 space-y-1 p-4 overflow-y-auto">
          <div className="mb-2 px-2 text-[10px] font-bold uppercase tracking-widest text-slate-400">Main Portal Console</div>
          
          <button
            onClick={() => setActiveTab("DASHBOARD")}
            className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-xs font-semibold transition-all ${
              activeTab === "DASHBOARD"
                ? "bg-teal-50 text-teal-700"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            <Calendar className="h-4 w-4" />
            Appointments & Consultations
          </button>

          <button
            onClick={() => setActiveTab("ABHA_PORTAL")}
            className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-xs font-semibold transition-all ${
              activeTab === "ABHA_PORTAL"
                ? "bg-teal-50 text-teal-700"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
            ABDM ABHA Enrollment
          </button>

          <button
            onClick={() => setActiveTab("CONSENT_LIFECYCLE")}
            className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-xs font-semibold transition-all ${
              activeTab === "CONSENT_LIFECYCLE"
                ? "bg-teal-50 text-teal-700"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            <FileText className="h-4 w-4" />
            DPDPA Consent Control
          </button>

          <button
            onClick={() => setActiveTab("COMPLIANCE_AUDIT")}
            className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-xs font-semibold transition-all ${
              activeTab === "COMPLIANCE_AUDIT"
                ? "bg-teal-50 text-teal-700"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            <Activity className="h-4 w-4" />
            Developer Logs & Audit Queue
          </button>
        </nav>

        {/* SIDEBAR FOOTER */}
        <div className="border-t border-slate-200 p-4 bg-slate-50">
          {currentUser && (
            <div className="flex items-center gap-3 rounded-lg bg-white border border-slate-200 p-3 shadow-xs">
              <div className="h-9 w-9 rounded-full bg-teal-100 text-teal-700 flex items-center justify-center font-bold text-sm shrink-0">
                {currentUser.name[0] || "U"}
              </div>
              <div className="flex-1 overflow-hidden">
                <p className="truncate text-xs font-bold text-slate-800">{currentUser.name}</p>
                {currentProfile ? (
                  <p className="truncate text-[9px] font-mono text-slate-500 uppercase tracking-tighter">
                    {currentProfile.nmcNumber}
                  </p>
                ) : (
                  <p className="truncate text-[10px] text-slate-500 font-medium">
                    {currentUser.phone}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* MAIN WORKSPACE PANEL */}
      <main className="flex flex-1 flex-col overflow-hidden">
        
        {/* HEADER BAR */}
        <header className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-8 shadow-xs">
          <div className="flex items-center gap-6">
            <h2 className="text-lg font-extrabold tracking-tight text-slate-800">
              {activeTab === "DASHBOARD" && `${currentUser?.role === 'DOCTOR' ? "Physician Workspace" : "Patient Service Desk"}`}
              {activeTab === "ABHA_PORTAL" && "ABDM Health Locker & ABHA Verification"}
              {activeTab === "CONSENT_LIFECYCLE" && "DPDPA 2023 Consent Audit & Log Repository"}
              {activeTab === "COMPLIANCE_AUDIT" && "Real-time Telemedicine Audit Logs"}
            </h2>

            {/* PULSE ABDM CONNECTIVITY STATUS */}
            <div className="flex items-center gap-2 rounded-full border border-green-200 bg-green-50 px-3 py-1">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75"></span>
                <span className="relative inline-flex h-2 w-2 rounded-full bg-green-500"></span>
              </span>
              <span className="text-[9px] font-bold text-green-700 uppercase tracking-wider">ABDM Sandbox Connected</span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right text-[10px] leading-tight text-slate-500 hidden md:block">
              <span className="font-bold text-slate-700">DPDP ACT 2023 COMPLIANT</span><br/>
              <span className="font-mono text-slate-400">TLS 1.3 | AES-256-GCM | RSA-2048</span>
            </div>

            <button 
              onClick={fetchAllData}
              className="h-8 w-8 rounded-full border border-slate-200 flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-50 transition-colors"
              title="Manual Telemetry Trigger Refresh"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* FEEDBACK BANNER SYSTEM */}
        {appAlert && (
          <div className={`p-3 text-xs font-semibold flex items-center justify-between transition-all ${
            appAlert.type === 'error' ? 'bg-red-50 text-red-800 border-b border-red-200' :
            appAlert.type === 'success' ? 'bg-teal-50 text-teal-800 border-b border-teal-200' :
            'bg-sky-50 text-sky-800 border-b border-sky-200'
          }`}>
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{appAlert.msg}</span>
            </div>
            <button 
              onClick={() => setAppAlert(null)}
              className="text-[10px] uppercase font-bold hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* DYNAMIC SCROLL CONTAINER */}
        <section className="flex-1 overflow-y-auto p-8">
          
          {/* ========================================================= */}
          {/* VIEW TAB 1: MAIN FUNCTIONAL DASHBOARD (PERSONA SPECIFIC) */}
          {/* ========================================================= */}
          {activeTab === "DASHBOARD" && (
            <div>
              
              {/* IF ROLE IS: PATIENT */}
              {currentUser?.role === 'PATIENT' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                  
                  {/* LEFT: SLOTS GRID */}
                  <div className="lg:col-span-8 flex flex-col gap-6">
                    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-4 mb-4">
                        <div>
                          <h3 className="text-base font-extrabold text-slate-800">MoHFW Telemedicine Scheduling Grid</h3>
                          <p className="text-xs text-slate-500">Choose an available Practitioner's slot. Clicking "Select & Hold" triggers pre-assigned lock duration.</p>
                        </div>
                        <Calendar className="h-5 w-5 text-teal-600" />
                      </div>

                      {/* CONCURRENCY EXPLANATION WARNING CARD */}
                      <div className="mb-6 rounded-lg bg-teal-50/50 p-4 border border-teal-100 text-xs text-teal-800 leading-relaxed">
                        <span className="font-bold uppercase tracking-wider block mb-1 text-teal-700">🔒 Dynamic Seat Lock System</span>
                        Once selected, the doctor's slot is held for your checkout flow in Redis Memory for 15 minutes. During this period, other patients are blocked from reserving the slot. Atomic checkouts execute via Optimistic Concurrency Control (OCC) to guarantee single-write commitments.
                      </div>

                      {availableSlots.length === 0 ? (
                        <div className="text-center py-10 border border-dashed border-slate-200 rounded-lg bg-slate-50/50">
                          <p className="text-slate-500 text-sm font-semibold">No available scheduled slots left for booking.</p>
                          <button 
                            onClick={async () => {
                              // Reset state by calling window fetch triggers
                              await fetch("/api/appointments");
                              fetchAllData();
                            }}
                            className="mt-3 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs px-4 py-2 rounded"
                          >
                            Reset Calendar Slots
                          </button>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {availableSlots.map(slot => {
                            const docDetail = doctors.find(d => d.userId === slot.doctorId);
                            return (
                              <div key={slot.id} className="border border-slate-200 rounded-xl p-4 flex flex-col justify-between hover:border-teal-500 hover:shadow-sm transition-all bg-white">
                                <div>
                                  <div className="flex items-center justify-between mb-2">
                                    <span className="text-xs font-extrabold text-teal-700">{docDetail?.specialization || "Physician"}</span>
                                    <span className="text-xs font-mono font-bold text-slate-800">₹{slot.consultationFee}</span>
                                  </div>
                                  <h4 className="text-sm font-bold text-slate-800 mb-1">{docDetail?.name || "Dr. Medical RMP"}</h4>
                                  <p className="text-[10px] text-slate-500 mb-1 uppercase font-mono">{docDetail?.nmcNumber}</p>
                                  <p className="text-xs text-slate-600 font-semibold flex items-center gap-1.5 mt-2">
                                    <Clock className="h-3.5 w-3.5 text-teal-600" />
                                    {new Date(slot.slotTimestamp).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                                  </p>
                                </div>

                                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                                  <div className="text-[10px] text-slate-400">
                                    OCC Version: {slot.version_id}
                                  </div>
                                  <button
                                    onClick={() => handleLockSlot(slot.id)}
                                    className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-3 py-1.5 rounded-md flex items-center gap-1 shadow-xs transition-colors"
                                  >
                                    <Lock className="h-3 w-3" />
                                    Select & Hold
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* DPDPA CONSENT FORM BLOCK FOR PATIENT */}
                    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
                      <div className="flex items-start gap-4">
                        <div className="p-3 bg-sky-50 rounded-lg text-sky-700 shrink-0">
                          <ShieldCheck className="h-6 w-6" />
                        </div>
                        <div className="flex-1">
                          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400 mb-1">
                            DPDPA 2023 Consent Authorization
                          </h3>
                          <p className="text-xs text-slate-600 leading-relaxed mb-4">
                            To facilitate teleconsultations, Indian digital regulatory guidelines require explicit, unambiguous permission before medical professionals evaluate your EMR and write prescriptions. You have the full right to monitor and withdraw consent logs.
                          </p>

                          <div className="border border-slate-100 rounded-lg p-4 bg-slate-50/50 flex flex-col md:flex-row md:items-center justify-between gap-4">
                            <label className="flex items-start gap-3 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={consentGrantedPolicy}
                                onChange={(e) => handleConsentGrant(e.target.checked)}
                                className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500 mt-0.5 cursor-pointer"
                              />
                              <div>
                                <span className="text-xs font-bold text-slate-800 block">
                                  Explicit Clinical Collaboration Consent
                                </span>
                                <span className="text-[10px] text-slate-500">
                                  Purpose: "Teleconsultation &amp; Prescription Records Coordination" (Valid: 7 Years)
                                </span>
                              </div>
                            </label>
                            <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ${
                              consentGrantedPolicy ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"
                            }`}>
                              {consentGrantedPolicy ? "Active Logged" : "No Active Consent"}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* RIGHT: REGISTERED BOOKINGS AND ABHA DISPLAY */}
                  <div className="lg:col-span-4 flex flex-col gap-6">
                    
                    {/* ACTIVE LEASE CARD CONTAINER */}
                    {bookingTimer !== null && activeLock && (
                      <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-6 shadow-sm animate-pulse">
                        <div className="flex items-center justify-between mb-3">
                          <span className="text-[10px] font-bold uppercase tracking-widest text-teal-800">
                            🔒 Redis Lock Reservation Active
                          </span>
                          <Lock className="h-4 w-4 text-teal-700" />
                        </div>
                        <p className="text-2xl font-black font-mono text-teal-900 mb-2">
                          {Math.floor(bookingTimer / 60)}:{(bookingTimer % 60).toString().padStart(2, '0')}
                        </p>
                        <p className="text-xs text-teal-800 mb-4 font-medium leading-relaxed">
                          Your selected consultation slot has been reserved. Complete the secure sandbox checkout before the lease timeout.
                        </p>
                        <button
                          onClick={() => setShowPaymentModal(true)}
                          className="w-full bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs py-2 rounded-lg flex items-center justify-center gap-1 shadow-sm uppercase tracking-wider"
                        >
                          <CreditCard className="h-3.5 w-3.5" />
                          Checkout & Pay Now
                        </button>
                      </div>
                    )}

                    {/* HEALTH CARD (ABHA) VIEW */}
                    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
                      <h4 className="text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-4">
                        My ABDM Health ID
                      </h4>
                      {currentUser?.abhaId ? (
                        <div className="relative overflow-hidden rounded-xl bg-slate-900 p-5 text-white shadow-md">
                          <div className="absolute top-0 right-0 h-20 w-20 bg-teal-600/20 rounded-full filter blur-xl" />
                          <div className="flex items-center justify-between mb-4">
                            <span className="text-xs font-black tracking-widest text-teal-400">ABHA CARD</span>
                            <span className="text-[9px] bg-teal-500/20 text-teal-300 font-bold px-2 py-0.5 rounded border border-teal-500/30">M1 Sandbox Verified</span>
                          </div>
                          
                          <p className="text-xs font-bold uppercase opacity-80 mb-1">{currentUser.name}</p>
                          <p className="text-lg font-black font-mono tracking-wider text-white mb-3" style={{ fontVariantNumeric: "tabular-nums" }}>
                            {currentUser.abhaId}
                          </p>
                          
                          <div className="flex justify-between items-end border-t border-slate-800 pt-3">
                            <div>
                              <p className="text-[8px] uppercase tracking-wider text-slate-400">ABHA Address</p>
                              <p className="text-[10px] font-semibold text-teal-300 font-mono">{currentUser.abhaAddress}</p>
                            </div>
                            <div className="text-right text-[8px] text-slate-500">
                              MoHFW INDIA
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="text-center py-6 border border-dashed border-slate-200 rounded-lg">
                          <p className="text-xs text-slate-500 mb-3">You don't have an initialized ABDM ABHA address yet.</p>
                          <button
                            onClick={() => setActiveTab("ABHA_PORTAL")}
                            className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold px-4 py-2 rounded-lg flex items-center gap-1.5 mx-auto"
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                            Enroll Dynamic ABHA ID
                          </button>
                        </div>
                      )}
                    </div>
                                      {/* CONFIRMED BOOKED LIST */}
                    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-6">
                      <div>
                        <h4 className="text-xs font-extrabold text-amber-600 uppercase tracking-widest mb-3 flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 animate-pulse" /> Awaiting Doctor Confirmation
                        </h4>
                        {appointments.filter(a => a.patientId === currentUser?.id && a.status === 'requested').length === 0 ? (
                          <p className="text-xs text-slate-400 italic">No pending requests awaiting doctor approval.</p>
                        ) : (
                          <div className="space-y-3">
                            {appointments.filter(a => a.patientId === currentUser?.id && a.status === 'requested').map(app => {
                              const dProfile = doctors.find(dp => dp.userId === app.doctorId);
                              return (
                                <div key={app.id} className="border border-amber-200 rounded-lg p-3 bg-amber-50/20">
                                  <div className="flex items-center justify-between mb-1">
                                    <span className="text-xs font-extrabold text-slate-800">{dProfile?.name}</span>
                                    <span className="text-[9px] bg-amber-100/80 text-amber-800 font-extrabold px-2 py-0.5 rounded border border-amber-200 uppercase tracking-wide">
                                      Paid &amp; Pending
                                    </span>
                                  </div>
                                  <p className="text-[9px] text-slate-500 uppercase font-mono tracking-tighter">
                                    Invoice: {app.invoiceNumber} • Transaction verified
                                  </p>
                                  <p className="text-xs text-slate-700 font-mono font-semibold mt-2">
                                    {new Date(app.slotTimestamp).toLocaleDateString('en-IN')} at {new Date(app.slotTimestamp).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className="border-t border-slate-100 pt-4">
                        <h4 className="text-xs font-extrabold text-teal-600 uppercase tracking-widest mb-3 flex items-center gap-1">
                          <CheckCircle className="h-3.5 w-3.5" /> Approved Teleconsultations
                        </h4>
                        {activePatientBookings.length === 0 ? (
                          <p className="text-xs text-slate-400 italic">No approved consultations yet.</p>
                        ) : (
                          <div className="space-y-3">
                            {activePatientBookings.map(app => {
                              const dProfile = doctors.find(dp => dp.userId === app.doctorId);
                              return (
                                <div key={app.id} className="border border-emerald-100 rounded-lg p-3 bg-emerald-50/20 hover:bg-slate-50 transition-colors">
                                  <div className="flex items-center justify-between mb-1">
                                    <span className="text-xs font-extrabold text-slate-800">{dProfile?.name}</span>
                                    <span className="text-[9px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded border border-emerald-200 uppercase tracking-wider">
                                      Approved
                                    </span>
                                  </div>
                                  <p className="text-[10px] text-slate-500 uppercase font-mono tracking-tighter">
                                    Invoice: {app.invoiceNumber}
                                  </p>
                                  <p className="text-xs text-slate-700 font-mono font-semibold mt-2">
                                    {new Date(app.slotTimestamp).toLocaleDateString('en-IN')} at {new Date(app.slotTimestamp).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                                  </p>
                                  <div className="mt-3 border-t border-slate-100 pt-2 flex items-center justify-between">
                                    <span className="text-[9px] text-slate-400">Total Charged: ₹{app.totalPaid} (with GST)</span>
                                    
                                    <button
                                      onClick={async () => {
                                        // Toggle EMR query directly (Patient viewing their own profile EMR)
                                        const res = await fetch(`/api/patients/${currentUser?.id}/emr`, {
                                          headers: { "Authorization": `Bearer ${currentUser?.id}` }
                                        });
                                        if (res.ok) {
                                          const d = await res.json();
                                          setActiveClinicalRx(d.prescriptions || []);
                                          setAppAlert({ type: "info", msg: "Retrieved prescriptions for your active consults." });
                                        }
                                      }}
                                      className="text-teal-600 hover:text-teal-700 text-[10px] font-extrabold flex items-center gap-0.5 uppercase cursor-pointer"
                                    >
                                      View clinical Rx <ArrowRight className="h-2.5 w-2.5" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* SYSTEM ISSUED RX */}
                    {activeClinicalRx.length > 0 && (
                      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
                        <div className="flex items-center justify-between mb-4">
                          <h4 className="text-xs font-extrabold text-slate-400 uppercase tracking-widest">
                            My Outpatient Rx Summary
                          </h4>
                          <button
                            onClick={() => setActiveClinicalRx([])}
                            className="text-[9px] text-slate-400 hover:underline uppercase"
                          >
                            Hide
                          </button>
                        </div>
                        <div className="space-y-4">
                          {activeClinicalRx.map(rx => (
                            <div key={rx.id} className="border border-slate-100 rounded-lg p-4 bg-slate-50">
                              <div className="flex justify-between items-start mb-2 border-b border-slate-200 pb-2">
                                <div>
                                  <p className="text-xs font-bold text-slate-800">{rx.doctorName}</p>
                                  <p className="text-[9px] text-slate-500 font-mono">{rx.doctorNmcNumber} ({rx.doctorStateCouncil})</p>
                                </div>
                                <span className="text-[10px] font-mono shrink-0 bg-teal-100 text-teal-800 px-2 py-0.5 rounded font-extrabold">
                                  {rx.id}
                                </span>
                              </div>

                              <div className="space-y-2 my-3">
                                {rx.medications.map((m: any, i: number) => (
                                  <div key={i} className="flex justify-between items-center text-xs">
                                    <span className="font-semibold text-slate-700">{m.name}</span>
                                    <span className="font-mono text-slate-500" style={{ fontVariantNumeric: "tabular-nums" }}>
                                      {m.dosage} | {m.frequency} | {m.duration}
                                    </span>
                                  </div>
                                ))}
                              </div>

                              <div className="border-t border-slate-200 pt-2 flex flex-col gap-1.5 text-[9px] text-slate-400 font-mono">
                                <span className="truncate">SIG: {rx.digitalSignatureHash}</span>
                                
                                <div className="flex justify-between items-center mt-1">
                                  <span className="text-teal-600 font-bold">ABHA Context Linked</span>
                                  <button
                                    onClick={() => handleInspectFhir(rx.id)}
                                    className="text-[9px] font-extrabold hover:underline text-indigo-600 flex items-center gap-0.5 uppercase font-sans"
                                  >
                                    <FileCode className="h-3 w-3" /> Get FHIR R4 JSON
                                  </button>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* IF ROLE IS: DOCTOR */}
              {currentUser?.role === 'DOCTOR' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                  
                  {/* LEFT COLUMN: ACTIVE CONSULTATION ROOM / WebRTC */}
                  <div className="lg:col-span-4 flex flex-col gap-6">
                    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
                      <h3 className="text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-4">
                        Consultation Agenda Queue
                      </h3>
                      
                      <div className="space-y-3">
                        {appointments
                          .filter(a => a.doctorId === currentUser.id && a.status === 'booked')
                          .map(app => {
                            const pUser = CLIENT_USERS.find(u => u.id === app.patientId);
                            const isBeingTreatedNow = prescribeeAppId === app.id;
                            
                            return (
                              <div 
                                key={app.id} 
                                className={`border rounded-xl p-4 transition-all ${
                                  isBeingTreatedNow 
                                    ? "bg-slate-900 border-slate-800 text-white shadow-md shadow-slate-200" 
                                    : "bg-white border-slate-200 hover:border-teal-500"
                                }`}
                              >
                                <div className="flex items-center justify-between mb-2">
                                  <span className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
                                    isBeingTreatedNow ? "bg-teal-500/20 text-teal-300" : "bg-sky-100 text-sky-800"
                                  }`}>
                                    {app.consultationMode} CONSULT
                                  </span>
                                  <span className="text-xs font-mono tabular-nums opacity-60">
                                    {new Date(app.slotTimestamp).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                                  </span>
                                </div>

                                <h4 className="text-sm font-bold mb-1">{pUser ? pUser.name : "Unregistered Patient"}</h4>
                                <div className="flex gap-2 text-[10px] mb-3 opacity-80 font-mono">
                                  <span>{pUser?.age}Y / {pUser?.gender}</span>
                                  <span>• ({pUser?.abhaId ? "ABHA ONBOARDED" : "NO ABHA"})</span>
                                </div>

                                <button
                                  onClick={() => handleQueryPatientEmr(app.patientId, app.id)}
                                  className={`w-full text-center py-2 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-all ${
                                    isBeingTreatedNow
                                      ? "bg-teal-600 hover:bg-teal-700 text-white"
                                      : "bg-slate-100 hover:bg-teal-600 hover:text-white text-slate-700"
                                  }`}
                                >
                                  {isBeingTreatedNow ? <Video className="h-3.5 w-3.5" /> : null}
                                  {isBeingTreatedNow ? "Evaluating Live..." : "Launch Tele-Consultation"}
                                </button>
                              </div>
                            );
                          })}

                        {appointments.filter(a => a.doctorId === currentUser.id && a.status === 'booked').length === 0 && (
                          <p className="text-xs text-slate-500 italic py-4">No patients are presently queued for you.</p>
                        )}
                      </div>
                    </div>

                    {/* LIVE VIDEO / MEDIA CHAT STREAM */}
                    {videoCallActive && (
                      <div className="rounded-xl border border-slate-200 bg-slate-900 p-6 text-white shadow-lg overflow-hidden relative">
                        <div className="flex items-center justify-between mb-4 border-b border-slate-800 pb-3">
                          <span className="text-xs font-extrabold tracking-wider text-teal-400">WebRTC Client Stream</span>
                          <span className="text-[10px] uppercase bg-teal-500/10 text-teal-400 font-bold px-2 py-0.5 rounded border border-teal-500/20 flex items-center gap-1">
                            <span className="h-1.5 w-1.5 bg-green-400 rounded-full animate-ping" />
                            Live Telehealth
                          </span>
                        </div>
                        
                        <div className="aspect-video bg-slate-950 rounded-lg border border-slate-800 flex items-center justify-center relative overflow-hidden mb-4">
                          <canvas 
                            ref={canvasRef} 
                            width={320} 
                            height={180} 
                            className="w-full h-full rounded-lg"
                          />
                        </div>

                        <div className="flex items-center gap-3">
                          <button 
                            onClick={() => {
                              setVideoCallActive(false);
                              setPrescribeeId("");
                              setPrescribeeAppId("");
                            }}
                            className="flex-1 bg-red-600 hover:bg-red-700 text-white text-xs font-bold py-2 rounded-lg transition-colors"
                          >
                            Disconnect Room
                          </button>
                        </div>
                      </div>
                    )}

                    {/* DYNAMIC DOCTOR SCHEDULE SLOTS */}
                    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs mt-6">
                      <div className="flex items-center gap-2 mb-4 border-b border-slate-100 pb-3">
                        <Clock className="h-4 w-4 text-teal-600 animate-pulse" />
                        <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                          Allocate My Availability Slots
                        </h3>
                      </div>
                      
                      <form onSubmit={handleAddCustomDoctorSlot} className="flex gap-2">
                        <input
                          type="datetime-local"
                          value={newSlotTime}
                          onChange={(e) => setNewSlotTime(e.target.value)}
                          className="flex-1 text-xs rounded-lg border border-slate-200 p-2.5 text-slate-800 bg-slate-50 focus:outline-none focus:border-teal-500"
                          required
                        />
                        <button
                          type="submit"
                          className="bg-teal-600 hover:bg-teal-700 text-white font-extrabold text-xs px-4 py-2.5 rounded-lg transition-colors cursor-pointer shrink-0"
                        >
                          Book Slot
                        </button>
                      </form>

                      <div className="mt-4">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">My Registered Timeslots:</p>
                        <div className="flex flex-wrap gap-1.5 font-sans">
                          {appointments
                            .filter(a => a.doctorId === currentUser?.id && a.status === 'pending')
                            .map((s) => (
                              <span key={s.id} className="bg-slate-100 border border-slate-200 text-slate-700 font-mono text-[9px] px-2 py-0.5 rounded">
                                {new Date(s.slotTimestamp).toLocaleDateString('en-IN')} {new Date(s.slotTimestamp).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            ))}
                          {appointments.filter(a => a.doctorId === currentUser?.id && a.status === 'pending').length === 0 && (
                            <p className="text-[10px] text-slate-400 italic">No available timeslots registered.</p>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* INCOMING BOOKING REQUESTS Queue (Accept/Decline) */}
                    <div className="rounded-xl border border-amber-200 bg-amber-50/10 p-6 shadow-xs mt-6">
                      <div className="flex items-center justify-between mb-4 border-b border-amber-100 pb-3">
                        <h3 className="text-xs font-extrabold text-amber-800 uppercase tracking-wider flex items-center gap-1.5">
                          <ShieldAlert className="h-4 w-4 text-amber-600 animate-bounce" />
                          Pending Booking Approvals
                        </h3>
                        <span className="text-[10px] bg-amber-100 text-amber-800 px-2 py-0.5 rounded font-black font-mono">
                          {appointments.filter(a => a.doctorId === currentUser?.id && a.status === 'requested').length}
                        </span>
                      </div>

                      <div className="space-y-3 font-sans">
                        {appointments
                          .filter(a => a.doctorId === currentUser?.id && a.status === 'requested')
                          .map(app => {
                            const pUser = CLIENT_USERS.find(u => u.id === app.patientId);
                            return (
                              <div key={app.id} className="border border-amber-200 rounded-xl p-4 bg-white shadow-xs text-left">
                                <div className="flex items-center justify-between mb-2">
                                  <span className="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                                    AWAITING ACC-IN
                                  </span>
                                  <span className="text-xs font-mono font-bold text-slate-800">
                                    ₹{app.totalPaid}
                                  </span>
                                </div>

                                <h4 className="text-xs font-black text-slate-800 mb-0.5">{pUser ? pUser.name : "Unregistered Patient"}</h4>
                                <div className="flex gap-2 text-[10px] text-slate-500 mb-3 font-mono">
                                  <span>{pUser?.age}Y / {pUser?.gender}</span>
                                  <span>• ({pUser?.abhaId ? "ABHA VERIFIED" : "NO ABHA"})</span>
                                </div>
                                <div className="text-[10px] text-slate-600 bg-slate-50 border border-slate-100 p-2 rounded mb-3">
                                  Scheduled: <span className="font-semibold text-slate-800">{new Date(app.slotTimestamp).toLocaleDateString('en-IN')} - {new Date(app.slotTimestamp).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>
                                </div>

                                <div className="flex gap-2 pt-2 border-t border-slate-100">
                                  <button
                                    onClick={() => handleAppointmentRespond(app.id, 'accept')}
                                    className="flex-1 bg-teal-600 hover:bg-teal-700 text-white font-extrabold py-1.5 rounded text-xs transition-colors cursor-pointer"
                                  >
                                    Accept Request
                                  </button>
                                  <button
                                    onClick={() => handleAppointmentRespond(app.id, 'decline')}
                                    className="flex-1 bg-red-50 hover:bg-red-100 text-red-700 font-bold py-1.5 rounded text-xs transition-colors border border-red-200 cursor-pointer"
                                  >
                                    Decline
                                  </button>
                                </div>
                              </div>
                            );
                          })}

                        {appointments.filter(a => a.doctorId === currentUser?.id && a.status === 'requested').length === 0 && (
                          <p className="text-[10px] text-slate-400 italic text-center py-4">No booking requests awaiting Response.</p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* RIGHT COLUMN: RECIPIENT PROFILE & PRESCRIPTION ENFORCER */}
                  <div className="lg:col-span-8 flex flex-col gap-6">
                    
                    {/* RESTRICTED EMR LINK CARD OR ERROR WARNING */}
                    {accessViolationError && (
                      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-900 shadow-sm">
                        <div className="flex items-start gap-4">
                          <ShieldAlert className="h-10 w-10 text-red-600 shrink-0" />
                          <div>
                            <h3 className="font-extrabold text-sm uppercase tracking-wider text-red-800 mb-1">
                              DPDP ACT 2023 Compliance Access Error
                            </h3>
                            <p className="text-xs text-red-700 leading-relaxed font-semibold mb-4">
                              {accessViolationError}
                            </p>
                            <p className="text-[11px] text-red-600 leading-relaxed">
                              Treating clinicians are legally prohibited from viewing electronic health records (EHR) of patients unless an active, consented consultation slot link exists or is actively in progress.
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    {!prescribeeId && !accessViolationError && (
                      <div className="text-center py-20 border border-dashed border-slate-200 rounded-xl bg-white">
                        <UserIcon className="h-12 w-12 text-slate-300 mx-auto mb-3" />
                        <h4 className="text-slate-700 font-bold text-sm">Please launch a medical consultation queue from the sidebar</h4>
                        <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">This validates direct treating-rmp status and complies with dynamic DPDPA residency guidelines.</p>
                      </div>
                    )}

                    {prescribeeId && (
                      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col gap-6">
                        
                        {/* PATIENT HEADER INFO CARD */}
                        {(() => {
                          const matchedPatient = CLIENT_USERS.find(u => u.id === prescribeeId);
                          return (
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
                              <div>
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Active Medical Recipient</span>
                                <h4 className="text-lg font-black text-slate-900">{matchedPatient?.name}</h4>
                                <div className="flex items-center gap-3 text-xs text-slate-500 font-mono mt-0.5">
                                  <span>{matchedPatient?.age} Years</span>
                                  <span>{matchedPatient?.gender}</span>
                                  <span>ID: {matchedPatient?.id}</span>
                                </div>
                              </div>

                              <div className="flex flex-col items-end gap-1 shrink-0">
                                <span className="bg-rose-100 text-rose-800 font-bold border border-rose-200 text-[10px] px-2 py-0.5 rounded uppercase tracking-wider animate-pulse">
                                  ⚠️ Critical Warning: SULFA ALLERGY Banned medications
                                </span>
                                <span className="text-[10px] text-green-700 font-bold flex items-center gap-1 mt-1">
                                  <Check className="h-3 w-3" /> DPDPA ACTIVE CONSENT
                                </span>
                              </div>
                            </div>
                          );
                        })()}

                        {/* HISTORICAL NOTES OR EMR PREVIEWS */}
                        <div>
                          <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Patient Historical Outpatient Context</h4>
                          {activeClinicalLogs.length === 0 ? (
                            <p className="text-xs text-slate-500 italic bg-slate-50 p-3 rounded-lg">No prior EMR consultation entries found.</p>
                          ) : (
                            <div className="space-y-2 max-h-32 overflow-y-auto border border-slate-100 p-2 rounded-lg">
                              {activeClinicalLogs.map((log, index) => (
                                <div key={index} className="text-xs bg-slate-50 p-2.5 rounded-md">
                                  <div className="flex justify-between items-center mb-1 font-semibold text-slate-700">
                                    <span>Symptoms: {log.symptoms}</span>
                                    <span className="text-[9px] text-slate-400">{new Date(log.timestamp).toLocaleDateString()}</span>
                                  </div>
                                  <p className="text-slate-600">{log.clinicalNotes}</p>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* NEW PRESCRIPTION ISSUANCE BOX */}
                        <div className="border border-slate-200 rounded-xl p-5 bg-slate-50/50">
                          <h4 className="text-sm font-extrabold text-slate-800 mb-4 border-b border-slate-200 pb-2">
                            e-Prescription Core Builder
                          </h4>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                            <div>
                              <label className="block text-xs font-bold text-slate-600 mb-1">Chief Presenting Complaint / Symptoms</label>
                              <input
                                type="text"
                                value={symptomsInput}
                                onChange={(e) => setSymptomsInput(e.target.value)}
                                placeholder="e.g., Acute high fever accompanied by joint aches"
                                className="w-full text-xs border border-slate-200 rounded p-2 bg-white"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-bold text-slate-600 mb-1">Clinical Diagnosis</label>
                              <input
                                type="text"
                                value={diagnosisInput}
                                onChange={(e) => setDiagnosisInput(e.target.value)}
                                placeholder="e.g., Unspecified seasonal viral fever"
                                className="w-full text-xs border border-slate-200 rounded p-2 bg-white"
                              />
                            </div>
                          </div>

                          {/* AGE CERTIFICATION REQUIRED CHECKBOX (MoHFW Telemedicine compliance) */}
                          <div className="mb-4 bg-amber-50 p-3.5 rounded-lg border border-amber-200 text-xs text-amber-900">
                            <label className="flex items-start gap-2.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={ageVerified}
                                onChange={(e) => setAgeVerified(e.target.checked)}
                                className="h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500 mt-0.5"
                              />
                              <div>
                                <span className="font-extrabold text-slate-800 block">Required Age Verification Declaration</span>
                                I certify that, in compliance with MoHFW guidelines, I have cross-checked the patient's verified identification card and recorded correct chronological age context prior to issuing this prescription.
                              </div>
                            </label>
                          </div>

                          {/* DRUGS SELECTOR CATALOG */}
                          <div className="mb-6">
                            <span className="block text-xs font-bold text-slate-600 mb-2">Pharmacopeia Medication Lookup</span>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
                              {CLINICAL_CATALOG.map((catItem, idx) => {
                                const isBlocked = catItem.category === "PROHIBITED";
                                return (
                                  <button
                                    key={idx}
                                    onClick={() => handleAddMedToBuilder(idx)}
                                    className={`p-2 rounded-lg border text-left flex flex-col justify-between h-20 transition-all ${
                                      isBlocked 
                                        ? "bg-slate-100 hover:bg-slate-200 border-slate-200 cursor-not-allowed opacity-50"
                                        : "bg-white hover:border-teal-500 border-slate-200 hover:shadow-xs"
                                    }`}
                                    title={isBlocked ? "Schedule X drug - banned in telemedicine" : "Add to prescription"}
                                  >
                                    <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase ${
                                      catItem.category === 'LIST_O_OTC' ? 'bg-teal-100 text-teal-800' :
                                      catItem.category === 'LIST_A' ? 'bg-sky-100 text-sky-800' :
                                      catItem.category === 'LIST_B' ? 'bg-yellow-100 text-yellow-800' :
                                      'bg-rose-100 text-rose-800'
                                    }`}>
                                      {catItem.category.replace(/_/g, " ")}
                                    </span>
                                    <span className="text-xs font-bold text-slate-800 truncate block mt-1 w-full">{catItem.name}</span>
                                  </button>
                                );
                              })}
                            </div>

                            {/* CURRENT DRUG MATRIX TABLE (TABULAR DOSAGES FOR PREVENTING CLERICAL ERROR) */}
                            <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
                              <div className="bg-slate-100 p-2 border-b border-slate-200 flex justify-between items-center">
                                <span className="text-xs font-bold text-slate-700">Prescribed Drug Formulation Sheet</span>
                                <span className="text-[10px] font-mono text-slate-400">sans-serif tabular-nums enforced</span>
                              </div>

                              <table className="w-full text-xs text-left">
                                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                                  <tr>
                                    <th className="p-3">Drug Formula Name</th>
                                    <th className="p-3">Category</th>
                                    <th className="p-3">Dosage</th>
                                    <th className="p-3">Frequency</th>
                                    <th className="p-3">Duration</th>
                                    <th className="p-3 text-right">Delete</th>
                                  </tr>
                                </thead>
                                <tbody style={{ fontVariantNumeric: "tabular-nums" }} className="divide-y divide-slate-100">
                                  {currentRxMeds.map((med) => (
                                    <tr key={med.id} className="hover:bg-slate-50">
                                      <td className="p-3 font-semibold text-slate-800">{med.name}</td>
                                      <td className="p-3 font-mono text-[10px]">{med.category}</td>
                                      <td className="p-3 font-bold text-slate-700">{med.dosage}</td>
                                      <td className="p-3 font-semibold text-slate-600">{med.frequency}</td>
                                      <td className="p-3 font-mono text-slate-500">{med.duration}</td>
                                      <td className="p-3 text-right">
                                        <button 
                                          onClick={() => handleRemoveMedFromBuilder(med.id)}
                                          className="text-red-500 hover:text-red-700"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      </td>
                                    </tr>
                                  ))}

                                  {currentRxMeds.length === 0 && (
                                    <tr>
                                      <td colSpan={6} className="text-center py-6 text-slate-400 italic">No drugs selected yet. Use lookup matrix.</td>
                                    </tr>
                                  )}
                                </tbody>
                              </table>
                            </div>
                          </div>

                          {/* ACTION FOOTER BAR */}
                          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-t border-slate-200 pt-4 mt-4">
                            <button
                              onClick={handleClinicalReview}
                              disabled={analysisLoading}
                              className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-4 py-2 rounded-lg flex items-center justify-center gap-1.5 shadow-sm uppercase shrink-0 transition-colors"
                            >
                              <Activity className="h-4 w-4" />
                              {analysisLoading ? "Reviewing..." : "Compliance review"}
                            </button>

                            <div className="flex gap-2">
                              <button
                                onClick={handleIssuePrescription}
                                className="bg-teal-600 hover:bg-teal-700 hover:shadow-md text-white font-bold text-xs px-6 py-2 rounded-lg shadow-sm uppercase tracking-wider"
                              >
                                Sign & Issue e-Prescription
                              </button>
                            </div>
                          </div>

                          {/* AI EXCEL INTERPRETATION CONTAINER */}
                          {analysis && (
                            <div className="mt-4 rounded-xl border border-indigo-100 bg-indigo-50/50 p-4 text-xs text-indigo-900 leading-relaxed">
                              <span className="font-extrabold text-indigo-800 uppercase tracking-widest block mb-2 flex items-center gap-1">
                                <ShieldCheck className="h-4 w-4" /> Indian Telemedicine Regulatory Audit (Automated Review)
                              </span>
                              <div className="whitespace-pre-wrap">{analysis}</div>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* IF ROLE IS: ADMIN */}
              {currentUser?.role === 'ADMIN' && (
                <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-4 mb-6">
                    <div>
                      <h3 className="text-base font-extrabold text-slate-800">MoHFW Portal Administration console</h3>
                      <p className="text-xs text-slate-500">System states, audit tracking logs, and compliance logs.</p>
                    </div>
                    <ShieldCheck className="h-6 w-6 text-indigo-600" />
                  </div>

                  <div className="text-sm font-semibold mb-3">Auditor Action Recommendations:</div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <button 
                      onClick={() => setActiveTab("CONSENT_LIFECYCLE")}
                      className="p-4 border border-indigo-200 hover:border-indigo-500 bg-indigo-50/20 text-left rounded-xl transition-all"
                    >
                      <h4 className="font-bold text-slate-800 block text-xs uppercase tracking-wider mb-2">DPDPA Audit Ledger</h4>
                      <p className="text-[11px] text-slate-500 leading-relaxed">Ensure all active consent signatures adhere to the 7-year records retention mandate.</p>
                    </button>
                    <button 
                      onClick={() => setActiveTab("COMPLIANCE_AUDIT")}
                      className="p-4 border border-teal-200 hover:border-teal-500 bg-teal-50/20 text-left rounded-xl transition-all"
                    >
                      <h4 className="font-bold text-slate-800 block text-xs uppercase tracking-wider mb-2">Telehealth telemetry logs</h4>
                      <p className="text-[11px] text-slate-500 leading-relaxed">Review Redis NX seat lock times and verified doctor onboarding status indicators.</p>
                    </button>
                    <div className="p-4 border border-slate-200 bg-slate-50 text-left rounded-xl">
                      <h4 className="font-bold text-slate-400 block text-xs uppercase tracking-wider mb-2">Sandbox status</h4>
                      <p className="text-[11px] text-slate-500 leading-relaxed">All mock state elements run completely locally inside the sandboxed container loop.</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ========================================================= */}
          {/* VIEW TAB 2: ABDM ABHA PORTAL (MILESTONE 1 VERIFICATION)  */}
          {/* ========================================================= */}
          {activeTab === "ABHA_PORTAL" && (
            <div className="max-w-2xl mx-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex items-center gap-3 border-b border-slate-100 pb-4 mb-6">
                <div className="p-2.5 bg-teal-50 rounded-lg text-teal-700">
                  <ShieldCheck className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-800">ABDM Staging Sandbox Coordinator</h3>
                  <p className="text-xs text-slate-400">Initialize official 14-digit ABHA IDs via UIDAI Aadhaar Gateway Simulator.</p>
                </div>
              </div>

              {/* RETENTION POLICY INFOCARD */}
              <div className="mb-6 rounded-lg bg-teal-50/50 p-4 border border-teal-100 text-xs text-teal-800 leading-relaxed">
                <span className="font-bold uppercase tracking-wider block mb-1 text-teal-700">Milestone 1 (M1) Regulatory Workflow</span>
                Sensitive data elements (Aadhaar number patterns) are dynamically encrypted via high-fidelity RSA asymmetric mechanisms during transfer blockages. Standard testing variables are accommodated inside the Sandbox.
              </div>

              {abhaCreationStep === "IDLE" && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      12-Digit UIDAI Aadhaar Number
                    </label>
                    <input
                      type="text"
                      maxLength={12}
                      value={aadhaarInput}
                      onChange={(e) => setAadhaarInput(e.target.value.replace(/\D/g, ''))}
                      className="w-full border border-slate-200 rounded p-2 text-xs font-mono tracking-wider focus:outline-teal-500"
                      placeholder="e.g. 543291880022"
                    />
                  </div>
                  
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Linked Mobile Contact Number (SMS/Email Verify)
                    </label>
                    <input
                      type="tel"
                      value={mobileInput}
                      onChange={(e) => setMobileInput(e.target.value)}
                      className="w-full border border-slate-200 rounded p-2 text-xs focus:outline-teal-500"
                      placeholder="e.g. +91 98480 22338"
                    />
                  </div>

                  <button
                    onClick={handleRequestAbhaOtp}
                    className="w-full mt-4 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs py-2 rounded-lg shadow-sm uppercase tracking-wider"
                  >
                    Send OTP to secure UIDAI Registry
                  </button>
                </div>
              )}

              {abhaCreationStep === "OTP_SENT" && (
                <div className="space-y-4">
                  <div className="bg-amber-50 p-3 rounded text-xs text-amber-800">
                    Enter Verification Code sent to mobile. Testing Token OTP is <span className="font-bold">123456</span> or <span className="font-bold">000000</span>.
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      6-Digit ABDM OTP Token
                    </label>
                    <input
                      type="text"
                      maxLength={6}
                      value={abhaOtp}
                      onChange={(e) => setAbhaOtp(e.target.value.replace(/\D/g, ''))}
                      className="w-full border border-slate-200 rounded p-2 text-xs font-mono tracking-widest text-center text-lg focus:outline-teal-500"
                      placeholder="000 000"
                    />
                  </div>

                  <button
                    onClick={handleVerifyAbhaOtp}
                    className="w-full bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs py-2 rounded-lg shadow-sm uppercase tracking-wider"
                  >
                    Confirm OTP & Generate ABHA ID
                  </button>
                </div>
              )}

              {abhaCreationStep === "COMPLETED" && (
                <div className="text-center py-6">
                  <div className="h-12 w-12 rounded-full bg-green-100 text-green-700 flex items-center justify-center mx-auto mb-4">
                    <CheckCircle className="h-6 w-6" />
                  </div>
                  <h4 className="text-slate-800 font-bold text-sm mb-1">ABHA Health Address Created Successfully</h4>
                  <p className="text-xs text-slate-500 mb-4">Your diagnostic profiles can now be synchronized seamlessly across all active health lockers inside the sandbox hierarchy.</p>
                  
                  <div className="rounded-lg bg-teal-50 p-4 text-xs font-bold font-mono text-teal-800 inline-block">
                    Health ID: {newAbhaId} <br/>
                    Health Address: {newAbhaAddress}
                  </div>

                  <button
                    onClick={() => {
                      setAadhaarInput("");
                      setAbhaOtp("");
                      setAbhaCreationStep("IDLE");
                    }}
                    className="mt-6 block text-xs underline text-slate-500 hover:text-slate-700 mx-auto"
                  >
                    Link another profile
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ========================================================= */}
          {/* VIEW TAB 3: DPDPA 2023 CONSENT AUDIT LOGS                */}
          {/* ========================================================= */}
          {activeTab === "CONSENT_LIFECYCLE" && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4 mb-6">
                <div>
                  <h3 className="text-base font-extrabold text-slate-800">DPDP Act, 2023 Consent Audit Vault</h3>
                  <p className="text-xs text-slate-500">Explicit ledger log trails tracking client consent authorizations, validation bounds, and Right to Erasure withdraw requests.</p>
                </div>
                <ShieldCheck className="h-6 w-6 text-teal-600" />
              </div>

              {/* COMPLIANCE RETENTION WARNING */}
              <div className="mb-6 rounded-lg bg-slate-50 p-4 border border-slate-200 text-xs text-slate-700 leading-relaxed flex items-start gap-2.5">
                <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0" />
                <div>
                  <span className="font-extrabold text-slate-800 block mb-1">NMC 7-Year Retainment Framework</span>
                  Electronic records and physician prescribing transactions associated with signed client consent logs must be stored securely for a minimum duration of 7 years, after which automated minimization erasure filters are triggered.
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="p-3">Consent Ledger Reference</th>
                      <th className="p-3">Patient Account</th>
                      <th className="p-3">Purpose Context</th>
                      <th className="p-3">Granted Status</th>
                      <th className="p-3">Expiration Date</th>
                      <th className="p-3">Origin IP Address</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {consentLogs.map((cLog) => (
                      <tr key={cLog.id} className="hover:bg-slate-50">
                        <td className="p-3 font-mono font-bold text-slate-700">{cLog.id}</td>
                        <td className="p-3 font-semibold text-slate-800">{cLog.patientId}</td>
                        <td className="p-3 text-slate-600">{cLog.purpose}</td>
                        <td className="p-3">
                          <span className={`inline-block px-2 py-0.5 rounded text-[9px] font-bold ${
                            cLog.consentGranted ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                          }`}>
                            {cLog.consentGranted ? "GRANTED" : "WITHDRAWN"}
                          </span>
                        </td>
                        <td className="p-3 font-mono text-slate-500">{new Date(cLog.validUntil).toLocaleDateString()}</td>
                        <td className="p-3 font-mono text-slate-400">{cLog.ipAddress}</td>
                      </tr>
                    ))}

                    {consentLogs.length === 0 && (
                      <tr>
                        <td colSpan={6} className="text-center py-8 text-slate-400 italic">No consent transactions recorded in sandbox session databases yet.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* VIEW TAB 4: DEVELOPER LOGS & CONCURRENCY REDIS TELEMETRY */}
          {/* ========================================================= */}
          {activeTab === "COMPLIANCE_AUDIT" && (
            <div className="space-y-8">
              
              {/* UPPER HALF: REAL TIME REDIS LOCKS */}
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4 mb-4">
                  <div>
                    <h3 className="text-base font-extrabold text-slate-800">Redis Lock Telemetry Monitor</h3>
                    <p className="text-xs text-slate-500">Live indicators of memory reservations blocking double-bookings. SET doctor_id NX PX logic.</p>
                  </div>
                  <Server className="h-5 w-5 text-indigo-600" />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {redisLocks.map((lock, index) => (
                    <div key={index} className="border border-indigo-100 bg-indigo-50/30 rounded-xl p-4 flex items-center justify-between">
                      <div>
                        <span className="text-[10px] uppercase font-mono font-bold text-indigo-700">REDIS KEY HOLDER</span>
                        <p className="text-xs font-bold text-slate-800 mt-1 font-mono">{lock.key}</p>
                        <p className="text-[10px] text-slate-500 mt-1">Tenant ID Locked: <span className="font-bold underline">{lock.patientId}</span></p>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="inline-block bg-teal-500 text-white font-bold font-mono text-[9px] px-2 py-0.5 rounded">
                          LOCKED IN MEMORY
                        </span>
                        <p className="text-[10px] text-slate-400 mt-1 font-mono font-medium">900,000 ms PX Hold</p>
                      </div>
                    </div>
                  ))}

                  {redisLocks.length === 0 && (
                    <div className="col-span-2 text-center py-8 text-slate-400 italic border border-dashed border-slate-200 rounded-lg">
                      No lock allocations mapped on current keyspace. Wait slots are completely fluid.
                    </div>
                  )}
                </div>
              </div>

              {/* LOWER HALF: BULLMQ TELEMETRY & WORKERS */}
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4 mb-4">
                  <div>
                    <h3 className="text-base font-extrabold text-slate-800">BullMQ Distributed Queue Simulator</h3>
                    <p className="text-xs text-slate-500">Asynchronous processing loops dispatching patient transaction SMS triggers and receipt invoices.</p>
                  </div>
                  <Database className="h-5 w-5 text-teal-600" />
                </div>

                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="p-3">Job Identifier ID</th>
                        <th className="p-3">Queue Task Name</th>
                        <th className="p-3">Recipient Metadata</th>
                        <th className="p-3">Exec Status</th>
                        <th className="p-3">Attempts Count</th>
                        <th className="p-3">Timestamp Created</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono">
                      {backgroundJobs.map((job) => (
                        <tr key={job.id} className="hover:bg-slate-50">
                          <td className="p-3 font-bold text-slate-700">{job.id}</td>
                          <td className="p-3 font-semibold text-slate-800 text-xs font-sans">{job.name}</td>
                          <td className="p-3 text-[10px]">{JSON.stringify(job.data)}</td>
                          <td className="p-3">
                            <span className={`inline-block px-2 py-0.5 rounded text-[9px] font-bold ${
                              job.status === 'completed' ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'
                            }`}>
                              {job.status.toUpperCase()}
                            </span>
                          </td>
                          <td className="p-3 font-bold text-center text-slate-700">{job.attempts}</td>
                          <td className="p-3 text-[10px] text-slate-500">{new Date(job.createdAt).toLocaleTimeString()}</td>
                        </tr>
                      ))}

                      {backgroundJobs.length === 0 && (
                        <tr>
                          <td colSpan={6} className="text-center py-6 text-slate-400 italic">No asynchronous queues allocated in memory stack.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* DYNAMIC INTEGRATED PREVIEW MODAL FOR FHIR R4 JSON BUNDLES */}
          {selectedFhirBundle && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
              <div className="w-full max-w-4xl max-h-[85vh] bg-slate-900 text-lime-400 rounded-xl shadow-xl flex flex-col overflow-hidden border border-slate-700">
                <div className="bg-slate-950 p-4 border-b border-slate-800 flex justify-between items-center text-white">
                  <span className="text-sm font-extrabold tracking-widest uppercase">ABDM Milestone 2 (M2) FHIR R4 Consultation Bundle</span>
                  <button 
                    onClick={() => setSelectedFhirBundle(null)}
                    className="text-xs hover:underline text-slate-400 hover:text-white font-extrabold uppercase"
                  >
                    Close Bundle
                  </button>
                </div>
                
                <div className="p-4 bg-slate-950 text-slate-300 text-xs border-b border-slate-800 leading-relaxed">
                  Fast Healthcare Interoperability Resources (FHIR) represents the unified messaging framework mandated by ABDM Sandbox Gateway policies. This JSON representation holds doctor identities, age-verified patient contexts, and medication elements using standard LOINC structure.
                </div>

                <pre className="flex-1 overflow-auto p-6 font-mono text-[11px] leading-relaxed text-lime-400 bg-slate-950">
                  {JSON.stringify(selectedFhirBundle, null, 2)}
                </pre>
              </div>
            </div>
          )}

        </section>

        {/* STATIC ACCESSIBLE BASE BAR */}
        <footer className="h-12 border-t border-slate-200 bg-white px-8 flex justify-between items-center shrink-0">
          <div className="flex gap-4">
            <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
              <span className="h-2 w-2 rounded-full bg-teal-500 inline-block"></span>
              Redis Memory Hold Synchronized
            </div>
            <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
              <span className="h-2 w-2 rounded-full bg-teal-500 inline-block"></span>
              BullMQ workers active
            </div>
            <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
              <span className="h-2 w-2 rounded-full bg-indigo-500 inline-block"></span>
              FHIR R4 parser loaded
            </div>
          </div>
          <p className="text-[10px] font-mono text-slate-400">System Instance: AP-DELHI-SOUTH-0010 | Node.js v22.14.0</p>
        </footer>
      </main>

      {/* RAZORPAY BILL INVOICE MODAL SIMULATION */}
      {showPaymentModal && activeLock && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md bg-white rounded-xl shadow-xl flex flex-col overflow-hidden border border-slate-200">
            <div className="bg-slate-900 p-4 text-white flex justify-between items-center">
              <span className="text-xs font-extrabold tracking-widest uppercase">Razorpay Secure Checkout</span>
              <button 
                onClick={() => setShowPaymentModal(false)}
                className="text-white hover:text-slate-300 font-bold"
              >
                ✕
              </button>
            </div>

            <div className="p-6">
              <div className="text-center mb-6">
                <span className="text-[10px] font-extrabold text-teal-600 uppercase tracking-widest block mb-1">Payment gateway integration</span>
                <h4 className="text-lg font-black text-slate-900">MediFlow Consulting Fee Receipt</h4>
              </div>

              {/* INVOICE BREAKDOWN WITH SGST / CGST */}
              <div className="border border-slate-100 rounded-lg p-4 bg-slate-50 font-mono text-xs text-slate-700 space-y-2.5">
                <div className="flex justify-between items-center">
                  <span>Base Outpatient Fee</span>
                  <span className="font-bold">₹{activeLock.consultationFee.toFixed(2)}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span>CGST (9.0%)</span>
                  <span className="font-bold">₹{(activeLock.consultationFee * 0.09).toFixed(2)}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span>SGST (9.0%)</span>
                  <span className="font-bold">₹{(activeLock.consultationFee * 0.09).toFixed(2)}</span>
                </div>
                <div className="border-t border-slate-200 pt-2.5 flex justify-between items-center text-sm font-black text-slate-900 font-sans">
                  <span>Total Amount Payable</span>
                  <span className="text-teal-700">₹{(activeLock.consultationFee * 1.18).toFixed(2)}</span>
                </div>
              </div>

              <div className="mt-6 border border-amber-100 bg-amber-50 p-3 rounded-lg text-[10px] text-amber-800 leading-relaxed font-semibold">
                🔒 RBI Security Mandate: Tokenized client-side checkout. Credit card credentials, banks, and wallet keys never contact host servers.
              </div>

              <div className="mt-6 flex gap-3">
                <button
                  onClick={() => setShowPaymentModal(false)}
                  className="flex-1 border border-slate-200 hover:bg-slate-50 text-slate-600 font-bold text-xs py-2.5 rounded-lg text-center"
                >
                  Cancel booking
                </button>
                <button
                  onClick={handleFinalizeBooking}
                  disabled={paymentProcessing}
                  className="flex-1 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs py-2.5 rounded-lg text-center flex items-center justify-center gap-1 shadow-sm uppercase tracking-wider"
                >
                  {paymentProcessing ? (
                    <span>Processing...</span>
                  ) : (
                    <span>Pay ₹{(activeLock.consultationFee * 1.18).toFixed(2)}</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
