// Minigames: no printed answers, real indications, real technique.
// minigameRules.js is tested directly; the components are JSX, so their wiring
// to those helpers is checked on the source text.
import { readFileSync, readdirSync } from "node:fs";
import {
  HINTS, hasWound, canPlaceDressing, bleedingStartState, cardioversionBlock, ioJudge, gagResponse, airwayFit, cuffFit,
} from "../minigameRules.js";
import { physio, activePatient } from "../physiology.js";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const comp = (name) => read(`../components/${name}Minigame.jsx`);
const has = (src, needle, m) => ok(src.includes(needle), m || `missing: ${needle}`);
const lacks = (src, needle, m) => ok(!src.includes(needle), m || `still present: ${needle}`);
const app = read("../App.jsx");

// 1. No printed targets or answers; hints closed by default.
for (const [k, h] of Object.entries(HINTS)) ok(!/\d/.test(h) && !h.includes("—"), `hint ${k} has a digit or em dash`);
const files = readdirSync(new URL("../components/", import.meta.url)).filter((f) => f.endsWith("Minigame.jsx"));
const usedKeys = new Set();
for (const f of files) {
  const src = read(`../components/${f}`);
  for (const bad of ["aim for", "Aim for", "(about", "(grade {", "Set the C-E grip", "Measure:", "start low, about"]) lacks(src, bad, `${f}: ${bad}`);
  ok(!/(<Line>|line\(")[1-9]\. /.test(src), `${f} has a numbered coaching line`);
  for (const m of src.matchAll(/<HintToggle k="(\w+)"/g)) { usedKeys.add(m[1]); ok(!!HINTS[m[1]], `${f} uses unknown hint ${m[1]}`); }
}
for (const k of Object.keys(HINTS)) ok(usedKeys.has(k), `hint ${k} is never shown`);
for (const n of ["Access", "Airway", "BleedingControl", "Bp", "Bvm", "Device", "DrawUp", "GiveMed", "Glucometer", "Hang", "MonitorScreen", "Proc", "Splint"]) {
  if (n !== "Airway") has(comp(n), "<HintToggle k=", `${n} does not render HintToggle`);
}
const toggle = comp("HintToggle");
has(toggle, "useState(null)", "hint toggle starts closed");
has(toggle, "open && ", "hint text renders only when open");
for (const n of ["BleedingControl", "Proc", "Splint", "Hang"]) lacks(comp(n), "lo != null", `${n} Bar still draws a target band`);
lacks(comp("Bvm"), "left: `${VOL_LO", "BVM volume band still drawn");
has(comp("Bvm"), "VOL_LO", "BVM success check kept");

// 2. Cardioversion needs pads, a treatable rhythm and a pulse.
const v = (rhythm, co = 4) => ({ rhythm, _cv: { co } });
ok(cardioversionBlock(v("afib"), false), "no pads blocks");
ok(cardioversionBlock(v("afib"), undefined), "undefined pads blocks");
ok(cardioversionBlock(null, true), "no vitals blocks");
for (const r of ["sinus", "VF", "torsades", "PEA", "asystole"]) ok(cardioversionBlock(v(r), true), `${r} blocks`);
ok(cardioversionBlock(v("VT", 0), true), "pulseless VT blocks");
for (const r of ["svt", "afib", "flutter", "VT"]) ok(cardioversionBlock(v(r), true) === null, `${r} with a pulse allowed`);
const mon = comp("MonitorScreen");
has(mon, "cardioversionBlock(now, padsOn)", "monitor does not call cardioversionBlock");
has(mon, "const block = blockNow();", "monitor does not gate the screen");
has(mon, "blockNow() ? fail(blockNow())", "monitor does not re-check at delivery");
has(app, "padsOn={g.padsOn||g.devices?.pads}", "App does not pass padsOn");

// 3. Held IO pressure.
const T = 0.2, D = 0.55, B = 0.08;
ok(ioJudge(0, 0.01, T, D, B) === "shallow", "a tap is shallow");
ok(ioJudge(0, D, T, D, B) === "success", "in band");
ok(ioJudge(0, D + B + 0.01, T, D, B) === "through", "past band");
ok(ioJudge(0.5, D, T, D, B) === "landmark", "off landmark");
const acc = comp("Access");
has(acc, "setFlash(ioJudge(offset, depth, landmarkTol, popDepth, popBand))", "Access does not call ioJudge");
has(acc, "onPointerDown={() => setIoPressing(true)}", "no press-and-hold");
has(acc, "onPointerLeave={() => setIoPressing(false)}", "leave does not stop the driver");
has(acc, "return () => clearInterval(iv);\n  }, [ioPressing, flash]);", "IO timer not cleared");
lacks(acc, "value={depth} onChange={setDepth}", "IO depth is still a slider");

// 4. No wound on an uninjured limb.
const hurt = { woundBleedByLocation: { legR: 0.12 }, activeBleedRate: 0.12 };
ok(hasWound(hurt, "legR"), "wounded limb");
ok(!hasWound(hurt, "armL"), "other limb");
ok(!hasWound({ woundBleedByLocation: {}, activeBleedRate: 0 }, "legR"), "healthy");
ok(hasWound({ woundBleedByLocation: {}, activeBleedRate: 0.05 }, "legR"), "bleeding with no location");
const real = (scen) => { const s = { scen, t: 0, doses: [] }; physio(s); return activePatient(s); };
const faller = real("fall"), healthy = real("baseline");
ok(hasWound(faller, "legR") && !hasWound(faller, "armL"), "real fall patient: right leg only");
ok(!hasWound(healthy, "legR"), "real healthy patient has no wound");
const bc = comp("BleedingControl");
has(bc, "useState(() => hasWound(pat, site))", "Bleeding does not call hasWound");
has(bc, "if (!wounded) return", "no intact-skin branch");
has(bc, "You expose the area. The skin is intact.");

// 5. Dressing guard.
ok(!canPlaceDressing(""), "empty dressing");
ok(canPlaceDressing("gauze"), "gauze");
has(bc, "canPlaceDressing(dressing) && (dressing ===", "click handler unguarded");
has(bc, 'cursor: "not-allowed"', "disabled style");
ok(!/<button style=\{(GO|DANGER)\} disabled/.test(bc), "a disabled button still looks enabled");

// 6. Tourniquet goes straight to the tourniquet.
ok(bleedingStartState("tq", true) === "tourniquet", "tq on a limb");
ok(bleedingStartState("tq", false) === "dressing", "tq off a limb");
ok(bleedingStartState("directPressure", true) === "dressing", "direct pressure");
ok(bleedingStartState("pack", true) === "dressing", "pack");
has(bc, "bleedingStartState(entry, isLimb)", "Bleeding does not call bleedingStartState");
has(bc, 'useState(straightToTq ? "tq" : "")');
has(bc, 'useState(straightToTq ? "one" : "")');
has(app, "entry={g.accessMinigame.action?.id}", "App does not pass entry");

// 7. Gag reflex is observed, not explained.
const awake = gagResponse({ consciousness: "awake" }), missing = gagResponse({}), out = gagResponse({ consciousness: "unresponsive" });
ok(awake.gags && missing.gags && !out.gags, "awake rule");
ok(awake.text !== out.text, "reactions differ");
for (const r of [awake, out]) ok(!/OPA|NPA|SGA|ETT|airway/i.test(r.text), "reaction names a device");
const proc = comp("Proc");
has(proc, "setGag(gagResponse(pat).text)", "no tongue touch");
has(proc, "gagResponse(pat).gags ? fail(", "insertion ignores the gag");
lacks(proc, "needs an NPA");
lacks(proc, "needs 10 to 15");
ok(airwayFit(0, 1) !== airwayFit(1, 1) && airwayFit(2, 1) !== airwayFit(1, 1), "airway fit differs by size");
ok(cuffFit("child", "adult") !== cuffFit("adult", "adult") && cuffFit("large", "adult") !== cuffFit("adult", "adult"), "cuff fit differs by size");
has(proc, "airwayFit(sizes.indexOf(adjSize), needIdx)");
has(comp("Device"), "cuffFit(size, rightCuff)");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
