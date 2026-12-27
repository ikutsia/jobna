// Shared beta-whitelist check for Netlify functions.
//
// The sign-up page checks the whitelist before creating an account, but that
// check runs in the browser and can be skipped: Firebase account creation is a
// public Google service, so someone could make an account without going
// through our page. These server functions are the place the whitelist is
// actually enforced, because every paid or data-writing request passes
// through them.
//
// A beta tester is one email per document in the `whitelist` collection, the
// document ID being the email in lowercase, e.g. whitelist/user@example.com.
// Only the document's existence matters (same rule as the sign-up page); the
// fields inside it are ignored.
const WHITELIST_COLLECTION = "whitelist";

// Returns true when the signed-in user's email is on the beta whitelist.
// `decoded` is the object returned by admin.auth().verifyIdToken(idToken).
async function isWhitelisted(firebaseAdmin, decoded) {
  const email = (decoded && decoded.email ? decoded.email : "").trim().toLowerCase();
  if (!email) {
    return false;
  }
  const snap = await firebaseAdmin
    .firestore()
    .collection(WHITELIST_COLLECTION)
    .doc(email)
    .get();
  return snap.exists;
}

module.exports = { isWhitelisted };
