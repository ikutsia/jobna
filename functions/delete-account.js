// Deletes the signed-in user's account and all of their data.
//
//   POST { confirm: "DELETE" }  ->  { success, deleted: { <collection>: n } }
//
// Order: first every Firestore document of the user, then the sign-in
// account itself. If something fails halfway, the user can simply try again:
// what is already gone stays gone, and the sign-in still works for a retry.
// The beta whitelist entry is kept, so the person can sign up again.
const { getAdmin, getBearerToken } = require("./_shared/firebaseAdmin");
const {
  isAllowedOrigin,
  json,
  PROFILE_COLLECTION,
  PROFILE_USAGE_COLLECTION,
} = require("./_shared/profileCommon");

// Documents whose ID is the user's uid.
const PER_USER_DOCS = [
  "users",
  PROFILE_COLLECTION,
  PROFILE_USAGE_COLLECTION,
  "analysis_usage",
];

// Collections where each document carries a userId field.
const OWNED_COLLECTIONS = [
  "job_leads",
  "analysis_results",
  "resumeAnalyses", // older versions of Jobna
  "jobApplications", // older versions of Jobna
];

const BATCH_SIZE = 400;

// Deletes every CV file the user uploaded (cv_versions/{uid}/...). Returns the
// number removed. When no Storage bucket is configured, there is nothing to
// clean up, so it returns 0.
async function deleteUserCvFiles(firebaseAdmin, uid) {
  if (!process.env.FIREBASE_STORAGE_BUCKET) {
    return 0;
  }
  const bucket = firebaseAdmin.storage().bucket();
  const prefix = `cv_versions/${uid}/`;
  const [files] = await bucket.getFiles({ prefix });
  if (!files.length) {
    return 0;
  }
  await Promise.all(files.map((file) => file.delete()));
  return files.length;
}

async function deleteOwned(db, collection, uid) {
  let count = 0;
  // Fetch and delete in pages until none are left.
  for (;;) {
    const snap = await db
      .collection(collection)
      .where("userId", "==", uid)
      .limit(BATCH_SIZE)
      .get();
    if (snap.empty) return count;
    const batch = db.batch();
    snap.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
    count += snap.size;
    if (snap.size < BATCH_SIZE) return count;
  }
}

exports.handler = async (event) => {
  const headers = event.headers || {};
  const origin = headers.origin || headers.Origin || "";

  if (event.httpMethod !== "POST") {
    return json(405, { success: false, error: "Method Not Allowed" });
  }
  if (origin && !isAllowedOrigin(origin)) {
    return json(403, { success: false, error: "Origin not allowed" });
  }

  let payload = {};
  try {
    payload = JSON.parse(event.body || "{}");
  } catch {
    return json(400, { success: false, error: "Invalid request." });
  }
  if (payload.confirm !== "DELETE") {
    return json(400, {
      success: false,
      error: "Please type DELETE to confirm.",
    });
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
  try {
    uid = (await firebaseAdmin.auth().verifyIdToken(idToken)).uid;
  } catch {
    return json(401, {
      success: false,
      error: "Your sign-in has expired. Please log in again.",
    });
  }

  const db = firebaseAdmin.firestore();
  const deleted = {};
  try {
    const counts = await Promise.all(
      OWNED_COLLECTIONS.map((name) => deleteOwned(db, name, uid))
    );
    OWNED_COLLECTIONS.forEach((name, i) => {
      deleted[name] = counts[i];
    });

    const batch = db.batch();
    PER_USER_DOCS.forEach((name) => batch.delete(db.collection(name).doc(uid)));
    await batch.commit();
    PER_USER_DOCS.forEach((name) => {
      deleted[name] = 1;
    });

    // Uploaded CV files. Done before the sign-in account is removed, so a
    // failure here can be retried: the user can log in again and try once more.
    deleted.cv_files = await deleteUserCvFiles(firebaseAdmin, uid);
  } catch (error) {
    console.error("Account data deletion failed:", error.message);
    return json(500, {
      success: false,
      error: "Your data couldn't be deleted completely. Please try again.",
    });
  }

  try {
    await firebaseAdmin.auth().deleteUser(uid);
  } catch (error) {
    if (error.code !== "auth/user-not-found") {
      console.error("Sign-in account deletion failed:", error.message);
      return json(500, {
        success: false,
        error:
          "Your data was deleted, but your sign-in couldn't be removed. Please try again.",
      });
    }
  }

  // Counts only, never who it was.
  console.log("Account deleted", deleted);
  return json(200, { success: true, deleted });
};
