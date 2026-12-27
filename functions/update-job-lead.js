// Changes the title and company of one of the signed-in user's job cards.
// Firestore rules don't let the browser change these fields, so the change
// goes through here, where the owner is checked.
const { getAdmin, getBearerToken } = require("./_shared/firebaseAdmin");
const { isWhitelisted } = require("./_shared/whitelist");

const ALLOWED_ORIGINS = ["https://jobna.app", "https://www.jobna.app"];
const DEV_ORIGINS = ["http://localhost:3000", "http://localhost:8888"];
const MAX_LENGTH = 500;

function isAllowedOrigin(origin) {
  if (ALLOWED_ORIGINS.includes(origin)) return true;
  return process.env.NETLIFY_DEV === "true" && DEV_ORIGINS.includes(origin);
}

function json(statusCode, body) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return json(405, { success: false, error: "Method Not Allowed" });
  }

  const headers = event.headers || {};
  const origin = headers.origin || headers.Origin || "";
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

  const leadId = typeof payload.leadId === "string" ? payload.leadId.trim() : "";
  const title = typeof payload.title === "string" ? payload.title.trim() : "";
  const company =
    typeof payload.company === "string" ? payload.company.trim() : "";

  if (!leadId || leadId.includes("/")) {
    return json(400, { success: false, error: "Unknown job card." });
  }
  if (!title || !company) {
    return json(400, {
      success: false,
      error: "Please fill in both the job title and the company.",
    });
  }
  if (title.length > MAX_LENGTH || company.length > MAX_LENGTH) {
    return json(400, {
      success: false,
      error: `Please keep the job title and company under ${MAX_LENGTH} characters.`,
    });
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

  const leadRef = firebaseAdmin.firestore().collection("job_leads").doc(leadId);
  try {
    const snap = await leadRef.get();
    // Someone else's card is answered like a missing one.
    if (!snap.exists || snap.data()?.userId !== uid) {
      return json(404, { success: false, error: "Job card not found." });
    }
    await leadRef.update({
      title,
      company,
      updatedAt: firebaseAdmin.firestore.FieldValue.serverTimestamp(),
    });
    return json(200, { success: true });
  } catch (error) {
    console.error("Update job lead failed:", error.message);
    return json(500, {
      success: false,
      error: "Could not save your changes. Please try again.",
    });
  }
};
