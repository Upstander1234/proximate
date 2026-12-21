// Z3 misc: the knob / roller-clamp / slide rules that replaced the last range
// sliders (ProcMinigame, HangMinigame, MonitorScreenMinigame), the free-text
// pupil reader, and source checks on the four minigames. Imports the real
// rule module; nothing here reimplements it.
import { readFileSync } from "node:fs";
import { DIALS, PX_PER_DETENT, snap, dialFromDrag, dialFromKey, dragDepth, depthFromKey, matchPupils } from "../miscDragRules.js";
import { pupilState } from "../physio/pupils.js";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

// ---- snap: clamps both ends, rounds to the step, silent on a valid value
ok(snap("energy", 250) === 200, "snap clamps at max");
ok(snap("energy", -10) === 0, "snap clamps at min");
ok(snap("energy", 102) === 100 && snap("energy", 103) === 105, "snap rounds to the 5 J detent");
ok(snap("energy", 100) === 100, "snap leaves a detent alone");
ok(snap("paceRate", 10) === 40 && snap("paceRate", 72) === 70, "snap respects a nonzero min");
ok(snap("o2Flow", 7.4) === 7, "snap rounds a 1 L/min dial");

// ---- drag: up raises, down lowers, small travel does nothing, clamps
ok(dialFromDrag("energy", 100, PX_PER_DETENT) === 105, "drag up one detent raises");
ok(dialFromDrag("energy", 100, -PX_PER_DETENT * 2) === 90, "drag down two detents lowers");
ok(dialFromDrag("energy", 100, PX_PER_DETENT - 1) === 100, "drag under one detent does nothing");
ok(dialFromDrag("energy", 100, 10000) === 200 && dialFromDrag("energy", 100, -10000) === 0, "drag clamps both ends");
ok(dialFromDrag("dripFluid", 0, PX_PER_DETENT * 31) === 31, "drip drag is one gtt per detent");

// ---- keys: move by a detent, page by 10, Home/End, clamps, ignores others
ok(dialFromKey("energy", 100, "ArrowUp") === 105 && dialFromKey("energy", 100, "ArrowRight") === 105, "arrow up/right raises one detent");
ok(dialFromKey("energy", 100, "ArrowDown") === 95 && dialFromKey("energy", 100, "ArrowLeft") === 95, "arrow down/left lowers one detent");
ok(dialFromKey("energy", 0, "ArrowDown") === 0 && dialFromKey("energy", 200, "ArrowUp") === 200, "arrows clamp");
ok(dialFromKey("energy", 100, "PageUp") === 110 && dialFromKey("energy", 100, "PageDown") === 90, "PageUp/PageDown move 10");
ok(dialFromKey("energy", 0, "PageDown") === 0 && dialFromKey("energy", 195, "PageUp") === 200, "Page keys clamp");
ok(dialFromKey("energy", 100, "Home") === 0, "Home goes to min");
ok(dialFromKey("energy", 0, "End") === 200, "End goes to max");
ok(dialFromKey("paceRate", 70, "Home") === 40, "Home honors a nonzero min");
ok(dialFromKey("energy", 100, "a") === 100 && dialFromKey("energy", 100, "Enter") === 100, "other keys do nothing");

// ---- depth slide: 0..1, clamped, drag and keys
ok(dragDepth(0.2, 60, 120) === 0.7, "depth drag moves by travel / span");
ok(dragDepth(0.5, 1000, 100) === 1 && dragDepth(0.5, -1000, 100) === 0, "depth drag clamps");
ok(dragDepth(0.4, 0, 100) === 0.4, "no travel, no change");
ok(depthFromKey(0.5, "ArrowRight") === 0.51 && depthFromKey(0.5, "ArrowLeft") === 0.49, "depth arrows move 1%");
ok(depthFromKey(0.5, "PageUp") === 0.6 && depthFromKey(0.95, "PageUp") === 1 && depthFromKey(0.05, "PageDown") === 0, "depth page keys move and clamp");
ok(depthFromKey(0.5, "Home") === 0 && depthFromKey(0.5, "End") === 1 && depthFromKey(0.5, "x") === 0.5, "depth Home/End, other keys ignored");

// ---- every dial threshold the minigames use is reachable on BOTH sides at
// every assist tolerance (procedureAssist: 0.65, 1, 1.6)
const detents = (id) => { const d = DIALS[id], out = []; for (let v = d.min; v <= d.max; v += d.step) out.push(v); return out; };
for (const tol of [0.65, 1, 1.6]) {
  const e = detents("energy");
  ok(e.some((v) => v < 30 / tol) && e.some((v) => v >= 30 / tol), `cardioversion energy threshold reachable both sides at tol ${tol}`);
  const m = detents("paceMa");
  ok(m.some((v) => v < 50 / tol) && m.some((v) => v >= 50 / tol), `pacing capture threshold reachable both sides at tol ${tol}`);
}
ok(detents("energy").includes(100), "energy detents include the 100 J start");
ok(detents("paceRate").includes(70), "pacing rate detents include the 70 start");
for (const [lo, hi] of [[2, 6], [10, 15]]) ok(detents("o2Flow").some((v) => v < lo) && detents("o2Flow").some((v) => v >= lo && v <= hi), `O2 flow ${lo}-${hi} reachable inside and below`);
ok(detents("o2Flow").some((v) => v > 6), "cannula flow above 6 reachable");
ok(detents("cpap").some((v) => v < 3) && detents("cpap").some((v) => v >= 3 && v <= 12) && detents("cpap").some((v) => v > 12), "CPAP 3 and 12 reachable both sides");
ok(detents("dripPump").includes(0) && detents("dripPump").includes(1), "pump zero and nonzero reachable");
ok(DIALS.dripFluid.step === 1 && DIALS.dripOther.step === 1, "drip dials hit every integer threshold");

// ---- matchPupils: 3+ wordings accepted per key, wrong / empty / gibberish rejected
const ACCEPT = {
  perrl: ["PERRL", "perrla", "Equal and reactive.", "equal, round, reactive to light", "3 mm equal and brisk"],
  sluggish: ["sluggish", "slow to react", "not brisk", "equal but sluggish"],
  blown: ["unequal", "one blown", "anisocoria", "left pupil larger, unequal", "left blown"],
  pinpoint: ["pinpoint", "constricted", "miotic", "1.5 mm"],
  dilated: ["dilated", "large", "mydriatic", "7 mm"],
  fixed: ["fixed and dilated", "nonreactive and dilated", "unreactive, 7 mm", "no response to light, both blown", "dilated, not reactive"],
};
const REJECT = {
  perrl: ["mydriatic", "pinpoint", "unequal", "sluggish", "equal", "fixed and dilated"],
  sluggish: ["brisk", "reactive", "fixed and dilated", "unequal"],
  blown: ["equal", "PERRL", "right blown", "both pupils equal and dilated"],
  pinpoint: ["dilated", "PERRL", "7 mm", "unequal"],
  dilated: ["pinpoint", "2 mm", "fixed and dilated", "unequal"],
  fixed: ["fixed", "PERRL", "reactive and dilated", "pinpoint", "sluggish"],
};
for (const [key, list] of Object.entries(ACCEPT)) {
  for (const w of list) ok(matchPupils(w, { key }).ok === true, `${key} accepts "${w}"`);
  for (const w of REJECT[key]) ok(matchPupils(w, { key }).ok === false, `${key} rejects "${w}"`);
  for (const b of ["", "   ", "asdfgh", "the patient is cold", null]) {
    const r = matchPupils(b, { key });
    ok(r.ok === false && r.recognized === false, `${key} rejects unrecognized ${JSON.stringify(b)}`);
  }
}
ok(matchPupils("banana", { key: "perrl" }).recognized === false, "gibberish is unrecognized");
ok(matchPupils("unequal", { key: "perrl" }).recognized === true, "a wrong finding is still recognized");
ok(matchPupils("3 millimeters, equal, reactive", { key: "perrl" }).ok, "millimeters spelled out");
ok(!matchPupils("6 mm equal and reactive", { key: "perrl" }).ok, "size off by more than 1.5 mm rejected");

// Against the live derivation, not only the bare-key fallback.
const healthy = pupilState({ consciousness: "awake", sao2: 98 }, { hr: 80 });
ok(healthy.key === "perrl" && matchPupils("PERRL", healthy).ok && !matchPupils("pinpoint", healthy).ok, "live healthy pupils read as PERRL");
const opioid = pupilState({ consciousness: "awake", sao2: 98, opioidMiosis: 1 }, { hr: 80 });
ok(opioid.key === "pinpoint" && matchPupils("pinpoint and reactive", opioid).ok && !matchPupils("dilated", opioid).ok, "live opioid pupils read as pinpoint");
const icpRight = pupilState({ consciousness: "coma", sao2: 98, icp: 40, strokeSide: "right" }, { hr: 80 });
ok(icpRight.key === "blown" && matchPupils("right pupil blown", icpRight).ok && !matchPupils("left pupil blown", icpRight).ok, "live blown pupil checks the named side");
const arrest = pupilState({ consciousness: "coma", sao2: 50 }, { hr: 0 });
ok(arrest.key === "fixed" && matchPupils("fixed and dilated", arrest).ok && !matchPupils("fixed", arrest).ok, "live arrest pupils need size and reactivity");

// ---- source checks
for (const f of ["ProcMinigame", "HangMinigame", "MonitorScreenMinigame"]) {
  const src = read(`../components/${f}.jsx`);
  ok(!/type="range"/.test(src), `${f} has no range input`);
  ok(!/\bSlider\b/.test(src), `${f} has no Slider helper`);
  ok(!/aim for/i.test(src), `${f} prints no "aim for" target`);
}
const mon = read("../components/MonitorScreenMinigame.jsx");
for (const attr of ['role="slider"', "tabIndex={0}", "aria-label=", "aria-valuenow=", "aria-valuemin=", "aria-valuemax=", "onKeyDown=", "setPointerCapture"]) {
  ok(mon.includes(attr), `Dial has ${attr}`);
}
const proc = read("../components/ProcMinigame.jsx");
for (const attr of ['role="slider"', "tabIndex={0}", "aria-label=", "onKeyDown=", "setPointerCapture"]) ok(proc.includes(attr), `Slide has ${attr}`);
ok(!/(Depth|Tube advanced|Needle angle|Balloon inflation|Catheter advanced|Tidal volume setting|Breath volume|Probe position)[^<\n]*%/.test(proc), "no percent readouts beside the slides");
for (const id of ["energy", "paceRate", "paceMa"]) ok(mon.includes(`<Dial id="${id}"`), `monitor uses the ${id} dial`);
for (const id of ["o2Flow", "cpap"]) ok(proc.includes(`<Dial id="${id}"`), `proc uses the ${id} dial`);
ok(read("../components/HangMinigame.jsx").includes('"dripFluid"'), "hang uses the drip dial");

const pupil = read("../components/PupilMinigame.jsx");
ok(!/CHOICES/.test(pupil), "PupilMinigame has no CHOICES");
for (const label of ["Equal and reactive", "Equal, sluggish", "Unequal, one blown", "Fixed and dilated", ">Pinpoint<", ">Dilated<", "ps.label", "st.label"]) {
  ok(!pupil.includes(label), `PupilMinigame shows no category label ${label}`);
}
ok(pupil.includes("What do you see?") && pupil.includes("<textarea") && pupil.includes('placeholder=""'), "PupilMinigame asks in free text with an empty placeholder");
ok(pupil.includes("seen.L && seen.R"), "both eyes must be lit before answering");
ok(pupil.includes("matchPupils(") && pupil.includes("You noted: \"${"), "PupilMinigame reads the answer with matchPupils and echoes it");
ok(!/doesn't match|misread|That matches/.test(pupil), "PupilMinigame never says right or wrong");

console.log(`verifyZ3Misc: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
