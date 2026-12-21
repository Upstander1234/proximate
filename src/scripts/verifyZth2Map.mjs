// Town map: labels never cover a marker, a district title or another label, and names are distinct.
import { LOCATIONS, JOBS, GEO_ALL, newLife, visibleLocations } from "../campaign/life.js";
import {
  W, H, snapToGrid, placeLabels, labelBox, markerBox, districtTitles, geoToSvg, computeBounds, riverBaseFor,
} from "../campaign/townPlan.js";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

// Same layout steps as TownMap.jsx.
function layout(ids, here) {
  const bounds = computeBounds(ids.map((id) => GEO_ALL[id]).filter(Boolean));
  const pins = ids.filter((id) => GEO_ALL[id]).map((id) => {
    const geo = GEO_ALL[id], svg = geoToSvg(geo, bounds);
    return { id, name: LOCATIONS[id]?.name || id, svgX: svg.x, svgY: svg.y, district: geo.district, here: id === here, disabled: id === here };
  });
  return snapToGrid(pins, riverBaseFor(pins));
}

function checkClean(tag, pins, cap) {
  const titles = districtTitles(pins).map((t) => t.box);
  const out = placeLabels(pins, cap, titles);
  const byId = Object.fromEntries(pins.map((p) => [p.id, p]));
  const entries = Object.entries(out).map(([id, c]) => ({ id, box: labelBox(byId[id], c) }));
  const bad = [];
  for (const [n, { id, box }] of entries.entries()) {
    if (box.x < 0 || box.y < 0 || box.x + box.w > W || box.y + box.h > H) bad.push(`${id} out of bounds`);
    for (const other of entries.slice(n + 1)) if (hit(box, other.box)) bad.push(`${id} over label ${other.id}`);
    for (const p of pins) if (hit(box, markerBox(p))) bad.push(`${id} over marker ${p.id}`);
    if (titles.some((t) => hit(box, t))) bad.push(`${id} over a district title`);
  }
  ok(bad.length === 0, `${tag} cap ${cap}: ${bad.slice(0, 5).join("; ")}`);
  ok(entries.length <= cap, `${tag} cap ${cap}: cap respected`);
  return entries.length;
}

const fresh = { money: 100, relationships: {}, life: newLife() };
const student = {
  money: 5000,
  relationships: { jo: { friendship: 40 } },
  life: { ...newLife("university"), day: newLife().day + 120 },
};
const layouts = [
  ["new save", visibleLocations(fresh)],
  ["student save", visibleLocations(student)],
  ["every location", Object.keys(LOCATIONS)],
];
for (const [tag, ids] of layouts) {
  const pins = layout(ids, "home");
  ok(pins.some((p) => p.here), `${tag}: has a here pin`);
  for (const cap of [14, 18, 200]) {
    const n = checkClean(tag, pins, cap);
    if (cap === 14) ok(n >= 7, `${tag}: only ${n} of 14 labels placed`);
  }
}

// Two-sided.
const pin = (id, name, svgX, svgY) => ({ id, name, svgX, svgY, district: "campus", here: false, disabled: false });
ok(placeLabels([pin("a", "Library", 400, 300)]).a, "an isolated pin gets a label");
const boxed = [pin("mid", "Administration Building", 400, 300)];
for (const dx of [-44, -22, 0, 22, 44]) for (const dy of [-26, 0, 26]) if (dx || dy) boxed.push(pin(`n${dx}_${dy}`, "N", 400 + dx, 300 + dy));
ok(!placeLabels(boxed, 200).mid, "a pin boxed in by markers gets no label");

// Long name beside a neighboring marker (marker on either side).
for (const dx of [66, -66]) {
  const pair = [pin("adm", "Administration Building", 400, 300), pin("nb", "Gym", 400 + dx, 300)];
  checkClean(`long name, neighbor ${dx}`, pair, 18);
  ok(placeLabels(pair).adm, `long name still labeled with neighbor ${dx}`);
}

// Display names.
const names = Object.values(LOCATIONS).map((l) => l.name);
const dup = names.filter((n, i) => names.indexOf(n) !== i);
ok(dup.length === 0, `duplicate location names: ${dup.join(", ")}`);
const jobNames = Object.values(JOBS).map((j) => j.name.toLowerCase());
const jobDup = jobNames.filter((n, i) => jobNames.indexOf(n) !== i);
ok(jobDup.length === 0, `colliding job names: ${jobDup.join(", ")}`);
for (const old of ["Northwood General Emergency Department", "Off Campus Apartments", "Career Counseling Center", "Northwood Counseling Center"]) {
  ok(!names.includes(old), `old location name ${old}`);
}
for (const old of ["ski patrol medic", "ski patrol"]) ok(!jobNames.includes(old), `old job name ${old}`);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
