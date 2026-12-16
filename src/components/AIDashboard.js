import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase/config";
import {
  subscribeUserJobLeads,
  updateUserJobLeadFolder,
  deleteUserJobLead,
  createManualJobLead,
} from "../firebase/firestore";
import {
  JOB_LEAD_FOLDERS,
  countLeadsInFolder,
  getLeadFolder,
  getNextFolderId,
} from "../utils/jobLeadFolders";
import { getLeadTicketLabel, parseLeadTicketNumber } from "../utils/jobLeadTickets";
import { buildLeadDocx, leadDocxFilename } from "../utils/leadDocx";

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

function DownloadWordButton({ lead }) {
  return (
    <button
      type="button"
      onMouseDown={(event) => event.stopPropagation()}
      onClick={() => downloadLeadAsWord(lead)}
      className="border border-indigo-300 text-indigo-700 hover:bg-indigo-50 font-semibold py-1 px-3 rounded-lg transition-colors text-xs"
    >
      Download as word file
    </button>
  );
}

function LeadTextToggle({ lead }) {
  const [expanded, setExpanded] = useState(false);
  const description = getLeadDescription(lead) || "No description available.";

  return (
    <div className="mt-3">
      <button
        type="button"
        onMouseDown={(event) => event.stopPropagation()}
        onClick={() => setExpanded((open) => !open)}
        className="text-sm font-semibold text-indigo-600 hover:text-indigo-800"
      >
        {expanded ? "Hide text" : "Show text"}
      </button>
      {expanded && (
        <div className="mt-3">
          <div className="flex justify-end mb-2">
            <DownloadWordButton lead={lead} />
          </div>
          <p className="text-gray-700 whitespace-pre-line">{description}</p>
          <div className="flex justify-end mt-3">
            <DownloadWordButton lead={lead} />
          </div>
        </div>
      )}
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
  const [highlightLeadId, setHighlightLeadId] = useState(null);
  const highlightTimer = useRef(null);
  // The up arrow on a card: the job's table row to highlight for a moment.
  const [highlightRowId, setHighlightRowId] = useState(null);
  const rowHighlightTimer = useRef(null);
  const folderGridRef = useRef(null);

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

  // Runs after the clicked job's folder is open, so its card is on the page.
  useEffect(() => {
    if (!pendingScroll) return;
    const { type, leadId } = pendingScroll;
    setPendingScroll(null);

    const target =
      type === "lead"
        ? document.getElementById(`lead-card-${leadId}`)
        : type === "row"
        ? document.getElementById(`lead-row-${leadId}`)
        : folderGridRef.current;
    if (!target) return;
    target.scrollIntoView({
      behavior: "smooth",
      block: type === "folder" ? "start" : "center",
    });

    if (type === "row") {
      clearTimeout(rowHighlightTimer.current);
      setHighlightRowId(leadId);
      rowHighlightTimer.current = setTimeout(() => setHighlightRowId(null), 2000);
    }

    if (type === "lead") {
      clearTimeout(highlightTimer.current);
      setHighlightLeadId(leadId);
      highlightTimer.current = setTimeout(() => setHighlightLeadId(null), 2000);
    }
  }, [pendingScroll]);

  useEffect(
    () => () => {
      clearTimeout(highlightTimer.current);
      clearTimeout(rowHighlightTimer.current);
    },
    []
  );

  // The up arrow on a card: back to the job's row in the table.
  const showLeadRow = (lead) => {
    setPendingScroll({ type: "row", leadId: lead.id });
  };

  // Ticket, Company and Role cells: open the job's folder and show its card.
  const showLeadCard = (lead) => {
    setActiveFolder(getLeadFolder(lead));
    setPendingScroll({ type: "lead", leadId: lead.id });
  };

  // Status cells: open the folder the job is in.
  const showLeadFolder = (lead) => {
    setActiveFolder(getLeadFolder(lead));
    setPendingScroll({ type: "folder" });
  };

  const folderLeads = jobLeads.filter(
    (lead) => getLeadFolder(lead) === activeFolder
  );

  const spreadsheetLeads = [...jobLeads].sort((a, b) => {
    const ticketA = parseLeadTicketNumber(a.ticketNumber);
    const ticketB = parseLeadTicketNumber(b.ticketNumber);
    if (ticketA == null && ticketB == null) return 0;
    if (ticketA == null) return 1;
    if (ticketB == null) return -1;
    return ticketA - ticketB;
  });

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

        <h1 className="text-3xl font-bold text-gray-900 mb-2">
          Your Job Tracker
        </h1>

        <div className="mb-8 overflow-x-auto border border-gray-300 rounded bg-white">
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
              {spreadsheetLeads.length === 0 ? (
                <tr>
                  <th className="w-10 border border-gray-300 bg-gray-100 px-2 py-1 font-normal text-gray-500 text-center">
                    2
                  </th>
                  <td
                    colSpan={6}
                    className="border border-gray-300 px-2 py-2 text-gray-500"
                  >
                    No saved job leads yet.
                  </td>
                </tr>
              ) : (
                spreadsheetLeads.map((lead, index) => (
                  <tr
                    key={lead.id}
                    id={`lead-row-${lead.id}`}
                    className={`transition-colors duration-700 ${
                      highlightRowId === lead.id ? "bg-blue-100" : ""
                    }`}
                  >
                    <th className="w-10 border border-gray-300 bg-gray-100 px-2 py-1 font-normal text-gray-500 text-center">
                      {index + 2}
                    </th>
                    <td className="border border-gray-300 p-0 font-medium text-gray-900 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => showLeadCard(lead)}
                        title="Show this job card"
                        className={TABLE_LINK_CLASS}
                      >
                        {getLeadTicketLabel(lead) || "—"}
                      </button>
                    </td>
                    <td className="border border-gray-300 p-0 text-gray-900">
                      <button
                        type="button"
                        onClick={() => showLeadCard(lead)}
                        title="Show this job card"
                        className={TABLE_LINK_CLASS}
                      >
                        {getLeadCompany(lead) || "—"}
                      </button>
                    </td>
                    <td className="border border-gray-300 p-0 text-gray-900">
                      <button
                        type="button"
                        onClick={() => showLeadCard(lead)}
                        title="Show this job card"
                        className={TABLE_LINK_CLASS}
                      >
                        {getLeadTitle(lead)}
                      </button>
                    </td>
                    <td className="border border-gray-300 p-0 text-gray-900">
                      <button
                        type="button"
                        onClick={() => showLeadFolder(lead)}
                        title={`Open the ${getLeadFolderLabel(lead)} folder`}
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
                          className="text-gray-900 hover:underline"
                        >
                          {getLeadSourceLabel(lead)}
                        </a>
                      ) : (
                        getLeadSourceLabel(lead)
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="-mt-4 mb-8">
          <button
            type="button"
            onClick={handleOpenCreateLead}
            className="bg-[#217346] hover:bg-[#1a5c38] text-white font-semibold py-2 px-4 rounded-lg transition-colors text-sm"
          >
            + Create New Job Card
          </button>
        </div>

        <p className="text-gray-600 mb-8">
          Open a Status folder to see its tickets. Drag a card onto another
          Status folder to move it.
        </p>

        {moveError && (
          <div className="mb-6 p-4 rounded-lg bg-red-100 text-red-700">
            {moveError}
          </div>
        )}

        <div
          ref={folderGridRef}
          className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-8 scroll-mt-4"
        >
          {JOB_LEAD_FOLDERS.map((folder) => {
            const isActive = activeFolder === folder.id;
            const isDropTarget = dropFolderId === folder.id;
            const count = countLeadsInFolder(jobLeads, folder.id);

            return (
              <div
                key={folder.id}
                role="button"
                tabIndex={0}
                onClick={() => setActiveFolder(folder.id)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    setActiveFolder(folder.id);
                  }
                }}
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
                className={`rounded-xl p-4 text-left border-2 transition-all cursor-pointer ${
                  isDropTarget
                    ? "border-indigo-500 bg-indigo-100 scale-[1.03]"
                    : isActive
                    ? "border-indigo-600 bg-indigo-50"
                    : "border-gray-200 bg-white hover:border-indigo-300 hover:shadow-md"
                }`}
              >
                <div className="flex items-start justify-between mb-3">
                  <svg
                    className={`w-10 h-10 ${
                      isActive ? "text-indigo-600" : "text-amber-500"
                    }`}
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M10 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z" />
                  </svg>
                  <span className="text-sm font-semibold text-gray-700">
                    {count}
                  </span>
                </div>
                <p className="font-semibold text-gray-900">{folder.label}</p>
              </div>
            );
          })}
        </div>

        <div className="bg-white rounded-lg shadow-lg p-6">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">
            {JOB_LEAD_FOLDERS.find((folder) => folder.id === activeFolder)?.label}
          </h2>

          {folderLeads.length === 0 ? (
            <div className="rounded-lg border border-dashed border-gray-300 bg-gray-50 p-6 text-center">
              <p className="text-gray-600 font-medium">
                No job leads in this folder yet.
              </p>
              <p className="text-sm text-gray-500 mt-2">
                Drag a card from another folder onto this one to move it here.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {folderLeads.map((lead) => {
                const nextFolderId = getNextFolderId(getLeadFolder(lead));
                const ticketLabel = getLeadTicketLabel(lead);

                return (
                <div
                  key={lead.id}
                  id={`lead-card-${lead.id}`}
                  className={`group/card relative bg-gray-50 border border-gray-200 rounded-lg p-4 pr-20 hover:shadow-md transition-shadow duration-500 ${
                    highlightLeadId === lead.id ? "ring-4 ring-blue-400" : ""
                  }`}
                >
                  <button
                    type="button"
                    aria-label="Back to the job table"
                    onMouseDown={(event) => event.stopPropagation()}
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      showLeadRow(lead);
                    }}
                    className={`group absolute top-3 ${
                      nextFolderId ? "right-14" : "right-3"
                    } text-gray-400 hover:text-blue-600`}
                  >
                    <svg
                      className="w-5 h-5"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 20 20"
                      aria-hidden="true"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M10 18V3"
                      />
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M4 8l6-6 6 6"
                      />
                    </svg>
                    <span className="pointer-events-none absolute right-0 top-full mt-1 whitespace-nowrap rounded bg-gray-900 px-2 py-1 text-xs text-white opacity-0 group-hover:opacity-100">
                      Back to the job table
                    </span>
                  </button>
                  {nextFolderId && (
                    <button
                      type="button"
                      title="Move this lead to next folder"
                      aria-label="Move this lead to next folder"
                      onMouseDown={(event) => event.stopPropagation()}
                      onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        handleDropOnFolder(nextFolderId, lead.id);
                      }}
                      className="group absolute top-3 right-3 text-indigo-600 hover:text-indigo-800"
                    >
                      <svg
                        className="w-8 h-5"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 32 20"
                        aria-hidden="true"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M2 10h22"
                        />
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M18 4l8 6-8 6"
                        />
                      </svg>
                      <span className="pointer-events-none absolute right-0 top-full mt-1 whitespace-nowrap rounded bg-gray-900 px-2 py-1 text-xs text-white opacity-0 group-hover:opacity-100">
                        Move this lead to next folder
                      </span>
                    </button>
                  )}
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0">
                      {ticketLabel && (
                        <p
                          draggable
                          onDragStart={(event) => {
                            event.dataTransfer.setData("text/plain", lead.id);
                            event.dataTransfer.effectAllowed = "move";
                            setTicketDragImage(event, ticketLabel);
                            setDraggingLeadId(lead.id);
                            setMoveError("");
                          }}
                          onDragEnd={() => {
                            clearTicketDragGhost();
                            setDraggingLeadId(null);
                            setDropFolderId(null);
                          }}
                          className="group/ticket relative inline-block text-xs font-semibold text-gray-500 mb-1 cursor-grab select-none active:cursor-grabbing"
                        >
                          <span className="pointer-events-none absolute left-1/2 bottom-full mb-1 z-10 -translate-x-1/2 whitespace-nowrap rounded bg-gray-900 px-2 py-1 text-xs font-normal text-white opacity-0 group-hover/ticket:opacity-100">
                            Drag and drop into another folder
                          </span>
                          {ticketLabel}
                        </p>
                      )}
                      <h3 className="text-lg font-semibold text-gray-900">
                        {getLeadTitle(lead)}
                      </h3>
                      {getLeadCompany(lead) && (
                        <p className="text-sm font-medium text-indigo-600 mt-1">
                          {getLeadCompany(lead)}
                        </p>
                      )}
                      <p className="text-xs text-gray-500 mt-2">
                        Saved on {formatLeadDate(lead.createdAt)}
                      </p>
                      <LeadTextToggle lead={lead} />
                    </div>

                    <div className="flex flex-col gap-2 w-full sm:w-auto lg:min-w-[140px] lg:mr-4">
                      <button
                        type="button"
                        onMouseDown={(event) => event.stopPropagation()}
                        onClick={() => handleAnalyzeLead(lead)}
                        className="bg-orange-600 hover:bg-orange-700 text-white font-semibold py-1 px-3 rounded-lg transition-colors text-xs"
                      >
                        Analyze This Lead
                      </button>
                      {(lead.sourceUrl || lead.url) && (
                        <a
                          href={lead.sourceUrl || lead.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onMouseDown={(event) => event.stopPropagation()}
                          className="border border-indigo-300 text-indigo-700 hover:bg-indigo-50 font-semibold py-1 px-3 rounded-lg transition-colors text-center text-xs"
                        >
                          Open Source
                        </a>
                      )}
                      <button
                        type="button"
                        onMouseDown={(event) => event.stopPropagation()}
                        onClick={() => handleDeleteLead(lead)}
                        disabled={deletingLeadId === lead.id}
                        className="border border-red-300 text-red-700 hover:bg-red-50 font-semibold py-1 px-3 rounded-lg transition-colors text-xs disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {deletingLeadId === lead.id ? "Deleting..." : "Delete"}
                      </button>
                    </div>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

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
