@AGENTS.md

## Claude Code

- A Stop hook (`.claude/hooks/verify.sh`) runs typecheck (whole repo) and lint (files edited this
  turn) at the end of every turn that edited TS files, and blocks until they pass.
