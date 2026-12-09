import { LOGIN_URL, SIGNUP_URL } from "../config";
import { revealClass, useReveal } from "../lib/useReveal";

const GetStarted = () => {
  const reveal = useReveal<HTMLDivElement>();

  return (
    <section id="start" className="border-t border-border">
      <div
        ref={reveal.ref}
        className={`mx-auto flex max-w-7xl flex-col items-start justify-between gap-10 px-6 py-24 md:flex-row md:items-end md:py-32 lg:px-10 ${revealClass(reveal.visible)}`}
      >
        <div className="max-w-2xl">
          <h2 className="display-lg text-foreground">
            Price a car in the time it takes to read one listing.
          </h2>
          <p className="mt-6 max-w-lg text-[17px] leading-relaxed text-muted-foreground">
            Free while Borsa Auto is in beta. Create an account with your email and you're in.
          </p>
        </div>
        <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <a
            href={SIGNUP_URL}
            className="label-mono inline-flex items-center justify-center bg-foreground px-7 py-3.5 text-background transition-opacity hover:opacity-90"
          >
            Create free account
          </a>
          <a
            href={LOGIN_URL}
            className="label-mono inline-flex items-center justify-center border border-border px-7 py-3.5 text-foreground transition-colors hover:border-border-hover"
          >
            Log in
          </a>
        </div>
      </div>
    </section>
  );
};

export default GetStarted;
