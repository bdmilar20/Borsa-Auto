import { LOGIN_URL, SIGNUP_URL } from "../config";
import { revealClass, useReveal } from "@/hooks/use-reveal";

const ClosingCta = () => {
  const { ref, visible } = useReveal<HTMLDivElement>();
  return (
    <section className="border-t border-border py-24 md:py-32">
      <div ref={ref} className={`shell flex flex-col justify-between gap-10 md:flex-row md:items-end ${revealClass(visible)}`}>
        <div className="max-w-2xl">
          <h2 className="display-lg text-foreground">Research a car the way you would a stock.</h2>
          <p className="mt-6 max-w-lg text-[17px] leading-relaxed text-muted-foreground">
            Free while Borsa Auto is in beta. Sign in with Google, GitHub or a code sent to your email. Research briefs, the methodology and the data quality report are open without an account.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <a href={SIGNUP_URL} className="btn-primary">
            Create free account
          </a>
          <a href={LOGIN_URL} className="btn-secondary">
            Sign in
          </a>
        </div>
      </div>
    </section>
  );
};

export default ClosingCta;
