// measureCity3d.mjs: what the city costs the page. Load time to a playable world,
// meshes in the scene, JS heap, draw calls and frame rate, standing at the station
// and after jumping the truck across the map.
//
//   PROXIMATE_URL=http://127.0.0.1:5398 node tools/browser/measureCity3d.mjs [--headed] [--distance=600] [--at=x,z] [--shots=dir]
//
// Headless uses SwiftShader, so its fps says little about a real GPU; the mesh,
// heap and draw-call numbers are what to compare before and after a change.
import { chromium } from "playwright";

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, "").split("="); return [k, v ?? true]; }));
const HEADED = args.headed === true;
const BASE = process.env.PROXIMATE_URL ?? "http://127.0.0.1:5398";
const browser = await chromium.launch({ headless: !HEADED, executablePath: process.env.PROXIMATE_CHROMIUM || undefined,
  args: HEADED ? [] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--enable-precise-memory-info"] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const t0 = Date.now();
  await page.goto(`${BASE}/sim3d-pad.html?cars=24&dispatch=999`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__proximate3d?.world, null, { timeout: 300000 });
  const loadMs = Date.now() - t0;
  if (args.distance) await page.evaluate((d) => window.__proximate3d.pause.set?.(Number(d)), args.distance);
  const sample = async (label) => {
    await page.waitForTimeout(2500);
    const r = await page.evaluate(() => new Promise((res) => {
      const s = window.__proximate3d.scene, eng = s.getEngine(), t = [], dc = [];
      const o = s.onAfterRenderObservable.add(() => { t.push(performance.now()); dc.push(eng._drawCalls?.current ?? 0); });
      setTimeout(() => {
        s.onAfterRenderObservable.remove(o);
        const d = dc.slice(1).map((v, i) => (v - dc[i] >= 0 ? v - dc[i] : v));
        res({ fps: +(t.length / 3).toFixed(1), drawCalls: d.length ? Math.round(d.reduce((a, b) => a + b, 0) / d.length) : null,
          meshes: s.meshes.length, active: s.getActiveMeshes().length, materials: s.materials.length,
          heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null,
          chunks: window.__proximate3d.world.chunks?.live ?? null,
          carsNear: (() => { const P = window.__proximate3d, c = P.vehicle && P.scene.getMeshByName("chassis")?.position; const cars = P.traffic?.cars ?? [];
            return c ? `${cars.filter((k) => Math.hypot(k.x - c.x, k.y - c.z) < 500).length}/${cars.length}` : null; })(),
          top: Object.entries(s.meshes.reduce((a, m) => { const k = m.name.split(/[_|]/)[0]; a[k] = (a[k] ?? 0) + 1; return a; }, {}))
            .sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => `${k}:${n}`).join(" ") });
      }, 3000);
    }));
    console.log(label, JSON.stringify(r));
    if (args.shots) await page.screenshot({ path: `${args.shots}/${label.replace(/[^a-z0-9]+/gi, "_")}.png` });
  };
  console.log("load ms", loadMs);
  await sample("station");
  // Step out and walk (teleport) to the far side of the map; let streaming catch up.
  await page.evaluate(() => window.__proximate3d.toggleFoot());
  await page.waitForTimeout(2500);
  const onFoot = await page.evaluate(() => window.__proximate3d.foot.active);
  const where = args.at ? args.at.split(",").map(Number) : [2100, 1650];
  await page.evaluate(([x, z]) => { const f = window.__proximate3d.foot.position; f.x = x; f.z = z; }, where);
  await sample(`on foot (${onFoot}) at ${where}`);
  console.log("errors", errors.length, errors.slice(0, 3).join(" | "));
} finally { await browser.close(); }
