import React, { useState } from "react";
import { Link } from "react-router-dom";
import { getCurrentUser } from "../firebase/auth";

const LABEL_STYLES = {
  Strong: { ring: "border-green-500", text: "text-green-700", bg: "bg-green-50" },
  Good: { ring: "border-blue-500", text: "text-blue-700", bg: "bg-blue-50" },
  Partial: { ring: "border-amber-500", text: "text-amber-700", bg: "bg-amber-50" },
  Weak: { ring: "border-red-500", text: "text-red-700", bg: "bg-red-50" },
};

const STATUS_STYLES = {
  met: { label: "Met", className: "bg-green-100 text-green-800" },
  partial: { label: "Partly met", className: "bg-amber-100 text-amber-800" },
  missing: { label: "Missing", className: "bg-red-100 text-red-800" },
};

const isUsableReport = (report) =>
  report &&
  typeof report.score === "number" &&
  Array.isArray(report.requirements) &&
  report.requirements.length > 0;

const formatYears = (years) => `${years} ${years === 1 ? "year" : "years"}`;

function ScoreCard({ report }) {
  const style = LABEL_STYLES[report.label] || LABEL_STYLES.Partial;
  const { yearsRequired, yearsFound } = report.experience || {};

  return (
    <div className="bg-white rounded-2xl shadow-xl p-8">
      <div className="flex flex-col md:flex-row md:items-center gap-6">
        <div
          className={`flex-shrink-0 mx-auto md:mx-0 w-32 h-32 rounded-full border-8 ${style.ring} flex flex-col items-center justify-center`}
        >
          <span className={`text-3xl font-bold ${style.text}`}>
            {report.score}%
          </span>
          <span className={`text-sm font-semibold ${style.text}`}>
            {report.label} match
          </span>
        </div>
        <div className="flex-1">
          {report.jobTitle && (
            <h2 className="text-2xl font-bold text-gray-900 mb-1">
              {report.jobTitle}
            </h2>
          )}
          <p className="text-gray-700 font-medium mb-3">
            {report.mustHave?.met ?? 0} of {report.mustHave?.total ?? 0}{" "}
            must-have requirements met
            {typeof yearsRequired === "number" && (
              <span className="text-gray-500 font-normal">
                {" "}
                · The job asks for {formatYears(yearsRequired)}
                {typeof yearsFound === "number"
                  ? `, your CV shows ${formatYears(yearsFound)}`
                  : ""}
              </span>
            )}
          </p>
          {report.summary && (
            <p className={`${style.bg} rounded-lg p-4 text-gray-800`}>
              {report.summary}
            </p>
          )}
        </div>
      </div>
      <p className="text-xs text-gray-400 mt-4">
        AI estimate. Employers' hiring systems vary.
      </p>
    </div>
  );
}

function TopActions({ actions }) {
  if (!actions?.length) return null;
  return (
    <div className="bg-white rounded-2xl shadow-xl p-8">
      <h3 className="text-xl font-semibold text-gray-900 mb-4">
        What to improve first
      </h3>
      <ol className="space-y-3">
        {actions.map((action, index) => (
          <li key={index} className="flex gap-3">
            <span className="flex-shrink-0 w-7 h-7 rounded-full bg-orange-600 text-white text-sm font-bold flex items-center justify-center">
              {index + 1}
            </span>
            <span className="text-gray-800 pt-0.5">{action}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function RequirementItem({ item }) {
  const status = STATUS_STYLES[item.status] || STATUS_STYLES.missing;
  return (
    <li className="py-4 border-b border-gray-100 last:border-b-0">
      <div className="flex items-start gap-3">
        <span
          className={`flex-shrink-0 px-2.5 py-1 rounded-full text-xs font-semibold ${status.className}`}
        >
          {status.label}
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-gray-900 font-medium">{item.requirement}</p>
          {item.evidence && item.evidenceVerified !== false && (
            <p className="mt-1 text-sm text-gray-600 italic border-l-2 border-gray-300 pl-3">
              From your CV: “{item.evidence}”
            </p>
          )}
          {item.evidenceVerified === false && (
            <p className="mt-1 text-xs text-amber-700">
              The AI could not point to an exact line in your CV for this, so
              it counts as partly met at most.
            </p>
          )}
          {item.suggestion && (
            <p className="mt-1 text-sm text-blue-800">{item.suggestion}</p>
          )}
        </div>
      </div>
    </li>
  );
}

function RequirementList({ title, subtitle, items }) {
  if (!items.length) return null;
  const met = items.filter((item) => item.status === "met").length;
  return (
    <div className="bg-white rounded-2xl shadow-xl p-8">
      <div className="flex items-baseline justify-between mb-2">
        <h3 className="text-xl font-semibold text-gray-900">{title}</h3>
        <span className="text-sm text-gray-500">
          {met} of {items.length} met
        </span>
      </div>
      <p className="text-sm text-gray-500 mb-2">{subtitle}</p>
      <ul>
        {items.map((item, index) => (
          <RequirementItem key={index} item={item} />
        ))}
      </ul>
    </div>
  );
}

function CvWriting({ writing }) {
  const strengths = writing?.strengths || [];
  const improvements = writing?.improvements || [];
  if (!strengths.length && !improvements.length) return null;
  return (
    <div className="bg-white rounded-2xl shadow-xl p-8">
      <h3 className="text-xl font-semibold text-gray-900 mb-1">
        Feedback on your CV's writing
      </h3>
      <p className="text-sm text-gray-500 mb-4">
        About the CV itself, not this job. It does not affect the score.
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <h4 className="font-semibold text-green-700 mb-2">Strengths</h4>
          <ul className="list-disc pl-5 space-y-1 text-gray-700">
            {strengths.map((text, index) => (
              <li key={index}>{text}</li>
            ))}
          </ul>
        </div>
        <div>
          <h4 className="font-semibold text-amber-700 mb-2">Could be better</h4>
          <ul className="list-disc pl-5 space-y-1 text-gray-700">
            {improvements.map((text, index) => (
              <li key={index}>{text}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

function AnalysisReport({ report, onReset }) {
  const musts = report.requirements.filter((item) => item.importance === "must");
  const nices = report.requirements.filter((item) => item.importance !== "must");

  return (
    <div className="space-y-6">
      <ScoreCard report={report} />
      <TopActions actions={report.topActions} />
      <RequirementList
        title="Must-have requirements"
        subtitle="Required for the role. These count three times as much as nice-to-haves."
        items={musts}
      />
      <RequirementList
        title="Nice-to-have requirements"
        subtitle="Mentioned as a plus in the job description."
        items={nices}
      />
      <CvWriting writing={report.cvWriting} />
      <div className="flex justify-center">
        <button
          onClick={onReset}
          className="bg-orange-600 hover:bg-orange-700 text-white font-semibold py-3 px-8 rounded-lg transition-colors duration-200 shadow-lg hover:shadow-xl"
        >
          Start New Analysis
        </button>
      </div>
    </div>
  );
}

function AnalyzeNow() {
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState(null);
  const [report, setReport] = useState(null);

  const hasCv = !!localStorage.getItem("cvText");
  const hasJd = !!localStorage.getItem("jdText");

  const handleAnalyze = async () => {
    setIsAnalyzing(true);
    setError(null);

    try {
      const user = getCurrentUser();
      if (!user) {
        throw new Error("Please log in to analyze your CV and job description.");
      }

      const cvText = localStorage.getItem("cvText");
      const jdText = localStorage.getItem("jdText");
      if (!cvText || !jdText) {
        throw new Error(
          "Please upload both your CV and the job description first."
        );
      }

      // The server checks this token and counts the analysis for this user.
      const idToken = await user.getIdToken();

      let response;
      try {
        response = await fetch("/.netlify/functions/analyze-match", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ cvText, jdText }),
        });
      } catch {
        throw new Error(
          "Network error occurred. Please check your connection and try again."
        );
      }

      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.success === false) {
        throw new Error(
          data.error ||
            (response.status === 502 || response.status === 504
              ? "The analysis took too long. Please try again."
              : "The analysis could not be completed. Please try again.")
        );
      }
      if (!isUsableReport(data.data)) {
        throw new Error("The analysis could not be completed. Please try again.");
      }

      setReport(data.data);
    } catch (err) {
      // The server returns messages written for the user; show them as-is.
      setError(err?.message || "The analysis could not be completed.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            Analyze Your CV Against Job Description
          </h1>
          <p className="text-gray-600">
            See which requirements your CV covers, what is missing, and what
            to improve first
          </p>
        </div>

        {report ? (
          <AnalysisReport
            report={report}
            onReset={() => {
              setReport(null);
              setError(null);
            }}
          />
        ) : (
          <div className="bg-white rounded-2xl shadow-xl p-8">
            <div className="text-center space-y-8">
              <div className="space-y-4">
                <h3 className="text-lg font-semibold text-gray-900">
                  Required Files Status
                </h3>

                <div className="flex items-center justify-center space-x-3">
                  <div
                    className={`w-4 h-4 rounded-full ${
                      hasCv ? "bg-green-500" : "bg-red-500"
                    }`}
                  ></div>
                  <span className="text-sm text-gray-600">
                    CV: {hasCv ? "✅ Uploaded" : "❌ Not uploaded"}
                  </span>
                </div>

                <div className="flex items-center justify-center space-x-3">
                  <div
                    className={`w-4 h-4 rounded-full ${
                      hasJd ? "bg-green-500" : "bg-red-500"
                    }`}
                  ></div>
                  <span className="text-sm text-gray-600">
                    Job Description: {hasJd ? "✅ Uploaded" : "❌ Not uploaded"}
                  </span>
                </div>

                {(!hasCv || !hasJd) && (
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                    <p className="text-sm text-blue-800">
                      Please upload both your CV and Job Description files first
                      before starting analysis.
                    </p>
                    <div className="mt-3 space-x-3">
                      <Link
                        to="/upload-cv"
                        className="inline-block bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium py-2 px-4 rounded"
                      >
                        Upload CV
                      </Link>
                      <Link
                        to="/upload-job-description"
                        className="inline-block bg-green-600 hover:bg-green-700 text-white text-sm font-medium py-2 px-4 rounded"
                      >
                        Upload Job Description
                      </Link>
                    </div>
                  </div>
                )}
              </div>

              {error && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-left">
                  <p className="text-sm font-semibold text-red-800">
                    Analysis Failed
                  </p>
                  <p className="text-sm text-red-700 mt-1">{error}</p>
                </div>
              )}

              {isAnalyzing && (
                <div className="flex flex-col items-center gap-3">
                  <div className="w-10 h-10 border-4 border-orange-200 border-t-orange-600 rounded-full animate-spin"></div>
                  <p className="text-sm text-gray-600">
                    Comparing your CV with the job's requirements. This
                    usually takes a few seconds.
                  </p>
                </div>
              )}

              <div className="flex justify-center">
                <button
                  onClick={handleAnalyze}
                  disabled={isAnalyzing || !hasCv || !hasJd}
                  className="bg-orange-600 hover:bg-orange-700 disabled:bg-gray-400 text-white font-semibold py-4 px-8 rounded-lg transition-colors duration-200 transform hover:scale-105 shadow-lg hover:shadow-xl disabled:transform-none text-lg"
                >
                  {isAnalyzing ? "Analyzing..." : "Start Analysis"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default AnalyzeNow;
