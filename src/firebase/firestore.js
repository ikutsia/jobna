import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  addDoc,
  serverTimestamp,
  runTransaction,
  onSnapshot,
} from "firebase/firestore";
import { db } from "./config";
import { parseLeadTicketNumber } from "../utils/jobLeadTickets";

/**
 * Check if an email is on the beta whitelist.
 * Expects a doc in `whitelist` whose ID is the normalized email
 * (lowercase, trimmed), e.g. whitelist/user@example.com
 */
export const isEmailWhitelisted = async (email) => {
  try {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      return { success: true, allowed: false };
    }

    const docRef = doc(db, "whitelist", normalizedEmail);
    const docSnap = await getDoc(docRef);

    return { success: true, allowed: docSnap.exists() };
  } catch (error) {
    console.error("Whitelist check error:", error);
    return { success: false, allowed: false, error: error.message };
  }
};

// User Profile Operations
export const createUserProfile = async (uid, userData) => {
  try {
    await setDoc(doc(db, "users", uid), {
      uid,
      ...userData,
      lastTicketNumber: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { success: true };
  } catch (error) {
    console.error("Create profile error:", error);
    return { success: false, error: error.message };
  }
};

export const getUserProfile = async (uid) => {
  try {
    const docRef = doc(db, "users", uid);
    const docSnap = await getDoc(docRef);

    if (docSnap.exists()) {
      return { success: true, data: docSnap.data() };
    } else {
      return { success: false, error: "User profile not found" };
    }
  } catch (error) {
    console.error("Get profile error:", error);
    return { success: false, error: error.message };
  }
};

export const updateUserProfile = async (uid, updates) => {
  try {
    const docRef = doc(db, "users", uid);
    await updateDoc(docRef, {
      ...updates,
      updatedAt: serverTimestamp(),
    });
    return { success: true };
  } catch (error) {
    console.error("Update profile error:", error);
    return { success: false, error: error.message };
  }
};

export const deleteUserProfile = async (uid) => {
  try {
    await deleteDoc(doc(db, "users", uid));
    return { success: true };
  } catch (error) {
    console.error("Delete profile error:", error);
    return { success: false, error: error.message };
  }
};

// Job Application Operations (for future use)
export const saveJobApplication = async (uid, jobData) => {
  try {
    const docRef = await addDoc(collection(db, "jobApplications"), {
      userId: uid,
      ...jobData,
      createdAt: serverTimestamp(),
      status: "pending",
    });
    return { success: true, id: docRef.id };
  } catch (error) {
    console.error("Save job application error:", error);
    return { success: false, error: error.message };
  }
};

export const getUserJobApplications = async (uid) => {
  try {
    const q = query(
      collection(db, "jobApplications"),
      where("userId", "==", uid),
      orderBy("createdAt", "desc"),
    );

    const querySnapshot = await getDocs(q);
    const applications = [];

    querySnapshot.forEach((doc) => {
      applications.push({
        id: doc.id,
        ...doc.data(),
      });
    });

    return { success: true, data: applications };
  } catch (error) {
    console.error("Get job applications error:", error);
    return { success: false, error: error.message };
  }
};

const parseLeadCreatedAt = (val) => {
  if (!val) return 0;
  if (typeof val.toMillis === "function") return val.toMillis();
  const parsed = new Date(val).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
};

const parseLastTicketNumber = (value) => {
  if (value == null || value === "") return 0;
  const n = typeof value === "string" ? parseInt(value, 10) : Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
};

const ensureUserJobLeadTickets = async (uid, jobLeads) => {
  const unnumbered = jobLeads.filter(
    (lead) => parseLeadTicketNumber(lead.ticketNumber) == null
  );
  const maxExisting = jobLeads.reduce((max, lead) => {
    const ticket = parseLeadTicketNumber(lead.ticketNumber);
    return ticket != null && ticket > max ? ticket : max;
  }, 0);

  if (unnumbered.length === 0 && maxExisting === 0) {
    return;
  }

  const userRef = doc(db, "users", uid);

  await runTransaction(db, async (transaction) => {
    const userSnap = await transaction.get(userRef);
    let last = parseLastTicketNumber(userSnap.data()?.lastTicketNumber);

    const stillUnnumbered = [];
    for (const lead of unnumbered) {
      const leadRef = doc(db, "job_leads", lead.id);
      const leadSnap = await transaction.get(leadRef);
      if (!leadSnap.exists()) continue;
      const existingTicket = parseLeadTicketNumber(leadSnap.data().ticketNumber);
      if (existingTicket != null) {
        last = Math.max(last, existingTicket);
        lead.ticketNumber = existingTicket;
        continue;
      }
      stillUnnumbered.push({ lead, leadRef });
    }

    last = Math.max(last, maxExisting);

    stillUnnumbered.sort(
      (a, b) =>
        parseLeadCreatedAt(a.lead.createdAt) -
        parseLeadCreatedAt(b.lead.createdAt)
    );

    let next = last;
    for (const { lead, leadRef } of stillUnnumbered) {
      next += 1;
      transaction.update(leadRef, { ticketNumber: next });
      lead.ticketNumber = next;
    }

    if (next !== parseLastTicketNumber(userSnap.data()?.lastTicketNumber)) {
      if (userSnap.exists()) {
        transaction.update(userRef, {
          lastTicketNumber: next,
          updatedAt: serverTimestamp(),
        });
      } else {
        transaction.set(userRef, {
          uid,
          lastTicketNumber: next,
          updatedAt: serverTimestamp(),
        });
      }
    }
  });
};

const mapJobLeadsFromSnapshot = (querySnapshot) => {
  const jobLeads = [];
  querySnapshot.forEach((docSnap) => {
    jobLeads.push({
      id: docSnap.id,
      ...docSnap.data(),
    });
  });
  jobLeads.sort(
    (a, b) => parseLeadCreatedAt(b.createdAt) - parseLeadCreatedAt(a.createdAt)
  );
  return jobLeads;
};

// Job Lead Operations
export const getUserJobLeads = async (uid) => {
  try {
    const q = query(collection(db, "job_leads"), where("userId", "==", uid));
    const querySnapshot = await getDocs(q);
    const jobLeads = mapJobLeadsFromSnapshot(querySnapshot);

    try {
      await ensureUserJobLeadTickets(uid, jobLeads);
    } catch (ticketError) {
      console.error("Job lead ticket backfill error:", ticketError);
    }

    return { success: true, data: jobLeads };
  } catch (error) {
    console.error("Get job leads error:", error);
    return { success: false, error: error.message };
  }
};

export const subscribeUserJobLeads = (uid, onData, onError) => {
  const q = query(collection(db, "job_leads"), where("userId", "==", uid));
  let backfillAttempted = false;

  return onSnapshot(
    q,
    (snapshot) => {
      const jobLeads = mapJobLeadsFromSnapshot(snapshot);
      onData(jobLeads);

      if (backfillAttempted) {
        return;
      }
      backfillAttempted = true;

      const needsBackfill = jobLeads.some(
        (lead) => parseLeadTicketNumber(lead.ticketNumber) == null
      );
      if (!needsBackfill) {
        return;
      }

      ensureUserJobLeadTickets(uid, jobLeads).catch((ticketError) => {
        console.error("Job lead ticket backfill error:", ticketError);
      });
    },
    (error) => {
      console.error("Subscribe job leads error:", error);
      onError?.(error);
    }
  );
};

/**
 * Create a job card by hand from the Job Tracker page.
 * Saved by the same server function as LinkedIn leads, so it gets the next
 * ticket number in the user's sequence and the server sets the date.
 */
export const createManualJobLead = async (user, fields) => {
  try {
    if (!user) {
      return { success: false, error: "Please sign in again." };
    }

    const idToken = await user.getIdToken();
    const response = await fetch("/.netlify/functions/save-job-lead", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${idToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        idToken,
        source: "manual",
        title: fields.title,
        company: fields.company,
        description: fields.description,
        sourceUrl: fields.sourceUrl,
      }),
    });

    let data = {};
    try {
      data = await response.json();
    } catch {
      data = {};
    }

    if (!response.ok || !data.success) {
      return {
        success: false,
        error: data.error || "Could not create this job card. Please try again.",
      };
    }

    return {
      success: true,
      leadId: data.leadId,
      ticketNumber: data.ticketNumber,
    };
  } catch (error) {
    console.error("Create manual job lead error:", error);
    return {
      success: false,
      error: "Could not create this job card. Please try again.",
    };
  }
};

/**
 * Change the title and company of a job card. Goes through the server
 * (update-job-lead), which checks that the card belongs to the user.
 */
export const updateJobLeadDetails = async (user, leadId, fields) => {
  try {
    if (!user) {
      return { success: false, error: "Please log in again." };
    }
    const idToken = await user.getIdToken();
    const response = await fetch("/.netlify/functions/update-job-lead", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${idToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        leadId,
        title: fields.title,
        company: fields.company,
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) {
      return {
        success: false,
        error: data.error || "Could not save your changes. Please try again.",
      };
    }
    return { success: true };
  } catch (error) {
    console.error("Update job lead error:", error);
    return {
      success: false,
      error: "Could not save your changes. Please try again.",
    };
  }
};

export const deleteUserJobLead = async (uid, leadId) => {
  try {
    if (!uid || !leadId) {
      return { success: false, error: "Missing user or lead id" };
    }

    const leadRef = doc(db, "job_leads", leadId);
    const leadSnap = await getDoc(leadRef);

    if (!leadSnap.exists()) {
      return { success: false, error: "Job lead not found" };
    }

    if (leadSnap.data().userId !== uid) {
      return {
        success: false,
        error: "You can only delete your own job leads",
      };
    }

    await deleteDoc(leadRef);
    // Ticket numbers are never reused; lastTicketNumber is left unchanged.
    return { success: true };
  } catch (error) {
    console.error("Delete job lead error:", error);
    return { success: false, error: error.message };
  }
};

const JOB_LEAD_FOLDER_IDS = [
  "job-leads",
  "applied",
  "post-comm",
  "not-a-match",
  "next-stage",
];

export const updateUserJobLeadFolder = async (uid, leadId, folder) => {
  try {
    if (!uid || !leadId) {
      return { success: false, error: "Missing user or lead id" };
    }

    if (!JOB_LEAD_FOLDER_IDS.includes(folder)) {
      return { success: false, error: "Invalid folder" };
    }

    const leadRef = doc(db, "job_leads", leadId);
    const leadSnap = await getDoc(leadRef);

    if (!leadSnap.exists()) {
      return { success: false, error: "Job lead not found" };
    }

    if (leadSnap.data().userId !== uid) {
      return {
        success: false,
        error: "You can only update your own job leads",
      };
    }

    await updateDoc(leadRef, {
      folder,
      folderUpdatedAt: serverTimestamp(),
    });
    return { success: true };
  } catch (error) {
    console.error("Update job lead folder error:", error);
    return { success: false, error: error.message };
  }
};

// Resume Analysis Operations (for future use)
export const saveResumeAnalysis = async (uid, analysisData) => {
  try {
    const docRef = await addDoc(collection(db, "resumeAnalyses"), {
      userId: uid,
      ...analysisData,
      createdAt: serverTimestamp(),
    });
    return { success: true, id: docRef.id };
  } catch (error) {
    console.error("Save resume analysis error:", error);
    return { success: false, error: error.message };
  }
};

export const getUserResumeAnalyses = async (uid) => {
  try {
    const q = query(
      collection(db, "resumeAnalyses"),
      where("userId", "==", uid),
      orderBy("createdAt", "desc"),
    );

    const querySnapshot = await getDocs(q);
    const analyses = [];

    querySnapshot.forEach((doc) => {
      analyses.push({
        id: doc.id,
        ...doc.data(),
      });
    });

    return { success: true, data: analyses };
  } catch (error) {
    console.error("Get resume analyses error:", error);
    return { success: false, error: error.message };
  }
};

// Utility Functions
export const checkUserExists = async (uid) => {
  try {
    const docRef = doc(db, "users", uid);
    const docSnap = await getDoc(docRef);
    return docSnap.exists();
  } catch (error) {
    console.error("Check user exists error:", error);
    return false;
  }
};

export const getCollectionCount = async (collectionName) => {
  try {
    const querySnapshot = await getDocs(collection(db, collectionName));
    return querySnapshot.size;
  } catch (error) {
    console.error("Get collection count error:", error);
    return 0;
  }
};

// ---------------------------------------------------------------------------
// Applicant profile (My Profile page). Stored server-side only: every call
// goes through a Netlify function that checks the sign-in.
// ---------------------------------------------------------------------------

async function callProfileFunction(user, name, { method = "POST", body } = {}) {
  if (!user) {
    return { success: false, error: "Please log in again." };
  }
  try {
    const idToken = await user.getIdToken();
    const response = await fetch(`/.netlify/functions/${name}`, {
      method,
      headers: {
        Authorization: `Bearer ${idToken}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) {
      return {
        ...data,
        success: false,
        error: data.error || "Something went wrong. Please try again.",
      };
    }
    return data;
  } catch (error) {
    console.error(`${name} error:`, error);
    return {
      success: false,
      error: "Could not reach Jobna. Check your connection and try again.",
    };
  }
}

/** { success, profile (or null), cvFileName, updatedAt, extractionsLeft } */
export const getApplicantProfile = (user) =>
  callProfileFunction(user, "applicant-profile", { method: "GET" });

/** fields: { profile, cvText?, cvFileName? } */
export const saveApplicantProfile = (user, fields) =>
  callProfileFunction(user, "applicant-profile", { body: fields });

export const deleteApplicantProfile = (user) =>
  callProfileFunction(user, "applicant-profile", { method: "DELETE" });

/** Reads the CV with AI: { success, profile, extractionsLeft } */
export const extractApplicantProfile = (user, cvText) =>
  callProfileFunction(user, "extract-profile", { body: { cvText } });

/**
 * Deletes the user's account and all their data on the server
 * (functions/delete-account.js). confirm must be "DELETE".
 */
export const deleteAccount = (user, confirm) =>
  callProfileFunction(user, "delete-account", { body: { confirm } });
