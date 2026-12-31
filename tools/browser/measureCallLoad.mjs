// measureCallLoad.mjs: main-thread blocking from the click on Go on shift until the
// 3D call is up, measured with PerformanceObserver longtask on the production build.
//
//   PROXIMATE_URL=http://127.0.0.1:4173 node tools/browser/measureCallLoad.mjs [--runs=1] [--out=file.json]
//   [--case=<scenario key>] [--headed]
//
// Starts in a fresh browser profile (no saved character), accepts the disclaimer,
// opens Medical Education Mode, clicks Go on shift, clicks Start on the character
// screen, and waits until the loading label is gone and the canvas is up.
// Prints the long task count, total blocked time, longest task, and every task
// over 50 ms. Headless uses SwiftShader (software graphics), so compare runs on
// the same setup, not against a real GPU.
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";

const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const [k, v] = a.replace(/^--/, "").split("=");
  return [k, v ?? true];
}));
const RUNS = Math.max(1, Number(args.runs ?? 1));
const BASE = process.env.PROXIMATE_URL ?? "http://127.0.0.1:4173";
const HEADED = args.headed === true || args.headed === "true";
const OUT = typeof args.out === "string" ? args.out : null;

const browser = await chromium.launch({
  headless: !HEADED,
  executablePath: process.env.PROXIMATE_CHROMIUM || undefined,
  args: HEADED ? [] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"],
});

const init = () => {
  window.__lt = [];
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) window.__lt.push({ start: e.startTime, dur: e.duration });
    }).observe({ entryTypes: ["longtask"] });
  } catch { /* no longtask support */ }
};

const runs = [];
for (let i = 0; i < RUNS; i++) {
  const context = await browser.newContext({ viewport: { width: 432, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(init);
  const t0 = Date.now();
  await page.goto(BASE + "/", { waitUntil: "load" });
  await page.getByRole("button", { name: "I understand, continue" }).click();
  await page.getByRole("button", { name: "Medical Education Mode" }).click();
  if (args.case) {
    await page.getByPlaceholder("Search cases").fill(args.case);
    await page.getByRole("button", { name: args.case, exact: true }).first().click();
  } else {
    await page.getByRole("button", { name: "Go on shift" }).click();
  }
  const start = await page.evaluate(() => {
    window.__lt.length = 0;
    window.__clickAt = performance.now();
    return window.__clickAt;
  });
  // First play opens the character screen; click Start there.
  const startBtn = page.getByRole("button", { name: "Start", exact: true });
  await startBtn.waitFor({ state: "visible", timeout: 60000 });
  await startBtn.click();
  const sawLoading = page.waitForFunction(() => /Building the call/.test(document.body.innerText ?? ""), null, { timeout: 30000 }).then(() => true).catch(() => false);
  await page.waitForFunction(() => {
    const txt = document.body.innerText ?? "";
    return /3D failed to start/.test(txt) || (!/Building the call/.test(txt) && !!document.querySelector("canvas"));
  }, null, { timeout: 240000 });
  const readyAt = await page.evaluate(() => performance.now());
  await page.waitForTimeout(600); // let the observer deliver the last entries
  const data = await page.evaluate((t0) => ({
    tasks: window.__lt.filter((e) => e.start >= t0).map((e) => ({ start: Math.round(e.start - t0), dur: Math.round(e.dur) })),
    body: (document.body.innerText ?? "").match(/3D failed to start[^\n]*/)?.[0] ?? "",
  }), start);
  const totalMs = Math.round(readyAt - start);
  const durs = data.tasks.map((t) => t.dur).sort((a, b) => b - a);
  const blocked = durs.reduce((a, b) => a + b, 0);
  const summary = {
    run: i + 1,
    secondsFromLoad: ((Date.now() - t0) / 1000).toFixed(1),
    startToReadyS: (totalMs / 1000).toFixed(2),
    failed: data.body || errors.slice(0, 1).join(" ") || "",
    longTasks: durs.length,
    blockedS: (blocked / 1000).toFixed(2),
    maxTaskMs: durs[0] ?? 0,
    over200Ms: durs.filter((d) => d > 200).length,
    sortedMs: durs,
  };
  runs.push(summary);
  console.log(JSON.stringify(summary));
  await context.close();
}
await browser.close();
if (OUT) writeFileSync(OUT, JSON.stringify(runs, null, 2));
process.exit(runs.some((r) => r.failed) ? 1 : 0);
