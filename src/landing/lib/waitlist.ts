/**
 * Waitlist submission.
 *
 * This deliberately does NOT use @supabase/supabase-js. The landing page makes
 * exactly one unauthenticated INSERT and needs none of the client's auth,
 * realtime, or storage machinery — pulling it in cost ~90 kB gzipped on a
 * marketing page. A plain POST to PostgREST does the same job. The app itself
 * still uses the shared client in src/integrations/supabase/client.ts; this is
 * the one place that intentionally diverges.
 */

export type WaitlistSubmission = {
  name: string;
  email: string;
  comments: string;
};

export type WaitlistResult =
  | { status: "ok" }
  | { status: "duplicate" }
  | { status: "error"; message: string };

const UNIQUE_VIOLATION = "23505";

export const joinWaitlist = async (input: WaitlistSubmission): Promise<WaitlistResult> => {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

  // Missing env vars must not blank the page — surface it as a form error.
  if (!url || !anonKey) {
    return {
      status: "error",
      message: "Signups aren't configured right now. Please email us directly.",
    };
  }

  const comments = input.comments.trim();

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
        comments: comments.length > 0 ? comments : null,
      }),
    });
  } catch {
    return {
      status: "error",
      message: "Couldn't reach the server. Check your connection and try again.",
    };
  }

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

export const validate = (input: WaitlistSubmission) => {
  const errors: Partial<Record<keyof WaitlistSubmission, string>> = {};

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

  if (input.comments.trim().length > 2000) {
    errors.comments = "Please keep this under 2,000 characters.";
  }

  return errors;
};
