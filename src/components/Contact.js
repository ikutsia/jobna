import React, { useState } from "react";
import { Link } from "react-router-dom";
import { LegalPage, EmailLink } from "./LegalPage";

// Messages go to Netlify Forms. Netlify finds the form through the hidden
// copy in public/index.html (same name and fields), because this page is
// built by JavaScript and Netlify only reads plain HTML when it deploys.
const FORM_NAME = "contact";
const MAX_MESSAGE = 5000;

const inputClass =
  "w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent";

function Contact() {
  const [fields, setFields] = useState({ name: "", email: "", message: "" });
  const [trap, setTrap] = useState("");
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState("idle"); // idle | sending | sent | failed

  const update = (event) => {
    const { name, value } = event.target;
    setFields((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: "" }));
  };

  const validate = () => {
    const found = {};
    if (!fields.name.trim()) found.name = "Please enter your name";
    if (!/^\S+@\S+\.\S+$/.test(fields.email.trim())) {
      found.email = "Please enter a valid email address";
    }
    if (fields.message.trim().length < 10) {
      found.message = "Please write a few more words";
    }
    setErrors(found);
    return Object.keys(found).length === 0;
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!validate()) return;
    setStatus("sending");
    try {
      const response = await fetch("/", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          "form-name": FORM_NAME,
          "bot-field": trap,
          name: fields.name.trim(),
          email: fields.email.trim(),
          message: fields.message.trim(),
        }).toString(),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      setStatus("sent");
    } catch (error) {
      console.error("Contact form failed:", error);
      setStatus("failed");
    }
  };

  return (
    <LegalPage title="Contact us">
      {status === "sent" ? (
        <div role="status" className="text-center space-y-3">
          <p className="text-xl font-semibold text-gray-900">
            Thank you, your message has been sent.
          </p>
          <p>We'll answer you by email, usually within a few days.</p>
          <Link to="/" className="text-blue-600 underline">
            Back to Home
          </Link>
        </div>
      ) : (
        <form
          name={FORM_NAME}
          onSubmit={submit}
          noValidate
          className="space-y-5"
        >
          <p>
            Questions, feedback or a privacy request? Write to us here, or
            email <EmailLink />.
          </p>

          {/* Hidden from people; bots that fill it in are ignored. */}
          <p className="hidden" aria-hidden="true">
            <label>
              Don't fill this in:{" "}
              <input
                name="bot-field"
                tabIndex={-1}
                autoComplete="off"
                value={trap}
                onChange={(event) => setTrap(event.target.value)}
              />
            </label>
          </p>

          <div>
            <label
              htmlFor="contact-name"
              className="block text-sm font-medium text-gray-700 mb-2"
            >
              Your name
            </label>
            <input
              id="contact-name"
              name="name"
              autoComplete="name"
              value={fields.name}
              onChange={update}
              maxLength={200}
              className={inputClass}
            />
            {errors.name && (
              <p className="mt-1 text-sm text-red-600">{errors.name}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="contact-email"
              className="block text-sm font-medium text-gray-700 mb-2"
            >
              Your email address
            </label>
            <input
              id="contact-email"
              name="email"
              type="email"
              autoComplete="email"
              value={fields.email}
              onChange={update}
              maxLength={200}
              className={inputClass}
            />
            {errors.email && (
              <p className="mt-1 text-sm text-red-600">{errors.email}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="contact-message"
              className="block text-sm font-medium text-gray-700 mb-2"
            >
              Your message
            </label>
            <textarea
              id="contact-message"
              name="message"
              rows={7}
              value={fields.message}
              onChange={update}
              maxLength={MAX_MESSAGE}
              className={inputClass}
            />
            {errors.message && (
              <p className="mt-1 text-sm text-red-600">{errors.message}</p>
            )}
          </div>

          <p className="text-sm text-gray-500">
            We use your name, email and message only to answer you. See our{" "}
            <Link to="/privacy-policy" className="underline">
              Privacy Policy
            </Link>
            .
          </p>

          {status === "failed" && (
            <p role="alert" className="text-sm text-red-600">
              Sorry, your message couldn't be sent. Please try again, or email
              us instead.
            </p>
          )}

          <button
            type="submit"
            disabled={status === "sending"}
            className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-3 rounded-lg transition-colors disabled:opacity-50"
          >
            {status === "sending" ? "Sending…" : "Send message"}
          </button>
        </form>
      )}
    </LegalPage>
  );
}

export default Contact;
