// The signed-in user's applicant profile (My Profile page).
//
//   GET     ->  { success, profile (or null), cvFileName, updatedAt, extractionsLeft }
//   POST    { profile, cvText?, cvFileName? }  ->  { success, updatedAt }
//   DELETE  ->  { success }
//
// Profiles live in applicant_profiles/{uid}, which browsers can't reach
// directly: every read and write comes through here, after the sign-in check.
const { getAdmin, getBearerToken } = require("./_shared/firebaseAdmin");
const { isWhitelisted } = require("./_shared/whitelist");
const { cleanProfile } = require("./_shared/applicantProfile");
const {
  isAllowedOrigin,
  json,
  currentMonthKey,
  PROFILE_COLLECTION,
  PROFILE_USAGE_COLLECTION,
  MONTHLY_EXTRACTIONS,
} = require("./_shared/profileCommon");

const EXTENSION_ORIGIN = "chrome-extension://ogdciaclgeoomemcfmfhjdonkmmhhaei";
const MAX_CV_LENGTH = 30000;
const MAX_BODY_BYTES = 200000;

function toIso(value) {
  return value && typeof value.toDate === "function"
    ? value.toDate().toISOString()
    : null;
}

exports.handler = async (event) => {
  const method = event.httpMethod;
  const headers = event.headers || {};
  const origin = headers.origin || headers.Origin || "";

  if (!["GET", "POST", "DELETE"].includes(method)) {
    return json(405, { success: false, error: "Method Not Allowed" });
  }
  // The Jobna Chrome extension may read the profile (to fill application
  // forms), but never change it.
  const fromExtension = origin === EXTENSION_ORIGIN && method === "GET";
  if (origin && !fromExtension && !isAllowedOrigin(origin)) {
    return json(403, { success: false, error: "Origin not allowed" });
  }

  const idToken = getBearerToken(event);
  if (!idToken) {
    return json(401, { success: false, error: "Please log in again." });
  }

  let firebaseAdmin;
  try {
    firebaseAdmin = getAdmin();
  } catch (error) {
    console.error("Firebase Admin init failed:", error.message);
    return json(500, {
      success: false,
      error: "The server is not configured. Please contact support.",
    });
  }

  let uid;
  let decoded;
  try {
    decoded = await firebaseAdmin.auth().verifyIdToken(idToken);
    uid = decoded.uid;
  } catch {
    return json(401, {
      success: false,
      error: "Your sign-in has expired. Please log in again.",
    });
  }

  if (!(await isWhitelisted(firebaseAdmin, decoded))) {
    return json(403, {
      success: false,
      error: "This account isn't on the Jobna beta list.",
    });
  }

  const db = firebaseAdmin.firestore();
  const profileRef = db.collection(PROFILE_COLLECTION).doc(uid);

  try {
    if (method === "GET") {
      const usageRef = db.collection(PROFILE_USAGE_COLLECTION).doc(uid);
      const [profileSnap, usageSnap] = await db.getAll(profileRef, usageRef);
      const used = Number(usageSnap.data()?.months?.[currentMonthKey()]) || 0;
      const data = profileSnap.exists ? profileSnap.data() : null;
      return json(200, {
        success: true,
        profile: data ? cleanProfile(data.profile) : null,
        cvFileName: data?.cvFileName || "",
        updatedAt: toIso(data?.updatedAt),
        extractionsLeft: Math.max(0, MONTHLY_EXTRACTIONS - used),
      });
    }

    if (method === "DELETE") {
      await profileRef.delete();
      return json(200, { success: true });
    }

    // POST: save
    if ((event.body || "").length > MAX_BODY_BYTES) {
      return json(413, { success: false, error: "This profile is too large." });
    }
    let payload;
    try {
      payload = JSON.parse(event.body || "{}");
    } catch {
      return json(400, { success: false, error: "Invalid JSON in request body" });
    }

    const profile = cleanProfile(payload.profile);
    const FieldValue = firebaseAdmin.firestore.FieldValue;
    const update = {
      userId: uid,
      profile,
      updatedAt: FieldValue.serverTimestamp(),
    };
    // The CV text comes along only after "Create from CV"; otherwise the
    // CV saved earlier is kept.
    if (typeof payload.cvText === "string" && payload.cvText.trim()) {
      update.cvText = payload.cvText.trim().slice(0, MAX_CV_LENGTH);
      update.cvFileName =
        typeof payload.cvFileName === "string"
          ? payload.cvFileName.trim().slice(0, 200)
          : "";
      update.cvSavedAt = FieldValue.serverTimestamp();
    }

    await db.runTransaction(async (transaction) => {
      const snap = await transaction.get(profileRef);
      if (!snap.exists) update.createdAt = FieldValue.serverTimestamp();
      transaction.set(profileRef, update, { merge: true });
    });
    return json(200, { success: true, updatedAt: new Date().toISOString() });
  } catch (error) {
    console.error(`Applicant profile ${method} failed:`, error.message);
    return json(500, {
      success: false,
      error:
        method === "GET"
          ? "Could not load your profile. Please refresh the page."
          : "Could not save your changes. Please try again.",
    });
  }
};
