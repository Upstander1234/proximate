// frameTime3d.mjs: frame pacing for the 3D page (roadmap spike S7, a cab view with
// a block of street). Holds W for the first half of the window so the measurement
// covers driving, and reports frame intervals, draw calls and active meshes.
//
//   node tools/browser/frameTime3d.mjs [--seconds=10] [--cars=24] [--type=III]
//                                      [--headed] [--out=report.json]
//
// Needs the dev server: PROXIMATE_URL (default http://127.0.0.1:5391).
// Headless uses SwiftShader (software), so its numbers say nothing about a real
// GPU; run it with --headed for a number worth quoting.
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";

const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const [k, v] = a.replace(/^--/, "").split("=");
  return [k, v ?? true];
}));
const SECONDS = Math.max(1, Number(args.seconds ?? 10));
const CARS = Math.max(0, Number(args.cars ?? 24));
const TYPE = ["I", "II", "III"].includes(args.type) ? args.type : "III";
const HEADED = args.headed === true || args.headed === "true";
const OUT = typeof args.out === "string" ? args.out : null;
const BASE = process.env.PROXIMATE_URL ?? "http://127.0.0.1:5391";
const URL = `${BASE}/sim3d-pad.html?cars=${CARS}&dispatch=999&type=${TYPE}`;

const pct = (sorted, p) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.round((p / 100) * (sorted.length - 1)))] : null);
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

const browser = await chromium.launch({
  headless: !HEADED,
  executablePath: process.env.PROXIMATE_CHROMIUM || undefined,
  args: HEADED ? [] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
let code = 1;
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

  await page.goto(URL, { waitUntil: "load" });
  await page.waitForFunction(() => window.__proximate3d, null, { timeout: 120000 });
  await page.waitForTimeout(2000);   // warm up: shaders, first GC, traffic settling

  // Collect in the page across the whole window: one entry per rendered frame.
  // The page runs its own render loop, so the harness only observes; blocking the
  // main thread here would stop the very frames it is trying to count.
  await page.evaluate((seconds) => {
    const scene = window.__proximate3d.scene;
    const t = [], dc = [], am = [];
    const obs = scene.onAfterRenderObservable.add(() => {
      t.push(performance.now());
      const n = scene.getEngine()._drawCalls?.current;
      dc.push(typeof n === "number" ? n : null);
      am.push(scene.getActiveMeshes().length);
    });
    window.__ft = { t, dc, am, stop: () => scene.onAfterRenderObservable.remove(obs) };
    setTimeout(() => window.__ft.stop(), seconds * 1000);
  }, SECONDS);

  await page.keyboard.down("KeyW");
  await page.waitForTimeout(SECONDS * 500);
  await page.keyboard.up("KeyW");
  await page.waitForTimeout(SECONDS * 500 + 200);

  const raw = await page.evaluate(() => ({ t: window.__ft.t, dc: window.__ft.dc, am: window.__ft.am }));
  const gaps = raw.t.slice(1).map((v, i) => v - raw.t[i]).sort((a, b) => a - b);
  // Babylon only resets the draw-call counter per frame when instrumentation is
  // on, so it reads as a running total here: difference consecutive frames, and
  // fall back to the raw value if the counter did reset (a negative difference).
  const dc = raw.dc.slice(1).map((v, i) => (v === null || raw.dc[i] === null ? null : (v - raw.dc[i] >= 0 ? v - raw.dc[i] : v)))
    .filter((v) => v !== null);
  const report = {
    frames: raw.t.length,
    seconds: SECONDS,
    fps: raw.t.length / SECONDS,
    intervalMs: { p50: pct(gaps, 50), p95: pct(gaps, 95), p99: pct(gaps, 99), max: gaps.length ? gaps[gaps.length - 1] : null },
    drawCalls: dc.length ? { mean: mean(dc), max: Math.max(...dc) } : { mean: null, max: null },
    activeMeshes: { mean: mean(raw.am), max: raw.am.length ? Math.max(...raw.am) : null },
    headed: HEADED,
    url: URL,
    browser: browser.version(),
    platform: process.platform,
    errors,
  };
  const text = JSON.stringify(report, null, 2);
  console.log(text);
  if (OUT) writeFileSync(OUT, text);
  code = report.frames > 30 && errors.length === 0 ? 0 : 1;
} finally {
  await browser.close();
}
process.exit(code);
