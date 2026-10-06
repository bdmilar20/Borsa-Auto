import { useId, useState, type FormEvent, type ReactNode } from "react";
import {
  EMPTY_SUBMISSION,
  HOLDINGS,
  INTERESTS,
  isTradeRole,
  joinWaitlist,
  ROLES,
  validate,
  type FieldErrors,
  type Interest,
  type WaitlistSubmission,
} from "../lib/waitlist";

const fieldClass = (hasError: boolean) =>
  `w-full rounded-md border bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/70 transition-colors focus:outline-none focus:ring-2 focus:ring-ring/40 ${
    hasError ? "border-destructive" : "border-border focus:border-border-hover"
  }`;

const labelClass = "mb-2 block text-sm font-medium text-foreground";
const optionalClass = "ml-1.5 font-normal text-muted-foreground";

/* Selectable options are real radio/checkbox inputs, visually hidden, with the
   <label> itself as the styled box. Rolling our own div-with-onClick would mean
   rebuilding arrow keys, space/enter, focus rings and announcement by hand, and
   getting it slightly wrong.

   Styled with `has-[:checked]` rather than `peer-checked` on purpose: `peer`
   only reaches siblings, so it would need the label to be `display: contents`,
   and a contents-display label does not reliably pass its text to the input as
   an accessible name — every option announced as its raw value ("collector")
   instead of its label. Selection reads as a brighter border and a lifted
   surface; monotone, since nothing here is appreciation or depreciation. */
const choiceClass =
  "flex h-full cursor-pointer flex-col rounded-md border border-border bg-background px-3.5 py-3 text-left transition-colors " +
  "hover:border-border-hover " +
  "has-[:checked]:border-foreground/70 has-[:checked]:bg-foreground/[0.06] " +
  "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/40";

type ChoiceProps = {
  type: "radio" | "checkbox";
  name: string;
  value: string;
  checked: boolean;
  onChange: () => void;
  children: ReactNode;
};

const Choice = ({ type, name, value, checked, onChange, children }: ChoiceProps) => (
  <label className={choiceClass}>
    <input
      type={type}
      name={name}
      value={value}
      checked={checked}
      onChange={onChange}
      className="sr-only"
    />
    {children}
  </label>
);

const FieldError = ({ id, message }: { id: string; message?: string }) =>
  message ? (
    <p id={id} className="mt-1.5 text-xs text-destructive">
      {message}
    </p>
  ) : null;

const WaitlistForm = () => {
  const id = useId();
  const [values, setValues] = useState<WaitlistSubmission>(EMPTY_SUBMISSION);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<"ok" | "duplicate" | null>(null);
  // Bots fill every field they find; humans never see this one. Named for a
  // field that isn't on the real form — `company` is a genuine question now.
  const [honeypot, setHoneypot] = useState("");

  const set = <K extends keyof WaitlistSubmission>(field: K, value: WaitlistSubmission[K]) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
  };

  const toggleInterest = (interest: Interest) =>
    set(
      "interests",
      values.interests.includes(interest)
        ? values.interests.filter((i) => i !== interest)
        : [...values.interests, interest],
    );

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

    setValues(EMPTY_SUBMISSION);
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
            ? "That address is already registered — no need to sign up twice. We'll be in touch."
            : "We're adding people in small groups. We'll email you when it's your turn."}
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-7">
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-name`} className={labelClass}>
            Name
          </label>
          <input
            id={`${id}-name`}
            name="name"
            type="text"
            autoComplete="name"
            value={values.name}
            onChange={(e) => set("name", e.target.value)}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? `${id}-name-error` : undefined}
            className={fieldClass(Boolean(errors.name))}
            placeholder="Jane Doe"
          />
          <FieldError id={`${id}-name-error`} message={errors.name} />
        </div>

        <div>
          <label htmlFor={`${id}-email`} className={labelClass}>
            Email
          </label>
          <input
            id={`${id}-email`}
            name="email"
            type="email"
            autoComplete="email"
            value={values.email}
            onChange={(e) => set("email", e.target.value)}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? `${id}-email-error` : undefined}
            className={fieldClass(Boolean(errors.email))}
            placeholder="jane@example.com"
          />
          <FieldError id={`${id}-email-error`} message={errors.email} />
        </div>
      </div>

      <fieldset aria-describedby={errors.role ? `${id}-role-error` : undefined}>
        <legend className={labelClass}>Which best describes you?</legend>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {ROLES.map((role) => (
            <Choice
              key={role.value}
              type="radio"
              name={`${id}-role`}
              value={role.value}
              checked={values.role === role.value}
              onChange={() => set("role", role.value)}
            >
              <span className="text-sm font-medium text-foreground">{role.label}</span>
              {"hint" in role && (
                <span className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {role.hint}
                </span>
              )}
            </Choice>
          ))}
        </div>
        <FieldError id={`${id}-role-error`} message={errors.role} />
      </fieldset>

      {/* Only the trade gets asked this — a private owner has no business name
          to give and reads the question as a sign the form isn't for them. */}
      {isTradeRole(values.role) && (
        <div>
          <label htmlFor={`${id}-company`} className={labelClass}>
            Business
            <span className={optionalClass}>(optional)</span>
          </label>
          <input
            id={`${id}-company`}
            name="business"
            type="text"
            autoComplete="organization"
            value={values.company}
            onChange={(e) => set("company", e.target.value)}
            aria-invalid={Boolean(errors.company)}
            aria-describedby={errors.company ? `${id}-company-error` : undefined}
            className={fieldClass(Boolean(errors.company))}
            placeholder="Where you work"
          />
          <FieldError id={`${id}-company-error`} message={errors.company} />
        </div>
      )}

      <fieldset>
        <legend className={labelClass}>
          What would you use it for?
          <span className={optionalClass}>(pick any)</span>
        </legend>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {INTERESTS.map((interest) => (
            <Choice
              key={interest.value}
              type="checkbox"
              name={`${id}-interests`}
              value={interest.value}
              checked={values.interests.includes(interest.value)}
              onChange={() => toggleInterest(interest.value)}
            >
              <span className="text-sm text-foreground">{interest.label}</span>
            </Choice>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className={labelClass}>
          How many collector cars do you own or hold in inventory?
          <span className={optionalClass}>(optional)</span>
        </legend>
        <div className="flex flex-wrap gap-2.5">
          {HOLDINGS.map((option) => (
            <Choice
              key={option.value}
              type="radio"
              name={`${id}-holdings`}
              value={option.value}
              checked={values.holdings === option.value}
              onChange={() => set("holdings", option.value)}
            >
              <span className="font-mono-num text-sm text-foreground">{option.label}</span>
            </Choice>
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor={`${id}-marques`} className={labelClass}>
          Which marques or models?
          <span className={optionalClass}>(optional)</span>
        </label>
        <input
          id={`${id}-marques`}
          name="marques"
          type="text"
          value={values.marques}
          onChange={(e) => set("marques", e.target.value)}
          aria-invalid={Boolean(errors.marques)}
          aria-describedby={errors.marques ? `${id}-marques-error` : undefined}
          className={fieldClass(Boolean(errors.marques))}
          placeholder="Air-cooled 911, E30 M3, Defender 110…"
        />
        <p className="mt-1.5 text-xs text-muted-foreground">
          What you own, sell, or watch. It tells us which data to cover first.
        </p>
        <FieldError id={`${id}-marques-error`} message={errors.marques} />
      </div>

      <div>
        <label htmlFor={`${id}-comments`} className={labelClass}>
          What would make Borsa Auto useful to you?
          <span className={optionalClass}>(optional)</span>
        </label>
        <textarea
          id={`${id}-comments`}
          name="comments"
          rows={4}
          value={values.comments}
          onChange={(e) => set("comments", e.target.value)}
          aria-invalid={Boolean(errors.comments)}
          aria-describedby={errors.comments ? `${id}-comments-error` : undefined}
          className={`${fieldClass(Boolean(errors.comments))} resize-y`}
          placeholder="What number are you usually trying to find, and where do you look for it now?"
        />
        <FieldError id={`${id}-comments-error`} message={errors.comments} />
      </div>

      {/* Honeypot — hidden from people, offered to bots. */}
      <div aria-hidden="true" className="absolute left-[-9999px] h-0 w-0 overflow-hidden">
        <label htmlFor={`${id}-website`}>Website</label>
        <input
          id={`${id}-website`}
          name="website"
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

      <div className="space-y-4">
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex w-full items-center justify-center rounded-md bg-foreground px-6 py-3 text-sm font-medium text-background transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
        >
          {submitting ? "Sending…" : "Request access"}
        </button>

        <p className="text-xs leading-relaxed text-muted-foreground">
          We&rsquo;ll only use your email to contact you about Borsa Auto. No newsletter, and we
          don&rsquo;t pass it on.
        </p>
      </div>
    </form>
  );
};

export default WaitlistForm;
