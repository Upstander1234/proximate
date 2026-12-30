// verifyMissingPerson.mjs: missing-person search areas, sector sweeps, finding the person or
// clearing the whole area, and save/restore.
// Plain node, pure modules only: gameMap, the dispatch core and the police missing-person module.
// Its relative import graph reaches no protected physiology module.
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { createDispatch } from "../dispatch/core/index.js";
import { attachMissing, createSearch, startSector, tickSearch, categoryOf, SEARCH_PROFILES, INJURED_CHANCE } from "../dispatch/police/missing.js";
import { mulberry32 } from "../mapGraph.js";

let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) pass++; else { fail++; console.log(`FAIL ${name}${extra ? ` (${extra})` : ""}`); } };

const map = gameMap();
const ADDR = map.callAddress;
const place = { x: 1000, y: 2000, name: "Test Park" };

// 1. Search area by category.
check("search radii widen from child to vehicle", SEARCH_PROFILES.child.radiusM < SEARCH_PROFILES.elderly.radiusM && SEARCH_PROFILES.elderly.radiusM < SEARCH_PROFILES.adult.radiusM && SEARCH_PROFILES.adult.radiusM < SEARCH_PROFILES.vehicle.radiusM);
check("every profile has 6 or 8 sectors and find chances", Object.values(SEARCH_PROFILES).every((p) => (p.sectors === 6 || p.sectors === 8) && p.findChance.hot > p.findChance.cold && p.findChance.hot > 0 && p.findChance.hot <= 1));
const s6 = createSearch({ at: "x", place, category: "child", rng: mulberry32(7) });
check("child search has 6 named sectors along the area", s6.sectors.length === 6 && s6.sectors.every((sec) => sec.name && sec.bearingDeg >= 0 && Math.hypot(sec.center.x - place.x, sec.center.y - place.y) <= s6.radiusM + 1));
check("sector names are unique and hot is in range", new Set(s6.sectors.map((x) => x.id)).size === 6 && s6.hot >= 0 && s6.hot < 6 && s6.radiusM === SEARCH_PROFILES.child.radiusM);
const s8 = createSearch({ at: "x", place, category: "adult", rng: mulberry32(8) });
check("adult search has 8 sectors", s8.sectors.length === 8 && s8.sectors.some((x) => x.id === "east") && s8.sectors.some((x) => x.id === "west"));

// 2. Sector sweeps: start, clear, find, exhaust.
const sf = createSearch({ at: "x", place, category: "adult", rng: () => 0 }); // hot: north (0), injured: true
check("rng 0 picks the north hot sector and an injury", sf.hot === 0 && sf.injured === true && sf.sectors[0].id === "north");
check("startSector opens a sector", startSector(sf, "north", "patrol1", 0, () => 0) === true && sf.sectors[0].status === "searching" && sf.sectors[0].unit === "patrol1" && sf.sectors[0].dueAt === 90);
check("startSector refuses a busy, unknown or closed sector", startSector(sf, "north", "patrol2", 0) === false && startSector(sf, "nowhere", "patrol2", 0) === false);
check("no events before the sweep is due", tickSearch(sf, 89, () => 0.99).length === 0);
const evFound = tickSearch(sf, 90, () => 0);
check("the hot sector finds the person", evFound.length === 1 && evFound[0].type === "found" && evFound[0].sector.id === "north" && evFound[0].injured === true && sf.found === true && sf.resolved === true && sf.foundSector === "north" && sf.foundBy === "patrol1" && sf.foundAt === 90);
check("a resolved search takes no more sectors or ticks", startSector(sf, "east", "patrol2", 91) === false && tickSearch(sf, 200, () => 0).length === 0);
const se = createSearch({ at: "x", place, category: "adult", rng: () => 0.999 }); // injured: false
check("rng 0.999 makes a healthy missing person", se.injured === false);
for (const sec of se.sectors) startSector(se, sec.id, "patrol1", 0, () => 0.5);
const evClear = tickSearch(se, 120, () => 0.999);
check("every sector clear ends the search as exhausted", evClear.filter((e) => e.type === "clear").length === 8 && evClear.at(-1).type === "exhausted" && se.resolved === true && se.found === false && se.sectors.every((x) => x.status === "clear"));
check("an exhausted search does not tick again", tickSearch(se, 500, () => 0).length === 0);

// 3. Who is missing.
check("categoryOf reads no-vehicle and ages", categoryOf({ reported: { onFoot: { value: "no" } } }) === "vehicle" && categoryOf({ reported: { missingAge: { value: 9 } } }) === "child" && categoryOf({ reported: { missingAge: { value: 71 } } }) === "elderly" && categoryOf({ reported: { missingAge: { value: 41 } } }) === "adult" && categoryOf({ reported: {} }) === "adult");
check("categoryOf prefers the hidden truth", categoryOf({ reported: { onFoot: { value: "no" } } }, { police: { truth: { kind: "child" } } }) === "child");
check("injury chance is a small game value", INJURED_CHANCE > 0 && INJURED_CHANCE < 0.5);

// 4. A full missing-person search with two officers.
const d = createDispatch({ map });
const missing = attachMissing(d, { rng: mulberry32(51) });
const id = d.create(null, { type: "missingPerson", address: ADDR, priority: 2, patients: 0, missingName: "Test Person", onFoot: "yes" }, 0);
missing.step(1);
let st = missing.status(id);
check("search area is set up for the address", !!st && st.category === "adult" && st.radiusM === 1200 && st.sectors.length === 8 && st.found === false);
check("search area is filed in words", /^8 sectors, 1200 m around /.test(d.incidentById(id).reported.searchArea?.value ?? ""), d.incidentById(id).reported.searchArea?.value);
check("search area is radioed", d.radioLog(id).some((r) => r.from === "dispatch" && r.text.startsWith("Search area set at ") && r.text.includes("8 sectors out to 1200 m")));
d.assign(id, "patrol1", 2); d.status("patrol1", "enroute", { at: ADDR, t: 2 }); d.status("patrol1", "onscene", { t: 3 });
d.assign(id, "patrol2", 2); d.status("patrol2", "enroute", { at: ADDR, t: 2 }); d.status("patrol2", "onscene", { t: 3 });
missing.step(4);
st = missing.status(id);
const searching = st.sectors.filter((x) => x.status === "searching");
check("officers on scene each take an open sector", searching.length === 2 && searching[0].unit === "patrol1" && searching[1].unit === "patrol2" && searching[0].id === "north" && searching[1].id === "northeast");
check("sector starts are filed and radioed", /northeast sector: /.test(d.incidentById(id).reported.searchStatus?.value ?? "") && d.radioLog(id).some((r) => r.text === "Searching the north sector.") && d.radioLog(id).some((r) => r.text === "Searching the northeast sector."));
const snapD = JSON.parse(JSON.stringify(d.save())), snapM = JSON.parse(JSON.stringify(missing.save()));
let resolved = null;
for (let t = 5; t <= 9000 && !(resolved = missing.status(id))?.resolved; t += 5) { d.step(t); missing.step(t); }
check("the search ends resolved", resolved?.resolved === true && !!resolved.outcome, String(resolved?.outcome));
const out = resolved.outcome, inc = d.incidentById(id);
if (out === "Not found after search") {
  check("exhausted search closes as Not found", resolved.disposition === "Not found" && inc.status === "closed" && inc.disposition === "Not found" && inc.reported.searchStatus?.value === "All sectors searched" && inc.reported.outcome?.value === "Not found after search");
  check("exhausted search is radioed", d.radioLog(id).some((r) => r.text.includes("Not found. Search suspended pending follow-up.")));
  check("every sector was swept", resolved.sectors.every((x) => x.status === "clear"));
} else {
  check("found search files the sector and closes", ["Found safe", "Found, medical help requested"].includes(out) && resolved.disposition === out && inc.status === "closed" && inc.disposition === out && !!inc.reported.foundSector?.value && inc.reported.outcome?.value === out);
  check("finding the person is radioed with the sector", d.radioLog(id).some((r) => r.text.startsWith(`Found them in the ${inc.reported.foundSector.value} sector.`)));
  const foundAt = resolved.sectors.find((x) => x.id === resolved.foundSector);
  check("found sector is marked found", foundAt?.status === "found" && resolved.found === true);
}
check("search clears both units", !d.unit("patrol1").incident && !d.unit("patrol2").incident);
check("status hides the hot sector and injury", !("hot" in resolved) && !("injured" in resolved) && !JSON.stringify(resolved).includes("injured"));

// 5. Restore mid-search and finish.
const d2 = createDispatch({ map, saved: snapD });
const missing2 = attachMissing(d2, { rng: mulberry32(52), saved: snapM });
const r2 = missing2.status(id);
check("restored search keeps the sectors in progress", !!r2 && r2.sectors.filter((x) => x.status === "searching").length === 2 && r2.sectors.find((x) => x.id === "north")?.unit === "patrol1");
for (let t = 6; t <= 9000; t += 5) { d2.step(t); missing2.step(t); if (missing2.status(id)?.resolved) break; }
check("restored search finishes and closes", missing2.status(id)?.resolved === true && ["Found safe", "Found, medical help requested", "Not found after search"].includes(missing2.status(id).outcome) && d2.incidentById(id).status === "closed");

// 6. An injured find asks for an ambulance (rng 0: north is hot and the person is hurt).
const dz = createDispatch({ map });
const mz = attachMissing(dz, { rng: () => 0 });
const iz = dz.create(null, { type: "missingPerson", address: ADDR, priority: 2, patients: 0 }, 0);
mz.step(1);
dz.assign(iz, "patrol1", 2); dz.status("patrol1", "enroute", { at: ADDR, t: 2 }); dz.status("patrol1", "onscene", { t: 3 });
for (let t = 4; t <= 200 && !mz.status(iz)?.resolved; t++) mz.step(t);
const zst = mz.status(iz);
check("hot sector is found with rng 0", zst?.found === true && zst.foundSector === "north");
check("an injured find asks for an ambulance", zst?.outcome === "Found, medical help requested" && dz.incidentById(iz).disposition === "Found, medical help requested" && dz.radioLog(iz).some((r) => r.text === "Found them in the north sector. They need medical help, send an ambulance."));
check("status is null for an unknown incident", mz.status("NW-9999") === null);

// 7. Every sector clear, nobody found (rng 0.99 misses every chance).
const dn = createDispatch({ map });
const mn = attachMissing(dn, { rng: () => 0.99 });
const inz = dn.create(null, { type: "missingPerson", address: ADDR, priority: 2, patients: 0, onFoot: "yes" }, 0);
mn.step(1);
dn.assign(inz, "patrol1", 2); dn.status("patrol1", "enroute", { at: ADDR, t: 2 }); dn.status("patrol1", "onscene", { t: 3 });
for (let t = 4; t <= 3000 && !mn.status(inz)?.resolved; t++) mn.step(t);
const nst = mn.status(inz);
check("missing person is not found after all sectors", nst?.resolved === true && nst.outcome === "Not found after search" && nst.disposition === "Not found" && dn.incidentById(inz).disposition === "Not found" && nst.sectors.every((x) => x.status === "clear"));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
