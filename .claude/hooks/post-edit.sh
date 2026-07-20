#!/bin/bash
# PostToolUse (Write|Edit): record TS files Claude edited so the Stop hook
# knows what to verify. Reads the hook JSON payload on stdin.
file=$(jq -r '.tool_input.file_path // empty' 2>/dev/null)
case "$file" in
  *.ts|*.tsx) echo "$file" >> "${CLAUDE_PROJECT_DIR:-.}/.claude/.pending-check" ;;
esac
exit 0
