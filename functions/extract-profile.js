// Reads the user's CV with Gemini and returns a draft applicant profile.
// Nothing is saved here: the user checks the draft on the My Profile page
// and saves it with applicant-profile. Only the monthly count is stored.
//
// POST { cvText }  ->  { success, profile, extractionsLeft }
const { getAdmin, getBearerToken } = require("./_shared/firebaseAdmin");
const { isWhitelisted } = require("./_shared/whitelist");
const {
  extractProfileFromCv,
  ExtractError,
} = require("./_shared/applicantProfile");
const {
  isAllowedOrigin,
  json,
  currentMonthKey,
  PROFILE_USAGE_COLLECTION,
  MONTHLY_EXTRACTIONS,
} = require("./_shared/profileCommon");

const DEFAULT_MODEL = "gemini-2.5-flash-lite";
const MAX_CV_LENGTH = 30000;
const MIN_CV_LENGTH = 200;
// Netlify stops a function after 10 s on the free plan.
const FUNCTION_TIME_LIMIT_MS =
  Number(process.env.FUNCTION_TIME_LIMIT_MS) || 10000;
const RESERVE_MS = 1200; // time kept back to refund a failed run and answer
const MIN_GEMINI_MS = 3000;

class LimitReachedError extends Error {}

// Counts this run before Gemini answers, so parallel requests can't go over
// the limit. Throws LimitReachedError when the month's runs are used up.
async function reserveRun(firebaseAdmin, uid) {
  const db = firebaseAdmin.firestore();
  const ref = db.collection(PROFILE_USAGE_COLLECTION).doc(uid);
  const month = currentMonthKey();
  return db.runTransaction(async (transaction) => {
    const snap = await transaction.get(ref);
    const used = Number(snap.data()?.months?.[month]) || 0;
    if (used >= MONTHLY_EXTRACTIONS) throw new LimitReachedError();
    transaction.set(
      ref,
      {
        months: { [month]: used + 1 },
        updatedAt: firebaseAdmin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
    return used + 1;
  });
}

// A failed run does not count.
async function refundRun(firebaseAdmin, uid) {
  try {
    await firebaseAdmin
      .firestore()
      .collection(PROFILE_USAGE_COLLECTION)
      .doc(uid)
      .set(
        {
          months: {
            [currentMonthKey()]:
              firebaseAdmin.firestore.FieldValue.increment(-1),
          },
        },
        { merge: true }
      );
  } catch (error) {
    console.error("Profile run refund failed:", error.message);
  }
}

const FRIENDLY_ERRORS = {
  TIMEOUT:
    "Reading your CV took too long. Please try again; a shorter CV file also helps.",
  QUOTA: "The CV reader is busy right now. Please try again in a minute.",
  BUSY: "The CV reader is busy right now. Please try again in a minute.",
};

exports.handler = async (event) => {
  const startedAt = Date.now();
  const headers = event.headers || {};
  const origin = headers.origin || headers.Origin || "";

  if (event.httpMethod !== "POST") {
    return json(405, { success: false, error: "Method Not Allowed" });
  }
  if (origin && !isAllowedOrigin(origin)) {
    return json(403, { success: false, error: "Origin not allowed" });
  }

  const idToken = getBearerToken(event);
  if (!idToken) {
    return json(401, { success: false, error: "Please log in again." });
  }

  let payload;
  try {
    payload = JSON.parse(event.body || "{}");
  } catch {
    return json(400, { success: false, error: "Invalid JSON in request body" });
  }
  const cvText =
    typeof payload.cvText === "string" ? payload.cvText.trim() : "";
  if (cvText.length < MIN_CV_LENGTH) {
    return json(400, {
      success: false,
      error:
        "We couldn't read enough text from this file. If it's a scanned PDF, please upload a Word file or a PDF with selectable text.",
    });
  }
  if (cvText.length > MAX_CV_LENGTH) {
    return json(400, {
      success: false,
      error: `This CV is too long (over ${MAX_CV_LENGTH.toLocaleString(
        "en"
      )} characters). Please upload a shorter version.`,
    });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  let firebaseAdmin;
  try {
    if (!apiKey) throw new Error("GEMINI_API_KEY is not set");
    firebaseAdmin = getAdmin();
  } catch (error) {
    console.error("Profile reader not configured:", error.message);
    return json(500, {
      success: false,
      error: "The CV reader is not configured. Please contact support.",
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

  const model = process.env.GEMINI_PROFILE_MODEL || DEFAULT_MODEL;
  const geminiMs = FUNCTION_TIME_LIMIT_MS - RESERVE_MS - (Date.now() - startedAt);
  if (geminiMs < MIN_GEMINI_MS) {
    return json(503, {
      success: false,
      error: "The server is slow right now. Please try again.",
    });
  }

  // Gemini starts at the same time as the monthly count, so the count's
  // Firestore round trip doesn't eat into Gemini's time. If the limit turns
  // out to be reached, Gemini is cancelled.
  const cancel = new AbortController();
  const geminiPromise = extractProfileFromCv({
    apiKey,
    model,
    cvText,
    timeoutMs: geminiMs,
    signal: cancel.signal,
  }).then(
    (result) => ({ result }),
    (error) => ({ error })
  );

  let used;
  try {
    used = await reserveRun(firebaseAdmin, uid);
  } catch (error) {
    cancel.abort();
    await geminiPromise;
    if (error instanceof LimitReachedError) {
      return json(429, {
        success: false,
        code: "LIMIT_REACHED",
        error: `You've used all ${MONTHLY_EXTRACTIONS} "Create from CV" runs this month. You can still edit your profile by hand.`,
        extractionsLeft: 0,
      });
    }
    console.error("Profile run count failed:", error.message);
    return json(500, {
      success: false,
      error: "Something went wrong. Please try again.",
    });
  }

  const { result, error } = await geminiPromise;
  if (error) {
    await refundRun(firebaseAdmin, uid);
    const code = error instanceof ExtractError ? error.code : "UNKNOWN";
    // The CV itself is never logged.
    console.error("Profile extraction failed", {
      code,
      message: error.message,
      model,
      cvLength: cvText.length,
      totalMs: Date.now() - startedAt,
    });
    return json(code === "TIMEOUT" ? 504 : 502, {
      success: false,
      code,
      error:
        FRIENDLY_ERRORS[code] ||
        "We couldn't read your CV this time. Please try again.",
      extractionsLeft: MONTHLY_EXTRACTIONS - used + 1,
    });
  }

  console.log("Profile extraction done", {
    model,
    cvLength: cvText.length,
    outputTokens: result.tokens,
    workEntries: result.profile.work.length,
    educationEntries: result.profile.education.length,
    totalMs: Date.now() - startedAt,
  });
  return json(200, {
    success: true,
    profile: result.profile,
    extractionsLeft: MONTHLY_EXTRACTIONS - used,
  });
};
