import React from "react";
import { Link } from "react-router-dom";
import { LegalPage, Section, EmailLink, OPERATOR } from "./LegalPage";

function ContactLines({ formLabel, emailLabel }) {
  return (
    <p>
      {emailLabel}: <EmailLink />
      <br />
      {formLabel}:{" "}
      <Link to="/contact" className="text-blue-600 underline">
        jobna.app/contact
      </Link>
    </p>
  );
}

function Impressum() {
  return (
    <LegalPage title="Legal notice (Impressum)">
      <Section title="Legal notice">
        <p>Jobna is operated by:</p>
        <address className="not-italic">
          {OPERATOR.name}
          <br />
          Limited liability company under Georgian law
          <br />
          {OPERATOR.street}
          <br />
          {OPERATOR.city}
        </address>
        <p>Represented by the director: {OPERATOR.director}</p>
        <p>
          Registered with the National Agency of Public Registry of Georgia
          <br />
          Identification code: {OPERATOR.code}
        </p>
        <ContactLines emailLabel="Email" formLabel="Contact form" />
        <p>
          Responsible for content: {OPERATOR.director}, address as above.
        </p>
      </Section>

      <div lang="de">
        <Section title="Impressum">
          <p>Jobna wird betrieben von:</p>
          <address className="not-italic">
            {OPERATOR.name}
            <br />
            Gesellschaft mit beschränkter Haftung nach georgischem Recht
            <br />
            {OPERATOR.street}
            <br />
            Tbilisi 0114, Georgien
          </address>
          <p>Vertreten durch den Geschäftsführer: {OPERATOR.director}</p>
          <p>
            Eingetragen bei der National Agency of Public Registry of Georgia
            <br />
            Identifikationsnummer: {OPERATOR.code}
          </p>
          <ContactLines emailLabel="E-Mail" formLabel="Kontaktformular" />
          <p>
            Inhaltlich verantwortlich: {OPERATOR.director}, Anschrift wie oben.
          </p>
        </Section>
      </div>
    </LegalPage>
  );
}

export default Impressum;
