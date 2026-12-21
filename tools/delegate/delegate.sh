#!/bin/zsh
# Delegation pipeline (2026-12-01): Claude writes a brief and reviews; a worker model writes the code.
# Workers: cline (Cline CLI, free models), copilot (GitHub Copilot CLI), kilo (Kilo Code CLI, kilo/kilo-auto/free), llama (local llama-server, one file per task).
# Each run works in its own git worktree under ~/.proximate-delegate, seeded with the CURRENT working tree (including
# uncommitted and untracked files), so a worker never touches the main tree. Nothing is committed anywhere: the
# result is a patch against a snapshot tree, which the reviewer applies (or sends back) by hand.
#   delegate.sh run <cline|copilot|kilo|llama> <brief.md> [model]   -> prints the run id
#   delegate.sh retry <id> "<review feedback>" [worker] [model]  -> same worktree, worker fixes its own diff
#   delegate.sh recheck <id>       (checks only, no worker)
#   delegate.sh status [id]        delegate.sh show <id>   (diff + checks)
#   delegate.sh apply <id>         (git apply --3way into the main tree)       delegate.sh clean <id>
# Brief format: see README.md. "## Checks" lines run in the worktree after the worker; the run records pass/fail.
# Browser checks: write PROXIMATE_URL=$DELEGATE_URL in the check; a worktree dev server is started for that run.
set -u
HERE=${0:A:h}; ROOT=${HERE:h:h}; RUNS=$HERE/runs; WT_HOME=${DELEGATE_WT:-$HOME/.proximate-delegate}; TIMEOUT=${DELEGATE_TIMEOUT:-1800}
mkdir -p $RUNS $WT_HOME
die(){ echo "delegate: $*" >&2; exit 1; }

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
  grep -q 'DELEGATE_URL' $1/brief.md || return 0
  local port=$((5200 + RANDOM % 700))
  (cd $2 && nohup npx vite --config vite.shot.config.js --port $port --strictPort > $1/devserver.log 2>&1 & echo $! > $1/devserver.pid)
  for i in {1..60}; do curl -s -m2 -o /dev/null http://127.0.0.1:$port && break; sleep 1; done
  export DELEGATE_URL=http://127.0.0.1:$port; echo "[delegate] dev server for this worktree at $DELEGATE_URL" >> $1/worker.log
}
srv_stop(){ [ -f $1/devserver.pid ] && { pkill -P $(cat $1/devserver.pid) 2>/dev/null; kill $(cat $1/devserver.pid) 2>/dev/null; rm -f $1/devserver.pid; }; true; }
checks(){ # $1 run dir, $2 worktree
  local brief=$1/brief.md log=$1/checks.log fails=0
  : > $log
  awk '/^## Checks/{on=1;next} /^## /{on=0} on && /^- /{sub(/^- +/,""); gsub(/`/,""); print}' $brief | while IFS= read -r c; do
    [ -z "$c" ] && continue
    echo "\$ $c" >> $log
    if (cd $2 && eval "$c") >> $log 2>&1; then echo "PASS $c" >> $log; else echo "FAIL $c" >> $log; fails=$((fails+1)); fi
  done
  grep -c '^FAIL ' $log 2>/dev/null || true
}
# macOS sandbox profile: a worker may not write into the main tree (Cline has done so with absolute paths, over
# uncommitted work). .git (worktree metadata) and node_modules (symlinked into each worktree) stay writable.
guard(){ echo "(version 1)(allow default)(deny file-write* (require-all (subpath \"$ROOT\") (require-not (subpath \"$ROOT/.git\")) (require-not (subpath \"$ROOT/node_modules\"))))(deny file-write* (literal \"$ROOT/.git/refs/stash\") (literal \"$ROOT/.git/refs/stash.lock\") (literal \"$ROOT/.git/logs/refs/stash\"))"; }
work(){ # $1 worker $2 run dir $3 worktree $4 prompt $5 model
  local w=$1 d=$2 wt=$3 p=$4 m=${5:-}
  case $w in
    cline)   nice -n 10 sandbox-exec -p "$(guard)" cline -c $wt -t $TIMEOUT --json ${m:+-m} ${m:+$m} "$p" >> $d/worker.log 2>&1 ;;
    copilot) # this account only has "auto"; it sometimes routes to a model too small for the agent's own prompt, so retry that
      for try in 1 2 3; do
        (cd $wt && nice -n 10 copilot -p "$p" --allow-all-tools --deny-tool 'shell(git push)' --deny-tool 'shell(git commit)' \
           --deny-tool 'shell(git reset)' --no-custom-instructions -s --model ${m:-auto}) > $d/.cop.log 2>&1; cat $d/.cop.log >> $d/worker.log
        grep -q "exceed this model's context budget" $d/.cop.log || break; echo "[delegate] context-budget error, retry $try" >> $d/worker.log; sleep 20
      done ;;
    kilo)    (cd $wt && perl -e 'alarm shift; exec @ARGV' $TIMEOUT ${KILO:-$HOME/.vscode/extensions/kilocode.kilo-code-7.8.40-darwin-arm64/bin/kilo} run --dir $wt -m ${m:-kilo/kilo-auto/free} "$p") >> $d/worker.log 2>&1 ;;
    llama)   node $HERE/llama.mjs $wt $d/brief.md "$p" >> $d/worker.log 2>&1 ;;
    *) die "unknown worker $w" ;;
  esac
}
finish(){ # $1 run dir $2 worktree
  local d=$1 wt=$2
  (cd $wt && git add -A && git diff --binary $(cat $d/base_tree) $(git write-tree)) > $d/diff.patch
  local f=$(checks $d $wt); srv_stop $d
  echo "worker=$(cat $d/worker) checks_failed=${f:-0} files=$(grep -c '^diff --git' $d/diff.patch) finished=$(date '+%m-%d %H:%M')" > $d/status
  cat $d/status
}

cmd=${1:-}; shift || true
case $cmd in
  run)
    w=$1 brief=$2 m=${3:-}; [ -f $brief ] || die "no brief $brief"
    if [ $w = llama ] && ! curl -s -m3 localhost:${LLAMA_PORT:-8082}/health | grep -q ok; then die "no llama-server on ${LLAMA_PORT:-8082} (do not start one while GPU jobs run)"; fi
    id=$(basename $brief .md)-$(date +%m%d-%H%M%S); d=$RUNS/$id wt=$WT_HOME/$id; mkdir -p $d; cp $brief $d/brief.md; echo $w > $d/worker; echo $wt > $d/worktree
    base=$(cd $ROOT && git stash create); [ -z "$base" ] && base=$(cd $ROOT && git rev-parse HEAD)
    (cd $ROOT && git worktree add -q --detach $wt $base) || die "worktree failed"
    (cd $ROOT && git ls-files --others --exclude-standard -z | rsync -a --from0 --files-from=- ./ $wt/)
    [ -d $ROOT/node_modules ] && ln -s $ROOT/node_modules $wt/node_modules
    (cd $wt && git add -A && git write-tree) > $d/base_tree
    echo "$id"; srv_start $d $wt; work $w $d $wt "$(preamble)

TASK BRIEF:
$(cat $brief)" $m
    finish $d $wt ;;
  retry)
    id=$1 fb=$2; d=$RUNS/$id; [ -d $d ] || die "no run $id"; wt=$(cat $d/worktree); w=${3:-$(cat $d/worker)}; m=${4:-}; echo $w > $d/worker
    echo "\n===== retry $(date '+%m-%d %H:%M') =====" >> $d/worker.log; srv_start $d $wt
    work $w $d $wt "$(preamble)

TASK BRIEF:
$(cat $d/brief.md)

You already worked on this. The reviewer read your diff and wants these changes:
$fb

Current check results:
$(cat $d/checks.log 2>/dev/null | grep -E '^(PASS|FAIL)')" $m
    finish $d $wt ;;
  recheck) d=$RUNS/$1; wt=$(cat $d/worktree); srv_start $d $wt; finish $d $wt ;;   # re-run checks only
  status) for s in $RUNS/${1:-*}/status(N); do echo "${s:h:t}: $(cat $s)"; done ;;
  show)   d=$RUNS/$1; cat $d/status; echo; grep -E '^(PASS|FAIL)' $d/checks.log; echo; cat $d/diff.patch ;;
  apply)  d=$RUNS/$1  # plain apply first (works on untracked files); three-way only for tracked files that moved on
          (cd $ROOT && if git apply --check $d/diff.patch 2>/dev/null; then git apply $d/diff.patch; else git apply --3way $d/diff.patch; fi) && echo "applied $1" ;;
  clean)  d=$RUNS/$1; wt=$(cat $d/worktree); (cd $ROOT && git worktree remove --force $wt) && echo "removed worktree $wt (run record kept)" ;;
  *) sed -n '2,14p' $0 ;;
esac
