import LegalLayout, { LegalSection } from "../components/LegalLayout";
import { CONTACT_EMAIL, LEGAL_ENTITY } from "../config";

/*
 * Starter policy. Every statement here is accurate for the site as built: the
 * only data collected is what the waitlist form asks for, and it goes to a
 * single Supabase table with no read access from the browser. It has NOT been
 * reviewed by a lawyer — do that before you take money or expand what you
 * collect, and revisit it if you add analytics.
 */
const Privacy = () => (
  <LegalLayout title="Privacy Policy" updated="4 August 2026">
    <LegalSection heading="The short version">
      <p>
        {LEGAL_ENTITY} collects the name, email address, and optional comments you submit through
        the early access form on this site. We use them to contact you about access to Borsa Auto.
        We do not sell your information, and we do not share it with third parties for their own
        marketing.
      </p>
    </LegalSection>

    <LegalSection heading="What we collect">
      <ul>
        <li>
          <strong className="text-foreground">Information you give us.</strong> Your name, email
          address, and anything you write in the comments field of the early access form.
        </li>
        <li>
          <strong className="text-foreground">Nothing else.</strong> This site does not run
          analytics, advertising trackers, or third-party cookies, and it does not build a profile
          of your browsing.
        </li>
      </ul>
    </LegalSection>

    <LegalSection heading="How we use it">
      <p>
        Solely to reach out to you about early access to Borsa Auto and, if you asked us something,
        to answer it. We will not add you to a newsletter or unrelated mailing list.
      </p>
    </LegalSection>

    <LegalSection heading="Where it's stored">
      <p>
        Submissions are stored in a Postgres database hosted by Supabase, on servers in the United
        States. Access is limited to {LEGAL_ENTITY} personnel. The form can write to that database
        but cannot read from it, so no visitor to this site can retrieve anyone else&rsquo;s
        submission.
      </p>
    </LegalSection>

    <LegalSection heading="How long we keep it">
      <p>
        Until you ask us to delete it, or until we shut the waitlist down and no longer need it,
        whichever comes first.
      </p>
    </LegalSection>

    <LegalSection heading="Your choices">
      <p>
        Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> at any time to see what
        we hold about you, correct it, or have it deleted. We&rsquo;ll action deletion requests
        promptly and confirm when it&rsquo;s done. Depending on where you live you may have
        additional rights under laws such as the GDPR or CCPA; we will honour those requests
        regardless of where you are.
      </p>
    </LegalSection>

    <LegalSection heading="Children">
      <p>This site is not directed to children under 13 and we do not knowingly collect their data.</p>
    </LegalSection>

    <LegalSection heading="Changes">
      <p>
        If this policy changes materially we will update the date at the top of this page. If the
        change affects how we use information you have already given us, we will email you first.
      </p>
    </LegalSection>

    <LegalSection heading="Contact">
      <p>
        Questions about this policy: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
    </LegalSection>
  </LegalLayout>
);

export default Privacy;
