#!/usr/bin/env python3
"""Delegate a coding task to a worker model; Claude (senior engineer) reviews the draft.

Workers never edit the tree or run commands: they get a task spec plus the
relevant file excerpts and reply with text only. The reply is saved under
tools/llm/drafts/<task>.<worker>.md for review, and nothing is applied
automatically.

Workers (pick with --worker, or "auto" to try in order):
  cline    Cline CLI, free models, tool approval OFF (text only)
  copilot  GitHub Copilot CLI, no tools available
  llama    local llama-server (OpenAI-compatible) on $LLAMA_PORT (default 8081).
           Often in use by other sessions and memory-heavy: check RAM/swap
           first and only use it when the port is free for us.

Usage:
  python3 tools/llm/delegate.py TASK.md [--files a.js b.js ...] [--worker auto|cline|copilot|llama]
  python3 tools/llm/delegate.py TASK.md --agentic [--worker copilot|cline] [--check "cmd" ...]

--agentic: the worker gets tools, but only inside a throwaway sandbox copy of
the repo (tools/llm/.work/sandbox-<task>, its own git repo, node_modules and
public symlinked). It edits there, may run the --check commands, and the
result is `git diff` of the sandbox saved as drafts/<task>.<worker>.diff.
The real tree is never touched; apply the diff after review with `git apply`.

TASK.md is the spec: goal, constraints, the exact output wanted (a unified
diff, or whole replacement functions), and how it will be checked.
"""
import argparse, json, os, shutil, subprocess, sys, time, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "../.."))
OUT = os.path.join(HERE, "drafts"); os.makedirs(OUT, exist_ok=True)
WORK = os.path.join(HERE, ".work"); os.makedirs(WORK, exist_ok=True)  # empty cwd: workers see no repo

SYS = ("You are a careful engineer on Proximate, a React/Vite prehospital simulator with a closed-loop "
       "physiology engine. Rules: effects are mechanisms, never stat writes; no fields that nothing reads; "
       "American English; no em dashes in player-facing text. Every tool call is rejected: never call a tool, "
       "never ask a question. Reply ONLY with what the task asks for (normally a unified diff against the "
       "files shown, paths relative to the repo root) in fenced code blocks, plus at most 5 lines of notes.")

# Same free-model order the a3vr-acm pipeline probed on 2026-12-01.
CLINE_MODELS = ["nvidia/nemotron-3-ultra-550b-a55b:free", "reflection/beam-free", "nvidia/nemotron-3.5-super-vl:free",
                "recursive/flint-v1.0:free", "particle-ai/particle-1:free", "baidu/ernie-5.5-flash-preview:free"]


def cline(prompt):
    last = None
    for m in CLINE_MODELS:
        p = subprocess.run(["cline", "--json", "--auto-approve", "false", "-m", m, "-t", "900", "-s", SYS,
                            "-c", WORK, prompt], stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=960)
        texts, res = [], None
        for line in p.stdout.splitlines():
            try: j = json.loads(line)
            except ValueError: continue
            e = j.get("event") or {}
            if j.get("type") == "agent_event" and e.get("type") == "content_end" and e.get("contentType") == "text":
                texts.append(e.get("text") or "")
            if j.get("type") == "run_result": res = j
        if res and res.get("finishReason") != "error":
            texts.append(res.get("text") or "")
            fenced = [t for t in texts if "```" in t]
            return (max(fenced, key=len) if fenced else texts[-1]), f"cline:{m}"
        last = (res or {}).get("text") or (p.stderr or p.stdout)[-300:]
        print(f"  cline {m} failed: {str(last)[:160]}", file=sys.stderr)
    raise RuntimeError(f"all cline models failed: {last}")


def copilot(prompt):
    model = os.environ.get("COPILOT_MODEL", "auto")
    p = subprocess.run(["copilot", "-p", SYS + "\n\n" + prompt, "-s", "--available-tools", "--no-ask-user",
                        "--no-custom-instructions", "--no-auto-update", "--model", model],
                       cwd=WORK, stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=1500)
    if p.returncode: raise RuntimeError((p.stderr or p.stdout)[-300:])
    return p.stdout, f"copilot:{model}"


def llama(prompt):
    port = os.environ.get("LLAMA_PORT", "8081")
    body = json.dumps({"messages": [{"role": "system", "content": SYS}, {"role": "user", "content": prompt}],
                       "temperature": 0.2, "max_tokens": 8000}).encode()
    r = urllib.request.urlopen(urllib.request.Request(f"http://localhost:{port}/v1/chat/completions", body,
                                                      {"Content-Type": "application/json"}), timeout=3600)
    return json.load(r)["choices"][0]["message"]["content"], f"llama:{port}"


AGENT_RULES = ("You are a developer on Proximate, a React + Vite browser game (plain JavaScript ES modules). "
               "A senior engineer reviews your diff. Work ONLY inside the current directory (a sandbox copy). "
               "Do exactly the task; touch only the files it names plus new files it asks for; keep the diff minimal "
               "and match the surrounding style. American English. No em dashes in player-facing strings. "
               "Physiology effects are mechanisms, never stat writes; no fields nothing reads. "
               "Never run git commit/push/reset/checkout. Do not start or stop dev servers. "
               "Do not add comments crediting an AI. Run the checks listed in the task, fix failures, and finish "
               "with a short summary of what you changed and the check results.")
COPY = ["src", "tools/browser", "docs/design", "index.html", "index.css", "package.json", "eslint.config.js",
        "vite.config.js", "vite.nowatch.config.mjs", "CLAUDE.md", "AGENTS.md"]


def sandbox(name):
    box = os.path.join(WORK, f"sandbox-{name}")
    shutil.rmtree(box, ignore_errors=True); os.makedirs(box)
    for rel in COPY:
        src = os.path.join(ROOT, rel)
        if not os.path.exists(src): continue
        dst = os.path.join(box, rel); os.makedirs(os.path.dirname(dst), exist_ok=True)
        (shutil.copytree(src, dst, ignore=shutil.ignore_patterns("node_modules", "*.glb", "drafts"))
         if os.path.isdir(src) else shutil.copy2(src, dst))
    for rel in ["node_modules", "public"]:
        os.symlink(os.path.join(ROOT, rel), os.path.join(box, rel))
    open(os.path.join(box, ".gitignore"), "w").write("node_modules\npublic\ndist\n*.log\n.*.log\n")
    g = lambda *a: subprocess.run(["git", "-c", "user.name=sandbox", "-c", "user.email=sandbox@localhost", *a],
                                  cwd=box, capture_output=True, text=True)
    g("init", "-q"); g("add", "-A"); g("commit", "-qm", "base")
    return box, g


def run_agentic(name, spec, worker, checks):
    box, g = sandbox(name)
    prompt = AGENT_RULES + "\n\nTASK:\n" + spec + ("\n\n## Checks\n" + "\n".join(f"- {c}" for c in checks) if checks else "")
    t0 = time.time()
    if worker == "copilot":
        p = subprocess.run(["copilot", "-p", prompt, "-s", "--allow-all-tools", "--deny-tool", "shell(git push)",
                            "--deny-tool", "shell(git commit)", "--deny-tool", "shell(git reset)",
                            "--no-custom-instructions", "--no-ask-user", "--no-auto-update",
                            "--model", os.environ.get("COPILOT_MODEL", "auto")],
                           cwd=box, stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=5400)
        summary = p.stdout[-4000:] + ("\nSTDERR: " + p.stderr[-800:] if p.returncode else "")
    else:
        m = os.environ.get("CLINE_MODEL", CLINE_MODELS[0])
        p = subprocess.run(["cline", "--json", "--auto-approve", "true", "-m", m, "-t", "3600", "-c", box, prompt],
                           stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=3700)
        res = [json.loads(l) for l in p.stdout.splitlines() if l.startswith("{") and '"run_result"' in l]
        summary = (res[-1].get("text") if res else (p.stderr or p.stdout)[-1500:]) or ""
        worker = f"cline:{m}"
    g("add", "-A")
    diff = g("diff", "--cached", "--", ".", ":!.gitignore").stdout
    out = os.path.join(OUT, f"{name}.{worker.split(':')[0]}.diff")
    open(out, "w").write(diff)
    open(out[:-5] + ".summary.md", "w").write(f"<!-- {worker}, {time.time()-t0:.0f}s, sandbox {box} -->\n{summary}\n")
    print(out, f"({len(diff.splitlines())} diff lines)")


WORKERS = {"cline": cline, "copilot": copilot, "llama": llama}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("task")
    ap.add_argument("--files", nargs="*", default=[])
    ap.add_argument("--worker", default="auto")
    ap.add_argument("--agentic", action="store_true")
    ap.add_argument("--check", action="append", default=[])
    a = ap.parse_args()
    spec = open(a.task).read()
    if a.agentic:
        return run_agentic(os.path.splitext(os.path.basename(a.task))[0], spec,
                           "copilot" if a.worker in ("auto", "copilot") else "cline", a.check)
    ctx = []
    for f in a.files:
        path, _, rng = f.partition(":")  # file.js or file.js:120-260
        lines = open(os.path.join(ROOT, path)).read().split("\n")
        lo, hi = (int(x) for x in rng.split("-")) if rng else (1, len(lines))
        body = "\n".join(f"{i}\t{l}" for i, l in enumerate(lines[lo - 1:hi], lo))
        ctx.append(f"### {path} (lines {lo}-{hi}, numbered)\n```\n{body}\n```")
    prompt = spec + "\n\n## Relevant code\n" + "\n\n".join(ctx)
    order = ["cline", "copilot", "llama"] if a.worker == "auto" else [a.worker]
    name = os.path.splitext(os.path.basename(a.task))[0]
    for w in order:
        try:
            t0 = time.time(); text, who = WORKERS[w](prompt)
        except Exception as e:
            print(f"{w} failed: {str(e)[:200]}", file=sys.stderr); continue
        out = os.path.join(OUT, f"{name}.{w}.md")
        open(out, "w").write(f"<!-- {who}, {time.time() - t0:.0f}s -->\n{text}\n")
        print(out); return
    sys.exit("no worker produced a draft")


if __name__ == "__main__":
    main()
