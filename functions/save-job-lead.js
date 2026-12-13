const admin = require("firebase-admin");

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(statusCode, body) {
  return {
    statusCode,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  };
}

function getAdmin() {
  if (admin.apps.length) {
    return admin;
  }

  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  if (!raw) {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_KEY is not set");
  }

  const credentials = JSON.parse(raw);
  if (typeof credentials.private_key === "string") {
    credentials.private_key = credentials.private_key.replace(/\\n/g, "\n");
  }

  admin.initializeApp({
    credential: admin.credential.cert(credentials),
  });
  return admin;
}

function parseLastTicketNumber(value) {
  if (value == null || value === "") return 0;
  const n = typeof value === "string" ? parseInt(value, 10) : Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
}

function isHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function asText(value, maxLength) {
  const text = value == null ? "" : String(value);
  return text.slice(0, maxLength);
}

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 200, headers: CORS_HEADERS, body: "" };
  }

  if (event.httpMethod !== "POST") {
    return json(405, { success: false, error: "Method Not Allowed" });
  }

  let payload;
  try {
    payload = JSON.parse(event.body || "{}");
  } catch {
    return json(400, { success: false, error: "Invalid JSON in request body" });
  }

  const authHeader =
    event.headers.authorization || event.headers.Authorization || "";
  const headerToken = authHeader.replace(/^Bearer\s+/i, "").trim();
  const idToken = headerToken || String(payload.idToken || "").trim();
  if (!idToken) {
    return json(401, {
      success: false,
      error: "Missing Firebase ID token. Open jobna.app and sign in again.",
    });
  }

  let firebaseAdmin;
  try {
    firebaseAdmin = getAdmin();
  } catch (error) {
    console.error("Firebase Admin init failed:", error);
    return json(500, {
      success: false,
      error: "Server is not configured to save job leads.",
    });
  }

  let uid;
  try {
    const decoded = await firebaseAdmin.auth().verifyIdToken(idToken);
    uid = decoded.uid;
  } catch (error) {
    console.error("ID token verification failed:", error);
    return json(401, {
      success: false,
      error: "Invalid or expired sign-in. Open jobna.app and sign in again.",
    });
  }

  const source = asText(payload.source, 100).trim() || "linkedin";
  const isManual = source.toLowerCase() === "manual";

  // Job cards created by hand on the Job Tracker page: every field is
  // required, and the date is always set here, not by the browser.
  if (isManual) {
    const missing = ["title", "company", "description", "sourceUrl"].filter(
      (field) => !asText(payload[field], 100000).trim()
    );
    if (missing.length) {
      return json(400, {
        success: false,
        error: `Please fill in: ${missing.join(", ")}.`,
      });
    }
    if (!isHttpUrl(asText(payload.sourceUrl, 2000).trim())) {
      return json(400, {
        success: false,
        error: "The job link must be a full web address starting with http:// or https://.",
      });
    }
  }

  const lead = {
    userId: uid,
    title: asText(payload.title, 500).trim() || "Unknown Position",
    company: asText(payload.company, 500).trim() || "Unknown Company",
    description: asText(payload.description, 100000),
    source: isManual ? "manual" : source,
    status: asText(payload.status, 100) || "lead",
    createdAt: isManual
      ? new Date().toISOString()
      : asText(payload.createdAt, 80) || new Date().toISOString(),
    sourceUrl: asText(payload.sourceUrl, 2000).trim(),
    folder: "job-leads",
  };

  const db = firebaseAdmin.firestore();
  const userRef = db.collection("users").doc(uid);
  const leadRef = db.collection("job_leads").doc();

  try {
    const ticketNumber = await db.runTransaction(async (transaction) => {
      const userSnap = await transaction.get(userRef);
      const last = parseLastTicketNumber(userSnap.data()?.lastTicketNumber);
      const next = last + 1;

      if (userSnap.exists) {
        transaction.update(userRef, {
          lastTicketNumber: next,
          updatedAt: firebaseAdmin.firestore.FieldValue.serverTimestamp(),
        });
      } else {
        transaction.set(userRef, {
          uid,
          lastTicketNumber: next,
          updatedAt: firebaseAdmin.firestore.FieldValue.serverTimestamp(),
        });
      }

      transaction.set(leadRef, {
        ...lead,
        ticketNumber: next,
      });

      return next;
    });

    return json(200, {
      success: true,
      ticketNumber,
      leadId: leadRef.id,
    });
  } catch (error) {
    console.error("Save job lead failed:", error);
    return json(500, {
      success: false,
      error: "Could not save this job lead. Please try again.",
    });
  }
};
