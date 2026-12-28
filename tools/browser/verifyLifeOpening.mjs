// Plays the life-sim opening in a real browser (arrival, diner collapse with Dana). Needs a dev server on 5210.
// Run: node tools/browser/verifyLifeOpening.mjs <screenshot dir>
import { chromium } from "playwright";
const S = process.argv[2];
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1400, height: 860 } });
const errs = []; p.on("pageerror", (e) => errs.push(String(e))); p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
await p.goto("http://localhost:5210/?2d"); await p.getByRole("button", { name: "Run a call" }).click(); await p.waitForFunction(() => typeof window.__proximateTestSetState === "function", null, { timeout: 60000 });
await p.evaluate(async () => {
  const L = await import("/src/campaign/life.js");
  window.__proximateTestSetState((s) => ({ ...s, learningMode: "zth", phase: "life", level: "layperson", money: 500, knowledge: 10, fitness: 10, confidence: 10, fatigue: 0, playerFirst: "Alex", life: L.newLife("workforce") }));
});
await p.waitForTimeout(1500); await p.screenshot({ path: S + "/life1.png" });
const click = async (t) => { await p.getByRole("button", { name: t }).first().click(); await p.waitForTimeout(400); };
await click("Next ▸"); await click("Next ▸"); await click("Leave the boxes and go see the town"); await click("Continue ▸");
for (let i = 0; i < 10; i++) { const n = await p.getByRole("button", { name: "Next ▸" }).count(); if (n) break; await click("Wait 1 h"); }
await p.screenshot({ path: S + "/life2.png" });
for (let i = 0; i < 4; i++) await click("Next ▸");
await click("Make the call and count with her"); await click("Next ▸"); await p.screenshot({ path: S + "/life3.png" }); await click("Continue ▸");
await p.screenshot({ path: S + "/life4.png" });
console.log("errors", errs.length, errs.slice(0, 4)); await b.close();
