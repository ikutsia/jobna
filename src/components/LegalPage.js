import React from "react";
import { Link, useSearchParams } from "react-router-dom";

// Shared layout and building blocks for the legal pages (Privacy Policy,
// Terms of Service, Impressum, Contact).

export const OPERATOR = {
  name: "Flymind LLC",
  street: "2nd Krtsanisi Turn, Building 19",
  city: "Tbilisi 0114, Georgia",
  code: "404708303",
  director: "Irakli Kutsia",
  email: "jobna.ai.co@gmail.com",
};

export function LegalPage({ title, updated, children }) {
  const [searchParams] = useSearchParams();
  const fromSignup = searchParams.get("from") === "signup";

  return (
    <div className="py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto">
        <div className="mb-6">
          <Link
            to={fromSignup ? "/signup" : "/"}
            className="inline-flex items-center text-blue-600 hover:text-blue-700 font-medium"
          >
            <svg
              className="w-5 h-5 mr-2"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 19l-7-7 7-7"
              />
            </svg>
            {fromSignup ? "Back to Sign Up" : "Back to Home"}
          </Link>
        </div>

        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-gray-900 mb-4">{title}</h1>
          {updated && (
            <p className="text-lg text-gray-600">Last updated: {updated}</p>
          )}
        </div>

        <div className="bg-white rounded-2xl shadow-xl p-6 sm:p-8">
          <div className="space-y-8 text-gray-700 leading-relaxed">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

export function Section({ title, children }) {
  return (
    <section>
      <h2 className="text-2xl font-bold text-gray-900 mb-4">{title}</h2>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

export function SubSection({ title, children }) {
  return (
    <div>
      <h3 className="text-xl font-semibold text-gray-800 mb-2">{title}</h3>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

export function List({ children }) {
  return <ul className="list-disc pl-6 space-y-2">{children}</ul>;
}

export function Basis({ children }) {
  return (
    <p className="text-sm text-gray-500">
      <span className="font-semibold">Legal basis:</span> {children}
    </p>
  );
}

export function EmailLink() {
  return (
    <a
      href={`mailto:${OPERATOR.email}`}
      className="text-blue-600 hover:text-blue-700 underline"
    >
      {OPERATOR.email}
    </a>
  );
}

export function OperatorAddress() {
  return (
    <address className="not-italic">
      {OPERATOR.name}
      <br />
      {OPERATOR.street}
      <br />
      {OPERATOR.city}
      <br />
      Identification code: {OPERATOR.code}
      <br />
      Director: {OPERATOR.director}
      <br />
      Email: <EmailLink />
    </address>
  );
}

export function Table({ head, rows }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm border border-gray-200">
        <thead className="bg-gray-50">
          <tr>
            {head.map((h) => (
              <th key={h} className="p-3 font-semibold text-gray-900 border-b">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row[0]} className="border-b last:border-b-0 align-top">
              {row.map((cell, i) => (
                <td key={i} className="p-3">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
