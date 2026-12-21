// verifyCityStreaming.mjs: the city loads in pieces round the player (buildWorld chunks).
// Two-sided: the chunk under the player is loaded and one across the map is not; after
// walking there the far chunk is loaded, the start one is dropped, the scene's mesh count
// stays bounded, and the walls round the player have colliders again.
//
//   PROXIMATE_URL=http://127.0.0.1:5398 node tools/browser/verifyCityStreaming.mjs
import { chromium } from "playwright";

const BASE = process.env.PROXIMATE_URL ?? "http://127.0.0.1:5391";
let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const browser = await chromium.launch({ executablePath: process.env.PROXIMATE_CHROMIUM || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
try {
  const pg = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const errors = [];
  pg.on("pageerror", (e) => errors.push(e.message));
  await pg.goto(`${BASE}/sim3d-pad.html?cars=4&dispatch=999`, { waitUntil: "load" });
  await pg.waitForFunction(() => window.__proximate3d?.world, null, { timeout: 300000 });
  await pg.waitForTimeout(1500);
  const state = () => pg.evaluate(() => {
    const P = window.__proximate3d, w = P.world, s = P.scene, st = w.station;
    return { live: w.chunks.live, total: w.chunks.total, meshes: s.meshes.length, atStation: w.chunks.isLoaded(st.x, st.y),
      far: w.chunks.isLoaded(8500, 4650), cols: s.meshes.filter((m) => /^(wcol|scol|sw_col)/.test(m.name)).length };
  });
  const a = await state();
  check("the city is in many chunks", a.total > 300, `${a.total}`);
  check("the chunk under the station is loaded", a.atStation);
  check("a chunk across the map is not", !a.far);
  check("only a small share is loaded", a.live < a.total / 5, `${a.live} of ${a.total}`);
  await pg.evaluate(() => window.__proximate3d.toggleFoot());
  await pg.waitForFunction(() => window.__proximate3d.foot.active, null, { timeout: 60000 });
  await pg.waitForTimeout(1500);
  await pg.evaluate(() => { const f = window.__proximate3d.foot.position; f.x = 8500; f.z = 4650; });
  // The page streams twice a second of game time, which in a software renderer can be several seconds.
  await pg.waitForFunction(() => window.__proximate3d.world.chunks.isLoaded(8500, 4650), null, { timeout: 90000 }).catch(() => {});
  await pg.waitForTimeout(3000);
  const b = await state();
  check("walking there loads the far chunk", b.far);
  check("and drops the one at the station", !b.atStation);
  check("the mesh count stays bounded", b.meshes < a.meshes * 2, `${a.meshes} -> ${b.meshes}`);
  check("the walls round the player have colliders", b.cols > 0, `${b.cols}`);
  check("no page errors", errors.length === 0, errors.slice(0, 2).join(" | "));
} finally { await browser.close(); }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
