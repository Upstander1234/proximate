// Hands-on abdominal palpation (PalpationMinigame.jsx). Pure logic.
//
// The clinical content is whatever actions.js `palp` or the scenario's
// probes.abdo override says for this patient. This file only decides which
// part of that text a hand in a given quadrant, at a given depth, can report.
// Nothing here adds a finding.

export const QUADRANTS = ["ruq", "luq", "rlq", "llq"];
export const QUADRANT_NAMES = { ruq: "RUQ", luq: "LUQ", rlq: "RLQ", llq: "LLQ" };

// A shorter contact is a touch, not a press. A press held this long is deep.
export const TOUCH_MS = 250;
export const DEEP_MS = 1200;
export function pressDepth(ms, deepMs = DEEP_MS) {
  if (!(ms >= TOUCH_MS)) return null;
  return ms >= deepMs ? "deep" : "light";
}

const dedash = (t) => (typeof t === "string" ? t.replace(/\s*—\s*/g, ", ") : t);

// Same composition start() uses: a scenario override replaces the base fields.
export function examSource(action, probe, s, v) {
  const b = action.run ? action.run(s, v, action) : null;
  const r = probe ? probe(s, v) : null;
  return r ? { ...(b || {}), ...r } : b;
}

const ALL = QUADRANTS;
const UPPER = ["ruq", "luq"];
const LOWER = ["rlq", "llq"];
const NORMAL = { light: "Soft.", deep: "Soft. Non-tender." };

// The same text in every quadrant.
const diffuse = (light, deep, evid, extra) => ({ at: ALL, light, deep, evid, ...extra });
// Text at the named quadrant(s); the others are unremarkable.
const local = (at, light, deep, evid = "deep") => ({ at, light, deep, rest: NORMAL, evid });

// One row per source `say` (keys are the text with dashes replaced).
// evid: what it takes before the source's evidence line is earned by a partial
// exam. "deep": a deep press where the finding is. "any": any press there.
// "all": only a deep exam of all four (the line rests on a whole-abdomen
// negative).
const SPLITS = new Map([
  // actions.js base text, by central venous pressure.
  ["Soft. Non-tender.", diffuse("Soft.", "Soft. Non-tender.", "all", { benign: true })],
  ["Liver edge palpable well below the costal margin, firm, and tender. Positive hepatojugular reflux.",
    local(["ruq"], "Firm.", "Liver edge palpable well below the costal margin, firm, and tender. Positive hepatojugular reflux.")],
  ["Mild fullness and tenderness in the right upper quadrant.",
    local(["ruq"], "Mild fullness.", "Mild fullness and tenderness in the right upper quadrant.")],
  // Scenario overrides.
  ["Term uterus, firm, tender where the bumper caught her. Tightening with the contractions.",
    diffuse("Term uterus, firm. Tightening with the contractions.", "Term uterus, firm, tender where the bumper caught her. Tightening with the contractions.", "deep")],
  ["Rigid, distended, exquisitely tender. Single entry wound LLQ; you look for an exit and note whatever you find without probing it.",
    diffuse("Rigid, distended.", "Rigid, distended, exquisitely tender.", "any", {
      plus: { at: ["llq"], text: "Single entry wound LLQ; you look for an exit and note whatever you find without probing it." } })],
  ["Tender and guarded in the right lower quadrant. He winces when you release, rebound. Localized, not rigid all over.",
    local(["rlq"], "Guarded.", "Tender and guarded in the right lower quadrant. He winces when you release, rebound. Localized, not rigid all over.")],
  ["Tender under the right costal margin. The uterus is soft and non-tender, fundus at about 34 weeks. No contractions.",
    { at: ["ruq"], light: "The uterus is soft. No contractions.",
      deep: "Tender under the right costal margin. The uterus is soft and non-tender, fundus at about 34 weeks. No contractions.",
      rest: { light: "The uterus is soft. No contractions.", deep: "The uterus is soft and non-tender, fundus at about 34 weeks. No contractions." }, evid: "deep" }],
  ["Still contracting, she hasn't delivered the placenta yet.",
    diffuse("Still contracting, she hasn't delivered the placenta yet.", "Still contracting, she hasn't delivered the placenta yet.", "any")],
  ...["The fundus is soft and boggy, you can barely feel it as a firm mass, and it does not tighten under your hand.",
    "The fundus firms partially as you massage it, but softens again as soon as you ease off.",
    "The fundus is firm, well-contracted, right where you'd expect it, about the level of the umbilicus.",
  ].map((t) => [t, diffuse(t, t, "any")]),
  ["Abdomen itself is soft, non-tender in all four quadrants, the pain is lower, and he won't let you examine further without more privacy.",
    diffuse("Soft.", "Soft, non-tender, the pain is lower, and he won't let you examine further without more privacy.", "all", { benign: true })],
  ["Abdomen is soft, mildly tender low in the midline, no rebound or rigidity, no distension.",
    local(LOWER, "Soft, no rigidity, no distension.", "Abdomen is soft, mildly tender low in the midline, no rebound or rigidity, no distension.", "all")],
  ["Soft, only mildly tender to palpation in all four quadrants, no rigidity, no rebound.",
    diffuse("Soft, no rigidity.", "Soft, only mildly tender to palpation, no rigidity, no rebound.", "all")],
  ["Tender to palpation in the right upper quadrant, she winces and stops breathing in when you push there.",
    local(["ruq"], "Soft.", "Tender to palpation in the right upper quadrant, she winces and stops breathing in when you push there.")],
  ["Tender and guarded in the lower abdomen, worse on the right, with rebound.",
    local(LOWER, "Guarded.", "Tender and guarded in the lower abdomen, worse on the right, with rebound.")],
  ["Rigid and tender throughout, tense to palpation, the uterus itself feels board-like.",
    diffuse("Rigid, tense to palpation, the uterus itself feels board-like.", "Rigid and tender throughout, tense to palpation, the uterus itself feels board-like.", "deep")],
  ["Soft, non-tender, no rigidity, the uterus is relaxed between contractions, and she reports none.",
    diffuse("Soft, no rigidity, the uterus is relaxed between contractions, and she reports none.",
      "Soft, non-tender, no rigidity, the uterus is relaxed between contractions, and she reports none.", "all", { benign: true })],
  ["Tender in the right lower quadrant, no rigidity, no rebound, she guards but the exam is otherwise unremarkable.",
    local(["rlq"], "No rigidity, she guards.", "Tender in the right lower quadrant, no rigidity, no rebound, she guards but the exam is otherwise unremarkable.")],
  ["Mildly tender in the lower left quadrant, no rigidity, some free fluid feel to the exam but nothing dramatic.",
    local(["llq"], "Soft, no rigidity.", "Mildly tender in the lower left quadrant, no rigidity, some free fluid feel to the exam but nothing dramatic.")],
  ["A tender, pulsatile mass is palpable in the mid-abdomen.",
    diffuse("Soft.", "A tender, pulsatile mass is palpable in the mid-abdomen.", "deep")],
  ["Tender in the epigastrium, some voluntary guarding, no rigidity or rebound.",
    local(UPPER, "Some voluntary guarding, no rigidity.", "Tender in the epigastrium, some voluntary guarding, no rigidity or rebound.")],
  ["Visibly distended, tympanic to percussion, diffusely tender but soft, high-pitched bowel sounds.",
    diffuse("Visibly distended, soft.", "Visibly distended, tympanic to percussion, diffusely tender but soft, high-pitched bowel sounds.", "deep")],
  ["Soft but diffusely tender, and the vomit in the basin is clearly blood-streaked.",
    diffuse("Soft, and the vomit in the basin is clearly blood-streaked.", "Soft but diffusely tender, and the vomit in the basin is clearly blood-streaked.", "deep")],
  ["Soft, diffusely tender to palpation, no rigidity yet.",
    diffuse("Soft, no rigidity yet.", "Soft, diffusely tender to palpation, no rigidity yet.", "deep")],
]);

export const hasSplit = (say) => SPLITS.has(dedash(say));

// Text the source has no row for is reported whole in every quadrant, so it is
// never cut into something it did not say. verifyZth2Palpation.mjs fails on any
// scenario override that lands here.
function splitFor(say) {
  return SPLITS.get(say) || diffuse(say, say, "all");
}

export function quadrantText(source, q, depth) {
  const sp = splitFor(dedash(source.say));
  const t = sp.at.includes(q) ? sp[depth] : sp.rest[depth];
  return sp.plus && sp.plus.at.includes(q) ? `${t} ${sp.plus.text}` : t;
}

// Deepest press per quadrant.
export function examined(presses) {
  const out = {};
  for (const p of presses || []) {
    if (!QUADRANTS.includes(p?.q) || (p.depth !== "light" && p.depth !== "deep")) continue;
    if (out[p.q] !== "deep") out[p.q] = p.depth;
  }
  return out;
}

// What gets logged and charted: pressed quadrants only. A deep exam of all
// four is the source result itself. Nothing pressed: null.
export function palpationReport(source, presses) {
  if (!source?.say) return null;
  const seen = examined(presses);
  const pressed = QUADRANTS.filter((q) => seen[q]);
  if (!pressed.length) return null;
  const clean = Object.fromEntries(Object.entries(source).map(([k, x]) => [k, dedash(x)]));
  if (QUADRANTS.every((q) => seen[q] === "deep")) return clean;

  const sp = splitFor(clean.say);
  const groups = new Map();
  for (const q of pressed) {
    const t = quadrantText(source, q, seen[q]);
    groups.set(t, [...(groups.get(t) || []), QUADRANT_NAMES[q]]);
  }
  const body = [...groups].map(([t, names]) => `${names.join(", ")}: ${t}`).join(" ");
  const found = pressed.filter((q) => sp.at.includes(q) || sp.plus?.at.includes(q));
  const earned = sp.evid === "any" ? found.length > 0
    : sp.evid === "deep" ? found.some((q) => sp.at.includes(q) && seen[q] === "deep")
    : false;
  return {
    say: body,
    find: `Abdomen. ${body}`,
    kind: found.length && !sp.benign ? clean.kind || "obs" : "obs",
    ...(earned && clean.evid ? { evid: clean.evid } : {}),
  };
}
