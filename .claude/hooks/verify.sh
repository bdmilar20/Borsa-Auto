#!/bin/bash
# Stop hook: after any turn where Claude edited .ts/.tsx files, run
# `npm run typecheck` (tsc -b, whole repo) and eslint (edited files only — the repo
# carries pre-existing lint debt that must not block every turn).
# Exit 2 blocks the stop and feeds the errors back to Claude to fix.
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
flag=".claude/.pending-check"
[ -s "$flag" ] || { rm -f "$flag"; exit 0; }
files=$(sort -u "$flag" | while IFS= read -r f; do [ -f "$f" ] && printf '%s\n' "$f"; done)
rm -f "$flag"
[ -n "$files" ] || exit 0

out=$(npm run --silent typecheck 2>&1)
if [ $? -ne 0 ]; then
  {
    echo "Typecheck failed (npm run typecheck). Fix these errors:"
    echo "$out" | head -60
  } >&2
  exit 2
fi

out=$(printf '%s\n' "$files" | tr '\n' '\0' | xargs -0 npx eslint 2>&1)
if [ $? -ne 0 ]; then
  {
    echo "ESLint failed on files edited this turn. Fix these errors:"
    echo "$out" | head -60
  } >&2
  exit 2
fi
exit 0
