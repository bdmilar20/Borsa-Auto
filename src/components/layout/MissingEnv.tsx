/** Commands that work on a fresh clone without any Supabase credentials. */
const OFFLINE_COMMANDS: [string, string][] = [
  ["npm test", "unit tests"],
  ["npx playwright test", "browser tests; every Supabase call is stubbed"],
  ["npm run dev:landing", "the landing site, on :8081"],
];

/**
 * Shown in place of the app when a local run has no Supabase project
 * configured, so a fresh clone explains itself instead of throwing on load.
 * Deployed builds always have both variables and never reach it.
 */
const MissingEnv = ({ names }: { names: string[] }) => (
  <main className="mx-auto max-w-2xl px-6 py-16 font-sans text-foreground">
    <p className="section-label">Local setup</p>
    <h1 className="mt-2 text-2xl font-semibold">The app needs a Supabase project to load data</h1>
    <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
      Missing: <code className="font-mono text-foreground">{names.join(", ")}</code>. Copy{" "}
      <code className="font-mono text-foreground">.env.example</code> to{" "}
      <code className="font-mono text-foreground">.env</code>, set the project URL and its publishable (anon)
      key, and restart <code className="font-mono text-foreground">npm run dev</code>.
    </p>
    <p className="mt-6 text-sm text-muted-foreground">These work without it:</p>
    <ul className="mt-2 space-y-1 text-sm">
      {OFFLINE_COMMANDS.map(([cmd, what]) => (
        <li key={cmd}>
          <code className="font-mono text-foreground">{cmd}</code>
          <span className="text-muted-foreground"> · {what}</span>
        </li>
      ))}
    </ul>
    <p className="mt-6 text-sm text-muted-foreground">
      The live app is at{" "}
      <a className="text-foreground underline underline-offset-4" href="https://borsa-auto.vercel.app">
        borsa-auto.vercel.app
      </a>
      .
    </p>
  </main>
);

export default MissingEnv;
