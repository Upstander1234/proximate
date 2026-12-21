#!/bin/zsh
# Runs queue.txt top to bottom, one image job at a time (no polling loops: one process owns the image model).
# Skips entries already made; picks the best of 3 tries for hair by keeping all and reporting.
cd "$(dirname "$0")"; export HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 PYTHONUNBUFFERED=1; PY=.venv/bin/python; O=../../src/assets/avatar-src/outfits
grep -v "^#" ${QUEUE:-queue.txt} | grep . | while IFS='|' read kind ref pr k lab; do
  while [ -f lora/state/pause ]; do sleep 60; done   # another GPU job (e.g. qwen/test.sh) asked the queue to wait
  R=(); if [[ $ref != - && $kind != variant ]]; then [ -e "$ref" ] && R=(--ref "$ref") || R=(--ref "$([ -e "$O/$ref" ] && echo "$O/$ref" || echo "$O/_other_pose/$ref")"); fi
  if [[ $kind == variant ]]; then   # ref field holds the outfit key to vary
    [ -d derived/medic_bun_x_$k ] && { echo "skip $k"; continue; }
    [ -d derived/medic_bun_x_$ref ] || { echo "no source $ref"; continue; }
    $PY -c "import json,sys;q=json.load(open(sys.argv[1])).get('qc',{});sys.exit(0 if q.get('pass') else 1)" derived/medic_bun_x_$ref/manifest.json || { echo "skip $k: parent $ref failed QC"; continue; }
    echo "== $k"; $PY transfer/edit.py "$pr" --key $k --label "$lab" --n 2 --from $ref 2>&1 | grep -E "picked|Error|Trace"
    [ -d derived/medic_bun_x_$k ] && $PY transfer/samecheck.py derived/medic_bun_x_$k
    [ -d derived/medic_bun_x_$k ] && { $PY transfer/materialize.py derived/medic_bun_x_$k >/dev/null 2>&1; $PY transfer/legmask.py derived/medic_bun_x_$k >/dev/null 2>&1; }
  elif [[ $kind == outfit ]]; then
    [ -d derived/medic_bun_x_$k ] && { echo "skip $k"; continue; }
    echo "== $k"; $PY transfer/edit.py "$pr" --key $k --label "$lab" --n 3 $R 2>&1 | grep -E "picked|Error|Trace"
    [ -d derived/medic_bun_x_$k ] && { $PY transfer/materialize.py derived/medic_bun_x_$k >/dev/null 2>&1; $PY transfer/legmask.py derived/medic_bun_x_$k >/dev/null 2>&1; }
  else
    [ -d ../../src/avatar/sprites/medic_$k ] && { echo "skip hair $k"; continue; }
    for s in 1 2 3; do echo "== hair $k seed $s"; $PY transfer/hairedit.py "$pr" --id medic_${k}_s$s --style $k --label "$lab" --seed $s $R 2>&1 | grep -E "hair px|Error|Trace"; done
  fi
done
echo QUEUE-DONE
