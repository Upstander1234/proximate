// verifyMapLabels.mjs: the Dispatch Center map's unit labels (W148).
// Zoomed in, every unit keeps its label. Zoomed out, labels that would overlap are hidden, keeping
// the selected unit first, then the player's own unit, then units on a call, then the rest.
//   node src/scripts/verifyMapLabels.mjs
import { fitUnitLabels, LABEL_MIN_SCALE, drawLive } from "../dispatch/ui/mapView.js";

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : "  " + detail}`); };

const box = (id, x, y, priority = 2, order = 0) => ({ id, x, y, w: 44, h: 12, priority, order });

// A label with no overlap is always kept.
{
  const keep = fitUnitLabels([box("a", 0, 0), box("b", 100, 0)]);
  check("labels far apart are all kept", keep.size === 2 && keep.has("a") && keep.has("b"));
}
// Overlapping labels: the selected or own unit is kept even when it comes later in draw order.
{
  const keep = fitUnitLabels([box("one", 10, 10, 2, 0), box("two", 12, 10, 2, 1), box("sel", 11, 10, 0, 2)]);
  check("an overlapping selected unit is kept and the others are hidden", keep.has("sel") && !keep.has("one") && !keep.has("two"), [...keep].join(","));
  const own = fitUnitLabels([box("one", 10, 10, 2, 0), box("own", 11, 10, 0, 1)]);
  check("the player's own unit keeps its label over a regular unit", own.has("own") && !own.has("one"), [...own].join(","));
}
// A unit on a call beats a free unit, and the first free unit in draw order wins among equals.
{
  const keep = fitUnitLabels([box("free1", 10, 10, 2, 0), box("busy", 11, 10, 1, 1), box("free2", 12, 10, 2, 2)]);
  check("a unit on a call is kept over free units", keep.has("busy") && !keep.has("free1") && !keep.has("free2"), [...keep].join(","));
  const first = fitUnitLabels([box("f1", 10, 10, 2, 0), box("f2", 12, 10, 2, 1)]);
  check("of two free units that overlap, the first in draw order is kept", first.has("f1") && !first.has("f2"), [...first].join(","));
}
// An incident label already on the map blocks a regular unit label, but not the selected unit.
{
  const blocked = [{ x: 10, y: 10, w: 40, h: 12 }];
  const keep = fitUnitLabels([box("free", 10, 10, 2, 0), box("sel", 10, 10, 0, 1)], blocked);
  check("a unit label avoids an incident label", !keep.has("free") && keep.has("sel"), [...keep].join(","));
}

// A small fake 2D canvas that records the text drawn.
function fakeCanvas() {
  const fonts = [];
  const c = {
    fillStyle: "", strokeStyle: "", lineWidth: 1, lineCap: "", lineJoin: "", textAlign: "", textBaseline: "", font: "",
    drawn: [], arcs: 0,
    beginPath() {}, closePath() {}, stroke() {}, fill() {}, moveTo() {}, lineTo() {},
    fillRect() {}, strokeRect() {}, save() {}, restore() {}, translate() {}, rotate() {}, setLineDash() {},
    arc() { c.arcs++; },
    measureText(t) { return { width: String(t).length * 6 }; },
    fillText(t) { c.drawn.push(t); fonts.push(c.font); },
  };
  return c;
}
const prepared = { facilities: [], roads: { lane: [], street: [], arterial: [], highway: [] }, streets: [], bounds: { width: 100, height: 100 } };
const view = (scale) => ({ x: 50, y: 50, scale, width: 400, height: 300 });
const units = [
  { id: "u1", callsign: "MEDIC 1", status: "available", x: 50, y: 50 },
  { id: "u2", callsign: "ENGINE 2", status: "available", x: 50, y: 50 },
  { id: "u3", callsign: "PATROL 3", status: "available", x: 50, y: 50 },
];
// Zoomed in: every unit label is drawn, even where they overlap (behaviour unchanged).
{
  const c = fakeCanvas();
  const hits = drawLive(c, prepared, view(0.5), { units, selected: { kind: "unit", id: "u1" } });
  check("zoomed in, a unit's label is drawn",
    ["MEDIC 1", "ENGINE 2", "PATROL 3"].every((n) => c.drawn.includes(n)), c.drawn.join("|"));
  check("zoomed in, every unit is still clickable", hits.filter((h) => h.kind === "unit").length === 3);
}
// Zoomed out: overlapping labels are hidden, selected label kept, hidden units become clickable dots.
{
  const c = fakeCanvas();
  const hits = drawLive(c, prepared, view(LABEL_MIN_SCALE / 2), { units, selected: { kind: "unit", id: "u1" } });
  check("zoomed out, the selected unit keeps its label", c.drawn.includes("MEDIC 1"), c.drawn.join("|"));
  check("zoomed out, a label that would overlap is hidden", !c.drawn.includes("ENGINE 2") && c.drawn.includes("PATROL 3"), c.drawn.join("|"));
  check("zoomed out, hidden units are still clickable and drawn as dots",
    hits.filter((h) => h.kind === "unit").length === 3 && c.arcs >= 1, `${hits.length} hits, ${c.arcs} arcs`);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
