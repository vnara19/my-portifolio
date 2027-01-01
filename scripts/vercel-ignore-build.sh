#!/bin/bash
# Vercel: exit 0 skips the build; exit 1 requests it. Unknown inputs build safely.
set -u
if [[ "${VERCEL_ENV:-}" != "production" ]]; then exit 0; fi
previous="${VERCEL_GIT_PREVIOUS_SHA:-}"
if [[ ! "$previous" =~ ^[0-9a-fA-F]{40,64}$ ]] || ! git cat-file -e "$previous^{commit}" 2>/dev/null; then exit 1; fi
changed="$(git diff --name-only "$previous" HEAD 2>/dev/null)" || exit 1
# A manual redeploy of the same commit may apply changed environment settings.
if [[ -z "$changed" ]]; then exit 1; fi
while IFS= read -r file; do
  case "$file" in
    docs/*|.ai/*|tests/*|AGENTS.md|CLAUDE.md|README.md) ;;
    *) exit 1 ;;
  esac
done <<< "$changed"
echo "Documentation/test-only changes: keeping the current production deployment."
exit 0
