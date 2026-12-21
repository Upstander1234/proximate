#!/bin/zsh
# One-off test of Qwen-Image-Edit-2509 on length variants FLUX.2 klein 4B could not make (2026-11-30).
# Waits for master.sh stage 3 (LoRA A/B) to finish, pauses runqueue.sh via lora/state/pause, runs the test, resumes.
# Results go to derived/_qwen/ (kept out of the inventory); log: qwen/test.log.
cd "$(dirname "$0")/.."; export HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 PYTHONUNBUFFERED=1 AVATAR_MODEL=qwen AVATAR_OUTSUB=_qwen; PY=.venv/bin/python
L=qwen/test.log; log(){ echo "[$(date '+%m-%d %H:%M')] $*" | tee -a $L; }
until grep -q DOWNLOAD-DONE qwen/download.log 2>/dev/null; do sleep 120; done
# freeze master.sh (stage 3 does not read the pause file): its current edit.py child finishes, but it cannot start
# the next job until SIGCONT. runqueue.sh (stages 4-5) also honours the pause file.
M=$(pgrep -f "master.sh" | head -1)
nohup ./memguard.sh >/dev/null 2>&1 &
trap 'rm -f lora/state/pause; [ -n "$M" ] && kill -CONT $M' EXIT
touch lora/state/pause; [ -n "$M" ] && kill -STOP $M; log "paused queue (master $M frozen)"
while pgrep -f "transfer/(edit|hairedit).py" >/dev/null; do sleep 30; done   # let the current job finish
export AVATAR_QWEN_QUANT=Q8_0
run(){ log "== [$AVATAR_QWEN_QUANT] $*"; $PY transfer/edit.py "$@" --n 2 >> $L 2>&1 || log "FAILED $*"; }
run "make the skirt ankle length" --key denimskirt__maxi --label "Denim skirt (maxi)" --from denimskirt
run "make the dress or skirt part ankle length" --key cheongsam__long --label "Cheongsam (long)" --from cheongsam
run "make the dress or skirt part ankle length" --key halterdress__long --label "Green halter dress (long)" --from halterdress
run "make the skirt a short mini skirt" --key blazerskirt__mini --label "Blazer and skirt (mini)" --from blazerskirt
AVATAR_OUTSUB=_qwenref run "white tank top with a light blue pleated denim maxi skirt that reaches her ankles" --key denimskirt__maxi --label "Denim skirt (maxi, ref)" --ref refs/length/denimskirt__maxi.png
for d in derived/_qwen/medic_bun_x_* derived/_qwenref/medic_bun_x_*; do $PY transfer/materialize.py $d >/dev/null 2>&1; $PY transfer/legmask.py $d >/dev/null 2>&1; done
$PY transfer/qc.py --write derived/_qwen/medic_bun_x_* derived/_qwenref/medic_bun_x_* >> $L 2>&1
log "QWEN-TEST-DONE"
