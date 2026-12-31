// verifyPatrol3d.mjs: the PATROL call in 3D (sim3d/call/patrolCall.js) and the transfer and
// PATROL stagings, with no browser. Run: node src/scripts/verifyPatrol3d.mjs
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { interiorLayout } from "../sim3d/world/interiors.js";
import { PATROL_KIT, patrolStart, createPatrolResponse, createStuckWatch, emsEtaS, curbStop, endAtCurb } from "../sim3d/call/patrolCall.js";
import { loadScenario, PLAYABLE, STAGING } from "../sim3d/call/scenario3d.js";
import { patrolSites, atPatrolSite } from "../sim3d/call/patrolSites.js";
import { walkUpPlan } from "../sim3d/world/walkUpPlan.js";
import { assignPlaces } from "../sim3d/life/places3d.js";
import { callParams } from "../sim3d/life/lifeWorld.js";
import { LOCATIONS } from "../campaign/life.js";
import { createPatientRuntime } from "../sim3d/call/patientRuntime.js";
import { interview } from "../sim3d/call/interview.js";
import { JOBS } from "../campaign/life.js";
import { CH1_CALL_POOL } from "../campaign/chapter1.js";

let pass = 0, fail = 0;
const ok = (c, name) => { if (c) pass++; else { fail++; console.log("FAIL", name); } };

// ── Where the volunteer starts ────────────────────────────────────────────
const map = gameMap("city");
const s = patrolStart(map, map.callAddress);
const bld = map.buildings.find((b) => b.id === map.callAddress);
const nodes = new Map(map.nodes.map((n) => [n.id, n]));
const tgt = { x: nodes.get(bld.node).x + bld.offset.dx, y: nodes.get(bld.node).y - bld.offset.dy };
ok(Number.isFinite(s.x) && Number.isFinite(s.z) && Number.isFinite(s.yaw), "the start is a point and a heading");
ok(s.walkM >= 60 && s.walkM <= 180, `a walk of one or two blocks by road (${s.walkM.toFixed(0)} m)`);
const d = Math.hypot(s.x - tgt.x, s.z - tgt.y);
ok(d > 30 && d < 260, `and it starts away from the door, not at it (${d.toFixed(0)} m)`);
const ahead = { x: Math.sin(s.yaw), y: Math.cos(s.yaw) }, to = { x: (tgt.x - s.x) / d, y: (tgt.y - s.z) / d };
ok(ahead.x * to.x + ahead.y * to.y > 0.99, "facing the address");
// Off every carriageway, and outside every building.
const onRoad = map.edges.some((e) => {
  const a = nodes.get(e.from), b = nodes.get(e.to); if (!a || !b) return false;
  const L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1, t = Math.max(0, Math.min(1, ((s.x - a.x) * (b.x - a.x) + (s.z - a.y) * (b.y - a.y)) / L2));
  return Math.hypot(a.x + t * (b.x - a.x) - s.x, a.y + t * (b.y - a.y) - s.z) < (e.widthM ?? 8) / 2;
});
ok(!onRoad, "on a sidewalk, not in the road");
const inside = map.buildings.some((b) => {
  if (!b.footprint || !b.pos) return false;
  const r = b.footprint.rot ?? 0, dx = s.x - b.pos.x, dy = s.z - b.pos.y;
  const u = dx * Math.cos(r) + dy * Math.sin(r), v = -dx * Math.sin(r) + dy * Math.cos(r);
  return Math.abs(u) < b.footprint.w / 2 && Math.abs(v) < b.footprint.d / 2;
});
ok(!inside, "not inside a building");
ok(JSON.stringify(patrolStart(map, map.callAddress)) === JSON.stringify(s), "the same start every time for a map");
const slice = gameMap("slice");
const ss = patrolStart(slice, slice.callAddress);
ok(Number.isFinite(ss.x) && Number.isFinite(ss.z), "the small test map has a start too");

// ── Where the county unit parks ───────────────────────────────────────────
{
  const c = curbStop(map, map.callAddress), n = nodes.get(bld.node);
  const onStreet = map.edges.some((e) => {
    if (e.from !== n.id && e.to !== n.id) return false;
    const a = nodes.get(e.from), b = nodes.get(e.to);
    const L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2, t = ((c.x - a.x) * (b.x - a.x) + (c.y - a.y) * (b.y - a.y)) / L2;
    return t >= 0 && t <= 1 && Math.hypot(a.x + t * (b.x - a.x) - c.x, a.y + t * (b.y - a.y) - c.y) < 0.01;
  });
  ok(c.node === bld.node && onStreet, "the unit parks on a street that meets the address's junction");
  const fp = bld.footprint, toHouse = Math.hypot(c.x - bld.pos.x, c.y - bld.pos.y);
  ok(toHouse > Math.min(fp.w, fp.d) / 2 && toHouse <= Math.hypot(n.x - bld.pos.x, n.y - bld.pos.y) + 1e-9, `in front of the house, not in it (${toHouse.toFixed(1)} m from its middle)`);
  ok(toHouse < 45, "close enough to count as on scene");
  // A straight route that runs past the stop is cut there; one that ends short is carried on to it.
  const line = (x0, y0, x1, y1) => { const L = Math.hypot(x1 - x0, y1 - y0), pts = []; for (let s = 0; s <= L; s += 5) pts.push({ x: x0 + (x1 - x0) * s / L, y: y0 + (y1 - y0) * s / L, s }); return { pts, len: pts.at(-1).s }; };
  const past = endAtCurb(line(0, 0, 0, 100), { x: 0, y: 60 });
  ok(Math.abs(past.len - 60) < 0.6 && Math.abs(past.pts.at(-1).y - 60) < 0.6, "a route past the stop ends at it");
  const short = endAtCurb(line(0, 0, 0, 40), { x: 0, y: 70 });
  ok(Math.hypot(short.pts.at(-1).x, short.pts.at(-1).y - 70) < 0.5 && short.len > 69, "a route that ends short goes on to it");
  ok([past, short].every((p) => p.pts.every((q, i) => !i || q.s >= p.pts[i - 1].s)), "both stay in order along their length");
}

// ── The county unit ───────────────────────────────────────────────────────
{
  const log = [];
  const r = createPatrolResponse({ log, emsDelayS: 120 });
  let here = false, rolled = 0, parked = false;
  const hooks = { onScene: () => here, etaS: () => 50, roll: () => { rolled++; }, arrived: () => parked };
  r.update(10, hooks);
  ok(r.state.phase === "walking" && !rolled, "nothing moves before the volunteer is there");
  here = true; r.update(100, hooks);
  ok(r.state.phase === "waiting" && r.state.dueAt === 220 && r.state.rollAt === 170, "on scene: the unit is due the drawn time later, and leaves its drive time before that");
  ok(/County EMS is responding/.test(log.at(-1).text), "dispatch says so");
  r.update(169, hooks);
  ok(!rolled, "not before its time");
  r.update(170, hooks); r.update(171, hooks);
  ok(rolled === 1 && r.state.phase === "rolling", "it rolls once");
  r.update(200, hooks);
  ok(r.state.phase === "rolling", "and keeps coming until it is parked");
  parked = true; r.update(221, hooks);
  ok(r.state.phase === "takeover" && /takes over the patient/.test(log.at(-1).text), "parked: the crew takes over");
  ok(!/\u2014/.test(log.map((l) => l.text).join(" ")), "no em dash in what the player reads");
  r.update(224, hooks);
  ok(r.state.phase === "takeover", "the volunteer is not dropped mid-sentence");
  r.update(228, hooks);
  ok(r.state.phase === "over", "then the call is over");
}
{ // A drive longer than the drawn time: it leaves at once and is simply late.
  const r = createPatrolResponse({ emsDelayS: 60 });
  let rolled = false;
  r.update(5, { onScene: () => true, etaS: () => 200, roll: () => { rolled = true; }, arrived: () => false });
  ok(rolled && r.state.rollAt === 5, "a long drive leaves the moment the volunteer is on scene");
}
{ // No route: nobody comes.
  const r = createPatrolResponse({ emsDelayS: 60 });
  let rolled = false;
  for (let t = 0; t < 500; t += 10) r.update(t, { onScene: () => true, etaS: () => null, roll: () => { rolled = true; }, arrived: () => false });
  ok(!rolled && r.state.phase === "waiting", "with no route the unit never rolls");
}
{ // The 2D draw: one to three minutes.
  const draws = Array.from({ length: 200 }, () => createPatrolResponse().state.emsDelayS);
  ok(draws.every((x) => x >= 60 && x <= 180), "the delay is Chapter 1's own one to three minutes");
}
ok(Math.abs(emsEtaS(1100) - 100) < 1e-9, "the drive estimate is length over the average speed");
ok([...PATROL_KIT].every((id) => ["rouse", "gloves", "airway", "cpr"].includes(id)) && !PATROL_KIT.has("bvm") && !PATROL_KIT.has("narcan") && !PATROL_KIT.has("ox"),
  "the backpack holds gloves and nothing from the ambulance");

// ── A truck that cannot get there ─────────────────────────────────────────
{
  const w = createStuckWatch();
  ok(!w(0, 8, 300) && !w(100, 8, 20), "a moving truck is not stuck");
  ok(!w(101, 0, 20) && !w(108, 0.1, 20) && w(109, 0, 20), "stopped near the address for eight seconds: it has arrived");
  ok(!w(110, 5, 20) && !w(111, 0, 300) && !w(130, 0, 300), "moving again starts the count over, and far away it waits longer");
  ok(w(141, 0, 300), "but never for ever");
}

// ── Campus addresses ──────────────────────────────────────────────────────
{
  const sites = patrolSites(gameMap("city"));
  ok(sites.length >= 6, `several campus houses to be called to (${sites.length})`);
  const home = new Set([...assignPlaces(gameMap("city"), LOCATIONS).values()].map((p) => p.building));
  ok(sites.every((id) => !home.has(id) && id !== map.callAddress), "none is a place's own building or the other calls' house");
  const used = new Set();
  for (let n = 0; n < sites.length; n++) {
    const m = atPatrolSite(gameMap("city"), n), b = m.buildings.find((x) => x.id === m.callAddress);
    used.add(m.callAddress);
    ok(b.interior === "walkUp" && b.floors === 3 && !!walkUpPlan(b.footprint.w / 2, b.footprint.d / 2, 3), `${b.id}: holds the walk-up`);
    const st = patrolStart(m, m.callAddress), c = curbStop(m, m.callAddress);
    ok(st.walkM >= 30 && st.walkM <= 200 && Number.isFinite(c.x), `${b.id}: a walk to it (${st.walkM.toFixed(0)} m) and a curb for the unit`);
    ok(Math.hypot(c.x - b.pos.x, c.y - b.pos.y) < 45, `${b.id}: the unit parks close enough to count as on scene`);
  }
  ok(used.size === sites.length, "each number picks its own house");
  ok(atPatrolSite(gameMap("city"), 3).callAddress === atPatrolSite(gameMap("city"), 3 + sites.length).callAddress, "any whole number picks one");
  const sm = gameMap("slice");
  ok(atPatrolSite(sm, 2) === sm, "the small test map keeps its own address");
  const p = callParams({ scen: "benignFaint", jobId: "patrol", t: 37.4219 });
  ok(p.unit === "patrol" && Number.isInteger(p.site) && callParams({ scen: "benignFaint", jobId: "patrol", t: 37.4219 }).site === p.site, "a pending call keeps its address");
  ok(!("site" in callParams({ scen: "benignFaint", jobId: "volunteerRescue", t: 37.4219 })), "other jobs' calls keep the call house");
}

// ── The stagings ──────────────────────────────────────────────────────────
const POSTURES = new Set(["supine", "floorSit", "bed", "bedProp", "bedLegUp", "bedLeft", "bedRight", "bedSit", "sofaSit", "sofaLie", "chairSit"]);
const house = interiorLayout("residence", 8, 8);
const rooms = house?.rooms ?? {};
for (const key of PLAYABLE) {
  const st = STAGING[key];
  if (st.place) continue; // staged somewhere else: verifyPlaces3d.mjs
  ok(POSTURES.has(st.posture), `${key}: a posture the call house can stage (${st.posture})`);
  ok(st.room in rooms && st.bystander.room in rooms, `${key}: its rooms are rooms of the house`);
  ok(!st.painAt || ["chest", "abdomen", "head"].includes(st.painAt), `${key}: pain where the body can show it`);
  ok(!/\u2014/.test(st.complaint + st.bystander.label), `${key}: no em dash in its text`);
}
for (const key of [...CH1_CALL_POOL, ...JOBS.ift.calls]) ok(PLAYABLE.includes(key), `${key} plays in 3D`);
ok(STAGING.deliriumFluctuating.place === "careHome", "the nursing home call is staged in the care home");

// Each new call: the engine builds the patient, they can talk, and the person with them defers.
const NEW = ["chronicBackPain", "testicularTorsion", "hyperkalemiaMissedDialysis", "hypothyroidSluggish", "copdExacerbationCall",
  "symptomaticBradycardia", "pleuralEffusionCall", "deepVeinThrombosis", "bowelObstruction", "firstDegreeAVBlock", "covidPneumonia"];
for (const key of NEW) {
  const sc = loadScenario(key), rt = createPatientRuntime(sc);
  rt.arrive(); rt.update(60);
  ok(Number.isFinite(rt.vitals.hr) && rt.vitals.hr > 20, `${key}: a live patient a minute in (HR ${rt.vitals.hr?.toFixed?.(0)})`);
  ok(rt.vitals._cons === "awake", `${key}: awake, as the scenario finds them (${rt.vitals._cons})`);
  const own = interview(rt.state, rt.vitals, "What happened today?", sc);
  ok(own.length && !own[0].unmatched, `${key}: the patient tells the story (${own[0]?.say?.slice(0, 60)})`);
  const by = interview(rt.state, rt.vitals, "Any medications?", sc, { toBystander: true }).map((h) => h.say).join(" ");
  ok(/right here/.test(by), `${key}: the ${sc.staging.bystander.label} defers to an awake patient`);
  const right = (sc.S.imps ?? []).find((c) => rt.conclude(c).correct);
  ok(!!right, `${key}: one of its impressions is the right one`);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
