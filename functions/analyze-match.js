const { GoogleGenerativeAI } = require("@google/generative-ai");
const { getAdmin, getBearerToken } = require("./_shared/firebaseAdmin");

const MODEL_NAME = "gemini-2.5-flash-lite";
const MONTHLY_LIMIT = 30;
const MAX_TEXT_LENGTH = 30000;
// Analysis counts live in their own collection so that only this server
// function can change them (users can write their own users/{uid} document).
const USAGE_COLLECTION = "analysis_usage";

const ALLOWED_ORIGINS = ["https://jobna.app", "https://www.jobna.app"];
const DEV_ORIGINS = ["http://localhost:3000", "http://localhost:8888"];

let geminiModel = null;
function getModel() {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is not set");
  }
  if (!geminiModel) {
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    geminiModel = genAI.getGenerativeModel({ model: MODEL_NAME });
  }
  return geminiModel;
}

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

// Counts this analysis before Gemini is called, inside a transaction, so
// parallel requests cannot go over the limit. Returns the new count.
async function reserveAnalysis(firebaseAdmin, uid) {
  const db = firebaseAdmin.firestore();
  const ref = db.collection(USAGE_COLLECTION).doc(uid);
  const month = currentMonthKey();

  return db.runTransaction(async (transaction) => {
    const snap = await transaction.get(ref);
    const used = Number(snap.data()?.months?.[month]) || 0;
    if (used >= MONTHLY_LIMIT) {
      throw new LimitReachedError();
    }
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

exports.handler = async (event) => {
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
  try {
    const decoded = await firebaseAdmin.auth().verifyIdToken(idToken);
    uid = decoded.uid;
  } catch (error) {
    return respond(401, {
      success: false,
      error: "Your sign-in has expired. Please log in again.",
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

  let used;
  try {
    used = await reserveAnalysis(firebaseAdmin, uid);
  } catch (error) {
    if (error instanceof LimitReachedError) {
      return respond(429, {
        success: false,
        code: "LIMIT_REACHED",
        error: `You have used all ${MONTHLY_LIMIT} analyses for this month. Your limit resets on ${nextMonthLabel()}.`,
      });
    }
    console.error("Usage check failed:", error.message);
    return respond(500, {
      success: false,
      error: "Could not start the analysis. Please try again.",
    });
  }

  console.log("Analysis started", {
    cvLength: cvText.length,
    jdLength: jdText.length,
    usedThisMonth: used,
  });

  try {
    const analysisResult = await performAIAnalysis(getModel(), cvText, jdText);
    const hasScore =
      typeof analysisResult?.matchScore === "number" ||
      typeof analysisResult?.atsAnalysis?.overallScore === "number" ||
      typeof analysisResult?.keywordAnalysis?.score === "number";

    if (!hasScore) {
      await refundAnalysis(firebaseAdmin, uid);
      return respond(200, { success: false, error: "Analysis Failed" });
    }

    return respond(200, {
      success: true,
      data: analysisResult,
      usage: { used, limit: MONTHLY_LIMIT, remaining: MONTHLY_LIMIT - used },
    });
  } catch (error) {
    await refundAnalysis(firebaseAdmin, uid);
    const message = String(error?.message || "");
    console.error("AI analysis failed:", message);

    if (message === "AI output parse error") {
      return respond(200, {
        success: false,
        error: "The AI returned an unreadable answer. Please try again.",
      });
    }
    if (message.includes("GEMINI_API_KEY") || message.includes("API key")) {
      return respond(500, {
        success: false,
        error: "The analysis service is not configured. Please contact support.",
      });
    }
    if (message.includes("429") || message.toLowerCase().includes("quota")) {
      return respond(503, {
        success: false,
        error: "The analysis service is busy. Please try again in a few minutes.",
      });
    }
    return respond(500, {
      success: false,
      error: "The analysis could not be completed. Please try again.",
    });
  }
};

async function generateText(model, prompt) {
  const result = await model.generateContent(prompt);
  const response = await result.response;
  return response.text();
}

// Parses Gemini's JSON answer. Never logs the answer itself: it is built
// from the user's CV.
function parseJsonResponse(text) {
  const candidates = [
    text?.match(/\{[\s\S]*\}/)?.[0],
    text?.match(/```json\s*(\{[\s\S]*?\})\s*```/)?.[1],
  ].filter(Boolean);

  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate);
    } catch {
      // try the next candidate
    }
  }

  console.error("AI output parse error, answer length:", text?.length || 0);
  throw new Error("AI output parse error");
}

// AI-powered analysis using Gemini. Replaced in Phase 2.
async function performAIAnalysis(model, cvText, jdText) {
  const keywordPrompt = `Extract and compare ALL relevant technical and professional keywords from both the CV and Job Description. Be comprehensive - include all important terms, skills, technologies, and qualifications. There are NO limits on the number of keywords.

CV: ${cvText}
Job Description: ${jdText}

IMPORTANT: Return ONLY valid JSON. Do not include any text before or after the JSON. Start with { and end with }.

{
  "jobKeywords": ["keyword1", "keyword2", "keyword3", "..."],
  "cvKeywords": ["keyword1", "keyword2", "keyword3", "..."],
  "matchedKeywords": ["keyword1", "keyword2", "..."],
  "missingKeywords": ["keyword1", "keyword2", "..."],
  "matchPercentage": 75
}`;

  const experiencePrompt = `Analyze the experience match between this CV and job description. Extract years of experience and assess quality.

CV: ${cvText}
Job Description: ${jdText}

CRITICAL: Return ONLY valid JSON. No explanations, no markdown, no code blocks. Just pure JSON starting with { and ending with }.

{
  "experienceAnalysis": {
    "score": 75,
    "yearsRequired": 3,
    "yearsFound": 5,
    "quality": "Good experience in relevant field",
    "relevance": "Experience matches job requirements well",
    "specificMismatches": [],
    "overallAssessment": "Candidate has adequate experience for the role"
  }
}`;

  const contentPrompt = `Assess the CV content quality. Look for achievements, action verbs, and professional tone.

CV: ${cvText}

CRITICAL: Return ONLY valid JSON. No explanations, no markdown, no code blocks. Just pure JSON starting with { and ending with }.

{
  "contentQuality": {
    "score": 70,
    "achievements": "Good use of quantified achievements",
    "actionVerbs": "Effective action verb usage",
    "professionalTone": "Professional and clear language",
    "suggestions": ["Add more specific metrics", "Include more action verbs"],
    "geminiAnalysis": "Analysis completed successfully"
  }
}`;

  const keywordText = await generateText(model, keywordPrompt);

  let experienceText = null;
  try {
    experienceText = await generateText(model, experiencePrompt);
  } catch (error) {
    console.error("Experience analysis failed:", error.message);
  }

  let contentText = null;
  try {
    contentText = await generateText(model, contentPrompt);
  } catch (error) {
    console.error("Content quality analysis failed:", error.message);
  }

  const keywordAnalysis = parseJsonResponse(keywordText);
  const experienceAnalysis = experienceText
    ? parseJsonResponse(experienceText)
    : { experienceAnalysis: {} };
  const contentQualityAnalysis = contentText
    ? parseJsonResponse(contentText)
    : { contentQuality: {} };

  const uniqueTerms = (items) => {
    const seen = new Set();
    const unique = [];
    (Array.isArray(items) ? items : []).forEach((item) => {
      const label = String(item ?? "").trim();
      const key = label.toLowerCase();
      if (!key || seen.has(key)) return;
      seen.add(key);
      unique.push(label);
    });
    return unique;
  };

  const jobKeywords = uniqueTerms(keywordAnalysis.jobKeywords);
  const matchedKeywords = uniqueTerms(keywordAnalysis.matchedKeywords);
  const missingKeywords = uniqueTerms(keywordAnalysis.missingKeywords);
  const totalKeywords = jobKeywords.length;
  const foundCount =
    totalKeywords > 0
      ? Math.min(matchedKeywords.length, totalKeywords)
      : matchedKeywords.length;
  const matchPercentage =
    totalKeywords > 0
      ? Math.round((foundCount / totalKeywords) * 100)
      : keywordAnalysis.matchPercentage || 0;

  const scores = [
    matchPercentage || 0,
    experienceAnalysis.experienceAnalysis?.score || 0,
    contentQualityAnalysis.contentQuality?.score || 0,
  ].filter((score) => score > 0);

  const overallScore =
    scores.length > 0
      ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
      : 0;

  let grade = "F";
  if (overallScore >= 90) grade = "A+";
  else if (overallScore >= 85) grade = "A";
  else if (overallScore >= 80) grade = "A-";
  else if (overallScore >= 75) grade = "B+";
  else if (overallScore >= 70) grade = "B";
  else if (overallScore >= 65) grade = "B-";
  else if (overallScore >= 60) grade = "C+";
  else if (overallScore >= 55) grade = "C";
  else if (overallScore >= 50) grade = "C-";
  else if (overallScore >= 45) grade = "D+";
  else if (overallScore >= 40) grade = "D";
  else if (overallScore >= 35) grade = "D-";

  const recommendations = [];
  if (matchPercentage < 70) {
    recommendations.push({
      type: "important",
      title: "Improve Keyword Matching",
      description:
        "Include more relevant keywords from the job description to increase your ATS compatibility score.",
      impact: "High",
    });
  }
  if (experienceAnalysis.experienceAnalysis?.score < 70) {
    recommendations.push({
      type: "critical",
      title: "Address Experience Gaps",
      description:
        "Highlight more relevant experience or address missing requirements to better match the job description.",
      impact: "High",
    });
  }
  if (contentQualityAnalysis.contentQuality?.score < 70) {
    recommendations.push({
      type: "important",
      title: "Enhance Content Quality",
      description:
        "Improve content quality with quantified achievements and strong action verbs to make your CV more compelling.",
      impact: "Medium",
    });
  }

  const suggestions = contentQualityAnalysis.contentQuality?.suggestions;
  if (Array.isArray(suggestions)) {
    suggestions.forEach((suggestion, index) => {
      recommendations.push({
        type: "important",
        title: `Content Improvement ${index + 1}`,
        description: suggestion,
        impact: "Medium",
      });
    });
  }

  const exp = experienceAnalysis.experienceAnalysis || {};
  const cq = contentQualityAnalysis.contentQuality || {};
  const pickNumber = (value) =>
    typeof value === "number" && Number.isFinite(value) ? value : undefined;

  return {
    matchScore: overallScore,
    skillsMatch: matchedKeywords.slice(0, foundCount),
    missingSkills: missingKeywords,
    recommendations,
    assessment: `Your CV scored ${overallScore}% (Grade: ${grade}) for ATS compatibility. ${
      overallScore >= 80
        ? "Excellent! Your CV is well-optimized for ATS systems."
        : overallScore >= 60
        ? "Good, but there's room for improvement."
        : "Your CV needs significant improvements for better ATS compatibility."
    }`,
    keywordAnalysis: {
      score: matchPercentage,
      found: foundCount,
      total: totalKeywords,
      matches: matchedKeywords.slice(0, foundCount),
      description: `${foundCount} out of ${totalKeywords} keywords found`,
    },
    experienceAnalysis: exp,
    contentQualityAnalysis: cq,
    atsAnalysis: {
      overallScore,
      grade,
      breakdown: {
        keywordMatch: {
          score: matchPercentage,
          matched: foundCount,
          total: totalKeywords,
        },
        experienceMatch: {
          score: pickNumber(exp.score),
          yearsRequired: pickNumber(exp.yearsRequired),
          yearsFound: pickNumber(exp.yearsFound),
          candidate: pickNumber(exp.yearsFound),
          required: pickNumber(exp.yearsRequired),
          quality: exp.quality,
          relevance: exp.relevance,
        },
        educationMatch: {},
        format: {},
        contentQuality: {
          score: pickNumber(cq.score),
          achievements: cq.achievements,
          actionVerbs: cq.actionVerbs,
        },
      },
      recommendations,
    },
    modelUsed: MODEL_NAME,
    analysisTimestamp: new Date().toISOString(),
  };
}
