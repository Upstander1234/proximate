// verifyWalkUpProps.mjs: the walk-up's furniture models, measured against the walk-up's own plan.
//
// src/sim3d/world/walkUpProps.js stretches a Kenney model to fill each piece's box, because the box
// is the collider and the player walks into it. That only works while the model's own proportions
// are close enough to the box's: stretch a chair to fill a sofa and you get a chair with a two
// metre seat. This reads the real .glb files on disk, computes the stretch each mapping asks for,
// and holds it to walkUpProps.js's own stated limit.
//
// No Babylon here: the .glb is parsed straight out of its JSON chunk, so this runs under plain node.
import { readFileSync, existsSync } from "node:fs";
import { walkUpPlan } from "../sim3d/world/walkUpPlan.js";
import { MODELS, BOXES, MAX_DISTORTION, CLUE_PROPS } from "../sim3d/world/walkUpPropModels.js";
import { CLUES } from "../sim3d/life/apartmentSearch.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const DIR = new URL("../../public/models/", import.meta.url);
const file = (f) => new URL(`${f}.glb`, DIR);

// ---- reading a .glb's own bounding box --------------------------------------------------------
// Only the JSON chunk is needed: every POSITION accessor carries its own min and max, and the node
// hierarchy carries the transforms above it. The eight corners of each accessor's box are pushed
// through the node's world matrix, so a node that is rotated is measured where it actually sits.
function glbJson(url) {
  const buf = readFileSync(url);
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error("not a glb");
  let off = 12, json = null;
  while (off < buf.length) {
    const len = buf.readUInt32LE(off), type = buf.readUInt32LE(off + 4);
    if (type === 0x4e4f534a) json = JSON.parse(buf.slice(off + 8, off + 8 + len).toString("utf8"));
    off += 8 + len + ((4 - (len % 4)) % 4);
  }
  if (!json) throw new Error("no json chunk");
  return json;
}
const mul = (a, b) => {   // column-major 4x4, as glTF stores them
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
    o[c * 4 + r] = s;
  }
  return o;
};
function trs(n) {
  if (n.matrix) return n.matrix.slice();
  const [tx, ty, tz] = n.translation ?? [0, 0, 0];
  const [qx, qy, qz, qw] = n.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = n.scale ?? [1, 1, 1];
  const x2 = qx + qx, y2 = qy + qy, z2 = qz + qz;
  const xx = qx * x2, xy = qx * y2, xz = qx * z2, yy = qy * y2, yz = qy * z2, zz = qz * z2;
  const wx = qw * x2, wy = qw * y2, wz = qw * z2;
  return [
    (1 - (yy + zz)) * sx, (xy + wz) * sx, (xz - wy) * sx, 0,
    (xy - wz) * sy, (1 - (xx + zz)) * sy, (yz + wx) * sy, 0,
    (xz + wy) * sz, (yz - wx) * sz, (1 - (xx + yy)) * sz, 0,
    tx, ty, tz, 1,
  ];
}
const at = (m, p) => [
  m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
  m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
  m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
];
function boundsOf(f) {
  const g = glbJson(file(f));
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  const walk = (i, parent) => {
    const n = g.nodes[i], m = mul(parent, trs(n));
    if (n.mesh != null) for (const prim of g.meshes[n.mesh].primitives) {
      const a = g.accessors[prim.attributes.POSITION];
      if (!a?.min) continue;
      for (let k = 0; k < 8; k++) {
        const w = at(m, [k & 1 ? a.max[0] : a.min[0], k & 2 ? a.max[1] : a.min[1], k & 4 ? a.max[2] : a.min[2]]);
        for (let d = 0; d < 3; d++) { if (w[d] < lo[d]) lo[d] = w[d]; if (w[d] > hi[d]) hi[d] = w[d]; }
      }
    }
    for (const c of n.children ?? []) walk(c, m);
  };
  for (const s of g.scenes[g.scene ?? 0].nodes) walk(s, [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
  return { ext: [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]], lo, hi };
}
const extentOf = (f) => boundsOf(f).ext;

/** The three axis scales walkUpProps.js would apply, and how far the worst sits from their mean. */
function fit(q, [f, yawDeg, tiles]) {
  const [ex, ey, ez] = extentOf(f);
  const tileW = q.w / tiles;
  const s = [(yawDeg ? q.d : tileW) / ex, q.h / ey, (yawDeg ? tileW : q.d) / ez];
  const mean = (s[0] + s[1] + s[2]) / 3;
  return { s, spread: Math.max(...s.map((v) => Math.abs(v - mean))) / mean };
}

// ---- the mapping against the plan --------------------------------------------------------------
const plan = walkUpPlan(5.5, 7, 3);
check("the walk-up plan builds", !!plan);
const byId = new Map(plan.props.map((q) => [q.id, q]));

for (const [id, row] of Object.entries(MODELS)) {
  const q = byId.get(id);
  check(`${id} is a piece the plan actually has`, !!q);
  if (!q) continue;
  check(`${id}'s model file is on disk`, existsSync(file(row[0])), `${row[0]}.glb`);
  if (!existsSync(file(row[0]))) continue;
  const { spread } = fit(q, row);
  check(`${id} fills its box without reading as the wrong object`, spread <= MAX_DISTORTION + 1e-9,
    `${(spread * 100).toFixed(0)}% of ${(MAX_DISTORTION * 100).toFixed(0)}%  (${row[0]})`);
  check(`${id} is tiled a whole number of times`, Number.isInteger(row[2]) && row[2] >= 1, `x${row[2]}`);
  check(`${id} is turned a right angle or not at all`, row[1] === 0 || row[1] === 90, `yaw ${row[1]}`);
}

// A piece is either drawn as a model or left as a box on purpose. Neither list may hold a piece the
// plan does not have, and between them they must hold every piece it does: a piece in neither is a
// piece somebody added and nobody looked at.
const named = new Set([...Object.keys(MODELS), ...Object.keys(BOXES)]);
const missing = plan.props.map((q) => q.id).filter((id) => !named.has(id));
check("every piece in the plan is either modeled or a box on purpose", missing.length === 0, missing.join(", "));
const unknown = [...named].filter((id) => !byId.has(id));
check("neither list names a piece the plan does not have", unknown.length === 0, unknown.join(", "));
const both = Object.keys(MODELS).filter((id) => id in BOXES);
check("no piece is in both lists", both.length === 0, both.join(", "));
for (const [id, why] of Object.entries(BOXES)) check(`${id} says why it keeps its box`, typeof why === "string" && why.length > 10);

// ---- the pieces the crew search ------------------------------------------------------------------
// A place with a clue in it is a place the crew have to find by eye, so it should be a thing they
// can recognize. The bathroom floor has no piece: it is the floor.
const slots = new Set(Object.keys(CLUES.od ?? {}));
const searchable = plan.props.filter((q) => q.search?.slot && slots.has(q.search.slot));
check("the overdose call's clue places are pieces in the plan", searchable.length === slots.size - 1,
  `${searchable.length} of ${slots.size - 1} (bathroomFloor is the floor)`);
const undrawn = searchable.filter((q) => !(q.id in MODELS)).map((q) => q.id);
check("every clue place is drawn as a real model", undrawn.length === 0, undrawn.join(", ") || "none left as a box");

// ---- the clue objects ----------------------------------------------------------------------------
// The real size of each thing, longest dimension, in metres, as a band. A prop that is the wrong
// size beside a hand or a floor tile is the one mistake nobody notices in a screenshot and everybody
// notices standing over it. [A] except where noted.
const REAL_SIZE = {
  "clues/syringe": [0.090, 0.110],      // a 3 mL barrel plus a 25 mm 25 G needle
  "clues/pillBottle": [0.080, 0.095],   // a 20-dram vial with its cap on
  "clues/spoon": [0.140, 0.155],        // a teaspoon
  "clues/lighter": [0.070, 0.082],      // [E] a full-size disposable lighter is 78 mm
  "clues/foilSquare": [0.070, 0.110],   // a torn square
  "clues/phone": [0.140, 0.155],
  "clues/receipt": [0.140, 0.160],      // [E] off an 80 mm thermal roll
  "clues/blisterCard": [0.075, 0.090],  // ten tablets
  "clues/inhaler": [0.065, 0.078],      // an MDI in its actuator
  "clues/takeoutBox": [0.095, 0.112],
  "clues/paperFold": [0.210, 0.225],    // [E] ANSI A is 216 mm across
};
const slotHost = (slot) => plan.props.find((q) => q.search?.slot === slot) ?? null;

for (const [slot, rows] of Object.entries(CLUE_PROPS)) {
  check(`${slot} is a place the crew can actually search`, !!slotHost(slot) || slot === "bathroomFloor");

  for (const row of rows) {
    const short = row.file.split("/").pop();
    check(`${slot}: ${short} is on disk`, existsSync(file(row.file)), `${row.file}.glb`);
    if (!existsSync(file(row.file))) continue;
    const ext = extentOf(row.file);
    const band = REAL_SIZE[row.file];
    check(`${slot}: ${short} is the size the real thing is`, !band || (Math.max(...ext) >= band[0] && Math.max(...ext) <= band[1]),
      `${(Math.max(...ext) * 1000).toFixed(0)} mm, want ${(band?.[0] * 1000).toFixed(0)} to ${(band?.[1] * 1000).toFixed(0)}`);
    // tools/blender/clue_props.py stands every prop on y = 0 with its footprint centered, so a
    // row places it with a position alone. If that ever stops being true the placings all shift.
    const lo = boundsOf(row.file).lo;
    check(`${slot}: ${short} stands on its own base, centered`,
      Math.abs(lo[1]) < 0.0015 && Math.abs(lo[0] + boundsOf(row.file).hi[0]) < 0.003
      && Math.abs(lo[2] + boundsOf(row.file).hi[2]) < 0.003,
      `low corner ${lo.map((v) => (v * 1000).toFixed(1)).join(", ")} mm`);
    check(`${slot}: ${short} says when it can be seen`, ["sight", "found"].includes(row.when));
    const [ax, ay, az] = row.at ?? [0, 0, 0];
    if (row.room) {
      // Anchored to a point in the flat: it has to land on floor that is in that room and not
      // inside something. A piece that can be stepped over (a bath mat) still counts as covered,
      // because the line says tile.
      const r = plan.rooms[row.room], rect = plan.rects[row.room];
      check(`${slot}: ${short} names a room the flat has`, !!r && !!rect, row.room);
      if (!r || !rect) continue;
      const x = r.x + ax, z = r.z + az;
      check(`${slot}: ${short} lands inside the ${row.room}`,
        x > rect.x0 && x < rect.x1 && z > rect.z0 && z < rect.z1, `${x.toFixed(2)}, ${z.toFixed(2)}`);
      const on = plan.props.filter((q) => (q.floor ?? plan.unitFloor) === (r.floor ?? plan.unitFloor)
        && Math.abs(q.x - x) < q.w / 2 && Math.abs(q.z - z) < q.d / 2 && !(q.lift > 0.3));
      check(`${slot}: ${short} is on bare floor, not on top of a piece`, on.length === 0,
        on.map((q) => q.id).join(", ") || "clear");
    } else {
      const host = row.host ? plan.props.find((q) => q.id === row.host) : slotHost(slot);
      check(`${slot}: ${short} hangs on a piece the plan has`, !!host, row.host ?? slot);
      check(`${slot}: ${short} sits at a sensible height on its piece`, !!host && ay >= -0.01 && ay <= host.h + 0.05,
        `y ${ay} of a piece ${host?.h} tall`);
      // Beside a piece is allowed (something taken out and put down), inside the next one is not.
      check(`${slot}: ${short} is on or beside its own piece`, !!host && Math.abs(ax) < host.w / 2 + 0.35 && Math.abs(az) < host.d / 2 + 0.35,
        `${ax}, ${az} on ${host?.w} by ${host?.d}`);
    }
  }
}

// A clue line that reports a finding should have something to see; the one that reports nothing
// should have nothing. Otherwise the text and the room drift apart, which is the whole point of
// keying these to the same slot.
for (const [slot, clue] of Object.entries(CLUES.od ?? {})) {
  const has = !!CLUE_PROPS[slot];
  check(`${slot} ${clue.what ? "has the thing its line describes" : "has nothing to see, as its line says"}`,
    clue.what ? has : !has);
}

// ---- the limit can be failed ----------------------------------------------------------------------
// Two-sided: a mapping nobody would want has to come out over the limit, or the test above proves
// nothing. A kitchen chair stretched to fill the sofa is the clearest case.
const chairAsSofa = fit(byId.get("couch"), ["library/furniture/chair", 0, 1]);
check("a chair stretched into a sofa fails the same limit", chairAsSofa.spread > MAX_DISTORTION,
  `${(chairAsSofa.spread * 100).toFixed(0)}%`);
const sofaAsChair = fit(byId.get("diningChair"), ["library/furniture/loungeDesignSofa", 0, 1]);
check("and a sofa squeezed into a chair fails it too", sofaAsChair.spread > MAX_DISTORTION,
  `${(sofaAsChair.spread * 100).toFixed(0)}%`);

// And the floor test has to be failable: the bath mat covers the other side of him, so a syringe
// put there would be on a mat and not on the tile the line names.
{
  const r = plan.rooms.bathroom, x = r.x + 0.3, z = r.z - 0.12;
  const covered = plan.props.filter((q) => Math.abs(q.x - x) < q.w / 2 && Math.abs(q.z - z) < q.d / 2 && !(q.lift > 0.3));
  check("a syringe on the other side of him would land on the bath mat", covered.some((q) => q.id === "bathMat"),
    covered.map((q) => q.id).join(", ") || "clear");
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
