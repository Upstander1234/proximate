#!/bin/zsh
# Delegate a coding task to the local llama.cpp model (llama-server on port 8081).
# Usage: tools/llm/ask.sh "task description" [context files...] > draft.txt
# Claude writes the task, the local model drafts the code, Claude reviews before anything is applied.
# Start the server: llama-server -m /Volumes/Arma/llama/models/qwen3-coder-30b-a3b-q4_K_M.gguf --port 8081 -c 32768 -ngl 99 -fa on --jinja
PORT=${LLAMA_PORT:-8081}
task="$1"; shift
python3 - "$task" "$@" <<'PY' | curl -s "localhost:$PORT/v1/chat/completions" -H 'Content-Type: application/json' -d @- | python3 -c 'import sys,json; print(json.load(sys.stdin)["choices"][0]["message"]["content"])'
import sys, json
task, files = sys.argv[1], sys.argv[2:]
sysmsg = ("You are a careful senior engineer. Reply with only the requested code (a unified diff or the full "
          "replacement), no commentary. Rules: American English, no em dashes in user-facing strings, keep the "
          "existing style, change nothing outside the task.")
user = "TASK:\n" + task
for f in files:
    user += f"\n\n=== FILE: {f} ===\n" + open(f).read()
print(json.dumps({"messages": [{"role": "system", "content": sysmsg}, {"role": "user", "content": user}],
                  "temperature": 0.2, "max_tokens": 8192, "chat_template_kwargs": {"enable_thinking": False}}))
PY
