/**
 * Waitlist submission.
 *
 * This deliberately does NOT use @supabase/supabase-js. The landing page makes
 * exactly one unauthenticated INSERT and needs none of the client's auth,
 * realtime, or storage machinery — pulling it in cost ~90 kB gzipped on a
 * marketing page. A plain POST to PostgREST does the same job. The app itself
 * still uses the shared client in src/integrations/supabase/client.ts; this is
 * the one place that intentionally diverges.
 *
 * The option lists below are the single source of truth for both the rendered
 * form and the database. Every `value` here is enumerated in a CHECK constraint
 * on public.waitlist (migrations `waitlist_segmentation_fields`) — the anon
 * INSERT policy is `with check (true)`, so those constraints, not this file,
 * are what actually stops junk going in. Adding an option means a migration.
 */

/** Which side of the market someone sits on. Primary PMF segmentation. */
export const ROLES = [
  {
    value: "collector",
    label: "Collector or private owner",
    hint: "You own cars, whether that's one or forty.",
  },
  {
    value: "dealer",
    label: "Dealer or consignor",
    hint: "You buy and sell cars as a business.",
  },
  {
    value: "broker",
    label: "Broker, appraiser, or advisor",
    hint: "You value or place cars for other people.",
  },
  {
    value: "institution",
    label: "Insurer, lender, or fund",
    hint: "You underwrite, finance, or hold cars at scale.",
  },
  {
    value: "enthusiast",
    label: "Following the market",
    hint: "You follow collector cars and market trends.",
  },
  { value: "other", label: "Something else" },
] as const;

export type Role = (typeof ROLES)[number]["value"];

/** Roles that get asked for a business name. */
const TRADE_ROLES: readonly Role[] = ["dealer", "broker", "institution"];

export const isTradeRole = (role: string): role is Role =>
  TRADE_ROLES.includes(role as Role);

/**
 * Jobs to be done. Deliberately spans both sides of the trade in one list, and
 * deliberately unordered by side — which of these a dealer picks versus a
 * collector is the actual signal we're buying with this question.
 */
export const INTERESTS = [
  { value: "value_owned", label: "Track what cars I own are worth" },
  { value: "price_to_sell", label: "Price a car I'm selling" },
  { value: "research_to_buy", label: "Check comps before I buy" },
  { value: "source_inventory", label: "Find cars worth buying" },
  { value: "track_watchlist", label: "Watch specific models over time" },
  { value: "market_overview", label: "Follow the market generally" },
] as const;

export type Interest = (typeof INTERESTS)[number]["value"];

/** Bucketed rather than a number: nobody counts precisely, and buckets group. */
export const HOLDINGS = [
  { value: "none", label: "None yet" },
  { value: "one", label: "1" },
  { value: "two_to_five", label: "2–5" },
  { value: "six_to_twenty", label: "6–20" },
  { value: "over_twenty", label: "20+" },
] as const;

export type Holdings = (typeof HOLDINGS)[number]["value"];

export type WaitlistSubmission = {
  name: string;
  email: string;
  role: Role | "";
  company: string;
  holdings: Holdings | "";
  interests: Interest[];
  marques: string;
  comments: string;
};

export const EMPTY_SUBMISSION: WaitlistSubmission = {
  name: "",
  email: "",
  role: "",
  company: "",
  holdings: "",
  interests: [],
  marques: "",
  comments: "",
};

export type WaitlistResult =
  | { status: "ok" }
  | { status: "duplicate" }
  | { status: "error"; message: string };

const UNIQUE_VIOLATION = "23505";

/** Empty optional text reads better as NULL than as "" when querying later. */
const nullIfBlank = (value: string) => {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

export const joinWaitlist = async (input: WaitlistSubmission): Promise<WaitlistResult> => {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

  // Missing env vars must not blank the page — surface it as a form error.
  if (!url || !anonKey) {
    return {
      status: "error",
      message: "Signups are temporarily unavailable. Please try again later.",
    };
  }

  let response: Response;
  try {
    response = await fetch(`${url}/rest/v1/waitlist`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        Prefer: "return=minimal",
      },
      body: JSON.stringify({
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        role: input.role || null,
        // Dropped unless the role actually asks for it — otherwise a name typed
        // before switching away from "Dealer" would be stored against a
        // private collector.
        company: isTradeRole(input.role) ? nullIfBlank(input.company) : null,
        holdings: input.holdings || null,
        interests: input.interests.length > 0 ? input.interests : null,
        marques: nullIfBlank(input.marques),
        comments: nullIfBlank(input.comments),
      }),
    });
  } catch {
    return {
      status: "error",
      message: "Couldn't reach the server. Check your connection and try again.",
    };
  }

  // Supabase queues the owner's email in the same transaction as this INSERT.
  if (response.ok) return { status: "ok" };

  if (response.status === 409) {
    // Only a duplicate email should surface as "already on the list"; any other
    // conflict is a real error.
    const body = await response.json().catch(() => null);
    if (body?.code === UNIQUE_VIOLATION) return { status: "duplicate" };
  }

  return {
    status: "error",
    message: "Something went wrong on our end. Please try again in a moment.",
  };
};

// Deliberately permissive — the database enforces the real constraint, and
// rejecting valid-but-unusual addresses costs more than it saves.
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export type FieldErrors = Partial<Record<keyof WaitlistSubmission, string>>;

/**
 * Only name, email and role are required. Everything else is optional on
 * purpose: the segmentation questions are worth having but not worth losing a
 * signup over, and a form that punishes you for skipping a question gets
 * abandoned rather than completed.
 */
export const validate = (input: WaitlistSubmission) => {
  const errors: FieldErrors = {};

  if (input.name.trim().length === 0) {
    errors.name = "Please tell us your name.";
  } else if (input.name.trim().length > 120) {
    errors.name = "That name is too long.";
  }

  const email = input.email.trim();
  if (email.length === 0) {
    errors.email = "Please enter your email.";
  } else if (!EMAIL_PATTERN.test(email) || email.length > 254) {
    errors.email = "That doesn't look like a valid email address.";
  }

  if (input.role.length === 0) {
    errors.role = "Pick the one that fits best.";
  }

  if (isTradeRole(input.role) && input.company.trim().length > 120) {
    errors.company = "That name is too long.";
  }

  if (input.marques.trim().length > 400) {
    errors.marques = "Please keep this under 400 characters.";
  }

  if (input.comments.trim().length > 2000) {
    errors.comments = "Please keep this under 2,000 characters.";
  }

  return errors;
};
