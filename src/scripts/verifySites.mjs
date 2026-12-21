// verifySites.mjs: emergency and medical sites across the region
// (src/sim3d/world/maps/sites.js). The owner's lists have to be there (EMS and fire
// stations with differing apparatus, police, EMS headquarters, dispatch, academy, air
// base, lifeguards, two academic centers, a children's hospital, smaller hospitals of
// varied designation, psychiatric, long-term care, dialysis, clinics, pharmacies, two
// campus bases), every site has to stand clear of roads, water and rail on a reachable
// node, and every populated district has to have an ambulance within reach. Pure logic.
import { buildCityMap } from "../sim3d/world/maps/cityMap.js";
import { rectCorners, rectHitsSegment } from "../sim3d/world/maps/fillLots.js";
import { REGION_DISTRICTS, isWater, distToLine } from "../sim3d/world/maps/region.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const map = buildCityMap();
const byId = new Map(map.nodes.map((n) => [n.id, n]));
const all = map.buildings, sites = all.filter((b) => b.region);
const has = (f) => all.filter(f);

// 1. The lists.
const ems = has((b) => b.type === "emsStation" && (b.vehicles?.ambALS || b.vehicles?.ambBLS));
check("ten or more EMS stations with ambulances", ems.length >= 10, `${ems.length}`);
check("BLS and ALS ambulances both stationed", ems.some((b) => b.vehicles.ambBLS) && ems.some((b) => b.vehicles.ambALS));
const fire = has((b) => b.type === "fireStation" && Object.values(b.vehicles ?? {}).some((v) => v > 0));
const apparatus = new Set(fire.flatMap((b) => Object.keys(b.vehicles)));
check("ten or more fire stations", fire.length >= 10, `${fire.length}`);
check("with differing apparatus (engine, truck, rescue, hazmat, swiftwater, brush, airfield)",
  ["engine", "truck", "hazmat", "swiftwater", "brush", "arff"].every((k) => apparatus.has(k)) && (apparatus.has("rescue") || apparatus.has("heavyRescue")), [...apparatus].join(","));
check("police precincts beyond the core", has((b) => b.type === "policeStation" && b.region).length >= 4);
for (const [id, what] of [["ems-hq", "EMS headquarters"], ["dispatch-center", "a dispatch center"], ["fire-academy", "a fire training academy"],
  ["air-base", "an air ambulance base"], ["lifeguard-hq", "lifeguards (water rescue)"], ["ncc-first-aid", "the community college first aid patrol"],
  ["nsu-student-ems", "the university student EMS"]]) check(`there is ${what}`, all.some((b) => b.id === id));
const hosp = has((b) => b.type === "hospital");
const level1 = hosp.filter((b) => b.designations?.traumaLevel === 1 && !b.designations?.pediatricOnly);
check("two large centers that do everything (Level I, comprehensive stroke, STEMI)",
  level1.filter((b) => b.designations.stroke === "comprehensive" && b.designations.stemi).length === 2, level1.map((b) => b.name).join("; "));
check("one children's hospital", hosp.filter((b) => b.designations?.pediatricOnly).length === 1);
const smaller = hosp.filter((b) => b.designations?.traumaLevel !== 1 && b.kind !== "psychiatric");
const kinds = new Set(smaller.map((b) => `${b.designations?.traumaLevel}|${b.designations?.stroke}|${b.designations?.stemi}`));
check("several smaller hospitals with varied designations", smaller.length >= 4 && kinds.size >= 4, `${smaller.length} hospitals, ${kinds.size} designation mixes`);
check("a psychiatric hospital", hosp.some((b) => b.kind === "psychiatric"));
for (const k of ["skilledNursing", "assistedLiving", "nursingHome", "hospice", "rehabilitation", "dialysis", "pharmacy"]) {
  check(`a ${k} site`, all.some((b) => b.kind === k));
}
check("clinics beyond the core", has((b) => b.type === "clinic" && b.region).length >= 3);
check("mass casualty staging areas", (map.staging ?? []).length >= 2);

// 2. Placement: clear of roads, water and rail; on a reachable node; ids and names unique.
const roads = map.edges.filter((e) => e.from < e.to).map((e) => ({ p: byId.get(e.from), q: byId.get(e.to), half: e.widthM / 2 + 2.5 }));
// A named site keeps off the sidewalk too; a kit lot keeps off the roadway (the core's rule, verifyCityMap).
const named = sites.filter((b) => !b.id.startsWith("kit-")), kits = sites.filter((b) => b.id.startsWith("kit-"));
const hitsRoad = (b, pad) => { const c = rectCorners(b.pos, b.footprint.w, b.footprint.d, b.footprint.rot ?? 0); return roads.some((r) => rectHitsSegment(c, [r.p.x, r.p.y], [r.q.x, r.q.y], r.half - 2.5 + pad)); };
const inRoad = named.filter((b) => hitsRoad(b, 2.5)), kitInRoad = kits.filter((b) => hitsRoad(b, 0));
check("no site stands in a roadway or on a sidewalk", inRoad.length === 0, inRoad.map((b) => b.id).join(","));
check("no kit lot stands in a roadway", kits.length > 1000 && kitInRoad.length === 0, `${kitInRoad.length} of ${kits.length}: ${kitInRoad.slice(0, 5).map((b) => b.id).join(",")}`);
const wet = sites.filter((b) => rectCorners(b.pos, b.footprint.w, b.footprint.d, 0).some(([x, y]) => isWater(x, y, 3)) || isWater(b.pos.x, b.pos.y, 3));
check("no site stands in water", wet.length === 0, wet.map((b) => b.id).join(","));
const onRail = sites.filter((b) => { const c = rectCorners(b.pos, b.footprint.w, b.footprint.d, b.footprint.rot ?? 0);
  return map.rail.lines.some((l) => l.line.slice(1).some((p, i) => rectHitsSegment(c, l.line[i], p, 4))); });
check("no site stands on the railway", onRail.length === 0, onRail.map((b) => b.id).join(","));
// Extents in x and y: a footprint turned a quarter round swaps its width and depth (all are square to the grid).
const ext = (b) => (Math.abs(Math.sin(b.footprint.rot ?? 0)) > 0.7 ? [b.footprint.d, b.footprint.w] : [b.footprint.w, b.footprint.d]);
const overlap = [];
for (let i = 0; i < sites.length; i++) for (let j = i + 1; j < sites.length; j++) {
  const a = sites[i], b = sites[j];
  if (Math.abs(a.pos.x - b.pos.x) < (ext(a)[0] + ext(b)[0]) / 2 - 0.2 && Math.abs(a.pos.y - b.pos.y) < (ext(a)[1] + ext(b)[1]) / 2 - 0.2) overlap.push(`${a.id}/${b.id}`);
}
check("no two sites overlap", overlap.length === 0, overlap.join(","));
const adj = new Map();
for (const e of map.edges) (adj.get(e.from) ?? adj.set(e.from, []).get(e.from)).push(e.to);
const seen = new Set([map.station]), q = [map.station];
while (q.length) for (const n of adj.get(q.pop()) ?? []) if (!seen.has(n)) { seen.add(n); q.push(n); }
check("every site is reachable by road from quarters", sites.every((b) => seen.has(b.node)));
const back = sites.filter((b) => { const n = byId.get(b.node); return Math.abs(n.x + b.offset.dx - b.pos.x) > 1 || Math.abs(n.y - b.offset.dy - b.pos.y) > 1; });
check("every site's offset puts it back where it is (dy positive south)", back.length === 0, back.map((b) => b.id).join(","));
check("ids are unique", new Set(all.map((b) => b.id)).size === all.length);
check("site names are unique", new Set(named.map((b) => b.name)).size === named.length);
check("kit lots carry street addresses", kits.every((b) => /^\d+ \S/.test(b.name)), kits.find((b) => !/^\d+ \S/.test(b.name))?.name ?? "");
check("no em dash in a site name", sites.every((b) => !/\u2014/.test(b.name)));
check("the university keeps its name", sites.filter((b) => /University/.test(b.name)).every((b) => /Northwood State University/.test(b.name)));

// 3. Coverage: every district with people in it has an ambulance station within 3 km by straight line
// (a planning screen; drive times come with dispatch). [A] NFPA 1710 aims at 8 min ALS travel; 3 km is
// about 5 min at urban speeds. Two-sided: the empty natural districts are not held to it.
const amb = [...ems].map((b) => b.pos);
const people = REGION_DISTRICTS.filter((d) => d.people.density >= 1000);
const bare = people.filter((d) => { const cx = (d.rect[0] + d.rect[2]) / 2, cy = (d.rect[1] + d.rect[3]) / 2; return !amb.some((p) => Math.hypot(p.x - cx, p.y - cy) < 3000); });
check("every populated district has an ambulance within 3 km", bare.length === 0, bare.map((d) => d.id).join(","));
check("and a hospital within 4 km", people.every((d) => { const cx = (d.rect[0] + d.rect[2]) / 2, cy = (d.rect[1] + d.rect[3]) / 2; return hosp.some((h) => Math.hypot(h.pos.x - cx, h.pos.y - cy) < 4000); }));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
