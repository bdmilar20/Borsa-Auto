import LegalLayout, { LegalSection } from "../components/LegalLayout";
import { CONTACT_EMAIL, LEGAL_ENTITY } from "../config";

/*
 * Starter policy. Every statement here is accurate for the product as built:
 * accounts are Supabase Auth email + password, the watchlist lives in the
 * browser, and earlier waitlist entries sit in a table the browser cannot read.
 * It has NOT been reviewed by a lawyer — do that before you take money or
 * expand what you collect, and revisit it if you add analytics.
 */
const Privacy = () => (
  <LegalLayout title="Privacy Policy" updated="9 December 2026">
    <LegalSection heading="The short version">
      <p>
        {LEGAL_ENTITY} collects the email address you sign up with so you can log in to Borsa
        Auto, and uses it only to run your account. We do not sell your information, and we do not
        share it with third parties for their own marketing.
      </p>
    </LegalSection>

    <LegalSection heading="What we collect">
      <ul>
        <li>
          <strong className="text-foreground">Your account.</strong> Your email address and a
          password, which is stored only as a one-way hash. If you joined our earlier waitlist, we
          also hold the name, email, and comments you gave then.
        </li>
        <li>
          <strong className="text-foreground">Kept on your device.</strong> Your watchlist and
          display settings are saved in your own browser, not on our servers.
        </li>
        <li>
          <strong className="text-foreground">Nothing else.</strong> We do not run analytics,
          advertising trackers, or third-party cookies, and we do not build a profile of your
          browsing.
        </li>
      </ul>
    </LegalSection>

    <LegalSection heading="How we use it">
      <p>
        To sign you in, to send the emails your account needs (confirming your address, resetting
        your password), and to answer you if you write to us. We will not add you to a newsletter
        or unrelated mailing list.
      </p>
    </LegalSection>

    <LegalSection heading="Where it's stored">
      <p>
        Accounts are stored in a Postgres database hosted by Supabase, on servers in the United
        States. Access is limited to {LEGAL_ENTITY} personnel, and no other user can see your
        account details.
      </p>
    </LegalSection>

    <LegalSection heading="How long we keep it">
      <p>
        For as long as you have an account. Ask us to delete it and we remove your account and any
        waitlist entry with it.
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
