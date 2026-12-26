import React from "react";
import { Link } from "react-router-dom";
import {
  LegalPage,
  Section,
  List,
  EmailLink,
  OperatorAddress,
} from "./LegalPage";

function TermsOfService() {
  return (
    <LegalPage title="Terms of Service" updated="December 26, 2026">
      <Section title="1. Who we are">
        <p>
          Jobna (the website jobna.app and the Jobna Chrome extension) is
          operated by:
        </p>
        <OperatorAddress />
        <p>
          These terms are the agreement between you and Flymind LLC
          (&quot;we&quot;, &quot;us&quot;) about your use of Jobna. How we
          handle your personal data is explained in our{" "}
          <Link to="/privacy-policy" className="text-blue-600 underline">
            Privacy Policy
          </Link>
          .
        </p>
      </Section>

      <Section title="2. The service">
        <List>
          <li>
            Jobna offers CV analysis against job ads, a Job Tracker for the
            jobs you save, My Profile (an applicant profile made from your CV),
            and a Chrome extension that saves jobs and fills application forms.
          </li>
          <li>
            Jobna is currently a free, closed beta. Some features have monthly
            limits, which are shown in the app.
          </li>
          <li>
            Because it is a beta, features may change, and we can't promise
            that Jobna is always available or free of errors.
          </li>
        </List>
      </Section>

      <Section title="3. Your account">
        <List>
          <li>You must be at least 18 years old to use Jobna.</li>
          <li>Please give accurate information when you sign up.</li>
          <li>
            Keep your password secret. Tell us straight away if you think
            someone else is using your account.
          </li>
        </List>
      </Section>

      <Section title="4. The Chrome extension and form filling">
        <List>
          <li>
            &quot;Fill this application&quot; fills empty form fields from your
            Jobna profile. It never submits a form for you.
          </li>
          <li>
            You are responsible for checking every filled field and for
            everything you submit to an employer.
          </li>
          <li>
            Job sites and application forms belong to other companies. Their
            own terms apply when you use them.
          </li>
        </List>
      </Section>

      <Section title="5. Acceptable use">
        <p>Please don't use Jobna to:</p>
        <List>
          <li>break the law or other people's rights;</li>
          <li>upload content that isn't yours to use, or that is harmful;</li>
          <li>pretend to be someone else;</li>
          <li>
            attack, overload or get around the limits of Jobna, or access it
            with automated tools other than our own extension.
          </li>
        </List>
      </Section>

      <Section title="6. Your content">
        <List>
          <li>
            Your CV, profile, saved jobs and other content stay yours.
          </li>
          <li>
            You allow us to store and process your content only as needed to
            provide Jobna to you, including sending it to our AI provider as
            described in the Privacy Policy.
          </li>
          <li>
            You confirm that you may use the content you add, for example that
            a CV you upload is your own.
          </li>
        </List>
      </Section>

      <Section title="7. AI results">
        <List>
          <li>
            CV analyses and profile suggestions are produced by AI. They are
            suggestions, not guarantees, and they can be wrong or incomplete.
          </li>
          <li>
            You decide what to do with them. We don't promise any job, interview
            or other outcome.
          </li>
        </List>
      </Section>

      <Section title="8. Our rights">
        <p>
          The Jobna name, website, extension and software belong to Flymind
          LLC. You may use them as offered, but not copy, resell or
          reverse-engineer them.
        </p>
      </Section>

      <Section title="9. Liability">
        <List>
          <li>
            We are liable without limit for damage caused intentionally or by
            gross negligence, for injury to life, body or health, and wherever
            the law does not allow liability to be limited.
          </li>
          <li>
            For slight negligence, we are liable only if we break an obligation
            that is essential for the service, and only for the typical damage
            that could be foreseen.
          </li>
          <li>Apart from that, our liability is excluded.</li>
          <li>
            Please keep your own copy of important documents, such as your CV.
          </li>
        </List>
      </Section>

      <Section title="10. Ending your use of Jobna">
        <List>
          <li>
            You can stop using Jobna and delete your account at any time, on
            your My Account page.
          </li>
          <li>
            We may close your account, or end the beta, with at least 30 days'
            notice by email. If you seriously break these terms, we may close
            your account immediately.
          </li>
        </List>
      </Section>

      <Section title="11. Changes to these terms">
        <p>
          If we change these terms, we email you at least 30 days before the
          changes apply. If you don't agree, you can object or delete your
          account before then. If you do neither, the new terms apply from that
          date; we remind you of this in the email.
        </p>
      </Section>

      <Section title="12. Governing law">
        <p>
          These terms are governed by the laws of Georgia. If you are a
          consumer living in the EU or elsewhere, you keep the protection of
          the mandatory consumer laws of your country, and you may bring a
          claim in the courts where you live.
        </p>
      </Section>

      <Section title="13. Contact">
        <p>
          Questions about these terms: <EmailLink />, or use our{" "}
          <Link to="/contact" className="text-blue-600 underline">
            contact form
          </Link>
          .
        </p>
      </Section>
    </LegalPage>
  );
}

export default TermsOfService;
