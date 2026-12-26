import React, { useState, useEffect, useRef, useLayoutEffect } from "react";
import { useNavigate } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase/config";
import {
  getUserProfile,
  subscribeUserJobLeads,
  deleteUserJobLead,
  updateUserProfile,
} from "../firebase/firestore";
import {
  JOB_LEAD_FOLDERS,
  countLeadsInFolder,
  getLeadFolder,
} from "../utils/jobLeadFolders";
import { getLeadTicketLabel } from "../utils/jobLeadTickets";
import DeleteAccount from "./DeleteAccount";

function LeadDescriptionPreview({ text }) {
  const description = text || "No description available.";
  const [expanded, setExpanded] = useState(false);
  const [canExpand, setCanExpand] = useState(false);
  const textRef = useRef(null);

  useLayoutEffect(() => {
    if (expanded) return;
    const element = textRef.current;
    if (!element) return;
    setCanExpand(element.scrollHeight > element.clientHeight + 2);
  }, [description, expanded]);

  return (
    <div className="mt-3">
      <p
        ref={textRef}
        className={`text-gray-700 whitespace-pre-line ${
          expanded ? "" : "line-clamp-4"
        }`}
      >
        {description}
      </p>
      {canExpand && (
        <button
          type="button"
          onClick={() => setExpanded((open) => !open)}
          className="mt-2 text-sm font-semibold text-indigo-600 hover:text-indigo-800"
        >
          {expanded ? "Show less" : "Show more"}
        </button>
      )}
    </div>
  );
}

function PersonalAccount() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [updateMessage, setUpdateMessage] = useState("");
  const [jobLeads, setJobLeads] = useState([]);
  const [jobLeadsLoading, setJobLeadsLoading] = useState(true);
  const [deletingLeadId, setDeletingLeadId] = useState(null);
  const [leadToDelete, setLeadToDelete] = useState(null);
  const [deleteError, setDeleteError] = useState("");
  const [savedLeadsRevealed, setSavedLeadsRevealed] = useState(false);

  useEffect(() => {
    let unsubscribeLeads = () => {};

    const unsubscribeAuth = onAuthStateChanged(auth, async (currentUser) => {
      unsubscribeLeads();
      unsubscribeLeads = () => {};

      if (!currentUser) {
        navigate("/login");
        return;
      }

      setUser(currentUser);

      getUserProfile(currentUser.uid)
        .then((profileResult) => {
          if (profileResult.success) {
            setUserProfile(profileResult.data);
            setEditForm(profileResult.data);
          }
        })
        .catch((error) => {
          console.error("Error fetching profile:", error);
        });

      unsubscribeLeads = subscribeUserJobLeads(
        currentUser.uid,
        (leads) => {
          setJobLeads(leads);
          setJobLeadsLoading(false);
          setLoading(false);
        },
        (error) => {
          console.error("Error fetching job leads:", error);
          setJobLeadsLoading(false);
          setLoading(false);
        }
      );
    });

    return () => {
      unsubscribeAuth();
      unsubscribeLeads();
    };
  }, [navigate]);

  const handleEdit = () => {
    setEditing(true);
    setUpdateMessage("");
  };

  const handleCancel = () => {
    setEditing(false);
    setEditForm(userProfile);
    setUpdateMessage("");
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setEditForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSave = async () => {
    try {
      const result = await updateUserProfile(user.uid, editForm);
      if (result.success) {
        setUserProfile(editForm);
        setEditing(false);
        setUpdateMessage("Profile updated successfully!");
        setTimeout(() => setUpdateMessage(""), 3000);
      } else {
        setUpdateMessage("Error updating profile: " + result.error);
      }
    } catch (error) {
      setUpdateMessage("Error updating profile: " + error.message);
    }
  };

  const getLeadTitle = (lead) =>
    lead.title || lead.jobTitle || lead.position || "Untitled job lead";

  const getLeadCompany = (lead) =>
    lead.company || lead.companyName || lead.organization || "";

  const getLeadDescription = (lead) =>
    lead.description ||
    lead.jobDescription ||
    lead.fullDescription ||
    lead.summary ||
    "";

  const formatLeadDate = (value) => {
    if (!value) return "Unknown date";

    if (typeof value.toDate === "function") {
      return value.toDate().toLocaleDateString();
    }

    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime())
      ? "Unknown date"
      : parsed.toLocaleDateString();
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

  if (loading) {
    return (
      <div className="py-24 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading your account...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <div className="py-12 px-4 sm:px-6 lg:px-8">
      <div className="w-full">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            {userProfile?.firstName
              ? `${userProfile.firstName}'s Personal Account`
              : "Personal Account"}
          </h1>
          <p className="text-gray-600">
            Manage your profile and account settings
          </p>
        </div>

        {/* Success/Error Message */}
        {updateMessage && (
          <div
            className={`mb-6 p-4 rounded-lg ${
              updateMessage.includes("successfully")
                ? "bg-green-100 text-green-800 border border-green-200"
                : "bg-red-100 text-red-800 border border-red-200"
            }`}
          >
            {updateMessage}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left Column - Profile Info */}
          <div className="lg:col-span-3">
            <div className="bg-white rounded-lg shadow-lg p-6 hover:shadow-xl hover:scale-[1.02] transition-[transform,box-shadow]">
              <div className="mb-6">
                <h2 className="text-xl font-semibold text-gray-900 mb-3">
                  Profile Information
                </h2>
                {!editing && (
                  <button
                    onClick={handleEdit}
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg transition-colors duration-200"
                  >
                    Edit Profile
                  </button>
                )}
              </div>

              {editing ? (
                <div className="space-y-4">
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        First Name
                      </label>
                      <input
                        type="text"
                        name="firstName"
                        value={editForm.firstName || ""}
                        onChange={handleInputChange}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Last Name
                      </label>
                      <input
                        type="text"
                        name="lastName"
                        value={editForm.lastName || ""}
                        onChange={handleInputChange}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Email
                    </label>
                    <input
                      type="email"
                      value={user.email}
                      disabled
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-gray-50 text-gray-500"
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      Email cannot be changed
                    </p>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Job Title
                      </label>
                      <input
                        type="text"
                        name="jobTitle"
                        value={editForm.jobTitle || ""}
                        onChange={handleInputChange}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Years of Experience
                      </label>
                      <select
                        name="experience"
                        value={editForm.experience || ""}
                        onChange={handleInputChange}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      >
                        <option value="">Select experience</option>
                        <option value="0-1">0-1 years</option>
                        <option value="1-3">1-3 years</option>
                        <option value="3-5">3-5 years</option>
                        <option value="5-10">5-10 years</option>
                        <option value="10+">10+ years</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Country
                      </label>
                      <input
                        type="text"
                        name="country"
                        value={editForm.country || ""}
                        onChange={handleInputChange}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Year of Birth
                      </label>
                      <input
                        type="number"
                        name="yearOfBirth"
                        value={editForm.yearOfBirth || ""}
                        onChange={handleInputChange}
                        min="1950"
                        max="2010"
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>
                  </div>

                  <div className="flex space-x-3 pt-4">
                    <button
                      onClick={handleSave}
                      className="bg-green-600 hover:bg-green-700 text-white px-6 py-2 rounded-lg transition-colors duration-200"
                    >
                      Save Changes
                    </button>
                    <button
                      onClick={handleCancel}
                      className="bg-gray-500 hover:bg-gray-600 text-white px-6 py-2 rounded-lg transition-colors duration-200"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        First Name
                      </label>
                      <p className="text-gray-900">
                        {userProfile?.firstName || "Not provided"}
                      </p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Last Name
                      </label>
                      <p className="text-gray-900">
                        {userProfile?.lastName || "Not provided"}
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Email
                    </label>
                    <p className="text-gray-900">{user.email}</p>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Job Title
                      </label>
                      <p className="text-gray-900">
                        {userProfile?.jobTitle || "Not provided"}
                      </p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Years of Experience
                      </label>
                      <p className="text-gray-900">
                        {userProfile?.experience || "Not provided"}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Country
                      </label>
                      <p className="text-gray-900">
                        {userProfile?.country || "Not provided"}
                      </p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Year of Birth
                      </label>
                      <p className="text-gray-900">
                        {userProfile?.yearOfBirth || "Not provided"}
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Member Since
                    </label>
                    <p className="text-gray-900">
                      {userProfile?.createdAt
                        ? new Date(userProfile.createdAt).toLocaleDateString()
                        : "Unknown"}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* My Profile: the details used to fill job application forms */}
            <div className="mt-6 bg-white rounded-lg shadow-lg p-6 hover:shadow-xl hover:scale-[1.02] transition-[transform,box-shadow]">
              <h2 className="text-xl font-semibold text-gray-900 mb-2">
                My Profile
              </h2>
              <p className="text-sm text-gray-600 mb-4">
                Your CV details, checked by you, ready for filling in job
                application forms.
              </p>
              <button
                onClick={() => navigate("/profile")}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg transition-colors duration-200"
              >
                Open My Profile
              </button>
            </div>
          </div>

          {/* Center Column - AI Dashboard and Quick Actions */}
          <div className="lg:col-span-6 flex flex-col space-y-6">
            {/* AI Dashboard */}
            {/* The whole box opens the Job Tracker. */}
            <div
              role="link"
              tabIndex={0}
              aria-label={`Open your Job Tracker (${jobLeads.length} jobs)`}
              onClick={() => navigate("/ai-dashboard")}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  navigate("/ai-dashboard");
                }
              }}
              className="group bg-black rounded-lg shadow-lg p-6 cursor-pointer transition-transform hover:scale-[1.02] focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-400"
            >
              <h3 className="text-xl font-semibold text-white mb-4 group-hover:underline">
                Your Job Tracker ({jobLeads.length})
              </h3>
              <div className="border-b border-gray-600 mb-6"></div>
              <div className="grid grid-cols-5 gap-0">
                <div className="text-center border-r border-gray-600 pr-4">
                  <div className="text-white font-medium text-sm mb-2">
                    Job leads
                  </div>
                  <div className="text-gray-300 text-xs">
                    {countLeadsInFolder(jobLeads, "job-leads")}
                  </div>
                </div>
                <div className="text-center border-r border-gray-600 px-4">
                  <div className="text-white font-medium text-sm mb-2">
                    Applied
                  </div>
                  <div className="text-gray-300 text-xs">
                    {countLeadsInFolder(jobLeads, "applied")}
                  </div>
                </div>
                <div className="text-center border-r border-gray-600 px-4">
                  <div className="text-white font-medium text-sm mb-2">
                    Post Comm
                  </div>
                  <div className="text-gray-300 text-xs">
                    {countLeadsInFolder(jobLeads, "post-comm")}
                  </div>
                </div>
                <div className="text-center border-r border-gray-600 px-4">
                  <div className="text-white font-medium text-sm mb-2">
                    Next stage
                  </div>
                  <div className="text-gray-300 text-xs">
                    {countLeadsInFolder(jobLeads, "next-stage")}
                  </div>
                </div>
                <div className="text-center pl-4">
                  <div className="text-white font-medium text-sm mb-2">
                    Not a match
                  </div>
                  <div className="text-gray-300 text-xs">
                    {countLeadsInFolder(jobLeads, "not-a-match")}
                  </div>
                </div>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <button
                onClick={() => navigate("/upload-cv")}
                className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 px-6 rounded-lg transition-colors"
              >
                Upload CV
              </button>
              <button
                onClick={() => navigate("/upload-job-description")}
                className="bg-green-600 hover:bg-green-700 text-white font-semibold py-3 px-6 rounded-lg transition-colors"
              >
                Upload Job Description
              </button>
              <button
                onClick={() => navigate("/analyze-now")}
                className="bg-orange-600 hover:bg-orange-700 text-white font-semibold py-3 px-6 rounded-lg transition-colors"
              >
                Analyze Now
              </button>
              <button
                onClick={() => navigate("/browse-jobs")}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-3 px-6 rounded-lg transition-colors"
              >
                Browse Jobs
              </button>
            </div>

            {/* Saved Job Leads */}
            <div className="bg-white rounded-lg shadow-lg p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-xl font-semibold text-gray-900">
                    Saved Job Leads
                  </h3>
                  <p className="text-sm text-gray-500 mt-1">
                    Leads captured from the extension are saved here for quick
                    review and analysis.
                  </p>
                </div>
                <span className="text-sm font-medium text-blue-600">
                  {jobLeads.length} saved
                </span>
              </div>

              {savedLeadsRevealed &&
                (jobLeadsLoading ? (
                <p className="text-gray-500">Loading saved job leads...</p>
              ) : jobLeads.length === 0 ? (
                <div className="rounded-lg border border-dashed border-gray-300 bg-gray-50 p-6 text-center">
                  <p className="text-gray-600 font-medium">
                    No saved job leads yet.
                  </p>
                  <p className="text-sm text-gray-500 mt-2">
                    Use the Chrome extension on a job posting to capture your
                    first lead.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {jobLeads.map((lead) => {
                    const leadTitle = getLeadTitle(lead);
                    const leadCompany = getLeadCompany(lead);
                    const leadDescription = getLeadDescription(lead);
                    const ticketLabel = getLeadTicketLabel(lead);
                    const folderLabel =
                      JOB_LEAD_FOLDERS.find(
                        (folder) => folder.id === getLeadFolder(lead)
                      )?.label || "";

                    return (
                      <div
                        key={lead.id}
                        className="bg-gray-50 border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow"
                      >
                        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                          <div className="min-w-0">
                            {(ticketLabel || folderLabel) && (
                              <div className="mb-2 flex flex-wrap items-center gap-2">
                                {ticketLabel && (
                                  <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">
                                    {ticketLabel}
                                  </span>
                                )}
                                {folderLabel && (
                                  <span className="rounded-md bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-600">
                                    {folderLabel}
                                  </span>
                                )}
                              </div>
                            )}
                            <h4 className="text-lg font-semibold text-gray-900">
                              {leadTitle}
                            </h4>
                            {leadCompany && (
                              <p className="text-sm font-medium text-indigo-600 mt-1">
                                {leadCompany}
                              </p>
                            )}
                            <p className="text-xs text-gray-500 mt-2">
                              Saved on {formatLeadDate(lead.createdAt)}
                            </p>
                            <LeadDescriptionPreview text={leadDescription} />
                          </div>

                          <div className="flex flex-col sm:flex-row lg:flex-col gap-2 lg:min-w-[180px]">
                            <button
                              onClick={() => handleAnalyzeLead(lead)}
                              className="bg-orange-600 hover:bg-orange-700 text-white font-semibold py-2 px-4 rounded-lg transition-colors"
                            >
                              Analyze This Lead
                            </button>
                            {(lead.sourceUrl || lead.url) && (
                              <a
                                href={lead.sourceUrl || lead.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="border border-indigo-300 text-indigo-700 hover:bg-indigo-50 font-semibold py-2 px-4 rounded-lg transition-colors text-center"
                              >
                                Open the Source
                              </a>
                            )}
                            <button
                              onClick={() => handleDeleteLead(lead)}
                              disabled={deletingLeadId === lead.id}
                              className="border border-red-300 text-red-700 hover:bg-red-50 font-semibold py-2 px-4 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {deletingLeadId === lead.id
                                ? "Deleting..."
                                : "Delete"}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}

              <button
                type="button"
                onClick={() => setSavedLeadsRevealed((open) => !open)}
                className="mt-4 w-full border border-gray-300 text-gray-800 font-semibold py-2 px-4 rounded-lg hover:bg-gray-50 transition-colors"
              >
                {savedLeadsRevealed ? "Hide" : "Reveal"}
              </button>
            </div>
          </div>

          {/* Right Column - Account Status and Account Actions Sidebar */}
          <div className="lg:col-span-3 space-y-6">
            <div className="bg-white rounded-lg shadow-lg p-6 hover:shadow-xl hover:scale-[1.02] transition-[transform,box-shadow]">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">
                Account Status
              </h3>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-600">Email Verified</span>
                  <span
                    className={`px-2 py-1 text-xs rounded-full ${
                      user.emailVerified
                        ? "bg-green-100 text-green-800"
                        : "bg-yellow-100 text-yellow-800"
                    }`}
                  >
                    {user.emailVerified ? "Verified" : "Not Verified"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-600">Account Created</span>
                  <span className="text-sm text-gray-900">
                    {user.metadata?.creationTime
                      ? new Date(
                          user.metadata.creationTime
                        ).toLocaleDateString()
                      : "Unknown"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-600">Last Sign In</span>
                  <span className="text-sm text-gray-900">
                    {user.metadata?.lastSignInTime
                      ? new Date(
                          user.metadata.lastSignInTime
                        ).toLocaleDateString()
                      : "Unknown"}
                  </span>
                </div>
              </div>
            </div>

            {/* Account Actions */}
            <div className="bg-white rounded-lg shadow-lg p-6 hover:shadow-xl hover:scale-[1.02] transition-[transform,box-shadow]">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">
                Account Actions
              </h3>
              <div className="space-y-3">
                <a
                  href="https://chromewebstore.google.com/detail/jobna/ogdciaclgeoomemcfmfhjdonkmmhhaei"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block w-full bg-cyan-600 hover:bg-cyan-700 text-white font-semibold py-3 px-4 rounded-lg transition-colors text-center"
                >
                  Get Chrome Extension
                </a>
                <p className="text-gray-500 text-sm">
                  Install Jobna on Chrome to save LinkedIn job leads to this
                  account.
                </p>
              </div>
            </div>
          </div>
        </div>

        <DeleteAccount user={user} />
      </div>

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

export default PersonalAccount;
