#!/usr/bin/env bash
# Delegation pipeline (2026-12-01): Claude writes a brief and reviews; a worker model writes the code.
# Workers: cline (Cline CLI, free models), copilot (GitHub Copilot CLI), kilo (Kilo Code CLI, kilo/kilo-auto/free), llama (local llama-server, one file per task).
# Each run works in its own git worktree and its own delegate/<id> branch under ~/.proximate-delegate, seeded with the
# CURRENT working tree (including uncommitted and untracked files), so a worker never touches the main tree. Two runs at
# once each get a separate worktree and branch, so neither can overwrite the other's uncommitted work. A run refuses to
# start in a tree that already has an active job (for example retry while the first worker is still running).
# Nothing is committed on the main tree: the result is a patch against a snapshot tree, which the reviewer applies
# (or sends back) by hand.
#   delegate.sh run <cline|copilot|kilo|llama> <brief.md> [model]   -> prints the run id
#   delegate.sh retry <id> "<review feedback>" [worker] [model]  -> same worktree, worker fixes its own diff
#   delegate.sh recheck <id>       (checks only, no worker)
#   delegate.sh status [id]        delegate.sh show <id>   (diff + checks)
#   delegate.sh apply <id>         (git apply --3way into the main tree)       delegate.sh clean <id>
# Brief format: see README.md. "## Checks" lines run in the worktree after the worker; the run records pass/fail.
# Browser checks: write PROXIMATE_URL=$DELEGATE_URL in the check; a worktree dev server is started for that run.
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$(cd "$HERE/../.." && pwd)"
RUNS=${DELEGATE_RUNS:-$HERE/runs}
WT_HOME=${DELEGATE_WT:-$HOME/.proximate-delegate}
TIMEOUT=${DELEGATE_TIMEOUT:-1800}
mkdir -p "$RUNS" "$WT_HOME"
die(){ echo "delegate: $*" >&2; exit 1; }

claim_tree(){ # $1 run dir: refuse a second job in the same tree
  if ! mkdir "$1/active.lock" 2>/dev/null; then die "already running a job in this tree ($1)"; fi
}
release_tree(){ rmdir "$1/active.lock" 2>/dev/null || true; }

preamble(){ cat <<'P'
You are a developer on Proximate, a React + Vite browser game (plain JavaScript ES modules, no TypeScript).
A senior engineer will review your diff. Rules:
- Do exactly the task below. Touch only the files it names (plus new test files it asks for). Keep the diff minimal.
- ES module syntax (import/export), never CommonJS. No new npm dependencies.
- American English. No em dashes in any player-facing string (dialogue, labels, log lines, UI copy).
- Never run git commit, git push, git reset, git checkout, git stash (the stash is shared by every worktree) or anything that rewrites history. Never delete files you did not create.
- Do not add comments crediting an AI. Match the surrounding code style.
- Context budget: your context window is limited. Never read a whole file over 300 lines: use grep, or read a range of at most 150 lines. In src/campaign/content/ read only README.md, plus at most the first 80 lines of ONE other pack for the shape. Do not read other packs' bodies, tests, or src/campaign/life.js in full (grep for the function you need).
- Work only inside your current working directory (the worktree). Never write to /Users/... paths outside it, and never create files at the repo root.
- When done, run the checks listed under "Checks" yourself, fix failures, and finish with a short summary of what you changed.
P
}
# Briefs whose checks use $DELEGATE_URL get a dev server running INSIDE the worktree (so browser checks see the
# worker's code, not the main tree), started before the worker and stopped after the checks.
srv_start(){ # $1 run dir $2 worktree
  grep -q 'DELEGATE_URL' "$1/brief.md" || return 0
  local port=$((5200 + RANDOM % 700))
  (cd "$2" && nohup npx vite --config vite.shot.config.js --port $port --strictPort > "$1/devserver.log" 2>&1 & echo $! > "$1/devserver.pid")
  for i in $(seq 1 60); do curl -s -m2 -o /dev/null http://127.0.0.1:$port && break; sleep 1; done
  export DELEGATE_URL=http://127.0.0.1:$port; echo "[delegate] dev server for this worktree at $DELEGATE_URL" >> "$1/worker.log"
}
srv_stop(){ [ -f "$1/devserver.pid" ] && { pkill -P "$(cat "$1/devserver.pid")" 2>/dev/null; kill "$(cat "$1/devserver.pid")" 2>/dev/null; rm -f "$1/devserver.pid"; }; true; }
checks(){ # $1 run dir, $2 worktree
  local brief=$1/brief.md log=$1/checks.log fails=0 c
  : > "$log"
  while IFS= read -r c; do
    [ -z "$c" ] && continue
    echo "\$ $c" >> "$log"
    if (cd "$2" && eval "$c") >> "$log" 2>&1; then echo "PASS $c" >> "$log"; else echo "FAIL $c" >> "$log"; fails=$((fails+1)); fi
  done < <(awk '/^## Checks/{on=1;next} /^## /{on=0} on && /^- /{sub(/^- +/,""); gsub(/`/,""); print}' "$brief")
  echo "$fails"
}
# macOS sandbox profile: a worker may not write into the main tree (Cline has done so with absolute paths, over
# uncommitted work). .git (worktree metadata) and node_modules (symlinked into each worktree) stay writable.
guard(){ echo "(version 1)(allow default)(deny file-write* (require-all (subpath \"$ROOT\") (require-not (subpath \"$ROOT/.git\")) (require-not (subpath \"$ROOT/node_modules\"))))(deny file-write* (literal \"$ROOT/.git/refs/stash\") (literal \"$ROOT/.git/refs/stash.lock\") (literal \"$ROOT/.git/logs/refs/stash\"))"; }
work(){ # $1 worker $2 run dir $3 worktree $4 prompt $5 model
  local w=$1 d=$2 wt=$3 p=$4 m=${5:-}
  if [ -n "${DELEGATE_WORKER_HOOK:-}" ]; then
    (cd "$wt" && DELEGATE_RUN_ID="$(basename "$d")" DELEGATE_RUN_DIR="$d" DELEGATE_WORKER="$w" "$DELEGATE_WORKER_HOOK") >> "$d/worker.log" 2>&1
    return
  fi
  case $w in
    cline)   nice -n 10 sandbox-exec -p "$(guard)" cline -c "$wt" -t "$TIMEOUT" --json ${m:+-m} ${m:+$m} "$p" >> "$d/worker.log" 2>&1 ;;
    copilot) # this account only has "auto"; it sometimes routes to a model too small for the agent's own prompt, so retry that
      for try in 1 2 3; do
        (cd "$wt" && nice -n 10 copilot -p "$p" --allow-all-tools --deny-tool 'shell(git push)' --deny-tool 'shell(git commit)' \
           --deny-tool 'shell(git reset)' --no-custom-instructions -s --model ${m:-auto}) > "$d/.cop.log" 2>&1; cat "$d/.cop.log" >> "$d/worker.log"
        grep -q "exceed this model's context budget" "$d/.cop.log" || break; echo "[delegate] context-budget error, retry $try" >> "$d/worker.log"; sleep 20
      done ;;
    kilo)    (cd "$wt" && perl -e 'alarm shift; exec @ARGV' "$TIMEOUT" "${KILO:-$HOME/.vscode/extensions/kilocode.kilo-code-7.8.40-darwin-arm64/bin/kilo}" run --dir "$wt" -m ${m:-kilo/kilo-auto/free} "$p") >> "$d/worker.log" 2>&1 ;;
    llama)   node "$HERE/llama.mjs" "$wt" "$d/brief.md" "$p" >> "$d/worker.log" 2>&1 ;;
    *) die "unknown worker $w" ;;
  esac
}
finish(){ # $1 run dir $2 worktree
  local d=$1 wt=$2 f
  (cd "$wt" && git add -A && git diff --binary "$(cat "$d/base_tree")" "$(git write-tree)") > "$d/diff.patch"
  f=$(checks "$d" "$wt"); srv_stop "$d"
  echo "worker=$(cat "$d/worker") checks_failed=${f:-0} files=$(grep -c '^diff --git' "$d/diff.patch") finished=$(date '+%m-%d %H:%M')" > "$d/status"
  cat "$d/status"
}

cmd=${1:-}; shift || true
case $cmd in
  run)
    w=$1 brief=$2 m=${3:-}; [ -f "$brief" ] || die "no brief $brief"
    if [ "$w" = llama ] && ! curl -s -m3 "localhost:${LLAMA_PORT:-8082}/health" | grep -q ok; then die "no llama-server on ${LLAMA_PORT:-8082} (do not start one while GPU jobs run)"; fi
    id="$(basename "$brief" .md)-$(date +%m%d-%H%M%S)-$$"; d="$RUNS/$id"; wt="$WT_HOME/$id"
    [ -e "$d" ] && die "run $id already exists"
    mkdir -p "$d" || die "run dir failed"
    SEED_LOCK="$WT_HOME/.seed.lock"
    claim_tree "$d"; trap 'release_tree "'"$d"'"; rmdir "$SEED_LOCK" 2>/dev/null || true' EXIT
    cp "$brief" "$d/brief.md"; echo "$w" > "$d/worker"; echo "$wt" > "$d/worktree"; echo "delegate/$id" > "$d/branch"
    # One seed at a time: two jobs starting together must not race on the shared
    # index or worktree metadata and seed from a half-built snapshot.
    seeded=0
    for _ in $(seq 1 600); do
      if mkdir "$SEED_LOCK" 2>/dev/null; then seeded=1; break; fi
      sleep 0.1
    done
    [ "$seeded" = 1 ] || die "timed out waiting to seed a worktree"
    base=$(cd "$ROOT" && git stash create); [ -z "$base" ] && base=$(cd "$ROOT" && git rev-parse HEAD)
    (cd "$ROOT" && git worktree add -q -b "delegate/$id" "$wt" "$base") || die "worktree failed"
    (cd "$ROOT" && git ls-files --others --exclude-standard -z | rsync -a --from0 --files-from=- ./ "$wt/")
    [ -d "$ROOT/node_modules" ] && ln -s "$ROOT/node_modules" "$wt/node_modules"
    (cd "$wt" && git add -A && git write-tree) > "$d/base_tree"
    rmdir "$SEED_LOCK" 2>/dev/null || true
    echo "$id"; srv_start "$d" "$wt"; work "$w" "$d" "$wt" "$(preamble)

TASK BRIEF:
$(cat "$brief")" "$m"
    finish "$d" "$wt"; release_tree "$d"; trap - EXIT ;;
  retry)
    id=$1 fb=$2; d="$RUNS/$id"; [ -d "$d" ] || die "no run $id"; wt=$(cat "$d/worktree"); w=${3:-$(cat "$d/worker")}; m=${4:-}; echo "$w" > "$d/worker"
    claim_tree "$d"; trap 'release_tree "'"$d"'"' EXIT
    echo -e "\n===== retry $(date '+%m-%d %H:%M') =====" >> "$d/worker.log"; srv_start "$d" "$wt"
    work "$w" "$d" "$wt" "$(preamble)

TASK BRIEF:
$(cat "$d/brief.md")

You already worked on this. The reviewer read your diff and wants these changes:
$fb

Current check results:
$(cat "$d/checks.log" 2>/dev/null | grep -E '^(PASS|FAIL)')" "$m"
    finish "$d" "$wt"; release_tree "$d"; trap - EXIT ;;
  recheck) d="$RUNS/$1"; wt=$(cat "$d/worktree"); srv_start "$d" "$wt"; finish "$d" "$wt" ;;   # re-run checks only
  status) shopt -s nullglob; for s in "$RUNS"/*/status; do echo "$(basename "$(dirname "$s")"): $(cat "$s")"; done ;;
  show)   d="$RUNS/$1"; cat "$d/status"; echo; grep -E '^(PASS|FAIL)' "$d/checks.log"; echo; cat "$d/diff.patch" ;;
  apply)  d="$RUNS/$1"  # plain apply first (works on untracked files); three-way only for tracked files that moved on
          (cd "$ROOT" && if git apply --check "$d/diff.patch" 2>/dev/null; then git apply "$d/diff.patch"; else git apply --3way "$d/diff.patch"; fi) && echo "applied $1" ;;
  clean)  d="$RUNS/$1"; [ -d "$d" ] || die "no run $1"; [ -d "$d/active.lock" ] && die "job $1 is still running in this tree"
          wt=$(cat "$d/worktree"); branch=$(cat "$d/branch" 2>/dev/null || echo "delegate/$1")
          (cd "$ROOT" && git worktree remove --force "$wt" && git branch -D "$branch" >/dev/null 2>&1) && echo "removed worktree $wt (run record kept)" ;;
  *) sed -n '2,18p' "$0" ;;
esac
