// verifyWalkUpProps.mjs: the walk-up's furniture models, measured against the walk-up's own plan.
//
// src/sim3d/world/walkUpProps.js stretches a Kenney model to fill each piece's box, because the box
// is the collider and the player walks into it. That only works while the model's own proportions
// are close enough to the box's: stretch a chair to fill a sofa and you get a chair with a two
// metre seat. This reads the real .glb files on disk, computes the stretch each mapping asks for,
// and holds it to walkUpProps.js's own stated limit.
//
// No Babylon here: the .glb is parsed straight out of its JSON chunk, so this runs under plain node.
import { existsSync } from "node:fs";
import { boundsOf, trianglesOf } from "./_glbBounds.mjs";
import { walkUpPlan } from "../sim3d/world/walkUpPlan.js";
import { MODELS, BOXES, MAX_DISTORTION, CLUE_PROPS, CABINETS, cabinetStockFile, clueShows } from "../sim3d/world/walkUpPropModels.js";
import { STAGING } from "../sim3d/call/scenario3d.js";
import { CLUES } from "../sim3d/life/apartmentSearch.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const DIR = new URL("../../public/models/", import.meta.url);
const file = (f) => new URL(`${f}.glb`, DIR);

// ---- reading a .glb's own bounding box --------------------------------------------------------
// The .glb measuring itself is in _glbBounds.mjs, shared with verifyStairChair.mjs. The corners are
// pushed
// through the node's world matrix, so a node that is rotated is measured where it actually sits.
const extentOf = (f) => boundsOf(file(f)).ext;

/** The three axis scales walkUpProps.js would apply, and how far the worst sits from their mean. */
function fit(q, [f, yawDeg, tiles]) {
  const [ex, ey, ez] = extentOf(f);
  const tileW = q.w / tiles;
  const across = yawDeg % 180 !== 0;
  const s = [(across ? q.d : tileW) / ex, q.h / ey, (across ? tileW : q.d) / ez];
  const mean = (s[0] + s[1] + s[2]) / 3;
  return { s, spread: Math.max(...s.map((v) => Math.abs(v - mean))) / mean };
}

// ---- the mapping against the plan --------------------------------------------------------------
const plan = walkUpPlan(5.5, 7, 3);
check("the walk-up plan builds", !!plan);
const byId = new Map(plan.props.map((q) => [q.id, q]));

for (const [id, row] of Object.entries(MODELS)) {
  const q = byId.get(id), style = row[3] ?? {};
  check(`${id} is a piece the plan actually has`, !!q);
  if (!q) continue;
  check(`${id}'s model file is on disk`, existsSync(file(row[0])), `${row[0]}.glb`);
  if (!existsSync(file(row[0]))) continue;
  const { s, spread } = fit(q, row);
  if (style.uniform) {
    // Even scaling: one factor on all three axes, inside the box on every axis.
    const k = Math.min(...s), [ex, ey, ez] = extentOf(row[0]);
    const tileW = q.w / row[2];
    check(`${id} scales evenly without stretching`, k > 0
      && k * ex <= (row[1] % 180 !== 0 ? q.d : tileW) + 1e-6
      && k * ey <= q.h + 1e-6 && k * ez <= (row[1] % 180 !== 0 ? tileW : q.d) + 1e-6,
      `${k.toFixed(2)} on all axes`);
    check(`${id} is tinted so it does not read as a pale pillar`, typeof style.tint === "string" && /^#[0-9A-Fa-f]{6}$/.test(style.tint), style.tint ?? "none");
  } else {
    check(`${id} fills its box without reading as the wrong object`, spread <= MAX_DISTORTION + 1e-9,
      `${(spread * 100).toFixed(0)}% of ${(MAX_DISTORTION * 100).toFixed(0)}%  (${row[0]})`);
  }
  check(`${id} is tiled a whole number of times`, Number.isInteger(row[2]) && row[2] >= 1, `x${row[2]}`);
  check(`${id} is turned by right angles`, row[1] === 0 || row[1] === 90 || row[1] === 180, `yaw ${row[1]}`);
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
    const lo = boundsOf(file(row.file)).lo;
    check(`${slot}: ${short} stands on its own base, centered`,
      Math.abs(lo[1]) < 0.0015 && Math.abs(lo[0] + boundsOf(file(row.file)).hi[0]) < 0.003
      && Math.abs(lo[2] + boundsOf(file(row.file)).hi[2]) < 0.003,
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
  // Either a prop of its own, or named shelf contents in a cabinet.
  check(`${slot} ${clue.what ? "has the thing its line describes" : "has nothing to see, as its line says"}`,
    clue.what ? !!CLUE_PROPS[slot] || !!clue.stock : !CLUE_PROPS[slot]);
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

// The needle is where the patient is, and on the floor beside him, not inside the stroller or the bins.
{
  const row = CLUE_PROPS.bathroomFloor[0], r = plan.rooms[row.room], x = r.x + row.at[0], z = r.z + row.at[2];
  const covered = plan.props.filter((q) => q.room === row.room && !q.pass && Math.abs(q.x - x) < q.w / 2 && Math.abs(q.z - z) < q.d / 2);
  check("the syringe is in the room the overdose patient is in", row.room === STAGING.od.room, row.room);
  check("and lies on open floor", covered.length === 0, covered.map((q) => q.id).join(", ") || "clear");
}

// ---- what a clue object is standing on ------------------------------------------------------------
// A piece's box is as tall as the tallest part of its model, which is not where its top surface is:
// a sink's box ends at the top of the tap. So a thing set on a piece is held to the model's own
// triangles, turned and stretched the way walkUpProps.js draws them. A thing within 2 cm of y 0 is on the floor.
const RESTS_WITHIN = 0.005;

/** The model's triangles in its piece's box: x and z from the middle, y up from the floor. */
function surfaceOf(q) {
  const row = MODELS[q.id];
  if (!row) return null;   // drawn as its box, so the top is the box's height
  const [f, yawDeg, tiles] = row;
  const { s } = fit(q, row), { lo, hi } = boundsOf(file(f));
  const c = Math.cos(yawDeg * Math.PI / 180), n = Math.sin(yawDeg * Math.PI / 180);
  const out = [];
  for (const tri of trianglesOf(file(f))) for (let i = 0; i < tiles; i++) {
    out.push(tri.map(([px, py, pz]) => {
      // Babylon's glTF root mirrors x.
      const x = -(px - (lo[0] + hi[0]) / 2) * s[0], y = (py - lo[1]) * s[1], z = (pz - (lo[2] + hi[2]) / 2) * s[2];
      return [-q.w / 2 + (q.w / tiles) * (i + 0.5) + x * c + z * n, y, -x * n + z * c];
    }));
  }
  return out;
}

/** The highest surface straight under (x, z), or -Infinity over nothing. */
function topAt(tris, x, z) {
  let top = -Infinity;
  for (const [a, b, c] of tris) {
    const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    if (Math.abs(d) < 1e-12) continue;   // seen edge on: a wall, not something to stand on
    const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d;
    const w = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d;
    if (u < -1e-9 || w < -1e-9 || u + w > 1 + 1e-9) continue;
    top = Math.max(top, u * a[1] + w * b[1] + (1 - u - w) * c[1]);
  }
  return top;
}

/** The highest surface under any part of a thing's footprint. */
function under(host, row) {
  const tris = surfaceOf(host);
  if (!tris) return host.h;
  const { ext } = boundsOf(file(row.file));
  const yaw = (row.yaw ?? 0) * Math.PI / 180;
  const [ax, , az] = row.at;
  let top = -Infinity;
  for (let i = -2; i <= 2; i++) for (let k = -2; k <= 2; k++) {
    const x = (i / 2) * ext[0] * 0.45, z = (k / 2) * ext[2] * 0.45;
    top = Math.max(top, topAt(tris, ax + x * Math.cos(yaw) + z * Math.sin(yaw), az - x * Math.sin(yaw) + z * Math.cos(yaw)));
  }
  return top;
}

for (const [slot, rows] of Object.entries(CLUE_PROPS)) for (const row of rows) {
  if (row.room || !(row.at?.[1] > 0.02)) continue;   // on the floor under or beside its piece
  const host = row.host ? byId.get(row.host) : slotHost(slot);
  const top = under(host, row);
  check(`${slot}: ${row.file.split("/").pop()} rests on the ${host.id}, not above or inside it`,
    Math.abs(row.at[1] - top) <= RESTS_WITHIN, `y ${row.at[1]}, surface ${top.toFixed(3)}`);
}
{
  const atTapHeight = { file: "clues/pillBottle", at: [0.1, byId.get("vanity").h, -0.08] };
  const top = under(byId.get("vanity"), atTapHeight);
  check("a bottle at the height of the vanity's box would hang over the basin",
    atTapHeight.at[1] - top > RESTS_WITHIN, `${((atTapHeight.at[1] - top) * 1000).toFixed(0)} mm of air`);
}

// ---- which call a clue prop belongs in ---------------------------------------------------------
// The props are keyed by slot and the clue rows by scenario, so the whole table used to be placed
// in every one of the fifteen calls the house stages. clueShows is the gate; this drives it over
// every slot and every staged call.
{
  const calls = Object.keys(STAGING);
  check("the house stages the calls this is measured against", calls.length >= 15, `${calls.length} calls`);
  const shows = (key, slot, when, searched) =>
    clueShows({ when, clue: CLUES[key]?.[slot] ?? null, searched });

  // Nothing a player can see before they have touched anything, in a call with no row for it.
  const sightSlots = Object.entries(CLUE_PROPS)
    .filter(([, rows]) => rows.some((r) => (r.when ?? "sight") === "sight")).map(([slot]) => slot);
  const strayOnSight = [];
  for (const key of calls) for (const slot of sightSlots) {
    if (!CLUES[key]?.[slot]?.what && shows(key, slot, "sight", false)) strayOnSight.push(`${key}.${slot}`);
  }
  check("no call shows a clue it has not got, before anything is touched", strayOnSight.length === 0,
    strayOnSight.join(", "));

  // Drug paraphernalia specifically, because that is the one that changes who the patient reads as.
  const paraSlots = ["bathroomFloor", "coffeeTable"];
  const strayPara = calls.filter((k) => k !== "od"
    && paraSlots.some((slot) => shows(k, slot, "sight", false)));
  check("the syringe and the spoon are in the overdose call and nowhere else", strayPara.length === 0,
    strayPara.join(", "));
  check("and they are still in the overdose call",
    paraSlots.every((slot) => shows("od", slot, "sight", false)));

  // Going through a place that holds nothing leaves nothing behind.
  const foundSlots = Object.entries(CLUE_PROPS)
    .filter(([, rows]) => rows.some((r) => r.when === "found")).map(([slot]) => slot);
  const strayOnSearch = [];
  for (const key of calls) for (const slot of foundSlots) {
    if (!CLUES[key]?.[slot]?.what && shows(key, slot, "found", true)) strayOnSearch.push(`${key}.${slot}`);
  }
  check("searching a place a call holds nothing in leaves nothing behind", strayOnSearch.length === 0,
    strayOnSearch.join(", "));

  // A row that says the place is bare is the house saying so in words. The prop must agree.
  const bare = [];
  for (const [key, rows] of Object.entries(CLUES)) for (const [slot, clue] of Object.entries(rows)) {
    if (!clue.what && CLUE_PROPS[slot] && shows(key, slot, "found", true)) bare.push(`${key}.${slot}`);
  }
  check("a row that says a place is bare puts nothing in it", bare.length === 0, bare.join(", "));
  check("and there is at least one such row with a prop keyed to its slot, so that check can fail",
    Object.entries(CLUES).some(([, rows]) => Object.entries(rows)
      .some(([slot, clue]) => !clue.what && CLUE_PROPS[slot])));

  // The gate is not simply off: every call with a real find in a prop slot still shows it.
  const missing = [];
  for (const [key, rows] of Object.entries(CLUES)) for (const [slot, clue] of Object.entries(rows)) {
    if (!clue.what || !CLUE_PROPS[slot]) continue;
    const when = CLUE_PROPS[slot][0].when ?? "sight";
    if (!shows(key, slot, when, true)) missing.push(`${key}.${slot}`);
  }
  check("every find a call does have still shows its prop", missing.length === 0, missing.join(", "));
  check("but only once the place has been gone through, where that is how it is found",
    !shows("od", "dresser", "found", false) && shows("od", "dresser", "found", true));
}

// ---- the cabinets' doors and shelves ---------------------------------------------------------------
for (const cab of CABINETS) {
  const q = byId.get(cab.id), slot = q?.search?.slot;
  check(`${cab.id} is a piece that opens`, !!q?.openable);
  for (const d of cab.doors) check(`${d.file} is on disk`, existsSync(file(d.file)));
  const rows = Object.entries(CLUES).filter(([, r]) => r[slot]);
  // A bare cabinet line may name no contents; a line that reports a find has to.
  const unnamed = rows.filter(([, r]) => !r[slot].stock).map(([k]) => k);
  check(`every line about the ${cab.id} names what is on its shelves`, unnamed.length === 0, unnamed.join(", "));
  for (const clue of [null, ...rows.map(([, r]) => r[slot])]) {
    const f = cabinetStockFile(clue, cab);
    check(`${f} is on disk`, existsSync(file(f)));
    if (!existsSync(file(f))) continue;
    // Built in the case's own frame (origin mid-footprint at its underside), so it must lie inside it.
    const { lo, hi } = boundsOf(file(f));
    check(`${f} stays inside the case`,
      lo[0] > -q.w / 2 && hi[0] < q.w / 2 && lo[1] > 0 && hi[1] < q.h && lo[2] > -q.d / 2 && hi[2] < q.d / 2,
      `${lo.map((v) => v.toFixed(3))} to ${hi.map((v) => v.toFixed(3))}`);
    check(`${f} is light enough for a phone`, trianglesOf(file(f)).length <= 2000, `${trianglesOf(file(f)).length} triangles`);
  }
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
