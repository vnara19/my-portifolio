#!/bin/bash
set -euo pipefail
project_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [[ -x "$project_dir/../bin/node" ]]; then
  node_bin="$project_dir/../bin/node"
else
  node_bin="$(command -v node)"
fi
exec "$node_bin" "$project_dir/scripts/docker-local.mjs" "${1:-help}"
