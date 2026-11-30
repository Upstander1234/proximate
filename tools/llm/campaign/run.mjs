// Unattended local-model run: works through tasks.json, writes each result to out/, syntax-checks it,
// retries once with the error if the check fails, and logs token usage. Never writes outside out/.
// Usage (from repo root): node tools/llm/campaign/run.mjs [startIndex]
import fs from "node:fs"; import path from "node:path"; 
const HERE = path.dirname(new URL(import.meta.url).pathname), ROOT = path.resolve(HERE, "../../.."), OUT = path.join(HERE, "out");
const PORT = process.env.LLAMA_PORT || 8081;
const tasks = JSON.parse(fs.readFileSync(path.join(HERE, "tasks.json"), "utf8"));
const log = (s) => { fs.appendFileSync(path.join(HERE, "run.log"), s + "\n"); console.log(s); };
const SYS = "You are a careful senior engineer writing code for a React + Vite browser game. Reply with ONLY the complete file contents in one fenced code block, no commentary. American English. No em dashes in any player-facing string. No new npm dependencies. Do not copy names, text or plot from any existing game.";
const read = (f) => f.startsWith("out:") ? fs.readFileSync(path.join(OUT, f.slice(4)), "utf8") : fs.readFileSync(path.join(ROOT, f), "utf8");
function strip(s) { const m = s.match(/```[a-zA-Z]*\n([\s\S]*?)```/); return (m ? m[1] : s).trim() + "\n"; }
async function ask(msgs) {
  const r = await fetch(`http://localhost:${PORT}/v1/chat/completions`, { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: msgs, temperature: 0.3, max_tokens: 16000, chat_template_kwargs: { enable_thinking: false } }) });
  const j = await r.json(); return { text: j.choices[0].message.content, usage: j.usage };
}
import { createRequire } from "node:module";
const req = createRequire(path.join(ROOT, "package.json"));
const acorn = req("acorn"), jsx = req("acorn-jsx"), Parser = acorn.Parser.extend(jsx());
function check(file) {
  try { Parser.parse(fs.readFileSync(file, "utf8"), { ecmaVersion: "latest", sourceType: "module" }); return null; }
  catch (e) { return `line ${e.loc?.line}: ${e.message}`; }
}
let total = { prompt: 0, completion: 0 };
for (let i = Number(process.argv[2] || 0); i < tasks.length; i++) {
  const t = tasks[i], dest = path.join(OUT, t.out);
  if (fs.existsSync(dest)) { log(`[${i}] skip ${t.out} (exists)`); continue; }
  let user = "TASK (" + t.out + "):\n" + t.prompt;
  for (const f of t.ctx) user += `\n\n=== CONTEXT FILE: ${f} ===\n` + read(f);
  const msgs = [{ role: "system", content: SYS }, { role: "user", content: user }];
  const t0 = Date.now(); let res = await ask(msgs), code = strip(res.text);
  fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.writeFileSync(dest, code);
  let err = check(dest), tries = 1;
  if (err) { msgs.push({ role: "assistant", content: res.text }, { role: "user", content: "That file fails to parse:\n" + err + "\nReturn the corrected complete file." });
    const r2 = await ask(msgs); tries++; total.prompt += res.usage.prompt_tokens; total.completion += res.usage.completion_tokens; res = r2;
    code = strip(res.text); fs.writeFileSync(dest, code); err = check(dest); }
  total.prompt += res.usage.prompt_tokens; total.completion += res.usage.completion_tokens;
  log(`[${i}] ${t.out}: ${err ? "PARSE FAIL" : "ok"} tries=${tries} ${Math.round((Date.now() - t0) / 1000)}s lines=${code.split("\n").length} tokens in/out so far ${total.prompt}/${total.completion}`);
}
log("RUN-DONE total tokens in/out " + JSON.stringify(total));
