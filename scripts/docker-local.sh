#!/bin/bash
set -euo pipefail
project_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [[ -x "$project_dir/../bin/node" ]]; then
  node_bin="$project_dir/../bin/node"
else
  node_bin="$(command -v node)"
fi
# Docker Desktop may install its CLI without updating an existing VS Code shell.
if [[ -x "$HOME/.docker/bin/docker" ]]; then
  export PATH="$HOME/.docker/bin:$PATH"
elif [[ -x /Applications/Docker.app/Contents/Resources/bin/docker ]]; then
  export PATH="/Applications/Docker.app/Contents/Resources/bin:$PATH"
fi
export PATH="$(dirname "$node_bin"):$PATH"
exec "$node_bin" "$project_dir/scripts/docker-local.mjs" "${1:-help}"
