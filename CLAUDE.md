@AGENTS.md

## Claude Code

- A Stop hook (`.claude/hooks/verify.sh`) runs typecheck (whole repo) and lint (files edited this
  turn) at the end of every turn that edited TS files, and blocks until they pass.
- `.claude/launch.json` defines the app (`dev`, :8080) and landing (`landing`, :8081) servers
  for the preview tools.
