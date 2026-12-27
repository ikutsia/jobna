import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { deleteAccount } from "../firebase/firestore";
import { logoutUser } from "../firebase/auth";

// A quiet "Delete account" text link for the bottom of My Account, with a
// confirmation box where the user types DELETE.
function DeleteAccount({ user }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const close = () => {
    if (busy) return;
    setOpen(false);
    setTyped("");
    setError("");
  };

  const confirmDelete = async () => {
    setBusy(true);
    setError("");
    const result = await deleteAccount(user, typed.trim());
    if (!result.success) {
      setBusy(false);
      setError(result.error);
      return;
    }
    // Leftovers in this browser: the last CV and job ad texts.
    ["cvText", "jdText", "pendingCV"].forEach((key) =>
      localStorage.removeItem(key)
    );
    await logoutUser(); // also disconnects the Chrome extension
    navigate("/account-deleted", { replace: true, state: { deleted: true } });
  };

  if (!user) return null;

  return (
    <>
      <div className="mt-12 text-center">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="text-xs text-gray-400 hover:text-gray-600 hover:underline"
        >
          Delete account
        </button>
      </div>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-title"
          onKeyDown={(event) => event.key === "Escape" && close()}
        >
          <div className="w-full max-w-md bg-white rounded-xl shadow-2xl p-6">
            <h2
              id="delete-account-title"
              className="text-xl font-bold text-gray-900"
            >
              Delete your Jobna account?
            </h2>
            <p className="text-sm text-gray-600 mt-3">
              This permanently deletes your account, My Profile, saved jobs,
              CV analysis reports and usage counts. It can't be undone.
            </p>
            <p className="text-sm text-gray-600 mt-2">
              Word files the extension saved on your computer stay there.
            </p>
            <label
              htmlFor="delete-account-confirm"
              className="block text-sm font-medium text-gray-700 mt-5 mb-2"
            >
              Type <strong>DELETE</strong> to confirm
            </label>
            <input
              id="delete-account-confirm"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              autoComplete="off"
              autoFocus
              disabled={busy}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent"
            />
            {error && (
              <p role="alert" className="text-sm text-red-600 mt-3">
                {error}
              </p>
            )}
            <div className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
              <button
                type="button"
                onClick={close}
                disabled={busy}
                className="px-4 py-2 rounded-lg border border-gray-300 text-gray-700 font-semibold hover:bg-gray-50 transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={busy || typed.trim() !== "DELETE"}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {busy ? "Deleting…" : "Delete my account"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default DeleteAccount;
