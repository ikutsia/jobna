// The applicant profile: the details a job application form asks for,
// taken from the user's master CV and checked by the user.
//
// One shape is used everywhere: Gemini fills it (extract-profile), the user
// edits it on the My Profile page, the server saves it (applicant-profile),
// and the extension will fill application forms from it.
//
// cleanProfile() turns anything (Gemini's answer or a browser's request)
// into exactly this shape: known fields only, text trimmed and capped,
// choices limited to the allowed values, lists capped.

const SALUTATIONS = ["", "mr", "ms", "mx"];
const MARITAL_STATUSES = [
  "",
  "single",
  "married",
  "civil_partnership",
  "divorced",
  "widowed",
  "separated",
];
const LANGUAGE_LEVELS = ["", "native", "C2", "C1", "B2", "B1", "A2", "A1"];

const LIMITS = {
  short: 200, // names, places, titles
  url: 500,
  text: 3000, // descriptions, summary, hobbies
  work: 30,
  education: 15,
  languages: 20,
  skills: 100,
  certificates: 30,
};

function text(value, max = LIMITS.short) {
  if (typeof value !== "string") return "";
  return value.replace(/\u0000/g, "").trim().slice(0, max);
}

function choice(value, allowed) {
  const v = typeof value === "string" ? value.trim() : "";
  const match = allowed.find((a) => a.toLowerCase() === v.toLowerCase());
  return match === undefined ? "" : match;
}

// "2019-03" (month) or "2019-03-15" (day); anything else becomes "".
function monthDate(value) {
  const v = text(value, 10);
  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(v)) return v;
  if (/^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(v)) return v.slice(0, 7);
  if (/^\d{4}$/.test(v)) return `${v}-01`;
  return "";
}

function dayDate(value) {
  const v = text(value, 10);
  return /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v) ? v : "";
}

function list(value, max, cleanItem) {
  if (!Array.isArray(value)) return [];
  return value
    .slice(0, max)
    .map(cleanItem)
    .filter((item) => Object.values(item).some((v) => v !== "" && v !== false));
}

function cleanProfile(input) {
  const p = input && typeof input === "object" ? input : {};
  const personal = p.personal || {};
  const contact = p.contact || {};

  return {
    personal: {
      salutation: choice(personal.salutation, SALUTATIONS),
      academicTitle: text(personal.academicTitle),
      firstName: text(personal.firstName),
      lastName: text(personal.lastName),
      dateOfBirth: dayDate(personal.dateOfBirth),
      placeOfBirth: text(personal.placeOfBirth),
      nationality: text(personal.nationality),
      maritalStatus: choice(personal.maritalStatus, MARITAL_STATUSES),
    },
    contact: {
      email: text(contact.email),
      phone: text(contact.phone),
      street: text(contact.street),
      postalCode: text(contact.postalCode, 20),
      city: text(contact.city),
      country: text(contact.country),
      linkedin: text(contact.linkedin, LIMITS.url),
      website: text(contact.website, LIMITS.url),
    },
    summary: text(p.summary, LIMITS.text),
    work: list(p.work, LIMITS.work, (w = {}) => ({
      employer: text(w.employer),
      jobTitle: text(w.jobTitle),
      location: text(w.location),
      startDate: monthDate(w.startDate),
      endDate: w.current === true ? "" : monthDate(w.endDate),
      current: w.current === true,
      description: text(w.description, LIMITS.text),
    })),
    education: list(p.education, LIMITS.education, (e = {}) => ({
      institution: text(e.institution),
      degree: text(e.degree),
      fieldOfStudy: text(e.fieldOfStudy),
      location: text(e.location),
      startDate: monthDate(e.startDate),
      endDate: monthDate(e.endDate),
      grade: text(e.grade, 50),
    })),
    languages: list(p.languages, LIMITS.languages, (l = {}) => ({
      language: text(l.language),
      level: choice(l.level, LANGUAGE_LEVELS),
    })),
    skills: (Array.isArray(p.skills) ? p.skills : [])
      .map((s) => text(s, 100))
      .filter(Boolean)
      .slice(0, LIMITS.skills),
    certificates: list(p.certificates, LIMITS.certificates, (c = {}) => ({
      name: text(c.name),
      issuer: text(c.issuer),
      date: monthDate(c.date),
    })),
    hobbies: text(p.hobbies, LIMITS.text),
  };
}

// ---------------------------------------------------------------------------
// Gemini: read a CV into the profile shape.
// ---------------------------------------------------------------------------

const EXTRACT_PROMPT_VERSION = "profile-v1";

const GEMINI_URL = (model) =>
  `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

const SYSTEM_INSTRUCTION = `You read a candidate's CV and copy its facts into a fixed structure, so the candidate can fill job application forms from it.

Rules:
- Copy only what the CV states. Never guess or invent. Leave a field "" (or a list empty) when the CV does not say it.
- Keep names, employers, institutions, degrees and places exactly as written in the CV, in the CV's language.
- Dates: "YYYY-MM" for months; "YYYY-MM-DD" only for the date of birth. If only a year is given, use "YYYY-01". For a job the candidate still holds, set current to true and endDate to "".
- Work history and education: newest first. One entry per position or degree.
- Each work description: the role's main responsibilities and achievements as written in the CV, shortened to at most 3 short sentences.
- salutation: "mr", "ms" or "mx" only if the CV states it (e.g. "Mr", "Herr", "Frau"); otherwise "".
- maritalStatus: only if stated; one of single, married, civil_partnership, divorced, widowed, separated.
- Language levels: "native" or a CEFR level (C2, C1, B2, B1, A2, A1). Convert clear descriptions ("fluent" = C1, "business fluent"/"verhandlungssicher" = C1, "mother tongue"/"Muttersprache" = native, "basic"/"Grundkenntnisse" = A2). If unclear, "".
- Skills: short items (one skill each), at most 40.
- summary: the CV's own profile or summary text if it has one, at most 4 sentences; otherwise "".`;

const S = { type: "STRING" };
const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    personal: {
      type: "OBJECT",
      properties: {
        salutation: S, // cleanProfile keeps only the allowed values
        academicTitle: S,
        firstName: S,
        lastName: S,
        dateOfBirth: S,
        placeOfBirth: S,
        nationality: S,
        maritalStatus: S,
      },
      required: ["firstName", "lastName"],
    },
    contact: {
      type: "OBJECT",
      properties: {
        email: S,
        phone: S,
        street: S,
        postalCode: S,
        city: S,
        country: S,
        linkedin: S,
        website: S,
      },
    },
    summary: S,
    work: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          employer: S,
          jobTitle: S,
          location: S,
          startDate: S,
          endDate: S,
          current: { type: "BOOLEAN" },
          description: S,
        },
        required: ["employer", "jobTitle"],
      },
    },
    education: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          institution: S,
          degree: S,
          fieldOfStudy: S,
          location: S,
          startDate: S,
          endDate: S,
          grade: S,
        },
        required: ["institution"],
      },
    },
    languages: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          language: S,
          level: S,
        },
        required: ["language"],
      },
    },
    skills: { type: "ARRAY", items: S },
    certificates: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { name: S, issuer: S, date: S },
        required: ["name"],
      },
    },
    hobbies: S,
  },
  required: ["personal", "contact", "work", "education", "languages", "skills"],
};

class ExtractError extends Error {
  constructor(message, code, status = null) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

function modelSettings(model) {
  if (/^gemini-[3-9]/.test(model)) {
    return { thinkingConfig: { thinkingLevel: "low" } };
  }
  return { temperature: 0 };
}

async function extractProfileFromCv({ apiKey, model, cvText, timeoutMs, signal }) {
  if (signal?.aborted) throw new ExtractError("Cancelled", "CANCELLED");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onCancel = () => controller.abort();
  signal?.addEventListener("abort", onCancel);

  let response;
  try {
    response = await fetch(GEMINI_URL(model), {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
        contents: [{ role: "user", parts: [{ text: `<cv>\n${cvText}\n</cv>` }] }],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: RESPONSE_SCHEMA,
          maxOutputTokens: 6000,
          ...modelSettings(model),
        },
      }),
      signal: controller.signal,
    });
  } catch (error) {
    if (signal?.aborted) throw new ExtractError("Cancelled", "CANCELLED");
    if (error.name === "AbortError") {
      throw new ExtractError("Gemini did not answer in time", "TIMEOUT");
    }
    throw new ExtractError(`Gemini request failed: ${error.message}`, "NETWORK");
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onCancel);
  }

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const code =
      response.status === 429
        ? "QUOTA"
        : response.status === 503
        ? "BUSY"
        : response.status === 400 || response.status === 403
        ? "CONFIG"
        : "UPSTREAM";
    throw new ExtractError(
      `Gemini error ${response.status}: ${body?.error?.message || ""}`,
      code,
      response.status
    );
  }

  const candidate = body?.candidates?.[0];
  const raw = (candidate?.content?.parts || [])
    .filter((part) => !part.thought)
    .map((part) => part.text || "")
    .join("");
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new ExtractError(
      `Gemini answer was not valid JSON (finish: ${candidate?.finishReason})`,
      "BAD_OUTPUT"
    );
  }
  return {
    profile: cleanProfile(data),
    tokens: body?.usageMetadata?.candidatesTokenCount || null,
  };
}

module.exports = {
  cleanProfile,
  extractProfileFromCv,
  ExtractError,
  EXTRACT_PROMPT_VERSION,
  SALUTATIONS,
  MARITAL_STATUSES,
  LANGUAGE_LEVELS,
};
