import { useId, useState, type FormEvent } from "react";
import { joinWaitlist, validate, type WaitlistSubmission } from "../lib/waitlist";

const EMPTY: WaitlistSubmission = { name: "", email: "", comments: "" };

type FieldErrors = Partial<Record<keyof WaitlistSubmission, string>>;

const fieldClass = (hasError: boolean) =>
  `w-full rounded-md border bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/70 transition-colors focus:outline-none focus:ring-2 focus:ring-ring/40 ${
    hasError ? "border-destructive" : "border-border focus:border-border-hover"
  }`;

const WaitlistForm = () => {
  const id = useId();
  const [values, setValues] = useState<WaitlistSubmission>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<"ok" | "duplicate" | null>(null);
  // Bots fill every field they find; humans never see this one.
  const [honeypot, setHoneypot] = useState("");

  const set = (field: keyof WaitlistSubmission) => (value: string) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    setFormError(null);
    const nextErrors = validate(values);
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    // Silently accept and discard obvious bot submissions.
    if (honeypot.trim().length > 0) {
      setDone("ok");
      return;
    }

    setSubmitting(true);
    const result = await joinWaitlist(values);
    setSubmitting(false);

    if (result.status === "error") {
      setFormError(result.message);
      return;
    }

    setValues(EMPTY);
    setDone(result.status);
  };

  if (done) {
    return (
      <div
        role="status"
        className="rounded-xl border border-border bg-background p-8 text-center md:p-10"
      >
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-foreground/10">
          <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
            <path
              d="M5 10.5l3.2 3.2L15 7"
              fill="none"
              stroke="hsl(var(--foreground))"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <h3 className="mt-5 text-lg font-semibold text-foreground">
          {done === "duplicate" ? "You're already on the list." : "You're on the list."}
        </h3>
        <p className="mx-auto mt-2 max-w-sm leading-relaxed text-muted-foreground">
          {done === "duplicate"
            ? "That email is already registered — no need to sign up twice. We'll be in touch."
            : "We're onboarding early users in small groups. We'll email you when it's your turn."}
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-name`} className="mb-2 block text-sm font-medium text-foreground">
            Name
          </label>
          <input
            id={`${id}-name`}
            name="name"
            type="text"
            autoComplete="name"
            value={values.name}
            onChange={(e) => set("name")(e.target.value)}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? `${id}-name-error` : undefined}
            className={fieldClass(Boolean(errors.name))}
            placeholder="Jane Doe"
          />
          {errors.name && (
            <p id={`${id}-name-error`} className="mt-1.5 text-xs text-destructive">
              {errors.name}
            </p>
          )}
        </div>

        <div>
          <label htmlFor={`${id}-email`} className="mb-2 block text-sm font-medium text-foreground">
            Email
          </label>
          <input
            id={`${id}-email`}
            name="email"
            type="email"
            autoComplete="email"
            value={values.email}
            onChange={(e) => set("email")(e.target.value)}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? `${id}-email-error` : undefined}
            className={fieldClass(Boolean(errors.email))}
            placeholder="jane@example.com"
          />
          {errors.email && (
            <p id={`${id}-email-error`} className="mt-1.5 text-xs text-destructive">
              {errors.email}
            </p>
          )}
        </div>
      </div>

      <div>
        <label htmlFor={`${id}-comments`} className="mb-2 block text-sm font-medium text-foreground">
          Comments or questions
          <span className="ml-1.5 font-normal text-muted-foreground">(optional)</span>
        </label>
        <textarea
          id={`${id}-comments`}
          name="comments"
          rows={4}
          value={values.comments}
          onChange={(e) => set("comments")(e.target.value)}
          aria-invalid={Boolean(errors.comments)}
          aria-describedby={errors.comments ? `${id}-comments-error` : undefined}
          className={`${fieldClass(Boolean(errors.comments))} resize-y`}
          placeholder="What do you collect, and what would you want this to tell you?"
        />
        {errors.comments && (
          <p id={`${id}-comments-error`} className="mt-1.5 text-xs text-destructive">
            {errors.comments}
          </p>
        )}
      </div>

      {/* Honeypot — hidden from people, offered to bots. */}
      <div aria-hidden="true" className="absolute left-[-9999px] h-0 w-0 overflow-hidden">
        <label htmlFor={`${id}-company`}>Company</label>
        <input
          id={`${id}-company`}
          name="company"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={honeypot}
          onChange={(e) => setHoneypot(e.target.value)}
        />
      </div>

      {formError && (
        <p role="alert" className="text-sm text-destructive">
          {formError}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex w-full items-center justify-center rounded-md bg-foreground px-6 py-3 text-sm font-medium text-background transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
      >
        {submitting ? "Submitting…" : "Request early access"}
      </button>

      <p className="text-xs leading-relaxed text-muted-foreground">
        We&rsquo;ll only use your email to contact you about Borsa Auto access. No newsletter, no
        sharing with anyone else.
      </p>
    </form>
  );
};

export default WaitlistForm;
