// profileCallLoad.mjs: CPU profile of the click on Start (character screen) until the
// 3D call is up, on the production build. Prints the top self-time functions with
// their source file when source maps are beside the built chunks.
//   PROXIMATE_URL=http://127.0.0.1:4173 node tools/browser/profileCallLoad.mjs [--out=file.cpuprofile]
import { chromium } from "playwright";
import { readFileSync, existsSync, writeFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const BASE = process.env.PROXIMATE_URL ?? "http://127.0.0.1:4173";
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, "").split("="); return [k, v ?? true]; }));
const browser = await chromium.launch({
  headless: true, executablePath: process.env.PROXIMATE_CHROMIUM || undefined,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"],
});
const page = await browser.newPage({ viewport: { width: 432, height: 900 } });
await page.goto(BASE + "/", { waitUntil: "load" });
await page.getByRole("button", { name: "I understand, continue" }).click();
await page.getByRole("button", { name: "Medical Education Mode" }).click();
await page.getByRole("button", { name: "Go on shift" }).click();
const startBtn = page.getByRole("button", { name: "Start", exact: true });
await startBtn.waitFor({ state: "visible", timeout: 60000 });
const cdp = await page.context().newCDPSession(page);
await cdp.send("Profiler.enable");
await cdp.send("Profiler.setSamplingInterval", { interval: 500 });
await cdp.send("Profiler.start");
await startBtn.click();
await page.waitForFunction(() => {
  const txt = document.body.innerText ?? "";
  return /3D failed to start/.test(txt) || (!/Building the call/.test(txt) && !!document.querySelector("canvas"));
}, null, { timeout: 240000 });
const { profile } = await cdp.send("Profiler.stop");
await browser.close();
if (typeof args.out === "string") writeFileSync(args.out, JSON.stringify(profile));

const byId = new Map(profile.nodes.map((n) => [n.id, n]));
const self = new Map();
for (let i = 0; i < profile.samples.length; i++) {
  const n = byId.get(profile.samples[i]);
  const dt = profile.timeDeltas[i] ?? 0;
  const cf = n.callFrame;
  const key = `${path.basename(cf.url || "?")}|${cf.functionName || "(anon)"}|${cf.lineNumber + 1}:${cf.columnNumber + 1}`;
  self.set(key, (self.get(key) ?? 0) + dt);
}
const top = [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 45);

// Map script positions to original source when a source map exists beside the chunk.
const maps = new Map();
async function originalFor(url, line, col) {
  const m = /\/assets\/([^/?#]+\.js)(?:$|[?#])/.exec(url || "");
  if (!m) return "";
  if (!maps.has(m[1])) {
    const f = path.join(ROOT, "dist/assets", m[1] + ".map");
    if (!existsSync(f)) { maps.set(m[1], null); return ""; }
    try {
      const { TraceMap, originalPositionFor } = await import("@jridgewell/trace-mapping");
      maps.set(m[1], new TraceMap(JSON.parse(readFileSync(f, "utf8"))));
    } catch { maps.set(m[1], null); return ""; }
  }
  const tm = maps.get(m[1]);
  if (!tm) return "";
  try {
    const { TraceMap, originalPositionFor } = await import("@jridgewell/trace-mapping");
    const pos = originalPositionFor(tm, { line, column: Math.max(0, col - 1) });
    return pos.source ? `${pos.source.replace(/^.*?\/src\//, "src/")}:${pos.line}` : "";
  } catch { return ""; }
}
let total = 0;
for (const v of self.values()) total += v;
console.log(`samples=${profile.samples.length} totalMs=${(total / 1000).toFixed(0)}`);
for (const [k, v] of top) {
  const [file, fn, pos] = k.split("|");
  const [line, col] = pos.split(":").map(Number);
  const url = (profile.nodes.find((n) => n.callFrame.functionName === fn && n.callFrame.lineNumber + 1 === line && path.basename(n.callFrame.url || "?") === file)?.callFrame.url) || "";
  const orig = await originalFor(url, line, col);
  console.log(`${(v / 1000).toFixed(0).padStart(6)} ms  ${file}  ${fn}  ${pos}${orig ? "  <- " + orig : ""}`);
}
