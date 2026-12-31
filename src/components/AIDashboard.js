import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase/config";
import {
  subscribeUserJobLeads,
  updateUserJobLeadFolder,
  deleteUserJobLead,
  createManualJobLead,
  updateJobLeadDetails,
  saveJobLeadCoverLetter,
  uploadJobLeadCv,
  getJobLeadCvUrl,
  removeJobLeadCv,
} from "../firebase/firestore";
import {
  JOB_LEAD_FOLDERS,
  countLeadsInFolder,
  getLeadFolder,
  getNextFolderId,
} from "../utils/jobLeadFolders";
import { getLeadTicketLabel, parseLeadTicketNumber } from "../utils/jobLeadTickets";
import { buildLeadDocx, leadDocxFilename } from "../utils/leadDocx";

// Remembers the chosen view (grid or table) between visits.
const VIEW_STORAGE_KEY = "jobna.dashboardView";
// The "All" folder tab: a view-everything filter, not a real folder.
const ALL_FOLDER_ID = "all";

// A clickable cell in the job table: fills the cell, looks like text, and
// shows a light blue background on hover or keyboard focus.
const TABLE_LINK_CLASS =
  "block w-full h-full px-2 py-1 text-left cursor-pointer hover:bg-blue-50 hover:text-blue-700 focus:outline-none focus-visible:bg-blue-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-400";

function getLeadTitle(lead) {
  return lead.title || lead.jobTitle || lead.position || "Untitled job lead";
}

function getLeadCompany(lead) {
  return lead.company || lead.companyName || lead.organization || "";
}

function getLeadDescription(lead) {
  return (
    lead.description ||
    lead.jobDescription ||
    lead.fullDescription ||
    lead.summary ||
    ""
  );
}

function downloadLeadAsWord(lead) {
  const leadForFile = {
    ...lead,
    title: getLeadTitle(lead),
    company: getLeadCompany(lead),
    sourceUrl: lead.sourceUrl || lead.url || "",
    description: getLeadDescription(lead),
  };
  const blob = new Blob([buildLeadDocx(leadForFile)], {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = leadDocxFilename(leadForFile);
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Milliseconds for sorting; 0 when the date is missing or unreadable.
function leadMillis(value) {
  if (!value) return 0;
  if (typeof value.toDate === "function") return value.toDate().getTime();
  const parsed = new Date(value).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

const FOLDER_SORTS = [
  { id: "newest", label: "Newest first" },
  { id: "oldest", label: "Oldest first" },
  { id: "company", label: "Company A–Z" },
  { id: "ticket", label: "Ticket number" },
];

function sortLeads(leads, sortId) {
  const sorted = [...leads];
  if (sortId === "company") {
    sorted.sort((a, b) =>
      (getLeadCompany(a) || "").localeCompare(getLeadCompany(b) || "", undefined, {
        sensitivity: "base",
      })
    );
  } else if (sortId === "ticket") {
    sorted.sort((a, b) => {
      const ticketA = parseLeadTicketNumber(a.ticketNumber);
      const ticketB = parseLeadTicketNumber(b.ticketNumber);
      if (ticketA == null && ticketB == null) return 0;
      if (ticketA == null) return 1;
      if (ticketB == null) return -1;
      return ticketA - ticketB;
    });
  } else {
    const direction = sortId === "oldest" ? 1 : -1;
    sorted.sort(
      (a, b) => direction * (leadMillis(a.createdAt) - leadMillis(b.createdAt))
    );
  }
  return sorted;
}

function leadMatchesQuery(lead, query) {
  const text = query.trim().toLowerCase();
  if (!text) return true;
  return [
    getLeadTitle(lead),
    getLeadCompany(lead),
    getLeadTicketLabel(lead),
    getLeadFolderLabel(lead),
    getLeadSourceLabel(lead),
  ]
    .filter(Boolean)
    .some((value) => value.toLowerCase().includes(text));
}

function ArrowUpIcon() {
  return (
    <svg
      className="w-5 h-5"
      fill="none"
      stroke="currentColor"
      viewBox="0 0 20 20"
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 18V3" />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8l6-6 6 6" />
    </svg>
  );
}

function ArrowRightIcon() {
  return (
    <svg
      className="w-7 h-5"
      fill="none"
      stroke="currentColor"
      viewBox="0 0 32 20"
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2 10h22" />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 4l8 6-8 6" />
    </svg>
  );
}

function DotsIcon() {
  return (
    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="4" cy="10" r="1.8" />
      <circle cx="10" cy="10" r="1.8" />
      <circle cx="16" cy="10" r="1.8" />
    </svg>
  );
}

// A small icon button with a dark tooltip under it.
function CardIconButton({ label, onClick, className = "", children }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`group relative rounded p-1 transition-colors ${className}`}
    >
      {children}
      <span className="pointer-events-none absolute right-0 top-full z-30 mt-1 whitespace-nowrap rounded bg-gray-900 px-2 py-1 text-xs font-normal text-white opacity-0 group-hover:opacity-100">
        {label}
      </span>
    </button>
  );
}

// The "⋯" menu on a card: the less frequent actions.
function LeadMenu({ lead, onOpen, onMoveTo, onDelete }) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);
  const currentFolder = getLeadFolder(lead);
  const sourceUrl = lead.sourceUrl || lead.url;

  useEffect(() => {
    if (!open) return undefined;
    const handlePointer = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const handleKey = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handlePointer);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handlePointer);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const choose = (action) => () => {
    setOpen(false);
    action();
  };

  const itemClass =
    "block w-full px-3 py-2 text-left text-gray-700 hover:bg-gray-100 focus:bg-gray-100 focus:outline-none";

  return (
    <div ref={menuRef} className="relative">
      <CardIconButton
        label="More actions"
        onClick={() => setOpen((value) => !value)}
        className="text-gray-500 hover:bg-gray-100 hover:text-gray-800"
      >
        <DotsIcon />
      </CardIconButton>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-40 mt-1 w-56 rounded-lg border border-gray-200 bg-white py-1 text-sm shadow-lg"
        >
          <button type="button" role="menuitem" className={itemClass} onClick={choose(onOpen)}>
            Open details
          </button>
          {sourceUrl && (
            <a
              role="menuitem"
              href={sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={itemClass}
              onClick={() => setOpen(false)}
            >
              Open the source
            </a>
          )}
          <button
            type="button"
            role="menuitem"
            className={itemClass}
            onClick={choose(() => downloadLeadAsWord(lead))}
          >
            Download as word file
          </button>
          <div className="my-1 border-t border-gray-100" />
          <p className="px-3 pt-1 pb-1 text-xs font-semibold uppercase tracking-wide text-gray-400">
            Move to
          </p>
          {JOB_LEAD_FOLDERS.filter((folder) => folder.id !== currentFolder).map(
            (folder) => (
              <button
                key={folder.id}
                type="button"
                role="menuitem"
                className={itemClass}
                onClick={choose(() => onMoveTo(folder.id))}
              >
                {folder.label}
              </button>
            )
          )}
          <div className="my-1 border-t border-gray-100" />
          <button
            type="button"
            role="menuitem"
            className="block w-full px-3 py-2 text-left text-red-600 hover:bg-red-50 focus:bg-red-50 focus:outline-none"
            onClick={choose(onDelete)}
          >
            Delete
          </button>
        </div>
      )}
    </div>
  );
}

// One job in the folder grid. Clicking it opens the side panel; it can be
// dragged onto a folder.
function LeadCard({
  lead,
  onOpen,
  onBackToTable,
  onMoveTo,
  onAnalyze,
  onDelete,
  onDragStart,
  onDragEnd,
}) {
  const ticketLabel = getLeadTicketLabel(lead);
  const company = getLeadCompany(lead);
  const nextFolderId = getNextFolderId(getLeadFolder(lead));
  // Clicks and keys on the buttons must not also open the panel.
  const stop = (event) => event.stopPropagation();

  return (
    <div
      id={`lead-card-${lead.id}`}
      role="button"
      tabIndex={0}
      aria-label={`${getLeadTitle(lead)}${company ? `, ${company}` : ""}: open details`}
      draggable
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen();
        }
      }}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      className="group/card relative flex h-full min-h-[190px] flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm cursor-pointer transition-shadow duration-500 hover:border-indigo-300 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
    >
      <div className="mb-3 flex items-start justify-between gap-2">
        {ticketLabel ? (
          <span className="mt-1 inline-block rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">
            {ticketLabel}
          </span>
        ) : (
          <span />
        )}
        <div className="-mr-1 -mt-1 flex items-center" onClick={stop} onKeyDown={stop}>
          <CardIconButton
            label="Back to the job table"
            onClick={onBackToTable}
            className="text-gray-400 hover:bg-gray-100 hover:text-blue-600"
          >
            <ArrowUpIcon />
          </CardIconButton>
          {nextFolderId && (
            <CardIconButton
              label="Move this lead to next folder"
              onClick={() => onMoveTo(nextFolderId)}
              className="text-indigo-600 hover:bg-indigo-50 hover:text-indigo-800"
            >
              <ArrowRightIcon />
            </CardIconButton>
          )}
          <LeadMenu lead={lead} onOpen={onOpen} onMoveTo={onMoveTo} onDelete={onDelete} />
        </div>
      </div>

      <h3
        className="line-clamp-2 text-base font-semibold leading-snug text-gray-900"
        title={getLeadTitle(lead)}
      >
        {getLeadTitle(lead)}
      </h3>
      {company && (
        <p className="mt-1 truncate text-sm font-medium text-indigo-600" title={company}>
          {company}
        </p>
      )}
      <p className="mt-1 text-xs text-gray-500">
        Saved on {formatLeadDate(lead.createdAt)}
      </p>

      <div
        className="mt-auto flex items-center justify-between gap-2 pt-4"
        onClick={stop}
        onKeyDown={stop}
      >
        <button
          type="button"
          onClick={onAnalyze}
          className="rounded-lg bg-orange-600 px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-orange-700"
        >
          Analyze This Lead
        </button>
        <button
          type="button"
          onClick={onOpen}
          className="text-xs font-semibold text-gray-500 hover:text-indigo-700"
        >
          Details →
        </button>
      </div>
    </div>
  );
}

// The side panel with the full job and all its actions.
function formatFileSize(bytes) {
  const n = Number(bytes);
  if (!n) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

// The cover letter and CV you submitted for this job. Shown inside the lead
// details panel. Writes go straight to Firestore/Storage via the helpers; the
// live job-lead subscription refreshes the panel with the new values.
function LeadAttachments({ lead }) {
  const [coverDraft, setCoverDraft] = useState(lead.coverLetter || "");
  const [coverSaving, setCoverSaving] = useState(false);
  const [coverSaved, setCoverSaved] = useState(false);
  const [coverError, setCoverError] = useState("");

  const [cvBusy, setCvBusy] = useState(false);
  const [cvError, setCvError] = useState("");
  const fileInputRef = useRef(null);

  const user = auth.currentUser;
  const hasCv = Boolean(lead.cvStoragePath);
  const coverDirty = coverDraft !== (lead.coverLetter || "");

  const saveCover = async () => {
    if (!user) return;
    setCoverSaving(true);
    setCoverError("");
    setCoverSaved(false);
    const result = await saveJobLeadCoverLetter(user.uid, lead.id, coverDraft);
    setCoverSaving(false);
    if (result.success) {
      setCoverSaved(true);
    } else {
      setCoverError(result.error || "Could not save the cover letter.");
    }
  };

  const onPickFile = async (event) => {
    const file = event.target.files && event.target.files[0];
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (!file || !user) return;
    setCvBusy(true);
    setCvError("");
    const result = await uploadJobLeadCv(user.uid, lead.id, file);
    setCvBusy(false);
    if (!result.success) {
      setCvError(result.error || "Could not upload the file.");
    }
  };

  const downloadCv = async () => {
    if (!user) return;
    setCvBusy(true);
    setCvError("");
    const result = await getJobLeadCvUrl(user.uid, lead.id);
    setCvBusy(false);
    if (result.success) {
      window.open(result.url, "_blank", "noopener,noreferrer");
    } else {
      setCvError(result.error || "Could not open the file.");
    }
  };

  const removeCv = async () => {
    if (!user) return;
    setCvBusy(true);
    setCvError("");
    const result = await removeJobLeadCv(user.uid, lead.id);
    setCvBusy(false);
    if (!result.success) {
      setCvError(result.error || "Could not remove the file.");
    }
  };

  return (
    <div className="mb-6 rounded-xl border border-gray-200 bg-gray-50 p-4">
      <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
        Application files
      </h3>

      {/* CV version */}
      <div className="mb-4">
        <p className="mb-1 text-sm font-medium text-gray-700">Submitted CV</p>
        {hasCv ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-1 text-sm text-gray-700 ring-1 ring-gray-200">
              <svg className="h-4 w-4 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
              </svg>
              {lead.cvFileName || "CV file"}
              {lead.cvSize ? ` · ${formatFileSize(lead.cvSize)}` : ""}
            </span>
            <button
              type="button"
              onClick={downloadCv}
              disabled={cvBusy}
              className="rounded-lg border border-indigo-300 px-3 py-1 text-sm font-semibold text-indigo-700 transition-colors hover:bg-indigo-50 disabled:opacity-50"
            >
              Download
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={cvBusy}
              className="rounded-lg border border-gray-300 px-3 py-1 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-100 disabled:opacity-50"
            >
              Replace
            </button>
            <button
              type="button"
              onClick={removeCv}
              disabled={cvBusy}
              className="rounded-lg border border-red-300 px-3 py-1 text-sm font-semibold text-red-700 transition-colors hover:bg-red-50 disabled:opacity-50"
            >
              Remove
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={cvBusy}
            className="rounded-lg border border-indigo-300 px-3 py-1.5 text-sm font-semibold text-indigo-700 transition-colors hover:bg-indigo-50 disabled:opacity-50"
          >
            {cvBusy ? "Working..." : "Upload CV (PDF or Word, max 5 MB)"}
          </button>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          onChange={onPickFile}
          className="hidden"
        />
        {cvError && <p className="mt-1 text-sm text-red-600">{cvError}</p>}
      </div>

      {/* Cover letter */}
      <div>
        <label
          htmlFor={`cover-${lead.id}`}
          className="mb-1 block text-sm font-medium text-gray-700"
        >
          Cover letter
        </label>
        <textarea
          id={`cover-${lead.id}`}
          value={coverDraft}
          onChange={(event) => {
            setCoverDraft(event.target.value);
            setCoverSaved(false);
          }}
          rows={6}
          placeholder="Paste or write the cover letter you sent for this job."
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
        />
        <div className="mt-2 flex items-center gap-3">
          <button
            type="button"
            onClick={saveCover}
            disabled={coverSaving || !coverDirty}
            className="rounded-lg bg-indigo-600 px-4 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
          >
            {coverSaving ? "Saving..." : "Save cover letter"}
          </button>
          {coverSaved && !coverDirty && (
            <span className="text-sm text-green-700">Saved</span>
          )}
          {coverError && <span className="text-sm text-red-600">{coverError}</span>}
        </div>
      </div>
    </div>
  );
}

function LeadPanel({ lead, onClose, onAnalyze, onMoveTo, onDelete, deleting }) {
  const closeButtonRef = useRef(null);
  const [shown, setShown] = useState(false);
  // Editing the title and company.
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ title: "", company: "" });
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState("");

  const startEditing = () => {
    const title = getLeadTitle(lead);
    const company = getLeadCompany(lead);
    setDraft({
      title: title === "Unknown Position" ? "" : title,
      company: company === "Unknown Company" ? "" : company,
    });
    setEditError("");
    setEditing(true);
  };

  const saveEdit = async (event) => {
    event.preventDefault();
    const fields = { title: draft.title.trim(), company: draft.company.trim() };
    if (!fields.title || !fields.company) {
      setEditError("Please fill in both the job title and the company.");
      return;
    }
    setSaving(true);
    setEditError("");
    const result = await updateJobLeadDetails(auth.currentUser, lead.id, fields);
    setSaving(false);
    if (result.success) {
      setEditing(false);
    } else {
      setEditError(result.error);
    }
  };
  const ticketLabel = getLeadTicketLabel(lead);
  const company = getLeadCompany(lead);
  const sourceUrl = lead.sourceUrl || lead.url;
  const currentFolder = getLeadFolder(lead);
  const description = getLeadDescription(lead) || "No description available.";

  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(true));
    closeButtonRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      cancelAnimationFrame(frame);
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} aria-hidden="true" />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="lead-panel-title"
        className={`relative flex h-full w-full max-w-xl flex-col bg-white shadow-2xl transition-transform duration-200 ${
          shown ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="border-b border-gray-200 p-6">
          <div className="mb-3 flex items-start justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              {ticketLabel && (
                <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">
                  {ticketLabel}
                </span>
              )}
              <span className="rounded-md bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-600">
                {getLeadFolderLabel(lead)}
              </span>
            </div>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="-mr-2 -mt-2 rounded p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-800"
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          {editing ? (
            <form
              onSubmit={saveEdit}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.stopPropagation();
                  if (!saving) setEditing(false);
                }
              }}
              className="space-y-3"
            >
              <h2 id="lead-panel-title" className="sr-only">
                Edit {getLeadTitle(lead)}
              </h2>
              <div>
                <label htmlFor="edit-lead-title" className="mb-1 block text-sm font-medium text-gray-700">
                  Job title
                </label>
                <input
                  id="edit-lead-title"
                  type="text"
                  value={draft.title}
                  onChange={(event) => setDraft((prev) => ({ ...prev, title: event.target.value }))}
                  maxLength={500}
                  autoFocus
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label htmlFor="edit-lead-company" className="mb-1 block text-sm font-medium text-gray-700">
                  Company
                </label>
                <input
                  id="edit-lead-company"
                  type="text"
                  value={draft.company}
                  onChange={(event) => setDraft((prev) => ({ ...prev, company: event.target.value }))}
                  maxLength={500}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
              {editError && <p className="text-sm text-red-600">{editError}</p>}
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save"}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setEditing(false)}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <>
              <h2 id="lead-panel-title" className="text-2xl font-bold leading-tight text-gray-900">
                {getLeadTitle(lead)}
              </h2>
              {company && <p className="mt-1 font-medium text-indigo-600">{company}</p>}
              <button
                type="button"
                onClick={startEditing}
                className="mt-1 text-sm font-semibold text-gray-500 hover:text-indigo-700"
              >
                Edit title and company
              </button>
            </>
          )}
          <p className="mt-1 text-sm text-gray-500">
            Saved on {formatLeadDate(lead.createdAt)} · {getLeadSourceLabel(lead)}
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onAnalyze}
              className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-orange-700"
            >
              Analyze This Lead
            </button>
            {sourceUrl && (
              <a
                href={sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg border border-indigo-300 px-4 py-2 text-sm font-semibold text-indigo-700 transition-colors hover:bg-indigo-50"
              >
                Open the Source
              </a>
            )}
            <button
              type="button"
              onClick={() => downloadLeadAsWord(lead)}
              className="rounded-lg border border-indigo-300 px-4 py-2 text-sm font-semibold text-indigo-700 transition-colors hover:bg-indigo-50"
            >
              Download as word file
            </button>
          </div>

          <div className="mt-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">
              Move to
            </p>
            <div className="flex flex-wrap gap-2">
              {JOB_LEAD_FOLDERS.map((folder) =>
                folder.id === currentFolder ? (
                  <span
                    key={folder.id}
                    className="rounded-full border border-indigo-600 bg-indigo-600 px-3 py-1 text-xs font-semibold text-white"
                  >
                    {folder.label}
                  </span>
                ) : (
                  <button
                    key={folder.id}
                    type="button"
                    onClick={() => onMoveTo(folder.id)}
                    className="rounded-full border border-gray-300 px-3 py-1 text-xs font-semibold text-gray-700 transition-colors hover:border-indigo-400 hover:bg-indigo-50 hover:text-indigo-700"
                  >
                    {folder.label}
                  </button>
                )
              )}
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          <LeadAttachments lead={lead} />
          <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-400">
            Job description
          </h3>
          <p className="whitespace-pre-line text-gray-700">{description}</p>
        </div>

        <div className="border-t border-gray-200 p-4">
          <button
            type="button"
            onClick={onDelete}
            disabled={deleting}
            className="rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold text-red-700 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {deleting ? "Deleting..." : "Delete this job"}
          </button>
        </div>
      </aside>
    </div>
  );
}

let ticketDragGhost = null;

function clearTicketDragGhost() {
  if (ticketDragGhost) {
    ticketDragGhost.remove();
    ticketDragGhost = null;
  }
}

function setTicketDragImage(event, label) {
  clearTicketDragGhost();
  const ghost = document.createElement("div");
  ghost.textContent = label;
  ghost.setAttribute("aria-hidden", "true");
  ghost.style.cssText =
    "position:absolute;top:-9999px;left:0;padding:6px 10px;background:#111827;color:#fff;font:600 14px/1.2 ui-sans-serif,system-ui,sans-serif;border-radius:6px;white-space:nowrap;";
  document.body.appendChild(ghost);
  ticketDragGhost = ghost;
  event.dataTransfer.setDragImage(ghost, 16, 12);
}

function formatLeadDate(value) {
  if (!value) return "Unknown date";
  if (typeof value.toDate === "function") {
    return value.toDate().toLocaleDateString();
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? "Unknown date"
    : parsed.toLocaleDateString();
}

function getLeadFolderLabel(lead) {
  const folderId = getLeadFolder(lead);
  return (
    JOB_LEAD_FOLDERS.find((folder) => folder.id === folderId)?.label ||
    folderId
  );
}

function getLeadSourceLabel(lead) {
  const source = String(lead.source || "").trim();
  if (source) {
    if (source.toLowerCase() === "linkedin") return "LinkedIn";
    return source.charAt(0).toUpperCase() + source.slice(1);
  }
  const url = lead.sourceUrl || lead.url || "";
  try {
    if (url) {
      return new URL(url).hostname.replace(/^www\./, "");
    }
  } catch {
    /* ignore invalid url */
  }
  return "—";
}

const EMPTY_NEW_LEAD = {
  title: "",
  company: "",
  sourceUrl: "",
  description: "",
};

function isHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function AIDashboard() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [jobLeads, setJobLeads] = useState([]);
  const [activeFolder, setActiveFolder] = useState("job-leads");
  const [draggingLeadId, setDraggingLeadId] = useState(null);
  const [dropFolderId, setDropFolderId] = useState(null);
  const [moveError, setMoveError] = useState("");
  const [deletingLeadId, setDeletingLeadId] = useState(null);
  const [leadToDelete, setLeadToDelete] = useState(null);
  const [deleteError, setDeleteError] = useState("");
  const [showCreateLead, setShowCreateLead] = useState(false);
  const [newLead, setNewLead] = useState(EMPTY_NEW_LEAD);
  const [creatingLead, setCreatingLead] = useState(false);
  const [createError, setCreateError] = useState("");
  // Clicking the table: where to scroll once the folder is open, and which
  // card to highlight for a moment.
  const [pendingScroll, setPendingScroll] = useState(null);
  // The up arrow on a card: the job's table row to highlight for a moment.
  const [highlightRowId, setHighlightRowId] = useState(null);
  const rowHighlightTimer = useRef(null);
  const [openLeadId, setOpenLeadId] = useState(null);
  // Shared by both views: the search box, the sort, and which view shows.
  // The view is remembered between visits.
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("newest");
  const [view, setView] = useState(() => {
    if (typeof window === "undefined") return "grid";
    return window.localStorage.getItem(VIEW_STORAGE_KEY) === "table"
      ? "table"
      : "grid";
  });

  useEffect(() => {
    let unsubscribeLeads = () => {};

    const unsubscribeAuth = onAuthStateChanged(auth, (currentUser) => {
      unsubscribeLeads();
      unsubscribeLeads = () => {};

      if (!currentUser) {
        navigate("/login");
        return;
      }

      setUser(currentUser);

      unsubscribeLeads = subscribeUserJobLeads(
        currentUser.uid,
        (leads) => {
          setJobLeads(leads);
          setLoading(false);
        },
        (error) => {
          console.error("Error fetching job leads:", error);
          setLoading(false);
        }
      );
    });

    return () => {
      unsubscribeAuth();
      unsubscribeLeads();
    };
  }, [navigate]);

  // After switching to the table view, scrolls to the job's row and
  // highlights it for a moment.
  useEffect(() => {
    if (!pendingScroll) return;
    const { leadId } = pendingScroll;
    setPendingScroll(null);

    const target = document.getElementById(`lead-row-${leadId}`);
    if (!target) return;
    target.scrollIntoView({ behavior: "smooth", block: "center" });

    clearTimeout(rowHighlightTimer.current);
    setHighlightRowId(leadId);
    rowHighlightTimer.current = setTimeout(() => setHighlightRowId(null), 2000);
  }, [pendingScroll]);

  // Remembers the chosen view between visits.
  useEffect(() => {
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, view);
    } catch {
      /* ignore storage errors */
    }
  }, [view]);

  useEffect(() => () => clearTimeout(rowHighlightTimer.current), []);

  // The up arrow on a card: switch to the table view and jump to this job's
  // row. The row only exists when its folder (or "All") is in view, so select
  // the folder and clear any search first.
  const showLeadRow = (lead) => {
    setView("table");
    setQuery("");
    setActiveFolder((current) =>
      current === ALL_FOLDER_ID ? current : getLeadFolder(lead)
    );
    setPendingScroll({ type: "row", leadId: lead.id });
  };

  // Both views render this one list: the active folder (or everything for the
  // "All" tab), then the shared search, then the shared sort.
  const scopedLeads =
    activeFolder === ALL_FOLDER_ID
      ? jobLeads
      : jobLeads.filter((lead) => getLeadFolder(lead) === activeFolder);
  const hasScopedLeads = scopedLeads.length > 0;
  const visibleLeads = sortLeads(
    scopedLeads.filter((lead) => leadMatchesQuery(lead, query)),
    sort
  );
  // Spreadsheet rows keep a running number; row 1 is the header.
  const tableRows = visibleLeads.map((lead, index) => ({
    lead,
    rowNumber: index + 2,
  }));
  const openLead = jobLeads.find((lead) => lead.id === openLeadId) || null;

  // Escape closes the side panel (unless the delete question is open).
  useEffect(() => {
    if (!openLeadId) return undefined;
    const handleKey = (event) => {
      if (event.key === "Escape" && !leadToDelete) setOpenLeadId(null);
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [openLeadId, leadToDelete]);

  const handleDropOnFolder = async (folderId, leadId) => {
    setDropFolderId(null);
    setDraggingLeadId(null);

    if (!leadId || !user?.uid) {
      return;
    }

    const lead = jobLeads.find((item) => item.id === leadId);
    if (!lead || getLeadFolder(lead) === folderId) {
      return;
    }

    const previousFolder = getLeadFolder(lead);
    setMoveError("");
    setJobLeads((prev) =>
      prev.map((item) =>
        item.id === leadId ? { ...item, folder: folderId } : item
      )
    );

    const result = await updateUserJobLeadFolder(user.uid, leadId, folderId);
    if (!result.success) {
      setJobLeads((prev) =>
        prev.map((item) =>
          item.id === leadId ? { ...item, folder: previousFolder } : item
        )
      );
      setMoveError("Could not move this job lead. Please try again.");
    }
  };

  const handleAnalyzeLead = (lead) => {
    const leadTitle = getLeadTitle(lead);
    const leadCompany = getLeadCompany(lead);
    const leadLocation = lead.location || lead.city || "";
    const leadDescription = getLeadDescription(lead);

    const jdText = [
      leadTitle && `Job Title: ${leadTitle}`,
      leadCompany && `Company: ${leadCompany}`,
      leadLocation && `Location: ${leadLocation}`,
      leadDescription && `Description:\n${leadDescription}`,
    ]
      .filter(Boolean)
      .join("\n\n");

    localStorage.setItem("jdText", jdText);
    localStorage.setItem(
      "uploadedJD",
      JSON.stringify({
        fileName: `${leadTitle}.txt`,
        fileType: "Captured Job Lead",
        uploadedAt: new Date().toISOString(),
        source: lead.sourceUrl || lead.url || "Saved job lead",
      })
    );

    navigate("/analyze-now");
  };

  const handleDeleteLead = (lead) => {
    setDeleteError("");
    setLeadToDelete(lead);
  };

  const handleCancelDeleteLead = () => {
    if (deletingLeadId) return;
    setLeadToDelete(null);
    setDeleteError("");
  };

  const handleConfirmDeleteLead = async () => {
    if (!leadToDelete || !user?.uid) return;

    setDeletingLeadId(leadToDelete.id);
    setDeleteError("");
    try {
      const result = await deleteUserJobLead(user.uid, leadToDelete.id);
      if (result.success) {
        setJobLeads((prev) =>
          prev.filter((item) => item.id !== leadToDelete.id)
        );
        setOpenLeadId((current) =>
          current === leadToDelete.id ? null : current
        );
        setLeadToDelete(null);
      } else {
        console.error("Error deleting job lead:", result.error);
        setDeleteError("Could not delete this job lead. Please try again.");
      }
    } catch (error) {
      console.error("Error deleting job lead:", error);
      setDeleteError("Could not delete this job lead. Please try again.");
    } finally {
      setDeletingLeadId(null);
    }
  };

  const handleOpenCreateLead = () => {
    setNewLead(EMPTY_NEW_LEAD);
    setCreateError("");
    setShowCreateLead(true);
  };

  const handleCancelCreateLead = () => {
    if (creatingLead) return;
    setShowCreateLead(false);
    setCreateError("");
  };

  const handleNewLeadChange = (field) => (event) => {
    const { value } = event.target;
    setNewLead((prev) => ({ ...prev, [field]: value }));
  };

  const handleCreateLead = async (event) => {
    event.preventDefault();
    if (creatingLead) return;

    const fields = {
      title: newLead.title.trim(),
      company: newLead.company.trim(),
      sourceUrl: newLead.sourceUrl.trim(),
      description: newLead.description.trim(),
    };

    if (!fields.title || !fields.company || !fields.sourceUrl || !fields.description) {
      setCreateError("Please fill in all fields.");
      return;
    }
    if (!isHttpUrl(fields.sourceUrl)) {
      setCreateError(
        "Please enter the full job link, starting with http:// or https://."
      );
      return;
    }

    setCreatingLead(true);
    setCreateError("");
    const result = await createManualJobLead(auth.currentUser, fields);
    setCreatingLead(false);

    if (!result.success) {
      setCreateError(result.error);
      return;
    }

    // The new card arrives through the live job leads subscription.
    setShowCreateLead(false);
    setNewLead(EMPTY_NEW_LEAD);
    setActiveFolder("job-leads");
  };

  if (loading) {
    return (
      <div className="py-24 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading your dashboard...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <div className="py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto">
        <div className="mb-6">
          <Link
            to="/account"
            className="inline-flex items-center text-indigo-600 hover:text-indigo-700 font-medium"
          >
            <svg
              className="w-5 h-5 mr-2"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 19l-7-7 7-7"
              />
            </svg>
            Back to My Account
          </Link>
        </div>

        <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <h1 className="text-3xl font-bold text-gray-900">Your Job Tracker</h1>
          {jobLeads.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search title, company, ticket, status or source"
                aria-label="Search your jobs"
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 sm:w-72"
              />
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value)}
                aria-label="Sort your jobs"
                className="rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                {FOLDER_SORTS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
              <div
                className="inline-flex shrink-0 rounded-lg border border-gray-300 bg-white p-0.5"
                role="group"
                aria-label="Choose a view"
              >
                <button
                  type="button"
                  onClick={() => setView("grid")}
                  aria-pressed={view === "grid"}
                  className={`rounded-md px-3 py-1 text-sm font-semibold transition-colors ${
                    view === "grid"
                      ? "bg-indigo-600 text-white"
                      : "text-gray-600 hover:text-gray-900"
                  }`}
                >
                  Grid
                </button>
                <button
                  type="button"
                  onClick={() => setView("table")}
                  aria-pressed={view === "table"}
                  className={`rounded-md px-3 py-1 text-sm font-semibold transition-colors ${
                    view === "table"
                      ? "bg-indigo-600 text-white"
                      : "text-gray-600 hover:text-gray-900"
                  }`}
                >
                  Table
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="mb-6 mt-2">
          <button
            type="button"
            onClick={handleOpenCreateLead}
            className="bg-[#217346] hover:bg-[#1a5c38] text-white font-semibold py-2 px-4 rounded-lg transition-colors text-sm"
          >
            + Create New Job Card
          </button>
        </div>

        <p className="text-gray-600 mb-6">
          Pick a folder tab, then switch between Grid and Table with the
          buttons above. In Grid view you can drag a card onto another folder
          tab to move it.
        </p>

        {moveError && (
          <div className="mb-6 p-4 rounded-lg bg-red-100 text-red-700">
            {moveError}
          </div>
        )}

        {/* Folder tabs sitting on the panel; the open folder's tab merges
            into it, like a file-folder tab. Tabs are also drop targets. */}
        <div className="scroll-mt-4">
          <div
            role="tablist"
            aria-label="Status folders"
            className="relative z-10 -mb-px flex items-end gap-1 overflow-x-auto px-2"
          >
            {(() => {
              const isActive = activeFolder === ALL_FOLDER_ID;
              return (
                <button
                  id="folder-tab-all"
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-controls="folder-panel"
                  onClick={() => setActiveFolder(ALL_FOLDER_ID)}
                  className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-t-xl border px-4 font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-400 ${
                    isActive
                      ? "border-slate-200 border-b-0 bg-slate-100 py-3 text-gray-900"
                      : "border-slate-200 bg-white py-2.5 text-gray-600 hover:bg-indigo-50 hover:text-gray-900"
                  }`}
                >
                  <svg
                    className={`h-5 w-5 ${
                      isActive ? "text-indigo-600" : "text-slate-400"
                    }`}
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M10 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z" />
                  </svg>
                  All
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs ${
                      isActive
                        ? "bg-white text-gray-700"
                        : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    {jobLeads.length}
                  </span>
                </button>
              );
            })()}
            {JOB_LEAD_FOLDERS.map((folder) => {
              const isActive = activeFolder === folder.id;
              const isDropTarget = dropFolderId === folder.id;
              const count = countLeadsInFolder(jobLeads, folder.id);

              return (
                <button
                  key={folder.id}
                  id={`folder-tab-${folder.id}`}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-controls="folder-panel"
                  onClick={() => setActiveFolder(folder.id)}
                  onDragOver={(event) => {
                    event.preventDefault();
                    event.dataTransfer.dropEffect = "move";
                    setDropFolderId(folder.id);
                  }}
                  onDragLeave={() => {
                    setDropFolderId((current) =>
                      current === folder.id ? null : current
                    );
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    const leadId =
                      event.dataTransfer.getData("text/plain") || draggingLeadId;
                    handleDropOnFolder(folder.id, leadId);
                  }}
                  className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-t-xl border px-4 font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-400 ${
                    folder.endState ? "ml-auto" : ""
                  } ${
                    isDropTarget
                      ? "border-indigo-400 bg-indigo-100 py-2.5 text-indigo-800"
                      : isActive
                      ? "border-slate-200 border-b-0 bg-slate-100 py-3 text-gray-900"
                      : "border-slate-200 bg-white py-2.5 text-gray-600 hover:bg-indigo-50 hover:text-gray-900"
                  }`}
                >
                  <svg
                    className={`h-5 w-5 ${
                      isActive
                        ? "text-indigo-600"
                        : folder.endState
                        ? "text-rose-400"
                        : "text-amber-500"
                    }`}
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M10 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z" />
                  </svg>
                  {folder.label}
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs ${
                      isActive
                        ? "bg-white text-gray-700"
                        : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div
          id="folder-panel"
          role="tabpanel"
          aria-labelledby={`folder-tab-${activeFolder}`}
          className="rounded-lg border border-slate-200 bg-slate-100 p-4 shadow-lg sm:p-6"
        >
          {!hasScopedLeads ? (
            <div className="rounded-lg border border-dashed border-gray-300 bg-gray-50 p-6 text-center">
              <p className="text-gray-600 font-medium">
                {jobLeads.length === 0 || activeFolder === ALL_FOLDER_ID
                  ? "No saved job leads yet."
                  : "No job leads in this folder yet."}
              </p>
              {jobLeads.length > 0 && activeFolder !== ALL_FOLDER_ID && (
                <p className="text-sm text-gray-500 mt-2">
                  Drag a card from another folder onto this one to move it here.
                </p>
              )}
            </div>
          ) : visibleLeads.length === 0 ? (
            <div className="rounded-lg border border-dashed border-gray-300 bg-gray-50 p-6 text-center">
              <p className="text-gray-600 font-medium">
                No jobs match “{query.trim()}”.
              </p>
              <button
                type="button"
                onClick={() => setQuery("")}
                className="mt-2 text-sm font-semibold text-indigo-600 hover:text-indigo-800"
              >
                Clear search
              </button>
            </div>
          ) : view === "table" ? (
            <div className="overflow-x-auto rounded border border-gray-300 bg-white">
              <table className="w-full min-w-[720px] border-collapse text-sm">
                <thead>
                  <tr>
                    <th className="w-10 border border-gray-300 bg-gray-100 px-2 py-1 font-medium text-gray-500"></th>
                    {["A", "B", "C", "D", "E", "F"].map((letter) => (
                      <th
                        key={letter}
                        className="border border-gray-300 bg-gray-100 px-2 py-1 font-medium text-gray-500 text-center"
                      >
                        {letter}
                      </th>
                    ))}
                  </tr>
                  <tr>
                    <th className="w-10 border border-gray-300 bg-[#217346] px-2 py-1 font-medium text-white text-center">
                      1
                    </th>
                    {["Ticket", "Company", "Role", "Status", "Saved", "Source"].map(
                      (label) => (
                        <th
                          key={label}
                          className="border border-gray-300 bg-[#217346] px-2 py-1 font-medium text-white text-left"
                        >
                          {label}
                        </th>
                      )
                    )}
                  </tr>
                </thead>
                <tbody>
                  {tableRows.map(({ lead, rowNumber }) => (
                    <tr
                      key={lead.id}
                      id={`lead-row-${lead.id}`}
                      className={`transition-colors duration-700 ${
                        highlightRowId === lead.id ? "bg-blue-100" : ""
                      }`}
                    >
                      <th className="w-10 border border-gray-300 bg-gray-100 px-2 py-1 font-normal text-gray-500 text-center">
                        {rowNumber}
                      </th>
                      <td className="border border-gray-300 p-0 font-medium text-gray-900 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setOpenLeadId(lead.id)}
                          title="Open details"
                          className={TABLE_LINK_CLASS}
                        >
                          {getLeadTicketLabel(lead) || "—"}
                        </button>
                      </td>
                      <td className="border border-gray-300 p-0 text-gray-900">
                        <button
                          type="button"
                          onClick={() => setOpenLeadId(lead.id)}
                          title="Open details"
                          className={TABLE_LINK_CLASS}
                        >
                          {getLeadCompany(lead) || "—"}
                        </button>
                      </td>
                      <td className="border border-gray-300 p-0 text-gray-900">
                        <button
                          type="button"
                          onClick={() => setOpenLeadId(lead.id)}
                          title="Open details"
                          className={TABLE_LINK_CLASS}
                        >
                          {getLeadTitle(lead)}
                        </button>
                      </td>
                      <td className="border border-gray-300 p-0 text-gray-900">
                        <button
                          type="button"
                          onClick={() => setOpenLeadId(lead.id)}
                          title="Open details"
                          className={TABLE_LINK_CLASS}
                        >
                          {getLeadFolderLabel(lead)}
                        </button>
                      </td>
                      <td className="border border-gray-300 px-2 py-1 text-gray-900 whitespace-nowrap">
                        {formatLeadDate(lead.createdAt)}
                      </td>
                      <td className="border border-gray-300 px-2 py-1 text-gray-900">
                        {lead.sourceUrl || lead.url ? (
                          <a
                            href={lead.sourceUrl || lead.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(event) => event.stopPropagation()}
                            className="text-gray-900 hover:underline"
                          >
                            {getLeadSourceLabel(lead)}
                          </a>
                        ) : (
                          getLeadSourceLabel(lead)
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {visibleLeads.map((lead) => (
                <LeadCard
                  key={lead.id}
                  lead={lead}
                  onOpen={() => setOpenLeadId(lead.id)}
                  onBackToTable={() => showLeadRow(lead)}
                  onMoveTo={(folderId) => handleDropOnFolder(folderId, lead.id)}
                  onAnalyze={() => handleAnalyzeLead(lead)}
                  onDelete={() => handleDeleteLead(lead)}
                  onDragStart={(event) => {
                    event.dataTransfer.setData("text/plain", lead.id);
                    event.dataTransfer.effectAllowed = "move";
                    setTicketDragImage(
                      event,
                      getLeadTicketLabel(lead) || getLeadTitle(lead)
                    );
                    setDraggingLeadId(lead.id);
                    setMoveError("");
                  }}
                  onDragEnd={() => {
                    clearTicketDragGhost();
                    setDraggingLeadId(null);
                    setDropFolderId(null);
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {openLead && (
        <LeadPanel
          lead={openLead}
          onClose={() => setOpenLeadId(null)}
          onAnalyze={() => handleAnalyzeLead(openLead)}
          onMoveTo={(folderId) => handleDropOnFolder(folderId, openLead.id)}
          onDelete={() => handleDeleteLead(openLead)}
          deleting={deletingLeadId === openLead.id}
        />
      )}

      {showCreateLead && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
          onClick={handleCancelCreateLead}
        >
          <form
            onSubmit={handleCreateLead}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white rounded-xl shadow-2xl p-6"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-lead-title"
            noValidate
          >
            <h2
              id="create-lead-title"
              className="text-xl font-semibold text-gray-900"
            >
              Create New Job Card
            </h2>
            <p className="text-sm text-gray-500 mt-2">
              The card gets the next ticket number and today's date
              automatically, and is added to Job leads.
            </p>

            <div className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="new-lead-title"
                  className="block text-sm font-medium text-gray-700 mb-1"
                >
                  Job title *
                </label>
                <input
                  id="new-lead-title"
                  type="text"
                  value={newLead.title}
                  onChange={handleNewLeadChange("title")}
                  maxLength={500}
                  autoFocus
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label
                  htmlFor="new-lead-company"
                  className="block text-sm font-medium text-gray-700 mb-1"
                >
                  Company *
                </label>
                <input
                  id="new-lead-company"
                  type="text"
                  value={newLead.company}
                  onChange={handleNewLeadChange("company")}
                  maxLength={500}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label
                  htmlFor="new-lead-url"
                  className="block text-sm font-medium text-gray-700 mb-1"
                >
                  Job link *
                </label>
                <input
                  id="new-lead-url"
                  type="url"
                  value={newLead.sourceUrl}
                  onChange={handleNewLeadChange("sourceUrl")}
                  maxLength={2000}
                  placeholder="https://"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label
                  htmlFor="new-lead-description"
                  className="block text-sm font-medium text-gray-700 mb-1"
                >
                  Job description *
                </label>
                <textarea
                  id="new-lead-description"
                  value={newLead.description}
                  onChange={handleNewLeadChange("description")}
                  maxLength={100000}
                  rows={10}
                  placeholder="Paste the job description here"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            {createError && (
              <p className="text-sm text-red-600 mt-3">{createError}</p>
            )}

            <div className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
              <button
                type="button"
                onClick={handleCancelCreateLead}
                disabled={creatingLead}
                className="px-4 py-2 rounded-lg border border-gray-300 text-gray-700 font-semibold hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingLead}
                className="px-4 py-2 rounded-lg bg-[#217346] hover:bg-[#1a5c38] text-white font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {creatingLead ? "Creating..." : "Create job card"}
              </button>
            </div>
          </form>
        </div>
      )}

      {leadToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
          onClick={handleCancelDeleteLead}
        >
          <div
            className="w-full max-w-md bg-white rounded-xl shadow-2xl p-6"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-lead-title"
          >
            <h2
              id="delete-lead-title"
              className="text-xl font-semibold text-gray-900"
            >
              Delete this job lead?
            </h2>
            <p className="text-sm text-gray-500 mt-2">
              This will permanently remove it from your saved leads.
            </p>
            <div className="mt-4 rounded-lg border border-gray-200 bg-gray-50 p-4">
              <p className="font-semibold text-gray-900">
                {getLeadTitle(leadToDelete)}
              </p>
              {getLeadCompany(leadToDelete) && (
                <p className="text-sm font-medium text-indigo-600 mt-1">
                  {getLeadCompany(leadToDelete)}
                </p>
              )}
            </div>
            {deleteError && (
              <p className="text-sm text-red-600 mt-3">{deleteError}</p>
            )}
            <div className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
              <button
                type="button"
                onClick={handleCancelDeleteLead}
                disabled={Boolean(deletingLeadId)}
                className="px-4 py-2 rounded-lg border border-gray-300 text-gray-700 font-semibold hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteLead}
                disabled={Boolean(deletingLeadId)}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {deletingLeadId ? "Deleting..." : "Delete lead"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AIDashboard;
