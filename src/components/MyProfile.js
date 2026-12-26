import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { extractTextFromFile, validateFile } from "../utils/textExtractor";
import {
  getApplicantProfile,
  saveApplicantProfile,
  deleteApplicantProfile,
  extractApplicantProfile,
} from "../firebase/firestore";

// Keep in step with functions/_shared/applicantProfile.js
const SALUTATIONS = [
  ["", "—"],
  ["mr", "Mr"],
  ["ms", "Ms"],
  ["mx", "Mx / diverse"],
];
const MARITAL_STATUSES = [
  ["", "Prefer not to say"],
  ["single", "Single"],
  ["married", "Married"],
  ["civil_partnership", "Civil partnership"],
  ["divorced", "Divorced"],
  ["widowed", "Widowed"],
  ["separated", "Separated"],
];
const LANGUAGE_LEVELS = [
  ["", "—"],
  ["native", "Native"],
  ["C2", "C2 (proficient)"],
  ["C1", "C1 (advanced)"],
  ["B2", "B2 (upper intermediate)"],
  ["B1", "B1 (intermediate)"],
  ["A2", "A2 (elementary)"],
  ["A1", "A1 (beginner)"],
];

const EMPTY_WORK = {
  employer: "",
  jobTitle: "",
  location: "",
  startDate: "",
  endDate: "",
  current: false,
  description: "",
};
const EMPTY_EDUCATION = {
  institution: "",
  degree: "",
  fieldOfStudy: "",
  location: "",
  startDate: "",
  endDate: "",
  grade: "",
};
const EMPTY_LANGUAGE = { language: "", level: "" };
const EMPTY_CERTIFICATE = { name: "", issuer: "", date: "" };

const EMPTY_PROFILE = {
  personal: {
    salutation: "",
    academicTitle: "",
    firstName: "",
    lastName: "",
    dateOfBirth: "",
    placeOfBirth: "",
    nationality: "",
    maritalStatus: "",
  },
  contact: {
    email: "",
    phone: "",
    street: "",
    postalCode: "",
    city: "",
    country: "",
    linkedin: "",
    website: "",
  },
  summary: "",
  work: [],
  education: [],
  languages: [],
  skills: [],
  certificates: [],
  hobbies: "",
};

// Fills any missing field, so the form never sees undefined.
function withDefaults(profile) {
  const p = profile || {};
  return {
    ...EMPTY_PROFILE,
    ...p,
    personal: { ...EMPTY_PROFILE.personal, ...(p.personal || {}) },
    contact: { ...EMPTY_PROFILE.contact, ...(p.contact || {}) },
    work: (p.work || []).map((w) => ({ ...EMPTY_WORK, ...w })),
    education: (p.education || []).map((e) => ({ ...EMPTY_EDUCATION, ...e })),
    languages: (p.languages || []).map((l) => ({ ...EMPTY_LANGUAGE, ...l })),
    certificates: (p.certificates || []).map((c) => ({
      ...EMPTY_CERTIFICATE,
      ...c,
    })),
    skills: p.skills || [],
  };
}

const INPUT_CLASS =
  "w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent";

function Field({ label, hint, children, className = "" }) {
  return (
    <label className={`block ${className}`}>
      <span className="block text-sm font-medium text-gray-700 mb-1">
        {label}
      </span>
      {children}
      {hint && <span className="block text-xs text-gray-500 mt-1">{hint}</span>}
    </label>
  );
}

function TextInput({ value, onChange, type = "text", ...rest }) {
  return (
    <input
      type={type}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={INPUT_CLASS}
      {...rest}
    />
  );
}

function Select({ value, onChange, options }) {
  return (
    <select
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={`${INPUT_CLASS} bg-white`}
    >
      {options.map(([v, label]) => (
        <option key={v} value={v}>
          {label}
        </option>
      ))}
    </select>
  );
}

function TextArea({ value, onChange, rows = 3, ...rest }) {
  return (
    <textarea
      value={value}
      onChange={(event) => onChange(event.target.value)}
      rows={rows}
      className={INPUT_CLASS}
      {...rest}
    />
  );
}

function Card({ title, description, children, action }) {
  return (
    <section className="bg-white rounded-lg shadow-lg p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h2 className="text-xl font-semibold text-gray-900">{title}</h2>
          {description && (
            <p className="text-sm text-gray-600 mt-1">{description}</p>
          )}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function AddButton({ onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="border border-blue-600 text-blue-700 hover:bg-blue-50 font-semibold px-4 py-2 rounded-lg text-sm transition-colors"
    >
      + {children}
    </button>
  );
}

// Move up / move down / remove controls for one list entry.
function EntryControls({ index, count, onMove, onRemove, label }) {
  const small =
    "px-2 py-1 text-sm rounded border border-gray-300 text-gray-700 hover:bg-gray-100 disabled:opacity-40 disabled:hover:bg-transparent";
  return (
    <div className="flex gap-2">
      <button
        type="button"
        className={small}
        onClick={() => onMove(index, -1)}
        disabled={index === 0}
        aria-label={`Move ${label} up`}
        title="Move up"
      >
        ↑
      </button>
      <button
        type="button"
        className={small}
        onClick={() => onMove(index, 1)}
        disabled={index === count - 1}
        aria-label={`Move ${label} down`}
        title="Move down"
      >
        ↓
      </button>
      <button
        type="button"
        className="px-2 py-1 text-sm rounded border border-red-300 text-red-700 hover:bg-red-50"
        onClick={() => onRemove(index)}
      >
        Remove
      </button>
    </div>
  );
}

function MyProfile() {
  const { user, loading } = useAuth();
  const [profile, setProfile] = useState(EMPTY_PROFILE);
  const [savedInfo, setSavedInfo] = useState({ exists: false, updatedAt: null });
  const [cvFileName, setCvFileName] = useState("");
  const [extractionsLeft, setExtractionsLeft] = useState(null);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [loadError, setLoadError] = useState("");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null); // { kind, text }
  const [reading, setReading] = useState(false);
  const [newCv, setNewCv] = useState(null); // { text, fileName } after Create from CV
  const [skillDraft, setSkillDraft] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (loading || !user) return;
    let cancelled = false;
    (async () => {
      const result = await getApplicantProfile(user);
      if (cancelled) return;
      if (!result.success) {
        setLoadError(result.error);
        setStatus("error");
        return;
      }
      setProfile(withDefaults(result.profile));
      setSavedInfo({ exists: !!result.profile, updatedAt: result.updatedAt });
      setCvFileName(result.cvFileName || "");
      setExtractionsLeft(result.extractionsLeft);
      setStatus("ready");
    })();
    return () => {
      cancelled = true;
    };
  }, [user, loading]);

  // Warn before leaving the page with unsaved changes.
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const update = (changer) => {
    setProfile((current) => changer(current));
    setDirty(true);
    setMessage(null);
  };

  const setGroupField = (group, field) => (value) =>
    update((p) => ({ ...p, [group]: { ...p[group], [field]: value } }));

  const setTopField = (field) => (value) =>
    update((p) => ({ ...p, [field]: value }));

  const setListField = (list, index, field) => (value) =>
    update((p) => ({
      ...p,
      [list]: p[list].map((item, i) =>
        i === index ? { ...item, [field]: value } : item
      ),
    }));

  const addEntry = (list, empty) =>
    update((p) => ({ ...p, [list]: [...p[list], { ...empty }] }));

  const removeEntry = (list) => (index) =>
    update((p) => ({ ...p, [list]: p[list].filter((_, i) => i !== index) }));

  const moveEntry = (list) => (index, step) =>
    update((p) => {
      const items = [...p[list]];
      const target = index + step;
      if (target < 0 || target >= items.length) return p;
      [items[index], items[target]] = [items[target], items[index]];
      return { ...p, [list]: items };
    });

  const addSkills = () => {
    const items = skillDraft
      .split(/[,;\n]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!items.length) return;
    update((p) => ({
      ...p,
      skills: [...p.skills, ...items.filter((s) => !p.skills.includes(s))],
    }));
    setSkillDraft("");
  };

  const handleCvFile = async (file) => {
    if (!file) return;
    setMessage(null);
    const hasContent =
      dirty ||
      savedInfo.exists ||
      profile.personal.firstName ||
      profile.work.length > 0;
    if (
      hasContent &&
      !window.confirm(
        "Replace what's in the form with the details read from this CV?\n\nYour saved profile only changes when you click Save."
      )
    ) {
      return;
    }

    setReading(true);
    try {
      validateFile(file);
      const cvText = (await extractTextFromFile(file)).trim();
      const result = await extractApplicantProfile(user, cvText);
      if (typeof result.extractionsLeft === "number") {
        setExtractionsLeft(result.extractionsLeft);
      }
      if (!result.success) {
        setMessage({ kind: "error", text: result.error });
        return;
      }
      setProfile(withDefaults(result.profile));
      setNewCv({ text: cvText, fileName: file.name });
      setDirty(true);
      setMessage({
        kind: "info",
        text: "We've filled the form from your CV. Please check every section, add what's missing (for example your date of birth or nationality), then click Save.",
      });
    } catch (error) {
      setMessage({ kind: "error", text: error.message });
    } finally {
      setReading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    const result = await saveApplicantProfile(user, {
      profile,
      ...(newCv ? { cvText: newCv.text, cvFileName: newCv.fileName } : {}),
    });
    setSaving(false);
    if (!result.success) {
      setMessage({ kind: "error", text: result.error });
      return;
    }
    if (newCv) setCvFileName(newCv.fileName);
    setNewCv(null);
    setDirty(false);
    setSavedInfo({ exists: true, updatedAt: result.updatedAt });
    setMessage({ kind: "success", text: "Your profile is saved." });
  };

  const handleDelete = async () => {
    setConfirmDelete(false);
    setSaving(true);
    const result = await deleteApplicantProfile(user);
    setSaving(false);
    if (!result.success) {
      setMessage({ kind: "error", text: result.error });
      return;
    }
    setProfile(EMPTY_PROFILE);
    setSavedInfo({ exists: false, updatedAt: null });
    setCvFileName("");
    setNewCv(null);
    setDirty(false);
    setMessage({ kind: "success", text: "Your profile has been deleted." });
  };

  if (loading || (user && status === "loading")) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 text-center text-gray-600">
        Loading your profile…
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <h1 className="text-3xl font-bold text-gray-900 mb-4">My Profile</h1>
        <p className="text-gray-700 mb-6">
          Please log in to create and edit your profile.
        </p>
        <Link
          to="/login"
          className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 px-6 rounded-lg"
        >
          Log in
        </Link>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <h1 className="text-3xl font-bold text-gray-900 mb-4">My Profile</h1>
        <p className="text-red-700">{loadError}</p>
      </div>
    );
  }

  const { personal, contact } = profile;
  const messageClass = {
    error: "bg-red-50 border-red-300 text-red-800",
    success: "bg-green-50 border-green-300 text-green-800",
    info: "bg-blue-50 border-blue-300 text-blue-900",
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 pb-32 space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">My Profile</h1>
        <p className="text-gray-600 mt-2">
          The details job application forms usually ask for. Jobna will use
          them to fill in application forms for you. Only you can see them.
        </p>
      </div>

      {/* Create from CV */}
      <Card
        title="Create from your CV"
        description="Upload your master CV (PDF or Word). Jobna reads it and fills the form below for you to check."
      >
        <div className="flex flex-wrap items-center gap-4">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.doc,.docx,.txt"
            className="hidden"
            onChange={(event) => handleCvFile(event.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={reading || extractionsLeft === 0}
            className="bg-orange-600 hover:bg-orange-700 disabled:bg-gray-400 text-white font-semibold px-5 py-2 rounded-lg transition-colors"
          >
            {reading ? "Reading your CV…" : "Upload CV"}
          </button>
          <span className="text-sm text-gray-600">
            {extractionsLeft === null
              ? ""
              : extractionsLeft === 0
              ? "You've used this month's CV readings. You can still edit by hand."
              : `${extractionsLeft} CV reading${
                  extractionsLeft === 1 ? "" : "s"
                } left this month.`}
          </span>
        </div>
        {(newCv?.fileName || cvFileName) && (
          <p className="text-sm text-gray-500 mt-3">
            {newCv
              ? `Read from ${newCv.fileName} (not saved yet)`
              : `Last CV: ${cvFileName}`}
          </p>
        )}
      </Card>

      {message && (
        <div
          role={message.kind === "error" ? "alert" : "status"}
          className={`border rounded-lg px-4 py-3 ${messageClass[message.kind]}`}
        >
          {message.text}
        </div>
      )}

      {/* Personal details */}
      <Card
        title="Personal details"
        description="German and many European forms ask for these. CVs often leave them out, so please fill them in yourself."
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Field label="Salutation">
            <Select
              value={personal.salutation}
              onChange={setGroupField("personal", "salutation")}
              options={SALUTATIONS}
            />
          </Field>
          <Field label="Academic title" hint="e.g. Dr., Prof.">
            <TextInput
              value={personal.academicTitle}
              onChange={setGroupField("personal", "academicTitle")}
            />
          </Field>
          <div className="hidden md:block" />
          <Field label="First name">
            <TextInput
              value={personal.firstName}
              onChange={setGroupField("personal", "firstName")}
              autoComplete="given-name"
            />
          </Field>
          <Field label="Last name">
            <TextInput
              value={personal.lastName}
              onChange={setGroupField("personal", "lastName")}
              autoComplete="family-name"
            />
          </Field>
          <Field label="Date of birth">
            <TextInput
              type="date"
              value={personal.dateOfBirth}
              onChange={setGroupField("personal", "dateOfBirth")}
            />
          </Field>
          <Field label="Place of birth">
            <TextInput
              value={personal.placeOfBirth}
              onChange={setGroupField("personal", "placeOfBirth")}
            />
          </Field>
          <Field label="Nationality" hint="e.g. Georgian, German">
            <TextInput
              value={personal.nationality}
              onChange={setGroupField("personal", "nationality")}
            />
          </Field>
          <Field label="Marital status">
            <Select
              value={personal.maritalStatus}
              onChange={setGroupField("personal", "maritalStatus")}
              options={MARITAL_STATUSES}
            />
          </Field>
        </div>
      </Card>

      {/* Contact */}
      <Card title="Contact details">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Email">
            <TextInput
              type="email"
              value={contact.email}
              onChange={setGroupField("contact", "email")}
              autoComplete="email"
            />
          </Field>
          <Field label="Phone" hint="With country code, e.g. +49 151 2345678">
            <TextInput
              type="tel"
              value={contact.phone}
              onChange={setGroupField("contact", "phone")}
              autoComplete="tel"
            />
          </Field>
          <Field label="Street and house number" className="md:col-span-2">
            <TextInput
              value={contact.street}
              onChange={setGroupField("contact", "street")}
              autoComplete="street-address"
            />
          </Field>
          <Field label="Postcode">
            <TextInput
              value={contact.postalCode}
              onChange={setGroupField("contact", "postalCode")}
              autoComplete="postal-code"
            />
          </Field>
          <Field label="City">
            <TextInput
              value={contact.city}
              onChange={setGroupField("contact", "city")}
              autoComplete="address-level2"
            />
          </Field>
          <Field label="Country">
            <TextInput
              value={contact.country}
              onChange={setGroupField("contact", "country")}
              autoComplete="country-name"
            />
          </Field>
          <div className="hidden md:block" />
          <Field label="LinkedIn profile">
            <TextInput
              type="url"
              value={contact.linkedin}
              onChange={setGroupField("contact", "linkedin")}
              placeholder="https://www.linkedin.com/in/…"
            />
          </Field>
          <Field label="Website">
            <TextInput
              type="url"
              value={contact.website}
              onChange={setGroupField("contact", "website")}
            />
          </Field>
        </div>
      </Card>

      {/* Summary */}
      <Card title="Profile summary" description="A few sentences about you, as on your CV.">
        <TextArea
          value={profile.summary}
          onChange={setTopField("summary")}
          rows={4}
        />
      </Card>

      {/* Work history */}
      <Card
        title={`Work history (${profile.work.length})`}
        description="Newest first. Use the arrows to change the order."
        action={<AddButton onClick={() => addEntry("work", EMPTY_WORK)}>Add job</AddButton>}
      >
        {profile.work.length === 0 && (
          <p className="text-gray-500 text-sm">No jobs added yet.</p>
        )}
        <div className="space-y-4">
          {profile.work.map((w, i) => (
            <div key={i} className="border border-gray-200 rounded-lg p-4 bg-gray-50">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <span className="font-semibold text-gray-800">
                  {w.jobTitle || w.employer || `Job ${i + 1}`}
                </span>
                <EntryControls
                  index={i}
                  count={profile.work.length}
                  onMove={moveEntry("work")}
                  onRemove={removeEntry("work")}
                  label="job"
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Field label="Job title">
                  <TextInput value={w.jobTitle} onChange={setListField("work", i, "jobTitle")} />
                </Field>
                <Field label="Employer">
                  <TextInput value={w.employer} onChange={setListField("work", i, "employer")} />
                </Field>
                <Field label="Location">
                  <TextInput value={w.location} onChange={setListField("work", i, "location")} />
                </Field>
                <div className="grid grid-cols-2 gap-4">
                  <Field label="From">
                    <TextInput
                      type="month"
                      value={w.startDate}
                      onChange={setListField("work", i, "startDate")}
                    />
                  </Field>
                  <Field label="To">
                    <TextInput
                      type="month"
                      value={w.current ? "" : w.endDate}
                      onChange={setListField("work", i, "endDate")}
                      disabled={w.current}
                    />
                  </Field>
                </div>
                <label className="flex items-center gap-2 text-sm text-gray-700 md:col-span-2">
                  <input
                    type="checkbox"
                    checked={w.current}
                    onChange={(event) =>
                      setListField("work", i, "current")(event.target.checked)
                    }
                  />
                  I currently work here
                </label>
                <Field label="Description" className="md:col-span-2">
                  <TextArea
                    value={w.description}
                    onChange={setListField("work", i, "description")}
                    rows={3}
                  />
                </Field>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Education */}
      <Card
        title={`Education (${profile.education.length})`}
        description="Newest first."
        action={
          <AddButton onClick={() => addEntry("education", EMPTY_EDUCATION)}>
            Add education
          </AddButton>
        }
      >
        {profile.education.length === 0 && (
          <p className="text-gray-500 text-sm">No education added yet.</p>
        )}
        <div className="space-y-4">
          {profile.education.map((e, i) => (
            <div key={i} className="border border-gray-200 rounded-lg p-4 bg-gray-50">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <span className="font-semibold text-gray-800">
                  {e.degree || e.institution || `Education ${i + 1}`}
                </span>
                <EntryControls
                  index={i}
                  count={profile.education.length}
                  onMove={moveEntry("education")}
                  onRemove={removeEntry("education")}
                  label="education"
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Field label="University / school">
                  <TextInput
                    value={e.institution}
                    onChange={setListField("education", i, "institution")}
                  />
                </Field>
                <Field label="Location">
                  <TextInput
                    value={e.location}
                    onChange={setListField("education", i, "location")}
                  />
                </Field>
                <Field label="Degree" hint="e.g. Master of Arts, PhD">
                  <TextInput
                    value={e.degree}
                    onChange={setListField("education", i, "degree")}
                  />
                </Field>
                <Field label="Field of study">
                  <TextInput
                    value={e.fieldOfStudy}
                    onChange={setListField("education", i, "fieldOfStudy")}
                  />
                </Field>
                <div className="grid grid-cols-2 gap-4">
                  <Field label="From">
                    <TextInput
                      type="month"
                      value={e.startDate}
                      onChange={setListField("education", i, "startDate")}
                    />
                  </Field>
                  <Field label="To (graduation)">
                    <TextInput
                      type="month"
                      value={e.endDate}
                      onChange={setListField("education", i, "endDate")}
                    />
                  </Field>
                </div>
                <Field label="Grade" hint="Optional">
                  <TextInput
                    value={e.grade}
                    onChange={setListField("education", i, "grade")}
                  />
                </Field>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Languages */}
      <Card
        title="Languages"
        action={
          <AddButton onClick={() => addEntry("languages", EMPTY_LANGUAGE)}>
            Add language
          </AddButton>
        }
      >
        {profile.languages.length === 0 && (
          <p className="text-gray-500 text-sm">No languages added yet.</p>
        )}
        <div className="space-y-3">
          {profile.languages.map((l, i) => (
            <div key={i} className="grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-3 items-end">
              <Field label="Language">
                <TextInput
                  value={l.language}
                  onChange={setListField("languages", i, "language")}
                />
              </Field>
              <Field label="Level">
                <Select
                  value={l.level}
                  onChange={setListField("languages", i, "level")}
                  options={LANGUAGE_LEVELS}
                />
              </Field>
              <EntryControls
                index={i}
                count={profile.languages.length}
                onMove={moveEntry("languages")}
                onRemove={removeEntry("languages")}
                label="language"
              />
            </div>
          ))}
        </div>
      </Card>

      {/* Skills */}
      <Card title={`Skills (${profile.skills.length})`}>
        <div className="flex flex-wrap gap-2 mb-4">
          {profile.skills.length === 0 && (
            <p className="text-gray-500 text-sm">No skills added yet.</p>
          )}
          {profile.skills.map((skill) => (
            <span
              key={skill}
              className="inline-flex items-center gap-1 bg-blue-50 text-blue-800 border border-blue-200 rounded-full px-3 py-1 text-sm"
            >
              {skill}
              <button
                type="button"
                onClick={() =>
                  update((p) => ({
                    ...p,
                    skills: p.skills.filter((s) => s !== skill),
                  }))
                }
                className="ml-1 text-blue-600 hover:text-red-600"
                aria-label={`Remove ${skill}`}
              >
                ×
              </button>
            </span>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={skillDraft}
            onChange={(event) => setSkillDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addSkills();
              }
            }}
            placeholder="Add a skill (separate several with commas)"
            className={INPUT_CLASS}
          />
          <button
            type="button"
            onClick={addSkills}
            className="border border-blue-600 text-blue-700 hover:bg-blue-50 font-semibold px-4 py-2 rounded-lg text-sm whitespace-nowrap"
          >
            Add
          </button>
        </div>
      </Card>

      {/* Certificates */}
      <Card
        title="Certificates"
        action={
          <AddButton onClick={() => addEntry("certificates", EMPTY_CERTIFICATE)}>
            Add certificate
          </AddButton>
        }
      >
        {profile.certificates.length === 0 && (
          <p className="text-gray-500 text-sm">No certificates added yet.</p>
        )}
        <div className="space-y-3">
          {profile.certificates.map((c, i) => (
            <div key={i} className="grid grid-cols-1 md:grid-cols-[2fr_2fr_1fr_auto] gap-3 items-end">
              <Field label="Certificate">
                <TextInput value={c.name} onChange={setListField("certificates", i, "name")} />
              </Field>
              <Field label="Issued by">
                <TextInput
                  value={c.issuer}
                  onChange={setListField("certificates", i, "issuer")}
                />
              </Field>
              <Field label="Date">
                <TextInput
                  type="month"
                  value={c.date}
                  onChange={setListField("certificates", i, "date")}
                />
              </Field>
              <EntryControls
                index={i}
                count={profile.certificates.length}
                onMove={moveEntry("certificates")}
                onRemove={removeEntry("certificates")}
                label="certificate"
              />
            </div>
          ))}
        </div>
      </Card>

      {/* Hobbies */}
      <Card title="Hobbies and interests" description="Optional. Some forms ask for them.">
        <TextArea value={profile.hobbies} onChange={setTopField("hobbies")} rows={2} />
      </Card>

      {/* Delete */}
      {savedInfo.exists && (
        <Card
          title="Delete my profile"
          description="Removes your saved profile and the CV text saved with it. Your Job Tracker is not affected."
        >
          {confirmDelete ? (
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-gray-800">Delete your profile for good?</span>
              <button
                type="button"
                onClick={handleDelete}
                className="bg-red-600 hover:bg-red-700 text-white font-semibold px-4 py-2 rounded-lg"
              >
                Yes, delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="border border-gray-300 hover:bg-gray-100 px-4 py-2 rounded-lg"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="border border-red-300 text-red-700 hover:bg-red-50 font-semibold px-4 py-2 rounded-lg"
            >
              Delete this profile
            </button>
          )}
        </Card>
      )}

      {/* Save bar, always visible at the bottom of the screen */}
      <div className="fixed bottom-0 inset-x-0 bg-white border-t border-gray-200 shadow-[0_-4px_12px_rgba(0,0,0,0.06)] z-30">
        <div className="max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm text-gray-600">
            {dirty
              ? "You have unsaved changes."
              : savedInfo.updatedAt
              ? `Saved ${new Date(savedInfo.updatedAt).toLocaleString()}`
              : "Not saved yet."}
          </span>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || reading || !dirty}
            className="bg-green-600 hover:bg-green-700 disabled:bg-gray-400 text-white font-semibold px-8 py-2 rounded-lg transition-colors"
          >
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default MyProfile;
