#!/bin/zsh
# Start the local coding model at low priority so the Mac stays cool.
# taskpolicy -b = macOS background QoS (efficiency cores, throttled I/O); nice 20 = lowest CPU priority.
# CTX: context window in tokens. Memory cost grows with it (q8 KV cache keeps it about half the f16 size).
CTX=${CTX:-65536}; PORT=${PORT:-8081}
cd /
exec nice -n 20 taskpolicy -b llama-server \
  -m /Volumes/Arma/llama/models/Qwen3.6-27B-Q6_K.gguf \
  --port $PORT -c $CTX -ngl 99 -fa on --jinja \
  --cache-type-k q8_0 --cache-type-v q8_0 -t 4 \
  > /Volumes/Arma/llama/server.log 2>&1
