#!/bin/zsh
# Retry QC-failed queue entries with a new seed and more candidates. Usage: ./retryfails.sh keys.txt
# The failed result is moved to derived/_failed/<key>, never deleted. (Drafted by the local model, fixed in review.)
cd "$(dirname "$0")"; export HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 PYTHONUNBUFFERED=1; PY=.venv/bin/python; O=../../src/assets/avatar-src/outfits
while IFS= read -r key; do
  [[ -z $key ]] && continue
  line=$(grep -v '^#' queue.txt | awk -F'|' -v k="$key" '$4==k' | head -1)
  [[ -z $line ]] && { echo "no queue line for $key"; continue; }
  IFS='|' read kind ref pr k lab <<< "$line"
  mkdir -p derived/_failed
  [ -d derived/medic_bun_x_$k ] && mv derived/medic_bun_x_$k derived/_failed/$k.$(date +%s)
  echo "== $k"
  if [[ $kind == variant ]]; then
    $PY transfer/edit.py "$pr" --key $k --label "$lab" --seed 11 --n 4 --from $ref 2>&1 | grep -E "picked|Error|Trace"
    [ -d derived/medic_bun_x_$k ] && $PY transfer/samecheck.py derived/medic_bun_x_$k
  elif [[ $kind == outfit ]]; then
    R=(); if [[ $ref != - ]]; then [ -e "$ref" ] && R=(--ref "$ref") || R=(--ref "$([ -e "$O/$ref" ] && echo "$O/$ref" || echo "$O/_other_pose/$ref")"); fi
    $PY transfer/edit.py "$pr" --key $k --label "$lab" --seed 11 --n 4 $R 2>&1 | grep -E "picked|Error|Trace"
  else echo "unsupported kind $kind for $k"; continue; fi
  [ -d derived/medic_bun_x_$k ] && { $PY transfer/materialize.py derived/medic_bun_x_$k >/dev/null 2>&1; $PY transfer/legmask.py derived/medic_bun_x_$k >/dev/null 2>&1; }
done < "$1"
echo RETRY-DONE
