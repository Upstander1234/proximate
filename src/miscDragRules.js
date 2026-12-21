// Pure rules for the knob, roller-clamp and slide controls that replaced the
// last percent sliders (ProcMinigame, HangMinigame, MonitorScreenMinigame),
// and for reading a free-text pupil exam (PupilMinigame). No React, no DOM.

// id: {min, max, step, label}. Step sizes keep every pass/fail threshold the
// minigames use reachable on both sides at every assist tolerance
// (assistToleranceMult 0.65 / 1 / 1.6):
//   energy: cardioversion fails below 30/tol J (46.2, 30, 18.75); 5 J detents
//     give 45/50, 25/30, 15/20, and the starting 100 J is a detent.
//   paceMa: capture needs 50/tol mA (76.9, 50, 31.25); 5 mA detents give
//     75/80, 45/50, 30/35.
//   o2Flow 1 L/min (cannula 2-6, NRB 10-15), cpap 1 cmH2O (3, 12),
//   drip 1 gtt/min or 1 mL/h: every integer threshold is a detent.
export const DIALS = {
  energy:   { min: 0,  max: 200, step: 5, label: "Energy selector" },
  paceRate: { min: 40, max: 120, step: 5, label: "Pacing rate knob" },
  paceMa:   { min: 0,  max: 140, step: 5, label: "Pacing current knob" },
  o2Flow:   { min: 0,  max: 15,  step: 1, label: "Oxygen flow knob" },
  cpap:     { min: 0,  max: 20,  step: 1, label: "Pressure knob" },
  dripFluid:{ min: 0,  max: 250, step: 1, label: "Roller clamp" },
  dripPump: { min: 0,  max: 300, step: 1, label: "Pump rate knob" },
  dripOther:{ min: 0,  max: 100, step: 1, label: "Roller clamp" },
};

// Pixels of vertical pointer travel per detent. No anchor: chosen so a full
// 0-200 J sweep (40 detents) fits in one comfortable drag.
export const PX_PER_DETENT = 6;

// Clamp to min..max and round to the dial's step (anchored at min).
export function snap(id, v) {
  const d = DIALS[id];
  if (!d || !Number.isFinite(v)) return d ? d.min : v;
  const stepped = d.min + Math.round((v - d.min) / d.step) * d.step;
  return Math.max(d.min, Math.min(d.max, stepped));
}

// Drag up raises: dy is upward pointer travel in px since the grab (start is
// the value at the grab). One detent per PX_PER_DETENT px.
export function dialFromDrag(id, start, dy) {
  const d = DIALS[id];
  if (!d) return start;
  return snap(id, start + Math.trunc(dy / PX_PER_DETENT) * d.step);
}

// Arrow keys move one detent; PageUp/PageDown move 10 units (at least one
// detent); Home/End jump to min/max. Any other key leaves the value alone.
export function dialFromKey(id, v, key) {
  const d = DIALS[id];
  if (!d) return v;
  const page = Math.max(d.step, Math.round(10 / d.step) * d.step);
  switch (key) {
    case "ArrowUp": case "ArrowRight": return snap(id, v + d.step);
    case "ArrowDown": case "ArrowLeft": return snap(id, v - d.step);
    case "PageUp": return snap(id, v + page);
    case "PageDown": return snap(id, v - page);
    case "Home": return d.min;
    case "End": return d.max;
    default: return v;
  }
}

// Drawn objects dragged along their own axis (needle, tube, balloon,
// catheter, probe, breath): new 0..1 position from the start position, the
// pointer travel along the axis and the axis length, clamped.
export function dragDepth(start, delta, span) {
  if (!(span > 0)) return Math.max(0, Math.min(1, start));
  return Math.max(0, Math.min(1, start + delta / span));
}

// Keyboard for the same drawn objects: arrows 1 %, PageUp/PageDown 10 %.
export function depthFromKey(v, key) {
  const d = { ArrowUp: 0.01, ArrowRight: 0.01, ArrowDown: -0.01, ArrowLeft: -0.01, PageUp: 0.1, PageDown: -0.1 }[key];
  if (key === "Home") return 0;
  if (key === "End") return 1;
  if (d == null) return v;
  return Math.max(0, Math.min(1, Math.round((v + d) * 100) / 100));
}

// ---------------------------------------------------------------- pupils ---

// Fallback eyes for a bare key, matching pupilState's own classification
// (src/physio/pupils.js): blown = >= 1.5 mm difference with the large side
// sluggish-to-fixed, pinpoint avg <= 2.2 mm, dilated avg >= 6 mm, sluggish
// react < 0.6, fixed = arrest, 7.5 mm and react 0.
const KEY_EYES = {
  perrl:    { L: { mm: 3.5, react: 1 },   R: { mm: 3.5, react: 1 } },
  sluggish: { L: { mm: 4,   react: 0.3 }, R: { mm: 4,   react: 0.3 } },
  blown:    { L: { mm: 7.5, react: 0.1 }, R: { mm: 3.5, react: 1 } },
  pinpoint: { L: { mm: 1.5, react: 1 },   R: { mm: 1.5, react: 1 } },
  dilated:  { L: { mm: 6.5, react: 1 },   R: { mm: 6.5, react: 1 } },
  fixed:    { L: { mm: 7.5, react: 0 },   R: { mm: 7.5, react: 0 } },
};

// pupilState's own cut points: <= 2.2 mm small, >= 6 mm large; react >= 0.6
// reacts normally; react 0 (arrest) or the ICP/hypothermia floor (<= 0.05) is
// fixed; anything between is sluggish.
const sizeClass = (mm) => (mm <= 2.2 ? "small" : mm >= 6 ? "large" : "normal");
const reactClass = (r) => (r >= 0.6 ? "reactive" : r <= 0.05 ? "fixed" : "sluggish");

// What the free text states. Every field is null when not stated.
export function parsePupils(text) {
  let t = ` ${String(text || "").toLowerCase().replace(/[^a-z0-9.]+/g, " ").replace(/\s+/g, " ")} `;
  const f = { equal: null, sizes: new Set(), mm: [], react: new Set(), bigSide: null };
  const has = (re) => re.test(t);
  const cut = (re) => { t = t.replace(re, " "); };

  if (has(/\bperrla?\b/)) { f.equal = true; f.sizes.add("normal"); f.react.add("reactive"); cut(/\bperrla?\b/g); }

  for (const m of t.matchAll(/(\d+(?:\.\d+)?)\s*(?:mm|millimet(?:er|re)s?)\b/g)) f.mm.push(parseFloat(m[1]));

  // Which side is bigger, if named (patient's left/right).
  const big = /\b(left|right)\b(?: \w+){0,2} (?:bigger|larger|dilated|blown|wider)\b/.exec(t);
  const small = /\b(left|right)\b(?: \w+){0,2} (?:smaller|constricted|pinpoint)\b/.exec(t);
  if (big) f.bigSide = big[1] === "left" ? "L" : "R";
  else if (small) f.bigSide = small[1] === "left" ? "R" : "L";

  // Reactivity, negations first so "not reactive" never reads as reactive.
  const NEG = /\b(?:not|non|un|no|doesn t|don t|dont|doesnt|does not|do not|did not|didn t)\s?(?:reactive|reacting|react|reacts|responsive|response|responding|reaction)\b/g;
  if (has(NEG) || has(/\b(?:nonreactive|unreactive|nonresponsive|unresponsive)\b/) || has(/\bfixed\b/)) f.react.add("fixed");
  cut(NEG); cut(/\b(?:nonreactive|unreactive|nonresponsive|unresponsive)\b/g);
  const SLOW = /\b(?:not brisk|not briskly|sluggish|sluggishly|slow|slowly|delayed|lazy)\b/g;
  if (has(SLOW)) f.react.add("sluggish");
  cut(SLOW);
  // "slow to react", "reacts sluggishly": a bare react verb next to a slow or
  // fixed word is not a separate claim of a normal reaction; brisk always is.
  if (has(/\b(?:brisk|briskly)\b/) ||
    (f.react.size === 0 && has(/\b(?:reactive|reacting|reacts|react|responsive|constricts|constricting)\b/))) f.react.add("reactive");

  // Equality.
  const UNEQ = /\b(?:unequal|anisocoria|anisocoric|asymmetric|asymmetrical|uneven|not equal|not the same|different sizes?|one (?:is )?(?:bigger|larger|blown|dilated))\b/g;
  if (has(UNEQ) || f.bigSide) f.equal = false;
  cut(UNEQ);
  const blownOne = has(/\bblown\b/) && !has(/\b(?:both|bilateral|bilaterally)\b/);
  if (blownOne) f.equal = false;
  if (f.equal !== false && has(/\b(?:equal|symmetric|symmetrical|same size|equally)\b/)) f.equal = true;

  // Size words ("not dilated" / "not constricted" read as normal size).
  if (has(/\bnot (?:dilated|large|constricted|small|pinpoint)\b/)) { f.sizes.add("normal"); cut(/\bnot (?:dilated|large|constricted|small|pinpoint)\b/g); }
  if (has(/\b(?:pinpoint|pin point|constricted|constrict|miotic|miosis|small|tiny)\b/)) f.sizes.add("small");
  if (has(/\b(?:dilated|dilate|large|big|mydriatic|mydriasis|wide|blown)\b/)) f.sizes.add("large");
  if (has(/\b(?:normal|midsize|mid size|average|medium)\b/)) f.sizes.add("normal");

  f.recognized = f.equal !== null || f.sizes.size > 0 || f.mm.length > 0 || f.react.size > 0;
  return f;
}

// {ok, recognized}. ps is pupilState(pat, v) ({key, L:{mm,react}, R:{mm,react}})
// or a bare {key}. ok needs every stated feature to be true AND the features
// that define the finding to be stated: pinpoint/dilated need a size, sluggish
// a reactivity, fixed both reactivity and size, blown the inequality, perrl
// equality and reactivity.
export function matchPupils(text, ps) {
  const f = parsePupils(text);
  if (!f.recognized || !ps) return { ok: false, recognized: f.recognized };
  const key = ps.key in KEY_EYES ? ps.key : "perrl";
  const L = ps.L || KEY_EYES[key].L, R = ps.R || KEY_EYES[key].R;
  const equal = Math.abs(L.mm - R.mm) < 1.5;
  const eyes = equal ? [{ mm: (L.mm + R.mm) / 2, react: Math.max(L.react, R.react) }] : [L, R];

  let wrong = false;
  if (f.equal !== null && f.equal !== equal) wrong = true;
  if (f.bigSide && (equal || (f.bigSide === "L") !== (L.mm > R.mm))) wrong = true;
  for (const mm of f.mm) if (!eyes.some((e) => Math.abs(e.mm - mm) <= 1.5)) wrong = true;
  for (const s of f.sizes) if (!eyes.some((e) => sizeClass(e.mm) === s)) wrong = true;
  for (const r of f.react) if (!eyes.some((e) => reactClass(e.react) === r)) wrong = true;

  const size = f.sizes.size > 0 || f.mm.length > 0, react = f.react.size > 0;
  const need = {
    perrl: f.equal === true && react,
    sluggish: react,
    blown: f.equal === false,
    pinpoint: size,
    dilated: size,
    fixed: react && size,
  }[key];
  return { ok: !wrong && !!need, recognized: true };
}
