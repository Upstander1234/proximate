#!/bin/zsh
# ONE queue for everything image/LLM related, run strictly one job at a time so nothing fights for the GPU.
# Stages (each is skipped if already done, so the script can be restarted safely):
#   1. wait for the running outfit retry (retryfails.sh) to finish
#   2. train the style LoRA (lora/train_lora.py)            -> lora/out/style_bd/step*/
#   3. LoRA A/B test: 20 failed outfits, made with and without the LoRA; keep the LoRA only if it does better
#   4. rebuild every outfit that fails QC (parents first, then their variants), with the LoRA if it won
#   5. the big queue (queue.txt)
#   6. QC + inventory + label check
#   7. local-LLM campaign mode tasks (tools/llm/campaign/run.mjs)
# Log: master.log.  Run: nohup nice -n 20 taskpolicy -b ./master.sh >/dev/null 2>&1 &
cd "$(dirname "$0")"; export HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 PYTHONUNBUFFERED=1; PY=.venv/bin/python
L=master.log; log(){ echo "[$(date '+%m-%d %H:%M')] $*" | tee -a $L; }
done_(){ [ -f lora/state/$1 ]; }; mark(){ mkdir -p lora/state; touch lora/state/$1; }
LORA=lora/out/style_bd/step1000

log "MASTER start"
nohup ./memguard.sh >/dev/null 2>&1 &   # kills a GPU job before it can starve macOS (2026-11-30 forced restart)
# 1
while pgrep -f retryfails.sh >/dev/null; do sleep 120; done; log "stage1 retries finished"

# 2
if ! done_ train; then
  log "stage2 LoRA training"; $PY lora/train_lora.py --steps 1000 --out lora/out/style_bd >> $L 2>&1 && [ -d $LORA ] && mark train || { log "stage2 FAILED"; }
fi

# 3
if done_ train && ! done_ ab; then
  log "stage3 LoRA A/B"
  $PY - <<'EOF' > lora/state/ab_queue.txt
import json,glob,re
q=[l.rstrip('\n') for l in open('queue.txt') if l.strip() and not l.startswith('#')]
byk={l.split('|')[3]:l for l in q if l.split('|')[0]=='outfit'}
bad=[]
for p in glob.glob('derived/medic_bun_x_*/manifest.json'):
    k=p.split('medic_bun_x_')[1].split('/')[0]; m=json.load(open(p))
    if not m.get('qc',{}).get('pass') and k in byk and not m.get('variantOf'): bad.append((not re.search('lace|sheer|mesh|chiffon|tulle|organza|gauze|frill|ruffle',byk[k],re.I),k))
for _,k in sorted(bad)[:20]: print(k)
EOF
  for v in base lora; do
    while read k; do
      line=$(grep -m1 "|$k|" queue.txt); IFS='|' read kind ref pr kk lab <<< "$line"
      nk=lab_${v}_$k; [ -d derived/medic_bun_x_$nk ] && continue
      R=(); [[ $ref != - ]] && { [ -e "$ref" ] && R=(--ref "$ref") || R=(--ref "$([ -e ../../src/assets/avatar-src/outfits/$ref ] && echo ../../src/assets/avatar-src/outfits/$ref || echo ../../src/assets/avatar-src/outfits/_other_pose/$ref)"); }
      if [[ $v == lora ]]; then AVATAR_LORA=$LORA $PY transfer/edit.py "$pr" --key $nk --label "$lab" --n 3 $R >> $L 2>&1
      else $PY transfer/edit.py "$pr" --key $nk --label "$lab" --n 3 $R >> $L 2>&1; fi
      [ -d derived/medic_bun_x_$nk ] && { $PY transfer/materialize.py derived/medic_bun_x_$nk >/dev/null 2>&1; $PY transfer/legmask.py derived/medic_bun_x_$nk >/dev/null 2>&1; $PY transfer/qc.py --write derived/medic_bun_x_$nk >/dev/null 2>&1; }
    done < lora/state/ab_queue.txt
  done
  $PY - <<'EOF' | tee -a master.log
import json,glob,os,shutil
r={}
for v in ('base','lora'):
    ds=glob.glob(f'derived/medic_bun_x_lab_{v}_*/manifest.json'); q=[json.load(open(p)).get('qc',{}) for p in ds]
    jag=[c['checks'].get('edgeJag',{}).get('ratio',2) for c in q if 'checks' in c]
    r[v]=(sum(bool(c.get('pass')) for c in q), len(q), sum(jag)/max(1,len(jag)))
    print(f"AB {v}: {r[v][0]}/{r[v][1]} pass, mean edgeJag {r[v][2]:.3f}")
win = r['lora'][0] > r['base'][0] or (r['lora'][0] == r['base'][0] and r['lora'][2] < r['base'][2])
print("AB winner:", "lora" if win else "base")
open('lora/state/use_lora','w').write('1' if win else '0')
os.makedirs('derived/_lab', exist_ok=True)
for d in glob.glob('derived/medic_bun_x_lab_*'): shutil.move(d, 'derived/_lab/')   # keep test outputs out of the inventory
EOF
  mark ab
fi
USE=0; [ -f lora/state/use_lora ] && USE=$(cat lora/state/use_lora); [[ $USE == 1 ]] && export AVATAR_LORA=$LORA && log "using LoRA $LORA"

# 4
if ! done_ rebuild; then
  log "stage4 rebuild failing outfits"
  $PY - <<'EOF' > lora/state/rebuild_queue.txt
import json,glob,os,shutil,time
q=[l.rstrip('\n') for l in open('queue.txt') if l.strip() and not l.startswith('#')]
byk={l.split('|')[3]:l for l in q}
fail=[]
for p in glob.glob('derived/medic_bun_x_*/manifest.json'):
    k=p.split('medic_bun_x_')[1].split('/')[0]; m=json.load(open(p))
    if not m.get('qc',{}).get('pass') and k in byk: fail.append((bool(m.get('variantOf')),k))
ts=time.strftime('%Y%m%d%H%M'); os.makedirs('derived/_failed',exist_ok=True)
for var,k in sorted(fail):               # parents first, then variants
    shutil.move(f'derived/medic_bun_x_{k}', f'derived/_failed/{k}.{ts}'); print(byk[k])
EOF
  log "rebuilding $(wc -l < lora/state/rebuild_queue.txt) outfits"
  QUEUE=lora/state/rebuild_queue.txt ./runqueue.sh >> $L 2>&1; mark rebuild
fi

# 5
if ! done_ bigqueue; then log "stage5 big queue"; ./runqueue.sh >> $L 2>&1 && mark bigqueue; fi

# 6
log "stage6 QC + inventory + labels"
P=(); V=(); for d in derived/medic_bun_x_*; do [ -f $d/manifest.json ] || continue; grep -q '"variantOf"' $d/manifest.json && V+=($d) || P+=($d); done
$PY transfer/qc.py --write $P > qc_rerun.log 2>&1; $PY transfer/qc.py --write $V >> qc_rerun.log 2>&1
$PY inventory.py >> $L 2>&1; $PY labelcheck.py > /dev/null 2>&1

# 7
if ! done_ campaign; then
  log "stage7 campaign (local LLM)"
  if curl -s localhost:8081/health | grep -q ok; then (cd ../llm/campaign && node run.mjs >> run.log 2>&1) && mark campaign
  else log "stage7 skipped: llama-server not running on :8081"; fi
fi
log "MASTER-DONE"
