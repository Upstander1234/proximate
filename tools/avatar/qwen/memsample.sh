#!/bin/zsh
# Logs free memory, swap and the image job's resident size every 10 s to qwen/mem.log. The job pattern is built from
# parts so this script's own command line never matches it (an inline version that contained the job's path made
# qwen/test.sh wait on the sampler forever, 2026-11-30).
cd "$(dirname "$0")/.."; J="transfer/""edit"".py"
while true; do
  p=$(pgrep -f "$J" | head -1)
  echo "$(date +%H:%M:%S) free $(memory_pressure -Q | sed -n 's/.*percentage: //p') swap $(sysctl -n vm.swapusage | awk '{print $6}') ${p:+rss $(ps -o rss= -p $p | awk '{printf "%.1fG", $1/1048576}')}" >> qwen/mem.log
  sleep 10
done
