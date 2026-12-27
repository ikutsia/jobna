import React from "react";
import { Link, Navigate, useLocation } from "react-router-dom";

// Shown once, right after an account is deleted (DeleteAccount.js passes
// { deleted: true } in the navigation state). Opened any other way, it sends
// the visitor to the home page.
function AccountDeleted() {
  const location = useLocation();
  if (!location.state?.deleted) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="py-16 px-4 sm:px-6 lg:px-8">
      <div
        role="status"
        className="max-w-lg mx-auto bg-white rounded-2xl shadow-xl p-8 text-center"
      >
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-green-100">
          <svg
            className="h-8 w-8 text-green-600"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2.5}
              d="M5 13l4 4L19 7"
            />
          </svg>
        </div>
        <h1 className="text-2xl font-bold text-gray-900">
          Your Jobna account has been deleted
        </h1>
        <p className="mt-4 text-gray-700">
          We removed your account, My Profile, saved jobs, CV analysis reports
          and usage counts.
        </p>
        <div className="mt-5 text-left text-sm text-gray-600 bg-gray-50 rounded-lg p-4">
          <p className="font-semibold text-gray-800 mb-2">What stays</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>Word files the extension saved on your computer.</li>
            <li>
              The Jobna Chrome extension, if you installed it. You can remove
              it from Chrome if you no longer need it.
            </li>
          </ul>
        </div>
        <div className="mt-6 flex flex-col sm:flex-row justify-center gap-3">
          <Link
            to="/"
            replace
            className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold"
          >
            Home
          </Link>
          <Link
            to="/contact"
            className="px-5 py-2 rounded-lg border border-gray-300 text-gray-700 font-semibold hover:bg-gray-50"
          >
            Contact us
          </Link>
        </div>
      </div>
    </div>
  );
}

export default AccountDeleted;
