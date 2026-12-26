// Settings shared by the applicant profile functions.

const ALLOWED_ORIGINS = ["https://jobna.app", "https://www.jobna.app"];
const DEV_ORIGINS = ["http://localhost:3000", "http://localhost:8888"];

// Both collections are server-only: no Firestore rule mentions them, so
// browsers can neither read nor write them directly.
const PROFILE_COLLECTION = "applicant_profiles";
const PROFILE_USAGE_COLLECTION = "profile_usage";

const MONTHLY_EXTRACTIONS = 5;

function isAllowedOrigin(origin) {
  if (ALLOWED_ORIGINS.includes(origin)) return true;
  return process.env.NETLIFY_DEV === "true" && DEV_ORIGINS.includes(origin);
}

function json(statusCode, body) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    body: JSON.stringify(body),
  };
}

function currentMonthKey() {
  return new Date().toISOString().slice(0, 7); // YYYY-MM, UTC
}

module.exports = {
  isAllowedOrigin,
  json,
  currentMonthKey,
  PROFILE_COLLECTION,
  PROFILE_USAGE_COLLECTION,
  MONTHLY_EXTRACTIONS,
};
