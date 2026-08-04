import LegalLayout, { LegalSection } from "../components/LegalLayout";
import { CONTACT_EMAIL, LEGAL_ENTITY } from "../config";

/*
 * Starter terms covering this marketing site and the waitlist only. They do NOT
 * cover a paid product, user accounts, or the app itself — you'll need real
 * terms of service, drafted or reviewed by a lawyer, before you charge anyone
 * or open up logins.
 */
const Terms = () => (
  <LegalLayout title="Terms of Use" updated="4 August 2026">
    <LegalSection heading="Scope">
      <p>
        These terms cover your use of this website and the early access waitlist operated by{" "}
        {LEGAL_ENTITY}. They do not cover the Borsa Auto application itself, which is not yet
        generally available and will have its own terms when it launches.
      </p>
    </LegalSection>

    <LegalSection heading="Early access is not a guarantee">
      <p>
        Joining the waitlist does not entitle you to access, to a particular timeline, or to any
        specific features. Borsa Auto is under active development. We may change, delay, or
        discontinue it, and we may decide who to onboard and when.
      </p>
    </LegalSection>

    <LegalSection heading="Information only &mdash; not advice">
      <p>
        Borsa Auto aggregates publicly available auction data and presents it for informational
        purposes. Nothing on this site or in the product is investment, financial, tax, or legal
        advice, and nothing here is a recommendation to buy or sell any vehicle or asset. Collector
        cars are illiquid and their values can fall as well as rise. Do your own diligence and
        consult a qualified professional before making a purchase or sale.
      </p>
    </LegalSection>

    <LegalSection heading="Accuracy">
      <p>
        We work to keep our data correct, but it comes from third-party sources and we cannot
        guarantee that it is accurate, complete, or current. This site and its content are provided
        &ldquo;as is,&rdquo; without warranties of any kind, express or implied.
      </p>
    </LegalSection>

    <LegalSection heading="What you agree not to do">
      <ul>
        <li>Submit someone else&rsquo;s information to the waitlist without their permission.</li>
        <li>Scrape, copy, or systematically extract content from this site.</li>
        <li>Attempt to gain unauthorised access to our systems, or disrupt them.</li>
      </ul>
    </LegalSection>

    <LegalSection heading="Intellectual property">
      <p>
        The design, text, and branding on this site belong to {LEGAL_ENTITY}. Vehicle marques and
        model names are the trademarks of their respective owners and are used here descriptively;
        no affiliation or endorsement is implied.
      </p>
    </LegalSection>

    <LegalSection heading="Liability">
      <p>
        To the fullest extent permitted by law, {LEGAL_ENTITY} is not liable for any indirect,
        incidental, or consequential loss arising from your use of this site or reliance on its
        content.
      </p>
    </LegalSection>

    <LegalSection heading="Changes">
      <p>
        We may update these terms. The date at the top of this page reflects the most recent
        version, and continuing to use the site means you accept it.
      </p>
    </LegalSection>

    <LegalSection heading="Contact">
      <p>
        Questions: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
    </LegalSection>
  </LegalLayout>
);

export default Terms;
