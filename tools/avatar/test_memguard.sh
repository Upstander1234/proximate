#!/bin/zsh
# Regression test for memguard.sh. Case 1 (2026-11-30 forced restart): with the free threshold above 100 % memory
# always reads as low, so a job named like transfer/edit.py must be killed within ~10 s and an unrelated process must
# survive. Case 2 (2026-12-01 swap fill): free threshold off, swap threshold 0 % (always tripped): the job must die too.
cd "$(dirname "$0")"; fails=0
run_case(){  # $1 = env assignments, $2 = name
  rm -f memguard.log.test
  zsh -c 'exec -a "python transfer/edit.py fake" sleep 120' & J=$!
  sleep 120 & K=$!
  sed "s/memguard.log/memguard.log.test/; s/pgrep -f \"memguard.sh\"/pgrep -f \"mg_never\"/" memguard.sh > ./.mg_test.sh
  env ${=1} zsh ./.mg_test.sh & G=$!
  sleep 14; kill $G 2>/dev/null; rm -f ./.mg_test.sh
  kill -0 $J 2>/dev/null && { echo "FAIL $2: fake edit.py job still alive"; fails=1; kill $J; }
  kill -0 $K 2>/dev/null || { echo "FAIL $2: unrelated process was killed"; fails=1; }; kill $K 2>/dev/null
  grep -q "killed" memguard.log.test 2>/dev/null || { echo "FAIL $2: no log line"; fails=1; }; rm -f memguard.log.test
}
run_case "MIN_FREE=101 MAX_SWAP=101" "low free memory"
run_case "MIN_FREE=0 MAX_SWAP=0" "swap nearly full"
(( fails )) && exit 1 || echo "memguard test PASS"
