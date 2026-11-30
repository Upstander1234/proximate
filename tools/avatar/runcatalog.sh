#!/bin/zsh
# Work through the female catalogs: garment reference -> edit with reference -> materials; then missing hairstyles.
# Skips anything already generated, so it can be stopped and restarted.  usage: ./runcatalog.sh [outfits|hair|all]
cd "$(dirname "$0")"; export HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 PYTHONUNBUFFERED=1; PY=.venv/bin/python
what=${1:-all}
if [[ $what != hair ]]; then
  grep -v '^#' catalog/female_outfits.txt | grep . | while IFS='|' read pr k lab; do
    [ -d derived/medic_bun_x_$k ] && continue
    # references: CC0 pictures (fetchrefs.py) first; our own drawn reference when fewer than 2 strong CC0 matches
    strong=$($PY -c "import json,sys;print(sum(c.get('relevance',0)>=0.9 for c in json.load(open(sys.argv[1]))))" refs/cc0/$k/credits.json 2>/dev/null || echo 0)
    ref=refs/cc0/$k; [ -d refs/vh/$k ] && ref=refs/vh/$k,$ref   # VignetteHub references are in our own style: first
    [ -d refs/vh/$k ] && strong=$((strong+2))
    if (( strong < 2 )); then $PY transfer/refgen.py catalog/female_outfits.txt --only $k 2>&1 | grep -E "^ref|Error"; ref=refs/$k.png${strong:+,refs/cc0/$k}; fi
    echo "== $k (cc0 strong $strong)"; $PY transfer/edit.py "$pr" --key $k --label "$lab" --n 3 --ref "$ref" 2>&1 | grep -E "picked|Error|Trace|no candidate"
    [ -d derived/medic_bun_x_$k ] && $PY transfer/materialize.py derived/medic_bun_x_$k 2>/dev/null
  done
fi
if [[ $what != outfits ]]; then
  grep -v '^#' catalog/female_hair.txt | grep . | while IFS='|' read pr st lab; do
    [ -d ../../src/avatar/sprites/medic_$st ] && continue
    echo "== hair $st"; $PY transfer/hairedit.py "$pr" --id medic_$st --style $st --label "$lab" 2>&1 | grep -E "hair px|Error|Trace"
  done
fi
