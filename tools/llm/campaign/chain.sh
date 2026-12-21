#!/bin/zsh
# GPU slot for the llama campaign (2026-12-01). The 27B model (22.5 GB) cannot share memory with the Qwen image
# jobs, so: wait for the current Qwen test to finish, freeze master.sh and pause runqueue, run llama-server alone
# with run.mjs, stop it, then hand the GPU back to the image chain (qwen/retry.sh, then scenes/backdrops.sh).
# Runs on port 8082 and waits until no other llama-server is resident (another session ran a 21 GB one on 8081
# alongside a Qwen job on 2026-12-01 and filled swap). Only ever kills its own server. A watchdog kills llama-server if free memory drops under 12% twice in a row (memguard.sh only watches Python jobs).
cd "$(dirname "$0")/../.."; A=avatar; L=llm/campaign/chain.log; log(){ echo "[$(date '+%m-%d %H:%M')] $*" | tee -a $L; }
until grep -q QWEN-TEST-DONE $A/qwen/test.log && ! pgrep -f qwen/test.sh >/dev/null; do sleep 60; done
log "qwen test done"
while pgrep -f "llama-server -m" >/dev/null; do sleep 60; done
M=$(pgrep -f "master.sh" | head -1)
resume(){ pkill -f "llama-server -m.*port 8082" ; rm -f $A/lora/state/pause; [ -n "$M" ] && kill -CONT $M; }
trap resume EXIT
touch $A/lora/state/pause; [ -n "$M" ] && kill -STOP $M; log "paused image queue (master $M frozen)"
while pgrep -f "transfer/(edit|hairedit|makescene)\.py" >/dev/null; do sleep 30; done
log "free before llama: $(memory_pressure | tail -1)"
CTX=32768 PORT=8082 nohup llm/serve.sh >/dev/null 2>&1 &
until curl -s -m3 localhost:8082/health | grep -q ok; do sleep 10; done; log "llama-server up"
( low=0; while pgrep -f "llama-server -m.*port 8082" >/dev/null; do f=$(memory_pressure | tail -1 | grep -oE '[0-9]+'); \
  if [ "$f" -lt 12 ]; then low=$((low+1)); else low=0; fi; \
  [ $low -ge 2 ] && { echo "[$(date '+%m-%d %H:%M')] free $f%: killed llama-server" >> $L; pkill -9 -f "llama-server -m.*port 8082"; }; sleep 5; done ) &
( cd .. && LLAMA_PORT=8082 node tools/llm/campaign/run.mjs ) >> $L 2>&1; log "run.mjs exited"
resume; trap - EXIT
log "handing GPU back: qwen retry then backdrops"
nohup $A/qwen/retry.sh >/dev/null 2>&1 &
nohup $A/scenes/backdrops.sh >/dev/null 2>&1 &
log "CHAIN-DONE"
