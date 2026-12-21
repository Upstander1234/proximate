#!/bin/zsh
# queue.sh <max-concurrent> <worker> <brief-name>...  : launch delegate runs one by one, never more than N at once.
# Cline free models rate-limit (429) when many start together and every worktree is ~0.5 GB, so throttle.
HERE=${0:A:h}; MAX=$1; W=$2; shift 2
CM=(${=QMODELS:-nvidia/nemotron-3-ultra-550b-a55b:free nvidia/nemotron-3.5-lightning-free recursive/flint-v1.0:free nvidia/nemotron-3.5-super-vl:free})
n=0
for b in "$@"; do
  while [ $(pgrep -f "delegate.sh run" | wc -l) -ge $MAX ]; do sleep 20; done
  m=${CM[$(( n % 4 + 1 ))]}
  DELEGATE_TIMEOUT=3600 $HERE/delegate.sh run $W $HERE/briefs/batch2/$b.md $m >> $HERE/queue.log 2>&1 &
  echo "$(date +%H:%M) $b $W $m" >> $HERE/queue.log
  n=$((n+1)); sleep 30
done
wait
echo "queue done" >> $HERE/queue.log
