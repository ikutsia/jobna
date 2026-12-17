// In pipeline order. "Not a match" is an end state, kept last and outside
// the pipeline: the "next folder" arrow never moves a job into it.
export const JOB_LEAD_FOLDERS = [
  { id: "job-leads", label: "Job leads" },
  { id: "applied", label: "Applied" },
  { id: "post-comm", label: "Post Comm" },
  { id: "next-stage", label: "Next stage" },
  { id: "not-a-match", label: "Not a match", endState: true },
];

const PIPELINE_FOLDERS = JOB_LEAD_FOLDERS.filter((folder) => !folder.endState);

export const DEFAULT_JOB_LEAD_FOLDER = "job-leads";

export const getLeadFolder = (lead) => {
  const folder = lead?.folder;
  if (JOB_LEAD_FOLDERS.some((item) => item.id === folder)) {
    return folder;
  }
  return DEFAULT_JOB_LEAD_FOLDER;
};

export const countLeadsInFolder = (leads, folderId) =>
  (leads || []).filter((lead) => getLeadFolder(lead) === folderId).length;

// The next step in the pipeline, or null at Next stage and Not a match.
export const getNextFolderId = (folderId) => {
  const index = PIPELINE_FOLDERS.findIndex((folder) => folder.id === folderId);
  if (index === -1 || index >= PIPELINE_FOLDERS.length - 1) {
    return null;
  }
  return PIPELINE_FOLDERS[index + 1].id;
};
