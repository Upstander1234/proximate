// shot3d.mjs: reusable screenshot and backend probe for the 3D pages (roadmap spike S3).
//
//   node tools/browser/shot3d.mjs [--url=/sim3d-pad.html?cars=0] [--out=shot.png] [--headed]
//                                 [--backend=webgl2|webgpu|both]
//
// Takes a screenshot of a 3D page once `window.__proximate3d` exists (the bridge: the page
// answers an evaluate round trip with live scene state), and with --backend it also loads
// src/sim3d/dev/gpuProbe.js to draw the toon material on WebGL2 and/or WebGPU and report
// which backends work in this browser. Needs the dev server (PROXIMATE_URL, default :5391).
import { chromium } from "playwright";

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, "").split("="); return [k, v ?? true]; }));
const BASE = process.env.PROXIMATE_URL ?? "http://127.0.0.1:5391";
const HEADED = args.headed === true || args.headed === "true";
const url = BASE + (args.url ?? "/sim3d-pad.html?cars=0&dispatch=999");
const out = typeof args.out === "string" ? args.out : null;
const backend = args.backend ?? null;

const b = await chromium.launch({
  headless: !HEADED, executablePath: process.env.PROXIMATE_CHROMIUM || undefined,
  args: HEADED ? ["--enable-unsafe-webgpu"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--enable-unsafe-webgpu"],
});
const pg = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
pg.on("pageerror", (e) => errs.push(e.message));
await pg.goto(url, { waitUntil: "load" });
await pg.waitForFunction(() => window.__proximate3d, null, { timeout: 120000 });
await pg.waitForTimeout(1500);
const bridge = await pg.evaluate(() => ({ meshes: window.__proximate3d.scene.meshes.length, engine: window.__proximate3d.scene.getEngine().constructor.name }));
console.log("bridge round trip:", JSON.stringify(bridge));
if (out) { await pg.screenshot({ path: out }); console.log("wrote", out); }
if (backend) {
  for (const be of backend === "both" ? ["webgl2", "webgpu"] : [backend]) {
    const r = await pg.evaluate(async (be) => {
      const c = document.createElement("canvas"); c.width = 320; c.height = 240; document.body.appendChild(c);
      const { probe } = await import("/src/sim3d/dev/gpuProbe.js");
      const res = await probe(c, be);
      c.remove();
      return res;
    }, be);
    console.log(`${be}:`, JSON.stringify(r));
  }
}
console.log("page errors:", errs.length ? errs.join(" | ") : "none");
await b.close();
