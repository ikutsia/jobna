// Shared Firebase Admin setup for Netlify functions.
// This folder is not a function itself: Netlify only deploys a folder as a
// function when it holds index.js or a file named after the folder.
const admin = require("firebase-admin");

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
  // Plain HTTPS requests instead of a gRPC connection: much quicker to start
  // on a freshly started server. Only live listeners (onSnapshot) need gRPC,
  // and these functions don't use them. Must be set before Firestore is used.
  admin.firestore().settings({ preferRest: true });
  return admin;
}

// Reads the Firebase ID token from "Authorization: Bearer <token>".
function getBearerToken(event) {
  const headers = event.headers || {};
  const authHeader = headers.authorization || headers.Authorization || "";
  return authHeader.replace(/^Bearer\s+/i, "").trim();
}

module.exports = { getAdmin, getBearerToken };
