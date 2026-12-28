// verifyFacades.mjs: the building detail of src/sim3d/world/facades.js on the real city map.
// Builds the world in Node (Babylon's NullEngine, no colliders, nothing drawn) and, for every
// building kind on the map (up to SAMPLE buildings each, the call address and every named site
// always), checks that its facade pieces and roof:
//   - come out the same each time (they are seeded from the building's id);
//   - leave every street doorway open: nothing below head height in line with a door gap within
//     1.5 m of the wall, solid pieces included (the way in from the street);
//   - hang nothing off a wall that has a neighbor right against it;
//   - stay round their own building (out to the street at most) and above the ground, with no NaN;
//   - use only surfaces the renderer has a material rule for;
//   - keep within the vertex budget (per building, and on average per kind).
// Pure logic apart from the Babylon math.
//
//   node src/scripts/verifyFacades.mjs [--sample=60]
import { NullEngine, Scene, Logger } from "@babylonjs/core";
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { buildWorld } from "../sim3d/world/buildWorld.js";
import { facade, roofPieces, roofTop, sideOf, SIDES, OUT, styleOf } from "../sim3d/world/facades.js";
import { makeBatch } from "../sim3d/world/detailMesh.js";

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, "").split("="); return [k, v ?? true]; }));
const SAMPLE = Number(args.sample ?? 60);
Logger.LogLevels = Logger.ErrorLogLevel;
// Signs draw on a canvas, which Node lacks; none is drawn here.
globalThis.OffscreenCanvas ??= class { getContext() { return new Proxy({ measureText: () => ({ width: 0 }) }, { get: (t, k) => (k in t ? t[k] : () => {}), set: () => true }); } };

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const map = gameMap("city");
const world = buildWorld(new Scene(new NullEngine()), map, { colliders: false, preload: 0 });

// Local axis-aligned bounds of a piece, turned pieces included.
function bounds(p) {
  if (p.b) {
    const [x0, x1, y0, y1, z0, z1] = p.b;
    if (!p.r) return [x0, x1, y0, y1, z0, z1];
    const { axis, a, o } = p.r, c = Math.cos(a), s = Math.sin(a), out = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
    for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) {
      let X = x, Y = y, Z = z;
      if (axis === "z") { const u = x - o[0], v = y - o[1]; X = o[0] + u * c - v * s; Y = o[1] + u * s + v * c; }
      else { const u = z - o[2], v = y - o[1]; Z = o[2] + u * c - v * s; Y = o[1] + u * s + v * c; }
      out[0] = Math.min(out[0], X); out[1] = Math.max(out[1], X); out[2] = Math.min(out[2], Y); out[3] = Math.max(out[3], Y); out[4] = Math.min(out[4], Z); out[5] = Math.max(out[5], Z);
    }
    return out;
  }
  if (p.cyl || p.cone) { const [cx, cz, r, y0, y1] = p.cyl ?? p.cone; return [cx - r, cx + r, y0, y1, cz - r, cz + r]; }
  const xs = p.tris.map((q) => q[0]), ys = p.tris.map((q) => q[1]), zs = p.tris.map((q) => q[2]);
  return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys), Math.min(...zs), Math.max(...zs)];
}
const solidBounds = ([cx, cy, cz, w, h, d]) => [cx - w / 2, cx + w / 2, cy - h / 2, cy + h / 2, cz - d / 2, cz + d / 2];
const overlap = (a, b) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3] && a[4] < b[5] && b[4] < a[5];
/** The space in front of a door: the gap's width, 0.06-2.0 m up, out to 1.5 m from the wall face. */
function doorway(F, [g0, g1]) {
  const n0 = F.fixed + F.sign * (OUT + 0.005), n1 = F.fixed + F.sign * (OUT + 1.5), lo = Math.min(n0, n1), hi = Math.max(n0, n1);
  return F.axis === "z" ? [lo, hi, 0.06, 2.0, g0 + 0.03, g1 - 0.03] : [g0 + 0.03, g1 - 0.03, 0.06, 2.0, lo, hi];
}
/** How far a piece stands out past a side's wall face. */
const beyond = (F, b) => (F.axis === "z" ? (F.sign > 0 ? b[1] - F.fixed : F.fixed - b[0]) : (F.sign > 0 ? b[5] - F.fixed : F.fixed - b[4])) - OUT;

const KNOWN_KEYS = /^(bld_(brick|stone|siding|metal|tile|stucco|concrete|curtain)|roof_(shingle|clay|metal|flat)|fx_(trim|stone|metal|glass)|glass|pane|sidewalk)$/;
const BUDGET_ONE = 70000, BUDGET_KIND = 25000; // vertices: [G] one building; the mean of a kind

const byKind = new Map();
for (const b of map.buildings) {
  if (b.type === "park") continue;
  const k = b.kind ?? b.type;
  (byKind.get(k) ?? byKind.set(k, []).get(k)).push(b);
}
const failures = { determinism: [], door: [], solidDoor: [], hidden: [], reach: [], nan: [], keys: [], budget: [], roof: [] };
const kindVerts = [];
let checked = 0;
for (const [kind, list] of byKind) {
  // An even spread across the map, plus every one if the kind is rare.
  const pickN = Math.min(SAMPLE, list.length), sample = [];
  for (let i = 0; i < pickN; i++) sample.push(list[Math.floor((i * list.length) / pickN)]);
  if (list.some((b) => b.id === map.callAddress)) sample.push(list.find((b) => b.id === map.callAddress));
  let verts = 0;
  for (const b of sample) {
    const rec = world.detail.record(b.id);
    if (!rec) continue;
    checked++;
    const st = world.detail.styleOf(b.id), site = world.detail.siteOf(b.id), { X, Z, shellDoors } = rec.layout;
    const f1 = facade(rec, st, site), f2 = facade(rec, styleOf(b), site);
    if (JSON.stringify(f1) !== JSON.stringify(f2)) failures.determinism.push(b.id);
    const roof = roofPieces(st, X, Z, rec.h), all = [...f1.pieces, ...roof];
    const batch = makeBatch();
    batch.add(all, rec.pos, rec.rotY);
    verts += batch.vertices;
    if (batch.vertices > BUDGET_ONE) failures.budget.push(`${b.id} ${kind} ${batch.vertices}`);
    for (const l of batch.lists.values()) if (l.positions.some((v) => !Number.isFinite(v)) || l.uvs.some((v) => !Number.isFinite(v))) failures.nan.push(b.id);
    for (const p of all) if (!KNOWN_KEYS.test(p.k)) failures.keys.push(`${b.id}:${p.k}`);
    const reach = Math.max(X, Z) + Math.max(4, ...Object.values(site.gap ?? {}).filter(Number.isFinite)) + 4;
    const top = roofTop(st, X, Z, rec.h) + 32;
    for (const p of all) {
      const bb = bounds(p);
      if (bb[2] < -0.01 || bb[3] > top || Math.max(Math.abs(bb[0]), Math.abs(bb[1]), Math.abs(bb[4]), Math.abs(bb[5])) > reach) { failures.reach.push(`${b.id} ${kind} ${p.k}`); break; }
    }
    for (const s of SIDES) {
      const F = sideOf(s, X, Z);
      if (!site.hidden.has(s)) for (const g of shellDoors[s] ?? []) {
        const room = doorway(F, g);
        const hit = f1.pieces.find((p) => overlap(bounds(p), room));
        if (hit) failures.door.push(`${b.id} ${kind} ${s} ${hit.k} ${JSON.stringify(hit.b ?? hit.cyl ?? "")}`);
        if (f1.solids.some((q) => overlap(solidBounds(q), room))) failures.solidDoor.push(`${b.id} ${kind} ${s}`);
      }
      if (site.hidden.has(s)) {
        // Below the eaves, nothing may stand out past a wall that touches a neighbor.
        const hit = f1.pieces.find((p) => { const bb = bounds(p); return bb[2] < rec.h - 1.2 && beyond(F, bb) > 0.08 && Math.min(Math.abs(bb[F.axis === "z" ? 4 : 0]), Math.abs(bb[F.axis === "z" ? 5 : 1])) < F.half; });
        if (hit) failures.hidden.push(`${b.id} ${kind} ${s} ${hit.k}`);
      }
    }
    if (st.roof) {
      const ys = roof.flatMap((p) => { const bb = bounds(p); return [bb[2], bb[3]]; });
      if (Math.max(...ys) > roofTop(st, X, Z, rec.h) + 0.01 || Math.min(...ys) < rec.h - st.roof.eave * Math.tan(st.roof.pitch) - 0.25) failures.roof.push(b.id);
    }
  }
  kindVerts.push([kind, Math.round(verts / sample.length), list.length]);
}
console.log(`checked ${checked} buildings of ${byKind.size} kinds`);
const show = (l) => `${l.length}${l.length ? ": " + l.slice(0, 4).join(" | ") : ""}`;
check("facades are the same every time they are made", !failures.determinism.length, show(failures.determinism));
check("no piece stands in front of a street door", !failures.door.length, show(failures.door));
check("no solid piece stands in front of a street door", !failures.solidDoor.length, show(failures.solidDoor));
check("nothing hangs off a wall that touches a neighbor", !failures.hidden.length, show(failures.hidden));
check("pieces stay round their own building and above the ground", !failures.reach.length, show(failures.reach));
check("no NaN in positions or UVs", !failures.nan.length, show(failures.nan));
check("every surface has a material rule", !failures.keys.length, show(failures.keys));
check(`no building over ${BUDGET_ONE} vertices`, !failures.budget.length, show(failures.budget));
const heavy = kindVerts.filter(([, v]) => v > BUDGET_KIND);
check(`every kind averages under ${BUDGET_KIND} vertices`, !heavy.length, heavy.map(([k, v]) => `${k} ${v}`).join(", "));
check("pitched roofs sit on their walls, ridge where it should be", !failures.roof.length, show(failures.roof));

// The first call's house keeps its door and its walk from the street.
const callSite = world.detail.siteOf(map.callAddress);
check("the call address faces a street", !!callSite.front, `${callSite.front}`);
const callDoor = world.detail.record(map.callAddress).layout.streetDoor.side;
check("the call address's street door is on an open wall", !callSite.hidden.has(callDoor), callDoor);

const total = kindVerts.reduce((a, [, v, n]) => a + v * n, 0);
console.log(`\nvertices per building, by kind (mean of the sample): ${kindVerts.sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(", ")}`);
console.log(`whole city if every facade were built at once: ${(total / 1e6).toFixed(1)} M vertices (only the cells near the player are)`);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
