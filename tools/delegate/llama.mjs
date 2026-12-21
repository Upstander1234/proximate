// Llama worker for delegate.sh: one file per task. The brief names "Output: <path>" and optionally
// "Context: <path>, <path>" (paths relative to the repo). Sends brief + context to llama-server, writes the fenced
// code block to Output inside the worktree, and syntax-checks .js/.jsx/.mjs with acorn (one retry with the error).
// Usage: node llama.mjs <worktree> <brief.md> <prompt>     (LLAMA_PORT, default 8082)
import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module";
const [wt, briefFile, prompt] = process.argv.slice(2), PORT = process.env.LLAMA_PORT || 8082;
const brief = fs.readFileSync(briefFile, "utf8");
const out = brief.match(/^Output:\s*(\S+)/m)?.[1]; if (!out) { console.error("brief has no 'Output: <path>' line"); process.exit(2); }
const ctx = (brief.match(/^Context:\s*(.+)$/m)?.[1] || "").split(",").map((s) => s.trim()).filter(Boolean);
let user = prompt + `\n\nWrite the complete contents of ${out}. Reply with ONLY one fenced code block.`;
if (fs.existsSync(path.join(wt, out))) user += `\n\n=== CURRENT ${out} ===\n` + fs.readFileSync(path.join(wt, out), "utf8");
for (const f of ctx) user += `\n\n=== CONTEXT FILE: ${f} ===\n` + fs.readFileSync(path.join(wt, f), "utf8");
async function ask(msgs) {
  const r = await fetch(`http://localhost:${PORT}/v1/chat/completions`, { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: msgs, temperature: 0.3, max_tokens: 16000, chat_template_kwargs: { enable_thinking: false } }) });
  return (await r.json()).choices[0].message.content;
}
const strip = (s) => ((s.match(/```[a-zA-Z]*\n([\s\S]*?)```/) || [, s])[1]).trim() + "\n";
const Parser = (() => { try { const req = createRequire(path.join(wt, "package.json")); return req("acorn").Parser.extend(req("acorn-jsx")()); } catch { return null; } })();
const check = (code) => { if (!Parser || !/\.(m?js|jsx)$/.test(out)) return null;
  try { Parser.parse(code, { ecmaVersion: "latest", sourceType: "module" }); return null; } catch (e) { return `line ${e.loc?.line}: ${e.message}`; } };
const msgs = [{ role: "system", content: "Reply with only the complete file in one fenced code block." }, { role: "user", content: user }];
let text = await ask(msgs), code = strip(text), err = check(code);
if (err) { msgs.push({ role: "assistant", content: text }, { role: "user", content: `That fails to parse: ${err}. Return the corrected complete file.` });
  code = strip(await ask(msgs)); err = check(code); }
fs.mkdirSync(path.dirname(path.join(wt, out)), { recursive: true }); fs.writeFileSync(path.join(wt, out), code);
console.log(`wrote ${out} (${code.split("\n").length} lines)${err ? " PARSE FAIL " + err : ""}`);
