#!/bin/zsh
# Memory watchdog for the avatar pipeline. Kills the GPU job (edit/hairedit/gen/train) if macOS free memory stays
# under MIN_FREE % for two checks in a row, so a job cannot starve WindowServer. Added 2026-11-30 after a Qwen Q8_0 job
# made the Mac hang and force-restart. Complements the MPS cap in the venv (zz_proximate_mps_cap.pth, 28.8 GB), which
# does not cover ordinary RAM (weights are read into RAM before moving to the GPU; on Apple silicon both share 48 GB).
# Run: nohup ./memguard.sh >/dev/null 2>&1 &   (master.sh starts it; one copy only)
# 2026-12-01: also trips when swap is nearly full (MAX_SWAP %). Free % stayed at 27-30% while a 26 GB job plus a
# 21 GB llama-server filled 95% of swap and froze the job; free % alone missed it.
cd "$(dirname "$0")"; MIN_FREE=${MIN_FREE:-12}; MAX_SWAP=${MAX_SWAP:-80}; low=0
pgrep -f "memguard.sh" | grep -qv "^$$\$" && { echo "memguard already running"; exit 0; }
while true; do
  f=$(memory_pressure -Q 2>/dev/null | sed -n 's/.*free percentage: \([0-9]*\)%.*/\1/p')
  sw=$(sysctl -n vm.swapusage | awk '{t=$3; u=$6; gsub(/M/,"",t); gsub(/M/,"",u); print (t>0)?int(100*u/t):0}')
  if [[ ( -n $f && $f -lt $MIN_FREE ) || $sw -ge $MAX_SWAP ]]; then low=$((low+1)); else low=0; fi
  if (( low >= 2 )); then
    for p in $(pgrep -f "transfer/(edit|hairedit|gen|transfer)\.py|lora/train_lora\.py|layerq/(calibrate|generate_piece)\.py"); do
      echo "[$(date '+%m-%d %H:%M:%S')] free ${f}% swap ${sw}%: killed $(ps -o command= -p $p | cut -c1-120)" >> memguard.log; kill -9 $p
    done; low=0
  fi
  sleep 5
done
