// verifyPoliceIdle.mjs: an officer who has walked to their place breathes and shifts their weight instead of standing as a
// statue. The real police view and rig on the work lab page (/sim3d-work.html), stepped at a fixed 1/60 s.
//   PROXIMATE_URL=http://localhost:5391 node tools/browser/verifyPoliceIdle.mjs     (PROXIMATE_CHROMIUM for a preinstalled browser)
// The pure rules for the stand are in src/scripts/verifyPeoplePose.mjs; reference: docs/design/animation_reference/stand_idle.md.
import { chromium } from "playwright";

const BASE = process.env.PROXIMATE_URL || "http://localhost:5391";
const browser = await chromium.launch({ headless: !process.env.HEADED, executablePath: process.env.PROXIMATE_CHROMIUM || undefined, args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
let failed = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${name} ${extra}`); if (!ok) failed++; };

const page = await browser.newPage({ viewport: { width: 200, height: 150 } });
const errors = []; page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(`${BASE}/sim3d-work.html?task=idle&view=player`, { waitUntil: "domcontentloaded", timeout: 120000 });
await page.waitForFunction(() => window.__workReady, null, { timeout: 180000 });

const rows = await page.evaluate(async () => {
  const { createPoliceView } = await import("/src/sim3d/people/policeView.js");
  const scene = window.__work.partner.root.getScene();
  let arrived = 0;
  // Two officers a few steps apart, so the check also sees that they do not move together.
  const path = (x) => [{ x, y: 0, z: -9 }, { x, y: 0, z: -6 }];
  const view = await createPoliceView(scene, { spot: { x: 6, z: -14, yaw: 0 }, routes: [path(6), path(7.2)], rng: () => 0.5, arrived: () => { arrived++; } });
  const DT = 1 / 60;
  const find = (n) => scene.getNodeByName(n);
  const officers = ["officer0", "officer1"].map((n) => find(n));
  const grab = (root, name) => root.getDescendants(false).find((d) => d.name === `${root.name}_${name}`);
  const out = { arrived: 0, found: officers.map((o) => !!o), series: [[], []], moved: 0 };
  // Walk until both are in place (the car drives in for 6 s, then a few metres on foot).
  for (let i = 0; i < 40 * 60; i++) { view.update(DT); scene.render(); if (arrived && i > 12 * 60) break; }
  for (let i = 0; i < 6 * 60; i++) { view.update(DT); scene.render(); }   // the last officer finishes, the stride eases out
  out.arrived = arrived;
  const hips = officers.map((o) => grab(o, "Hips")), sh = officers.map((o) => grab(o, "UpperArm_L")), feet = officers.map((o) => grab(o, "Foot_L"));
  out.have = [hips.every(Boolean), sh.every(Boolean), feet.every(Boolean)];
  const start = officers.map((o) => o.position.clone());
  for (let i = 0; i < 30 * 60; i++) {
    view.update(DT); scene.render();
    officers.forEach((o, k) => {
      o.computeWorldMatrix(true);
      for (const n of [hips[k], sh[k], feet[k]]) n.computeWorldMatrix(true);
      const h = hips[k].getAbsolutePosition(), s = sh[k].getAbsolutePosition(), f = feet[k].getAbsolutePosition();
      out.series[k].push({ h: [h.x, h.y, h.z], s: s.y, f: [f.x, f.y, f.z] });
    });
  }
  out.moved = officers.map((o, k) => Math.hypot(o.position.x - start[k].x, o.position.z - start[k].z));
  return out;
});
check("both officers are found in the scene", rows.found.every(Boolean));
check("the first officer reached their place", rows.arrived >= 1, `${rows.arrived}`);
check("the rig joints are found", rows.have.every(Boolean), JSON.stringify(rows.have));
const range = (a) => Math.max(...a) - Math.min(...a);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
rows.series.forEach((s, k) => {
  if (!s.length) return;
  const hx = s.map((r) => r.h[0]), hz = s.map((r) => r.h[2]);
  const travel = Math.hypot(range(hx), range(hz));
  check(`officer ${k}: the hips go over to one foot by 3 to 8 cm in 30 s (measured 5.7)`, travel > 0.03 && travel < 0.08, `${(travel * 100).toFixed(1)} cm`);
  const f0 = s[0].f, drift = Math.max(...s.map((r) => dist(r.f, f0)));
  check(`officer ${k}: the foot stays planted (under 3 cm)`, drift < 0.03, `${(drift * 100).toFixed(1)} cm`);
  const sm = s.map((_, i) => mean(s.slice(Math.max(0, i - 90), i + 91).map((r) => r.s))), br = s.map((r, i) => r.s - sm[i]);
  check(`officer ${k}: the shoulder rises and falls with the breath (1 to 2.5 cm)`, range(br) > 0.008 && range(br) < 0.025, `${(range(br) * 100).toFixed(1)} cm`);
  check(`officer ${k}: stays where they stand`, rows.moved[k] < 0.02, `${(rows.moved[k] * 100).toFixed(1)} cm`);
});
if (rows.series[0].length && rows.series[1].length) {
  const a = rows.series[0].map((r) => r.h[0] + r.h[2]), b = rows.series[1].map((r) => r.h[0] + r.h[2]);
  const ma = mean(a), mb = mean(b);
  let num = 0, da = 0, db = 0; for (let i = 0; i < a.length; i++) { num += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; }
  check("the two officers do not sway together (correlation under 0.9)", Math.abs(num / Math.sqrt(da * db || 1)) < 0.9, (num / Math.sqrt(da * db || 1)).toFixed(2));
}
check("no page errors", errors.length === 0, errors.join(" | ").slice(0, 200));
await browser.close();
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
