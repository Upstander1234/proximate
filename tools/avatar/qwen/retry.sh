#!/bin/zsh
# Reruns the Qwen test jobs that hit the None-mask crash (fixed in edit.move_embeds), after qwen/test.sh finishes.
# Same GPU discipline: freezes master.sh, memory watchdog on. Ends with QWEN-RETRY-DONE (scenes/backdrops.sh waits on it).
cd "$(dirname "$0")/.."; export HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 PYTHONUNBUFFERED=1 AVATAR_MODEL=qwen AVATAR_OUTSUB=_qwen AVATAR_QWEN_QUANT=Q8_0; PY=.venv/bin/python
L=qwen/test.log; log(){ echo "[$(date '+%m-%d %H:%M')] $*" | tee -a $L; }
until grep -q QWEN-TEST-DONE $L && ! pgrep -f qwen/test.sh >/dev/null; do sleep 60; done
nohup ./memguard.sh >/dev/null 2>&1 &
M=$(pgrep -f "master.sh" | head -1)
trap 'rm -f lora/state/pause; [ -n "$M" ] && kill -CONT $M' EXIT
touch lora/state/pause; [ -n "$M" ] && kill -STOP $M; log "retry: paused queue (master $M frozen)"
while pgrep -f "transfer/(edit|hairedit)\.py" >/dev/null; do sleep 30; done
run(){ log "== retry [$AVATAR_QWEN_QUANT] $*"; $PY transfer/edit.py "$@" --n 2 >> $L 2>&1 || log "FAILED $*"; }
[ -d derived/_qwen/medic_bun_x_denimskirt__maxi ] || run "make the skirt ankle length" --key denimskirt__maxi --label "Denim skirt (maxi)" --from denimskirt
[ -d derived/_qwen/medic_bun_x_cheongsam__long ] || run "make the dress or skirt part ankle length" --key cheongsam__long --label "Cheongsam (long)" --from cheongsam
for d in derived/_qwen/medic_bun_x_*; do $PY transfer/materialize.py $d >/dev/null 2>&1; $PY transfer/legmask.py $d >/dev/null 2>&1; done
$PY transfer/qc.py --write derived/_qwen/medic_bun_x_* >> $L 2>&1
log "QWEN-RETRY-DONE"
