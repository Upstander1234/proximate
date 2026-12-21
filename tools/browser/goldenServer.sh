#!/bin/zsh
# tools/browser/goldenServer.sh: serve a FROZEN copy of the working tree for
# golden traces (goldenTrace.mjs).
#
# Other sessions edit src/ while traces record; a watching dev server then
# hot-reloads mid-run (which rebuilds App.jsx's tick interval and drops a
# tick), and a half-finished edit can break the module graph outright. This
# copies src/, public/ and the HTML entries with APFS clones (cp -c: instant,
# no extra disk until a file diverges), symlinks node_modules, and serves the
# copy with watch and HMR off.
#
#   tools/browser/goldenServer.sh [port]      default 5392, prints the URL
#   node tools/browser/goldenTrace.mjs check --url=http://localhost:5392/
#
# The snapshot lives under $TMPDIR/proximate-golden and is replaced each run.
set -euo pipefail
ROOT=${0:A:h:h:h}
PORT=${1:-5392}
SNAP=${TMPDIR:-/tmp}/proximate-golden
rm -rf "$SNAP"; mkdir -p "$SNAP"
cd "$ROOT"
cp -cR src public "$SNAP"/
cp -c index.html sim3d-*.html vite.config.js vite.nowatch.config.mjs package.json "$SNAP"/ 2>/dev/null || true
ln -s "$ROOT/node_modules" "$SNAP/node_modules"
echo "snapshot $(git -C "$ROOT" rev-parse --short HEAD)+worktree at $SNAP"
# Own dependency cache: node_modules is a symlink, and Vite's default cache
# (node_modules/.vite) would be re-optimized under the main dev server's feet.
cat > "$SNAP/vite.golden.config.mjs" <<'CFG'
import base from "./vite.nowatch.config.mjs";
export default { ...base, cacheDir: ".vite-golden-cache" };
CFG
cd "$SNAP"
exec npx vite --config vite.golden.config.mjs --port "$PORT" --strictPort
