const crypto = require("crypto");
const { getAdmin, getBearerToken } = require("./_shared/firebaseAdmin");
const { isWhitelisted } = require("./_shared/whitelist");
const {
  analyzeMatch,
  AnalysisError,
  detectLanguage,
  PROMPT_VERSION,
} = require("./_shared/matchAnalysis");

// The model can be changed in Netlify's environment variables without a
// code change.
const DEFAULT_MODEL = "gemini-2.5-flash-lite";
// Tried when the main model is overloaded or over its limit. Set
// GEMINI_FALLBACK_MODEL to "none" to turn the backup off.
const DEFAULT_FALLBACK_MODEL = "gemini-3.5-flash-lite";
const MONTHLY_LIMIT = 30;
const MAX_TEXT_LENGTH = 30000;
// Netlify stops a function after 10 seconds unless the site's limit is
// raised (then set FUNCTION_TIME_LIMIT_MS to match). The time is measured
// from the start of the request, and part of it is kept back so the
// function can still save the report, or refund a failed analysis, before
// Netlify stops it.
const FUNCTION_TIME_LIMIT_MS =
  Number(process.env.FUNCTION_TIME_LIMIT_MS) || 10000;
const SAFETY_MARGIN_MS = 500;
const SAVE_RESERVE_MS = 1000;
// Below this, Gemini cannot realistically answer, so don't start.
const MIN_GEMINI_MS = 3000;

// Both collections are server-only: no Firestore rule lets a browser read or
// write them.
const USAGE_COLLECTION = "analysis_usage";
const RESULTS_COLLECTION = "analysis_results";

const ALLOWED_ORIGINS = ["https://jobna.app", "https://www.jobna.app"];
const DEV_ORIGINS = ["http://localhost:3000", "http://localhost:8888"];

function isAllowedOrigin(origin) {
  if (ALLOWED_ORIGINS.includes(origin)) return true;
  // `netlify dev` sets NETLIFY_DEV, so local testing keeps working.
  return process.env.NETLIFY_DEV === "true" && DEV_ORIGINS.includes(origin);
}

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": isAllowedOrigin(origin)
      ? origin
      : ALLOWED_ORIGINS[1],
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

function currentMonthKey() {
  return new Date().toISOString().slice(0, 7); // YYYY-MM, UTC
}

function nextMonthLabel() {
  const now = new Date();
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return next.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
}

class LimitReachedError extends Error {}

// One transaction that reads the saved report and the monthly counter in a
// single round trip:
//  - a saved report for this CV and job exists: returns { savedReport },
//    and nothing is counted;
//  - otherwise counts this analysis (so parallel requests cannot go over
//    the limit) and returns { used }, the new count.
// Throws LimitReachedError when the limit is used up.
async function reuseOrReserve(firebaseAdmin, uid, savedRef) {
  const db = firebaseAdmin.firestore();
  const usageRef = db.collection(USAGE_COLLECTION).doc(uid);
  const month = currentMonthKey();

  return db.runTransaction(async (transaction) => {
    const [usageSnap, savedSnap] = await transaction.getAll(usageRef, savedRef);

    const savedReport = savedSnap.exists ? savedSnap.data()?.report : null;
    if (savedReport) {
      return { savedReport };
    }

    const used = Number(usageSnap.data()?.months?.[month]) || 0;
    if (used >= MONTHLY_LIMIT) {
      throw new LimitReachedError();
    }
    transaction.set(
      usageRef,
      {
        months: { [month]: used + 1 },
        updatedAt: firebaseAdmin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
    return { used: used + 1 };
  });
}

// A failed analysis does not count against the monthly limit.
async function refundAnalysis(firebaseAdmin, uid) {
  try {
    const db = firebaseAdmin.firestore();
    await db
      .collection(USAGE_COLLECTION)
      .doc(uid)
      .set(
        {
          months: {
            [currentMonthKey()]: firebaseAdmin.firestore.FieldValue.increment(-1),
          },
        },
        { merge: true }
      );
  } catch (error) {
    console.error("Usage refund failed:", error.message);
  }
}

// One saved report per user, CV, job description, model and prompt version.
// A Georgian job description now yields a Georgian report, so its key gets a
// "ka" tag to keep it apart from any report cached before this change. For
// every other language nothing is appended, so those keys stay exactly as
// before and their cached reports keep being reused.
function resultId(uid, model, cvText, jdText) {
  const parts = [uid, PROMPT_VERSION, model, cvText, jdText];
  if (detectLanguage(jdText) === "ka") parts.push("ka");
  return crypto.createHash("sha256").update(parts.join("\u0000")).digest("hex");
}

// Counts requests handled by this server instance. The first one on a newly
// started instance ("fresh server") is expected to be slower.
let handledRequests = 0;

// Times each step of a request, in ms, for the logs.
function stepTimer() {
  const steps = {};
  let last = Date.now();
  return {
    steps,
    mark(name) {
      const now = Date.now();
      steps[name] = now - last;
      last = now;
    },
    // Starts the next step from now, after steps that ran at the same time.
    restart() {
      last = Date.now();
    },
  };
}

exports.handler = async (event) => {
  const startedAt = Date.now();
  const timer = stepTimer();
  const headers = event.headers || {};
  const origin = headers.origin || headers.Origin || "";
  const cors = corsHeaders(origin);
  const respond = (statusCode, body) => ({
    statusCode,
    headers: { ...cors, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 200, headers: cors, body: "" };
  }

  if (event.httpMethod !== "POST") {
    return respond(405, { success: false, error: "Method Not Allowed" });
  }

  // Browsers always send Origin on a POST. Requests from other websites are
  // refused; requests with no Origin still need a valid sign-in below.
  if (origin && !isAllowedOrigin(origin)) {
    return respond(403, { success: false, error: "Origin not allowed" });
  }

  const freshServer = handledRequests === 0;
  handledRequests += 1;

  const idToken = getBearerToken(event);
  if (!idToken) {
    return respond(401, {
      success: false,
      error: "Please log in to analyze your CV and job description.",
    });
  }

  let firebaseAdmin;
  try {
    firebaseAdmin = getAdmin();
  } catch (error) {
    console.error("Firebase Admin init failed:", error.message);
    return respond(500, {
      success: false,
      error: "The analysis service is not configured. Please contact support.",
    });
  }

  let uid;
  let decoded;
  try {
    decoded = await firebaseAdmin.auth().verifyIdToken(idToken);
    uid = decoded.uid;
  } catch (error) {
    return respond(401, {
      success: false,
      error: "Your sign-in has expired. Please log in again.",
    });
  }
  timer.mark("login");

  if (!(await isWhitelisted(firebaseAdmin, decoded))) {
    return respond(403, {
      success: false,
      error: "This account isn't on the Jobna beta list.",
    });
  }

  let payload;
  try {
    payload = JSON.parse(event.body || "{}");
  } catch {
    return respond(400, { success: false, error: "Invalid JSON in request body" });
  }

  const cvText = typeof payload.cvText === "string" ? payload.cvText.trim() : "";
  const jdText = typeof payload.jdText === "string" ? payload.jdText.trim() : "";

  if (!cvText || !jdText) {
    return respond(400, {
      success: false,
      error: "Please upload both your CV and the job description.",
    });
  }

  const tooLong = [
    ["Your CV", cvText],
    ["The job description", jdText],
  ].find(([, text]) => text.length > MAX_TEXT_LENGTH);
  if (tooLong) {
    return respond(400, {
      success: false,
      error: `${tooLong[0]} is too long (${tooLong[1].length.toLocaleString(
        "en-US"
      )} characters). The maximum is ${MAX_TEXT_LENGTH.toLocaleString(
        "en-US"
      )}.`,
    });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("GEMINI_API_KEY is not set");
    return respond(500, {
      success: false,
      error: "The analysis service is not configured. Please contact support.",
    });
  }
  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;
  const fallbackSetting =
    process.env.GEMINI_FALLBACK_MODEL || DEFAULT_FALLBACK_MODEL;
  const fallbackModel =
    fallbackSetting.toLowerCase() === "none" ? null : fallbackSetting;
  const db = firebaseAdmin.firestore();
  // Checks, text parsing and settings: normally near 0 ms.
  timer.mark("checks");

  // Gemini starts now, at the same time as the saved-report check and the
  // monthly counter, so a slow Firestore answer (about 2 s on a freshly
  // started server) does not eat into Gemini's time. Nothing from Gemini
  // reaches the user before Firestore has allowed the analysis: a saved
  // report, a used-up limit or a Firestore error cancels the Gemini call.
  // Its budget: whatever is left of the function's time, minus the save
  // reserve.
  const geminiBudgetMs =
    FUNCTION_TIME_LIMIT_MS -
    SAFETY_MARGIN_MS -
    SAVE_RESERVE_MS -
    (Date.now() - startedAt);
  const parallelStart = Date.now();
  const cancelGemini = new AbortController();
  let geminiSettled = false;
  // Always resolves, to { result } or { error }, so a failure while
  // Firestore is still working cannot crash the function.
  const geminiPromise = (
    geminiBudgetMs < MIN_GEMINI_MS
      ? Promise.reject(
          new AnalysisError(
            `Only ${geminiBudgetMs} ms left before calling Gemini`,
            "TIMEOUT"
          )
        )
      : analyzeMatch({
          apiKey,
          model,
          fallbackModel,
          cvText,
          jdText,
          timeoutMs: geminiBudgetMs,
          signal: cancelGemini.signal,
        })
  ).then(
    (result) => ({ result }),
    (error) => ({ error })
  ).finally(() => {
    geminiSettled = true;
    // Measured from the same start as savedAndCounter: the two overlap,
    // so the steps no longer add up to totalMs.
    timer.steps.gemini = Date.now() - parallelStart;
  });

  // Stops Gemini when its answer will not be used. Returns true when the
  // call was still running.
  const stopGemini = async () => {
    const wasRunning = !geminiSettled;
    cancelGemini.abort();
    await geminiPromise;
    return wasRunning;
  };

  // The same CV and job description again: the saved report is returned,
  // free. Otherwise the analysis is counted. Both in one transaction.
  const savedRef = db
    .collection(RESULTS_COLLECTION)
    .doc(resultId(uid, model, cvText, jdText));

  let used;
  try {
    const outcome = await reuseOrReserve(firebaseAdmin, uid, savedRef);
    timer.steps.savedAndCounter = Date.now() - parallelStart;
    if (outcome.savedReport) {
      const geminiCancelled = await stopGemini();
      console.log("Saved report reused", {
        freshServer,
        geminiCancelled,
        steps: timer.steps,
        totalMs: Date.now() - startedAt,
      });
      return respond(200, { success: true, data: outcome.savedReport, reused: true });
    }
    used = outcome.used;
  } catch (error) {
    timer.steps.savedAndCounter = Date.now() - parallelStart;
    const geminiCancelled = await stopGemini();
    if (error instanceof LimitReachedError) {
      console.log("Limit reached, Gemini call cancelled", {
        geminiCancelled,
        steps: timer.steps,
      });
      return respond(429, {
        success: false,
        code: "LIMIT_REACHED",
        error: `You have used all ${MONTHLY_LIMIT} analyses for this month. Your limit resets on ${nextMonthLabel()}.`,
      });
    }
    console.error(
      "Usage check failed:",
      error.message,
      "| Gemini cancelled:",
      geminiCancelled
    );
    return respond(500, {
      success: false,
      error: "Could not start the analysis. Please try again.",
    });
  }

  // Counted: now Gemini's answer is needed.
  const { result, error: geminiError } = await geminiPromise;
  timer.restart();

  if (geminiError) {
    const error = geminiError;
    await refundAnalysis(firebaseAdmin, uid);
    timer.mark("refund");
    console.error(
      "Analysis failed:",
      error.code,
      error.message,
      "| models tried:",
      (error.tried || [model]).join(" -> "),
      "| failed attempts:",
      (error.failedAttempts || []).join(", ") || "none",
      "| cvLength:",
      cvText.length,
      "| jdLength:",
      jdText.length,
      "| fresh server:",
      freshServer,
      "| steps (ms):",
      JSON.stringify(timer.steps),
      "| totalMs:",
      Date.now() - startedAt
    );

    const messages = {
      TIMEOUT: "The analysis took too long. Please try again.",
      BUSY: "Google's AI service is overloaded right now. Please try again in a few minutes.",
      QUOTA: "The AI service has reached its usage limit for now. Please try again later.",
      BAD_OUTPUT: "The AI returned an unreadable answer. Please try again.",
      CONFIG: "The analysis service is not configured. Please contact support.",
    };
    return respond(error.code === "BUSY" || error.code === "QUOTA" ? 503 : 500, {
      success: false,
      error:
        messages[error.code] ||
        "The analysis could not be completed. Please try again.",
    });
  }

  const report = {
    ...result.report,
    model: result.model,
    analyzedAt: new Date().toISOString(),
  };

  try {
    await savedRef.set({
      userId: uid,
      report,
      createdAt: firebaseAdmin.firestore.FieldValue.serverTimestamp(),
    });
  } catch (error) {
    console.error("Saving result failed:", error.message);
  }
  timer.mark("save");

  // Lengths and numbers only: never the CV, the job or the report text.
  console.log("Analysis done", {
    model: result.model,
    modelsTried: result.tried.join(" -> "),
    // Why earlier attempts failed, e.g. "gemini-2.5-flash-lite: QUOTA (429)"
    failedAttempts: result.failedAttempts.join(", ") || "none",
    cvLength: cvText.length,
    jdLength: jdText.length,
    ms: result.ms,
    totalMs: Date.now() - startedAt,
    // Where the time went, in ms: login check, other checks, saved-report
    // check and monthly counter (one transaction), Gemini (all attempts),
    // saving the report. savedAndCounter and gemini run at the same time,
    // so the steps add up to more than totalMs.
    freshServer,
    steps: timer.steps,
    attempts: result.attempts,
    inputTokens: result.usage.inputTokens,
    outputTokens: result.usage.outputTokens,
    usedThisMonth: used,
  });

  return respond(200, {
    success: true,
    data: report,
    usage: { used, limit: MONTHLY_LIMIT, remaining: MONTHLY_LIMIT - used },
  });
};
