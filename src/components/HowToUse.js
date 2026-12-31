import React from "react";
import { Link } from "react-router-dom";

const CHROME_EXTENSION_URL =
  "https://chromewebstore.google.com/detail/jobna/ogdciaclgeoomemcfmfhjdonkmmhhaei";
const BETA_FORM_URL =
  "https://docs.google.com/forms/d/1HQKEO02oaLqJF2_vJzzdK2byl4mfFNUNyr9lvx22HCo/viewform";
const CONTACT_EMAIL = "jobna.ai.co@gmail.com";

const SECTIONS = [
  { id: "getting-started", title: "Getting started" },
  { id: "chrome-extension", title: "Saving jobs with the Chrome extension" },
  { id: "job-tracker", title: "Your Job Tracker" },
  { id: "match-analysis", title: "CV and job match analysis" },
  { id: "my-profile", title: "Your profile and master CV" },
  { id: "application-filler", title: "Filling in application forms" },
  { id: "browse-jobs", title: "Browse Jobs" },
  { id: "privacy", title: "Your data" },
  { id: "faq", title: "Questions and problems" },
];

// To add a screenshot later, put the image in public/help/ and add it where
// a "Screenshot:" comment is, e.g.
// <img src="/help/extension-button.png" alt="..." className="rounded-lg border my-4" />

function Section({ id, number, title, children }) {
  return (
    <section id={id} className="scroll-mt-6">
      <h2 className="text-2xl font-bold text-gray-900 mb-4">
        {number}. {title}
      </h2>
      <div className="space-y-4 text-gray-700 leading-relaxed">{children}</div>
    </section>
  );
}

function SubHeading({ children }) {
  return (
    <h3 className="text-lg font-semibold text-gray-900 pt-2">{children}</h3>
  );
}

function Steps({ children }) {
  return <ol className="list-decimal pl-6 space-y-2">{children}</ol>;
}

function Bullets({ children }) {
  return <ul className="list-disc pl-6 space-y-2">{children}</ul>;
}

function Note({ children }) {
  return (
    <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-gray-700">
      {children}
    </div>
  );
}

function ExternalLink({ href, children }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-blue-600 hover:text-blue-700 underline"
    >
      {children}
    </a>
  );
}

function InternalLink({ to, children }) {
  return (
    <Link to={to} className="text-blue-600 hover:text-blue-700 underline">
      {children}
    </Link>
  );
}

function HowToUse() {
  return (
    <div className="py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto">
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-gray-900 mb-4">
            How to use Jobna
          </h1>
          <p className="text-lg text-gray-600">
            Save jobs, track your applications, check how well your CV fits a
            job, and fill in application forms.
          </p>
        </div>

        <nav
          aria-label="Contents"
          className="bg-white rounded-2xl shadow-xl p-6 mb-8"
        >
          <h2 className="text-lg font-semibold text-gray-900 mb-3">Contents</h2>
          <ol className="list-decimal pl-6 space-y-1">
            {SECTIONS.map((section) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  className="text-blue-600 hover:text-blue-700"
                >
                  {section.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="bg-white rounded-2xl shadow-xl p-8 space-y-12">
          <Section id="getting-started" number={1} title="Getting started">
            <p>
              Jobna is in a closed beta. To create an account, your email
              address has to be on the beta list.
            </p>
            <p>
              <strong>Free during beta.</strong> Jobna is free while in closed
              beta. Pricing may come later; we'll give clear notice first.
            </p>
            <Steps>
              <li>
                Not invited yet? Apply with the{" "}
                <ExternalLink href={BETA_FORM_URL}>beta access form</ExternalLink>
                . We will let you know when your email address is added.
              </li>
              <li>
                Go to <InternalLink to="/signup">Sign Up</InternalLink> and
                create your account with the invited email address.
              </li>
              <li>
                Next time, use <InternalLink to="/login">Log In</InternalLink>.
              </li>
            </Steps>
            <p>
              <strong>My Account</strong> (top right) shows your details and
              takes you to your Job Tracker, your Profile and the CV analysis.
            </p>
          </Section>

          <Section
            id="chrome-extension"
            number={2}
            title="Saving jobs with the Chrome extension"
          >
            <p>
              The Jobna Chrome extension adds a button to LinkedIn job pages.
              One click saves the job to your Job Tracker.
            </p>

            <SubHeading>Install and connect</SubHeading>
            <Steps>
              <li>
                Install{" "}
                <ExternalLink href={CHROME_EXTENSION_URL}>
                  Jobna from the Chrome Web Store
                </ExternalLink>
                .
              </li>
              <li>
                Open or refresh <strong>jobna.app</strong> while you are logged
                in. This connects the extension to your account. You don't need
                to log in to the extension itself.
              </li>
            </Steps>

            <SubHeading>Save a job</SubHeading>
            <Steps>
              <li>Open a job on LinkedIn Jobs.</li>
              <li>
                Click <strong>SAVE THE JOB LEAD</strong>, the Jobna button on
                the page.
              </li>
              <li>
                When the button says <strong>✓ SAVED TO JOBNA!</strong>, the
                job is in your Job Tracker, in the <em>Job leads</em> folder.
              </li>
            </Steps>
            {/* Screenshot: the Jobna button on a LinkedIn job page */}
            <p>
              Each saved job gets a ticket number, such as JOB-012. The
              extension also downloads a Word file with the job's details to
              your Downloads folder, so you keep a copy even if the job ad is
              taken down.
            </p>

            <SubHeading>Saving from other job sites</SubHeading>
            <p>
              On other job sites, such as StepStone, Indeed, Devex or
              ReliefWeb, open the job, click the <strong>Jobna icon</strong> in
              Chrome's toolbar (next to the address bar) and choose{" "}
              <strong>Save this job</strong>. (Can't see the icon? Click the
              puzzle-piece icon and pin Jobna.) A message on the page confirms
              the save.
            </p>

            <SubHeading>If saving doesn't work</SubHeading>
            <Bullets>
              <li>
                <strong>"Jobna is not connected to your account yet"</strong> or{" "}
                <strong>"Your Jobna login has expired"</strong>: open or
                refresh jobna.app while logged in, then click the button
                again.
              </li>
              <li>
                <strong>No button on the page</strong>: refresh the LinkedIn
                page. Check that the extension is turned on in Chrome's
                extensions menu.
              </li>
              <li>
                <strong>SAVE FAILED</strong>: wait a moment and try again. If
                it keeps failing, write to us (see{" "}
                <a href="#faq" className="text-blue-600 hover:text-blue-700 underline">
                  Questions and problems
                </a>
                ).
              </li>
            </Bullets>
          </Section>

          <Section id="job-tracker" number={3} title="Your Job Tracker">
            <p>
              The Job Tracker keeps every job you are interested in, from the
              first look to the interview. Open it with{" "}
              <strong>Your Job Tracker</strong> on the home page or in My
              Account.
            </p>
            {/* Screenshot: the Job Tracker with the folders */}

            <SubHeading>The overview table</SubHeading>
            <p>
              At the top, a table lists all your jobs with their ticket
              number, company, role, status, the date you saved them and
              where they came from.
            </p>
            <Bullets>
              <li>
                Use the <strong>search box</strong> above the table to find
                jobs by ticket, company, role, status or source.
              </li>
              <li>
                Click a job's <strong>ticket</strong>, <strong>company</strong>{" "}
                or <strong>role</strong> to jump to its card. The card lights up
                for a moment so you can spot it.
              </li>
              <li>
                Click a job's <strong>status</strong> to open that folder.
              </li>
              <li>
                On any card, the <strong>↑</strong> arrow takes you back to the
                job's row in the table.
              </li>
            </Bullets>

            <SubHeading>The five status folders</SubHeading>
            <Bullets>
              <li>
                <strong>Job leads</strong>: jobs you have saved but not
                applied to yet. New jobs start here.
              </li>
              <li>
                <strong>Applied</strong>: you have sent your application.
              </li>
              <li>
                <strong>Post Comm</strong> (post communication): the employer
                has been in touch since you applied, for example with
                questions, an interview invitation or a request for more
                documents.
              </li>
              <li>
                <strong>Next stage</strong>: you are moving forward in the
                hiring process.
              </li>
              <li>
                <strong>Not a match</strong>: jobs you decided against, or
                that turned you down. This folder sits apart on the right,
                because it is an end point rather than a step.
              </li>
            </Bullets>
            <p>
              The folders are shown as tabs above your job cards. Click a tab
              to see that folder's cards; the open tab joins the panel below
              it. Use the search box at the top of the panel to find a job by
              title, company or ticket number, and the sort menu to order
              them by date or company.
            </p>

            <SubHeading>Moving a job to another folder</SubHeading>
            <Bullets>
              <li>
                Click the <strong>→</strong> arrow on a card to move it one
                step forward: Job leads → Applied → Post Comm → Next stage.
                The arrow never moves a job to Not a match.
              </li>
              <li>
                Drag the card and drop it on any folder tab.
              </li>
              <li>
                Or choose <strong>Move to</strong> in the card's{" "}
                <strong>⋯</strong> menu or in its details panel. This also
                works on phones and lets you move a job back.
              </li>
            </Bullets>

            <SubHeading>What you can do with a job card</SubHeading>
            <Bullets>
              <li>
                <strong>Click the card</strong> (or <strong>Details →</strong>)
                to open its details panel on the right. It shows the full job
                description and all actions. Close it with ✕, by clicking
                outside it, or with the Esc key.
              </li>
              <li>
                <strong>Edit title and company</strong> (in the details
                panel): correct a job's title or company, for example when a
                card says "Unknown Position" or "Unknown Company" because the
                job page could not be read.
              </li>
              <li>
                <strong>Analyze This Lead</strong>: check how well your CV fits
                this job (see{" "}
                <a
                  href="#match-analysis"
                  className="text-blue-600 hover:text-blue-700 underline"
                >
                  CV and job match analysis
                </a>
                ).
              </li>
              <li>
                <strong>Open the Source</strong>: open the original job ad.
              </li>
              <li>
                <strong>Download as word file</strong>: save the job as a Word
                document.
              </li>
              <li>
                <strong>Delete</strong>: remove the job for good. You will be
                asked to confirm.
              </li>
            </Bullets>
            <p>
              Analyze This Lead is on the card itself. Open the Source, Download
              and Delete are in the card's <strong>⋯</strong> menu and in the
              details panel.
            </p>

            <SubHeading>Adding a job by hand</SubHeading>
            <p>
              Found a job somewhere other than LinkedIn? Click{" "}
              <strong>+ Create New Job Card</strong>, then fill in the job
              title, company, link and job description. The card gets the
              next ticket number and today's date, and goes into Job leads.
            </p>
          </Section>

          <Section
            id="match-analysis"
            number={4}
            title="CV and job match analysis"
          >
            <p>
              The analysis compares your CV with a job description. It shows
              which requirements of the job your CV covers, what is missing,
              and what to improve first.
            </p>

            <SubHeading>Run an analysis</SubHeading>
            <Steps>
              <li>
                <InternalLink to="/upload-cv">Upload your CV</InternalLink>{" "}
                (PDF, DOC, DOCX or TXT).
              </li>
              <li>
                Add the job description: either{" "}
                <InternalLink to="/upload-job-description">
                  upload it as a file
                </InternalLink>
                , or click <strong>Analyze This Lead</strong> on a job card in
                your Job Tracker.
              </li>
              <li>
                On the <InternalLink to="/analyze-now">Analyze</InternalLink>{" "}
                page, check that both show as uploaded and click{" "}
                <strong>Start Analysis</strong>. It usually takes 5 to 10
                seconds.
              </li>
            </Steps>
            <p>You need to be logged in to run an analysis.</p>

            <SubHeading>Read the report</SubHeading>
            {/* Screenshot: a match report */}
            <Bullets>
              <li>
                <strong>The score</strong> (0 to 100) shows how well your CV
                covers the job's requirements:
                <ul className="list-disc pl-6 mt-2 space-y-1">
                  <li>
                    <strong>Strong</strong>: 80 or more
                  </li>
                  <li>
                    <strong>Good</strong>: 65 to 79
                  </li>
                  <li>
                    <strong>Partial</strong>: 45 to 64
                  </li>
                  <li>
                    <strong>Weak</strong>: below 45
                  </li>
                </ul>
              </li>
              <li>
                <strong>Must-have requirements met</strong>: how many of the
                job's essential requirements your CV shows. Must-haves count
                three times as much as nice-to-haves in the score.
              </li>
              <li>
                <strong>What to improve first</strong>: the changes that would
                help your application most.
              </li>
              <li>
                <strong>Requirements</strong>: each requirement of the job,
                marked as <em>met</em>, <em>partly met</em> or{" "}
                <em>missing</em>, with a suggestion for the ones that are not
                fully met.
              </li>
              <li>
                <strong>From your CV</strong>: the line in your CV that shows
                you meet a requirement. Every quote is checked against your
                CV. If the AI cannot point to an exact line, the requirement
                counts as partly met at most.
              </li>
              <li>
                <strong>CV writing tips</strong>: what your CV does well and
                how to present it better. These tips don't change the score.
              </li>
            </Bullets>
            <Note>
              The score is an AI estimate of how well your CV matches the job
              description. It is not a prediction of the employer's decision,
              and employers' hiring systems work in different ways. Only add
              experience to your CV that you really have.
            </Note>

            <SubHeading>Monthly limit</SubHeading>
            <Bullets>
              <li>You can run 30 analyses a month. The count resets on the 1st.</li>
              <li>
                Running the same CV and job description again shows the saved
                report. It's instant and doesn't count.
              </li>
              <li>An analysis that fails doesn't count either.</li>
            </Bullets>

            <SubHeading>If the analysis fails</SubHeading>
            <Bullets>
              <li>
                <strong>"The analysis took too long"</strong> or{" "}
                <strong>"unreadable answer"</strong>: click Start Analysis
                again. The second try usually works.
              </li>
              <li>
                <strong>"Google's AI service is overloaded"</strong>: the AI
                service is busy. Try again in a few minutes.
              </li>
              <li>
                <strong>"The AI service has reached its usage limit"</strong>:
                try again later.
              </li>
              <li>
                <strong>"You have used all 30 analyses for this month"</strong>
                : you can analyze again from the 1st of next month. Saved
                reports still open.
              </li>
              <li>
                <strong>"Please log in"</strong> or{" "}
                <strong>"Your sign-in has expired"</strong>: log in again.
              </li>
            </Bullets>
          </Section>

          <Section
            id="my-profile"
            number={5}
            title="Your profile and master CV"
          >
            <p>
              <strong>My Profile</strong> stores the details job application
              forms usually ask for — your name and contact details, work
              history, education, languages, skills, and form-specific fields
              such as date of birth, nationality and marital status. Jobna uses
              it to fill in application forms for you (see{" "}
              <a
                href="#application-filler"
                className="text-blue-600 hover:text-blue-700 underline"
              >
                Filling in application forms
              </a>
              ). Only you can see it.
            </p>
            <p>
              Open it from <strong>My Account → My Profile → Open My
              Profile</strong>, or go straight to{" "}
              <InternalLink to="/profile">My Profile</InternalLink>.
            </p>

            <SubHeading>Create it from your master CV</SubHeading>
            <Steps>
              <li>
                Click <strong>Upload CV</strong> and choose your master CV
                (PDF, Word or TXT).
              </li>
              <li>
                Jobna reads it and fills in the form below. Check every section
                and add anything your CV left out — date of birth and
                nationality, for example.
              </li>
              <li>
                Click <strong>Save</strong>. Your saved profile only changes
                when you click Save.
              </li>
            </Steps>
            <p>
              Reading a CV uses one of a limited number of CV readings each
              month; the page shows how many you have left. You can always fill
              in or edit the profile by hand.
            </p>

            <SubHeading>Keep it up to date</SubHeading>
            <Bullets>
              <li>
                Add or reorder your <strong>work history, education,
                languages, skills and certificates</strong> with the add
                buttons and the ↑ / ↓ arrows.
              </li>
              <li>
                A bar at the bottom of the page shows whether you have unsaved
                changes. Click <strong>Save</strong> to keep them.
              </li>
              <li>
                <strong>Delete this profile</strong> removes your saved profile
                and the CV text saved with it. Your Job Tracker is not
                affected.
              </li>
            </Bullets>
          </Section>

          <Section
            id="application-filler"
            number={6}
            title="Filling in application forms"
          >
            <p>
              When you apply on a company's website, the Jobna Chrome extension
              can fill the application form from your saved profile, so you
              don't have to type the same details again and again.
            </p>
            <p>You need two things first:</p>
            <Bullets>
              <li>
                A saved{" "}
                <a
                  href="#my-profile"
                  className="text-blue-600 hover:text-blue-700 underline"
                >
                  profile
                </a>
                .
              </li>
              <li>
                The{" "}
                <ExternalLink href={CHROME_EXTENSION_URL}>
                  Jobna Chrome extension
                </ExternalLink>{" "}
                installed and connected (see{" "}
                <a
                  href="#chrome-extension"
                  className="text-blue-600 hover:text-blue-700 underline"
                >
                  Saving jobs with the Chrome extension
                </a>
                ).
              </li>
            </Bullets>

            <SubHeading>Fill a form</SubHeading>
            <Steps>
              <li>Open the company's online application form.</li>
              <li>
                Click the <strong>Jobna icon</strong> in Chrome's toolbar and
                choose <strong>Fill this application</strong>.
              </li>
              <li>
                Jobna fills in the fields it recognises and highlights them. If
                you change your mind, use <strong>Undo</strong>.
              </li>
            </Steps>

            <Note>
              Always check every field before you submit. Jobna{" "}
              <strong>never submits the form for you</strong>, and it leaves
              some things for you to handle yourself: file uploads (your CV and
              other attachments), consent checkboxes, and sensitive questions
              such as disability.
            </Note>
          </Section>

          <Section id="browse-jobs" number={7} title="Browse Jobs">
            <p>
              <InternalLink to="/browse-jobs">Browse Jobs</InternalLink>{" "}
              lists popular job boards, such as LinkedIn, StepStone and
              Indeed, so you can open them in one place. When you find a job
              on LinkedIn, save it with the Chrome extension. For other
              boards, use <strong>+ Create New Job Card</strong>.
            </p>
          </Section>

          <Section id="privacy" number={8} title="Your data">
            <Bullets>
              <li>
                Saved jobs are stored in your Jobna account, and only you can
                see them.
              </li>
              <li>
                Your CV and job description are kept in your browser so you
                can run analyses. Analysis reports are saved on our server so
                the same analysis doesn't have to run again.
              </li>
              <li>
                Your CV and job description are sent to Google's AI service
                (Gemini) to create the report.
              </li>
              <li>
                Your profile — the details and the master CV text you save on
                My Profile — is stored in your Jobna account, and only you can
                see it. When you create it from your CV, the CV text is sent to
                Gemini to fill in the profile for you to check.
              </li>
              <li>
                When you fill in an application form, the extension fills the
                fields in your browser from your profile and never submits the
                form.
              </li>
            </Bullets>
            <p>
              The full details are in our{" "}
              <InternalLink to="/privacy-policy">Privacy Policy</InternalLink>.
            </p>
          </Section>

          <Section id="faq" number={9} title="Questions and problems">
            <p>
              Something not working, or an idea for a new feature? Write to us
              at{" "}
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="text-blue-600 hover:text-blue-700 underline"
              >
                {CONTACT_EMAIL}
              </a>
              . If something went wrong, tell us what you clicked, what you
              expected and what happened, and add a screenshot if you can.
            </p>
          </Section>
        </div>
      </div>
    </div>
  );
}

export default HowToUse;
