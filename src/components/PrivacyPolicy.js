import React from "react";
import { Link } from "react-router-dom";
import {
  LegalPage,
  Section,
  SubSection,
  List,
  Basis,
  EmailLink,
  OperatorAddress,
  Table,
} from "./LegalPage";

function PrivacyPolicy() {
  return (
    <LegalPage title="Privacy Policy" updated="December 28, 2026">
      <Section title="1. Who is responsible">
        <p>
          Jobna (the website jobna.app and the Jobna Chrome extension) is
          operated by:
        </p>
        <OperatorAddress />
        <p>
          Flymind LLC is the controller of your personal data under the EU
          General Data Protection Regulation (GDPR) and Georgia's Law on
          Personal Data Protection.
        </p>
      </Section>

      <Section title="2. What Jobna does, in short">
        <p>Jobna helps you with job applications:</p>
        <List>
          <li>
            <strong>CV analysis:</strong> compares your CV with a job ad and
            gives you a report.
          </li>
          <li>
            <strong>Job Tracker:</strong> keeps the jobs you save.
          </li>
          <li>
            <strong>My Profile:</strong> turns your CV into an applicant
            profile you can check and edit.
          </li>
          <li>
            <strong>Chrome extension:</strong> saves job ads to your Job
            Tracker and fills application forms from your profile.
          </li>
        </List>
        <p>
          We do not sell your data, show ads, or share your data for
          advertising.
        </p>
      </Section>

      <Section title="3. What data we process, and why">
        <SubSection title="3.1 Your account">
          <List>
            <li>
              First and last name, email address, job title, years of
              experience, country and year of birth, entered when you sign up.
            </li>
            <li>
              Your password is handled by Google Firebase Authentication. We
              never see it.
            </li>
            <li>
              Why: to create and run your account. Your year of birth confirms
              that you are at least 18.
            </li>
          </List>
          <Basis>performance of our contract with you (GDPR Art. 6(1)(b)).</Basis>
        </SubSection>

        <SubSection title="3.2 Beta access">
          <List>
            <li>
              Jobna is in a closed beta. If you request access, you fill in a
              Google Form, and we keep the data you enter there.
            </li>
            <li>
              If we let you in, your email address goes on our list of beta
              users.
            </li>
          </List>
          <Basis>steps before a contract, at your request (Art. 6(1)(b)).</Basis>
        </SubSection>

        <SubSection title="3.3 CV analysis">
          <List>
            <li>
              When you upload a CV file (PDF or Word), your browser reads the
              text out of it. The file itself is not uploaded.
            </li>
            <li>
              The CV text and the job ad text are sent to our server, then to
              Google's Gemini AI service, which writes the report.
            </li>
            <li>
              We save <strong>the report</strong> in your account, so you can
              open it again. We do <strong>not</strong> store your CV or the
              job ad on our server for this.
            </li>
            <li>
              Your browser keeps the last CV and job ad text on your device, so
              you don't have to enter them again.
            </li>
            <li>
              We count how many analyses you run each month, to apply the
              monthly limit.
            </li>
          </List>
          <Basis>performance of our contract (Art. 6(1)(b)).</Basis>
        </SubSection>

        <SubSection title="3.4 My Profile">
          <List>
            <li>
              When you create your profile from a CV, the CV text is sent to
              Gemini, which proposes the profile fields.
            </li>
            <li>
              We store your profile, the CV text it was made from, and the CV's
              file name, so you can edit the profile later.
            </li>
            <li>
              The profile can include: name, title, date and place of birth,
              nationality, marital status, contact details, work history,
              education, languages, skills, certificates and hobbies.
            </li>
            <li>
              Every field is optional. You decide what to keep, and you can
              delete the whole profile at any time on the My Profile page.
            </li>
            <li>
              We count how many CV readings you run each month, to apply the
              monthly limit.
            </li>
          </List>
          <Basis>
            performance of our contract (Art. 6(1)(b)). Some optional fields,
            such as nationality or marital status, are there only because some
            application forms ask for them. You choose whether to fill them in.
          </Basis>
        </SubSection>

        <SubSection title="3.5 Job Tracker (saved jobs)">
          <p>
            For each job you save: job title, company, job description, the
            site it came from, its web address, and your status and changes.
          </p>
          <p>
            You may also attach, to any saved job, the cover letter (as text)
            and the CV file (PDF or Word) you submitted, so you have a record of
            what you sent. CV files are held in Google Firebase Storage. Both are
            deleted when you remove them, delete the job, or delete your account.
          </p>
          <Basis>performance of our contract (Art. 6(1)(b)).</Basis>
        </SubSection>

        <SubSection title="3.6 The Jobna Chrome extension">
          <p>The extension only acts when you click it.</p>
          <List>
            <li>
              <strong>Save this job</strong> reads the job ad on the page you
              are on (title, company, description, link) and saves it to your
              Job Tracker. It also saves a Word copy of the job to your
              computer's Downloads folder.
            </li>
            <li>
              <strong>Fill this application</strong> loads your Jobna profile
              and fills the empty fields of the form on the page you are on. It
              never submits the form, and it never sends anything from that
              page to Jobna. You check the form and submit it yourself.
            </li>
            <li>
              To know it's you, the extension keeps your Jobna user ID and a
              short-lived sign-in token in the browser's extension storage. It
              gets these from jobna.app when you are logged in there.
            </li>
            <li>
              The extension does not track your browsing and reads no page you
              haven't clicked it on.
            </li>
          </List>
          <p>
            <strong>Chrome Web Store Limited Use:</strong> our use of
            information received through the extension complies with the
            Chrome Web Store User Data Policy, including the Limited Use
            requirements. It is used only to provide the features described
            above.
          </p>
        </SubSection>

        <SubSection title="3.7 Technical data">
          <List>
            <li>
              When you use Jobna, our hosting providers (Netlify and Google
              Firebase) process technical data such as your IP address, the
              time of access, your browser type and error messages. This is
              needed to deliver the site and keep it secure.
            </li>
            <li>
              Our own server logs record only technical facts such as timings
              and text lengths, never the content of your CV, job ads or
              reports.
            </li>
          </List>
          <Basis>
            our legitimate interest in running a secure, working service (Art.
            6(1)(f)).
          </Basis>
        </SubSection>

        <SubSection title="3.8 Contacting us">
          <p>
            If you write to us through the{" "}
            <Link to="/contact" className="text-blue-600 underline">
              contact form
            </Link>{" "}
            or by email, we use your name, email address and message to answer
            you. Contact form messages are received through Netlify Forms.
          </p>
          <Basis>Art. 6(1)(b) or our legitimate interest in answering (Art. 6(1)(f)).</Basis>
        </SubSection>
      </Section>

      <Section title="4. AI processing">
        <List>
          <li>
            CV analysis and profile reading use Google's Gemini API, through a
            paid Google Cloud account.
          </li>
          <li>
            Under Google's terms for paid use, Google does not use what we send
            to train or improve its models. Google may keep it for a limited
            time to detect abuse.
          </li>
          <li>
            The reports and profile suggestions are produced automatically.
            They are suggestions for you, not decisions about you. Jobna does
            not accept or reject anyone for a job, and makes no decision with
            legal or similar effect (GDPR Art. 22).
          </li>
          <li>AI can make mistakes, so always check the results.</li>
        </List>
      </Section>

      <Section title="5. Who processes data for us">
        <p>
          We use these service providers. They process data only on our
          instructions, under data processing agreements:
        </p>
        <Table
          head={["Provider", "What for"]}
          rows={[
            [
              "Google (Firebase Authentication, Cloud Firestore, Storage)",
              "Sign-in, and storing account data, reports, saved jobs, profiles and submitted CV files",
            ],
            [
              "Google (Gemini API)",
              "Writing CV analyses and reading CVs into profiles",
            ],
            ["Google (Forms)", "Beta access requests"],
            [
              "Netlify, Inc.",
              "Hosting the website, running our server functions, and receiving contact form messages",
            ],
          ]}
        />
        <p>We share data with authorities only when the law requires it.</p>
      </Section>

      <Section title="6. International transfers">
        <p>
          Flymind LLC is based in Georgia. Google and Netlify may process data
          in the United States and other countries. For transfers from the EU,
          these providers rely on the EU–US Data Privacy Framework and/or the
          European Commission's Standard Contractual Clauses.
        </p>
      </Section>

      <Section title="7. How long we keep data">
        <Table
          head={["Data", "Kept until"]}
          rows={[
            ["Account data", "You delete your account"],
            ["Saved jobs and reports", "You delete them, or your account"],
            [
              "Cover letters and CV files attached to a job",
              "You remove them, delete the job, or delete your account",
            ],
            [
              "My Profile, including the CV text it was made from",
              "You delete the profile, or your account",
            ],
            ["Monthly usage counts", "You delete your account"],
            [
              "Beta requests and the beta list",
              "The beta ends, or you ask us to delete them",
            ],
            ["Contact messages", "Your request is dealt with, at most 12 months"],
            [
              "Hosting logs",
              "The providers' standard periods, usually a few weeks",
            ],
            [
              "Data in your browser and the extension",
              "You clear it, sign out, or remove the extension",
            ],
          ]}
        />
        <p>
          <strong>Deleting your account:</strong> you can delete your account
          yourself on your{" "}
          <Link to="/account" className="text-blue-600 underline">
            My Account
          </Link>{" "}
          page (at the bottom). This deletes your account, profile, saved jobs
          (including any cover letters and CV files you attached to them),
          reports and usage counts straight away. Word files the extension
          saved on your computer stay there. You can also ask us by email.
        </p>
      </Section>

      <Section title="8. Cookies and browser storage">
        <List>
          <li>
            Jobna uses no advertising or analytics cookies, and no tracking.
          </li>
          <li>
            We store only what the site needs to work: your sign-in (Firebase
            keeps it in your browser), and the last CV and job ad text, so you
            don't have to enter them again.
          </li>
          <li>
            Because this storage is strictly necessary for the service you
            asked for, no consent banner is needed.
          </li>
        </List>
      </Section>

      <Section title="9. Your rights">
        <p>You have the right to:</p>
        <List>
          <li>access your data;</li>
          <li>correct it;</li>
          <li>have it deleted;</li>
          <li>restrict its processing;</li>
          <li>data portability;</li>
          <li>object to processing based on legitimate interest;</li>
          <li>withdraw any consent you gave, with effect for the future.</li>
        </List>
        <p>
          To use these rights, email <EmailLink />.
        </p>
        <p>
          You can also complain to a data protection authority: in the EU, the
          authority in your country of residence; in Georgia, the Personal
          Data Protection Service of Georgia.
        </p>
      </Section>

      <Section title="10. Age">
        <p>Jobna is only for people aged 18 or older.</p>
      </Section>

      <Section title="11. Security">
        <List>
          <li>All connections to Jobna are encrypted (HTTPS).</li>
          <li>
            Profiles, reports and usage counts can only be read or changed
            through our server, after it has checked your sign-in.
          </li>
          <li>
            No system is completely secure, but we work to protect your data
            and to fix problems quickly.
          </li>
        </List>
      </Section>

      <Section title="12. Changes to this policy">
        <p>
          If we change this policy, we update the date at the top. For
          important changes, we tell you by email or on the site before they
          apply.
        </p>
      </Section>

      <Section title="13. Contact">
        <OperatorAddress />
        <p>
          Or use our{" "}
          <Link to="/contact" className="text-blue-600 underline">
            contact form
          </Link>
          .
        </p>
      </Section>
    </LegalPage>
  );
}

export default PrivacyPolicy;
