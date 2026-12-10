#!/bin/bash
set -euo pipefail
repo_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$repo_dir"
graphify_bin="${GRAPHIFY_BIN:-$repo_dir/../graphify-tools/graphifyy/bin/graphify}"
if [[ ! -x "$graphify_bin" ]]; then
  graphify_bin="$(command -v graphify || true)"
fi
if [[ -z "$graphify_bin" ]]; then
  echo "Graphify is not installed. Set GRAPHIFY_BIN to its executable."
  exit 1
fi
operation="${1:-query}"
if [[ $# -gt 0 ]]; then shift; fi
case "$operation" in
  update)
    "$graphify_bin" update "$repo_dir" --no-cluster
    python3 - <<'PY'
import json
from pathlib import Path
size=len(json.loads(Path('graphify-out/graph.json').read_text())['nodes'])
if size>5000: print(f'Large map: {size:,} nodes. Browser rendering may be slow; use community filters.')
PY
    exec "$graphify_bin" cluster-only "$repo_dir" --no-label
    ;;
  query)
    "$graphify_bin" query "$@" --graph "$repo_dir/graphify-out/graph.json" --budget 1000 | python3 -c '
import sys
text=sys.stdin.read()
limit=4000
sys.stdout.write(text[:limit])
if len(text)>limit:
    print("\n[Output capped at 4,000 characters. Narrow the query with --seed, --depth 1, or --context call; do not assume omitted relationships are absent.]")
' 
    ;;
  serve)
    if [[ ! -f graphify-out/graph.html ]]; then
      echo "Build the code map first: ./scripts/graphify-local.sh update"
      exit 1
    fi
    echo "Portfolio code map: http://127.0.0.1:8766/graph.html"
    exec python3 -m http.server 8766 --bind 127.0.0.1 --directory "$repo_dir/graphify-out"
    ;;
  *)
    echo "Usage: ./scripts/graphify-local.sh update | query 'terms' | serve"
    exit 1
    ;;
esac
