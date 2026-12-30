// verifyCrowdGather.mjs: passers-by gather at a scene (sim3d/people/reactions.js with crowd.js).
// A watcher or filmer who is close enough to see an emergency (SEE_M) but not close enough to
// watch from where they are (STOP_M) walks along their own sidewalk toward it (stance stays
// "walk" with gather: true, so the walk animation and crowd movement are unchanged), then stops
// and watches or films from there. Minders carry on, the wary walk off, and nobody stops inside
// KEEP_M. Run: node src/scripts/verifyCrowdGather.mjs
import { reactTo, TEMPERS, SEE_M, STOP_M, KEEP_M } from "../sim3d/people/reactions.js";
import { createCrowd } from "../sim3d/people/crowd.js";
import { mulberry32 } from "../mapGraph.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const idx = (t) => TEMPERS.indexOf(t);
const react = (w, i, what, dt = 0.1) => reactTo(w, i, { truck: null, emergency: null, ...what }, dt);

// One straight sidewalk along z at x = 0 (road runs north-south), scene on the east sidewalk at z = 0.
const ROAD = { a: { x: 0, y: -200 }, b: { x: 0, y: 200 }, width: 7, e: { type: "local" } };

// A walker on that sidewalk, `dist` metres north of the scene (scene is 3 m west of the sidewalk).
function walkerAt(dist, extra = {}) {
  return { x: -4.75, z: dist, road: ROAD, ux: 0, uz: 1, L: 400, margin: 12, s: 200, lane: 1.75, in: 1.75, dir: 1, v: 1.2, phase: 0, ...extra };
}
const SCENE = { x: -1.6, z: 0 };

// ---- Rules, one tick at a time. ----
{
  const far = react(walkerAt(20), idx("watcher"), { emergency: SCENE });
  check("a watcher 20 m off sees the scene and heads for it", far.stance === "walk" && far.gather === true && far.face === SCENE, JSON.stringify(far));
  const film = react(walkerAt(20), idx("filmer"), { emergency: SCENE });
  check("a filmer gathers too", film.stance === "walk" && film.gather === true && film.face === SCENE);
  const near = react(walkerAt(10), idx("watcher"), { emergency: SCENE });
  check("already within STOP_M, a watcher just stops and watches", near.stance === "watch" && near.gather === false && near.face === SCENE);
  const close = react(walkerAt(3), idx("watcher"), { emergency: SCENE });
  check("inside KEEP_M nobody stops or gathers", close.stance === "walk" && close.gather === false);
  const gone = react(walkerAt(SEE_M + 5), idx("watcher"), { emergency: SCENE });
  check("beyond SEE_M nothing is noticed", gone.stance === "walk" && gone.gather === false);
  check("minders never gather", (() => { const r = react(walkerAt(20), idx("minder"), { emergency: SCENE }); return r.stance === "walk" && r.gather === false; })());
  const wary = react(walkerAt(20), idx("wary"), { emergency: SCENE });
  check("the wary walk away instead", wary.stance === "walk" && wary.from === SCENE && wary.gather === false);
  check("a town that distrusts the crew does not gather", react(walkerAt(20), idx("filmer"), { emergency: SCENE, wary: true }).from === SCENE);
  const noStreet = react({ x: 0, z: 20 }, idx("watcher"), { emergency: SCENE });
  check("no street to walk along: a distant watcher keeps walking without gathering", noStreet.stance === "walk" && noStreet.gather === false);
  const other = react(walkerAt(20), idx("watcher"), { emergency: { x: 30, z: 40 } });
  check("a scene beyond SEE_M is not gathered to (two-sided)", other.stance === "walk" && other.gather === false, JSON.stringify(other));
  const noScene = react(walkerAt(20), idx("watcher"), {});
  check("with the scene gone they go back to walking", noScene.stance === "walk" && noScene.gather === false);
  // Already at the point on the street nearest the scene, with the scene off to the side past STOP_M:
  // there is nowhere closer along this sidewalk, so they watch from here and do not pace.
  const beside = react(walkerAt(0), idx("watcher"), { emergency: { x: 18, z: 0 } });
  check("at the nearest point they stop and watch where they are", beside.stance === "watch" && beside.gather === false);
  // Two-sided on where they are: the same scene with the walker at the other end of the street turns them.
  const south = react(walkerAt(-20), idx("watcher"), { emergency: SCENE });
  check("a watcher south of the scene gathers the other way (same rule)", south.stance === "walk" && south.gather === true && south.face === SCENE);
}

// ---- The crowd walks them there and stops them at the scene, then resumes when it clears. ----
{
  const rng = mulberry32(17);
  const crowd = createCrowd({ roads: [ROAD], rng, count: 6, focus: { x: -4.75, z: 0 } });
  const focus = { x: -4.75, z: 0 };
  // Put every walker north of the scene on the west sidewalk, 18-24 m away; walker k takes temper k % 3.
  const kinds = ["watcher", "filmer", "minder"];
  crowd.walkers.forEach((w, k) => {
    if (!w.road) return;
    w.side = -1; w.dir = -1; w.s = 200 + 18 + k; w.margin = 12;
    const off = (w.road.width / 2 + w.in) * w.side;
    w.x = w.road.a.x + w.ux * w.s + w.uz * off; w.z = w.road.a.y + w.uz * w.s - w.ux * off;
    w.yaw = Math.atan2(w.ux * w.dir, w.uz * w.dir);
  });
  const W = crowd.walkers;
  const indexOf = new Map(W.map((w, k) => [w, idx(kinds[k % 3])]));
  const scene = { x: 0, z: 0 }; // on the road centerline, 3.5 m from the sidewalk
  const startDist = W.map((w) => Math.hypot(w.x - scene.x, w.z - scene.z));
  let gathered = 0, minDist = Infinity;
  const seen = new Set();
  for (let i = 0; i < 60 * 30; i++) {
    crowd.step(1 / 60, focus, null, (w) => {
      const r = reactTo(w, indexOf.get(w), { truck: null, emergency: scene, wary: false }, 1 / 60);
      const k = W.indexOf(w);
      if (r.gather) { gathered++; seen.add(`${kinds[k % 3]}:gather`); }
      seen.add(`${kinds[k % 3]}:${r.stance}`);
      return r;
    });
    for (const w of W) minDist = Math.min(minDist, Math.hypot(w.x - scene.x, w.z - scene.z));
  }
  const watcher = W[0], filmer = W[1], minder = W[2];
  const dW = Math.hypot(watcher.x - scene.x, watcher.z - scene.z), dF = Math.hypot(filmer.x - scene.x, filmer.z - scene.z);
  const dM = Math.hypot(minder.x - scene.x, minder.z - scene.z);
  check("watchers walked in from 18-24 m and stopped to watch", dW < startDist[0] - 3 && watcher.stance === "watch", `${startDist[0].toFixed(1)} -> ${dW.toFixed(1)} m, ${watcher.stance}`);
  check("filmers walked in too and stopped within STOP_M, filming", dF < startDist[1] - 3 && dF <= STOP_M + 0.5 && filmer.stance === "film", `${dF.toFixed(1)} m, ${filmer.stance}`);
  check("they never came inside KEEP_M of the scene", minDist >= KEEP_M - 0.01, `${minDist.toFixed(2)} m`);
  check("a minder kept walking past", dM > startDist[2] + 2 || minder.stance === "walk", `${startDist[2].toFixed(1)} -> ${dM.toFixed(1)} m`);
  check("gather was active while they walked and the walk stance was kept", gathered > 30 && seen.has("watcher:gather") && seen.has("filmer:gather") && seen.has("watcher:walk") && seen.has("filmer:walk"));
  // The scene clears: gathered watchers walk on again from where they stand.
  const before = { x: watcher.x, z: watcher.z };
  for (let i = 0; i < 60 * 5; i++) crowd.step(1 / 60, focus, null, (w) => reactTo(w, indexOf.get(w), { truck: null, emergency: null, wary: false }, 1 / 60));
  check("once the scene is over they walk on", Math.hypot(watcher.x - before.x, watcher.z - before.z) > 1 && watcher.stance === "walk",
    `${Math.hypot(watcher.x - before.x, watcher.z - before.z).toFixed(2)} m`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
