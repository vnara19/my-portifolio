#!/bin/bash
set -euo pipefail

# Run from this checkout, regardless of the terminal's current directory.
project_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$project_dir"

# This workspace includes a pinned runtime; no active Codex session is required.
if [[ -x "$project_dir/../bin/node" ]]; then
  node_bin="$project_dir/../bin/node"
elif command -v node >/dev/null 2>&1; then
  node_bin="$(command -v node)"
else
  echo "Node.js 24.20 or later in the 24.x series is required. See README.md."
  exit 1
fi
export PATH="$(dirname "$node_bin"):$PATH"
if ! "$node_bin" -e 'const [major,minor]=process.versions.node.split(".").map(Number);process.exit(major===24&&minor>=20?0:1)'; then
  echo "Use Node.js 24.20.x, as required by package.json."
  exit 1
fi
if [[ ! -f node_modules/next/dist/bin/next ]]; then
  echo "Dependencies are missing. Run pnpm install --frozen-lockfile first."
  exit 1
fi
if [[ ! -f .env && ! -f .env.local ]]; then
  echo "Local environment settings are missing. Configure the development database first."
  exit 1
fi

export PORTFOLIO_TEST_DIST_DIR=".next-vscode"
export BETTER_AUTH_URL="http://localhost:3000"
export AUTH_ALLOWED_HOSTS="localhost:3000,127.0.0.1:3000"
echo "Starting local portfolio at http://localhost:3000"
echo "Keep this terminal open. Press Control+C to stop the site."
exec "$node_bin" node_modules/next/dist/bin/next dev --webpack --hostname 127.0.0.1 --port 3000
