// Medical Menu indication split (src/indications.js). Plain node, real action
// ids from actions.js (LIB + PROC_ACTS). Two-sided: each rule is checked where
// it should fire and where it should stay quiet. Exits non-zero on failure.
import { LIB, PROC_ACTS } from "../actions.js";
import { actionIndicated, splitByIndication, declareDeathIndicated, buildIndicationCtx } from "../indications.js";

let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) pass++; else { fail++; console.log("FAIL:", msg); } };

const ALL = [...LIB, ...PROC_ACTS];
const ids = new Set(ALL.map((a) => a.id));
const act = (id, region) => {
  const a = ALL.find((x) => x.id === id && (!region || x.region === region));
  if (!a) throw new Error(`no action ${id}@${region || "*"} in actions.js`);
  return a;
};
// Every id this test names must be real.
for (const id of ["cpr", "lucas", "aedAnalyze", "aedShock", "defib", "cardiovert", "pacing", "valsalva", "icdMagnet",
  "bvm", "opa", "npa", "ett", "sga", "cric", "laryngoscopy", "abdThrust", "o2nrb", "cpap", "tq", "pack",
  "directPressure", "splint", "traction", "fetalHeartTones", "fundalMassage", "io", "iv", "loc", "carotid",
  "radR", "lungs", "heart", "pupils", "chestSeal", "needleD", "reboa", "paCath", "artLine", "warm", "activeCooling"])
  ok(ids.has(id), `action id ${id} exists in actions.js`);

const state = (over = {}) => ({ done: {}, exposed: {}, vitals: {}, evidence: [], devices: {}, accessAttempts: {},
  patient: { sex: "male", seizing: false, airwayFluid: 0, ageProfile: { age: 45 } }, ...over });
const ctxOf = ({ s = state(), v = { _cons: "awake", rr: 16, hr: 80, sbp: 124, rhythm: "sinus" }, SC = { title: "Male, 40s. Feels unwell." },
  wounds = {}, fbao = false, ageYears = 45 } = {}) => buildIndicationCtx({ s, v, SC, wounds, fbao, ageYears });
const shown = (id, ctx, region) => actionIndicated(act(id, region), ctx);

// 1. Awake healthy adult.
{
  const c = ctxOf();
  for (const id of ["cpr", "lucas", "aedAnalyze", "defib", "cardiovert", "pacing", "bvm", "opa", "ett", "cric",
    "o2nrb", "cpap", "io", "paCath", "reboa", "fundalMassage", "fetalHeartTones", "icdMagnet", "warm"])
    ok(!shown(id, c), `awake healthy: ${id} under More`);
  for (const id of ["loc", "carotid", "radR", "pupils", "lungs", "heart", "iv"])
    ok(shown(id, c), `awake healthy: ${id} shown`);
  ok(!shown("tq", c, "legR"), "awake healthy: right leg tq under More");
  ok(!declareDeathIndicated(c), "awake healthy: declare death under More");
  ok(actionIndicated({ id: "undress_torso", region: "torso", tab: "procedures" }, c), "exposure prep always shown");
  ok(actionIndicated({ id: "stopCpr", region: "torso", tab: "procedures" }, c), "stop compressions always shown");
}

// 2. Unresponsive, apneic.
{
  const c = ctxOf({ v: { _cons: "unconscious", rr: 0, hr: 0, sbp: 0, rhythm: "VF" } });
  for (const id of ["cpr", "aedAnalyze", "defib", "bvm", "opa", "io", "o2nrb"]) ok(shown(id, c), `unresponsive apneic: ${id} shown`);
  ok(!shown("cardiovert", c), "unresponsive apneic, no monitor: cardiovert under More (rhythm unseen)");
  ok(!shown("cric", c), "unresponsive apneic, no failed airway: cric under More");
  ok(shown("cric", ctxOf({ s: state({ accessAttempts: { "ett@head": 2 } }), v: { _cons: "unconscious", rr: 0 } })),
    "failed ETT: cric shown");
  // Unresponsive but breathing normally: no compressions until something says no pulse.
  const breathing = ctxOf({ v: { _cons: "unconscious", rr: 14 } });
  ok(!shown("cpr", breathing), "unresponsive breathing 14: cpr under More");
  ok(shown("opa", breathing), "unresponsive breathing 14: opa shown (reduced LOC)");
}

// 2b. Compressions for an obstructed airway or a slow child, from what is seen.
{
  ok(shown("cpr", ctxOf({ v: { _cons: "unconscious", rr: 10 }, fbao: true })), "unresponsive choking: cpr shown");
  ok(!shown("cpr", ctxOf({ v: { _cons: "awake", rr: 10 }, fbao: true })), "awake choking: cpr under More");
  ok(shown("abdThrust", ctxOf({ v: { _cons: "awake", rr: 10 }, fbao: true })), "awake choking: abdominal thrusts shown");
  ok(!shown("abdThrust", ctxOf({ fbao: true, s: state({ cleared: 1 }) })), "cleared airway: abdominal thrusts under More");
  const kid = (hr) => ctxOf({ s: state({ vitals: { HR: { value: String(hr), at: 3 } } }), v: { _cons: "drowsy", rr: 14 }, ageYears: 4 });
  ok(shown("cpr", kid(50)), "drowsy 4-year-old, charted HR 50: cpr shown");
  ok(!shown("cpr", kid(110)), "drowsy 4-year-old, charted HR 110: cpr under More");
}

// 3. Visible leg bleed: that leg's tq shown, the others not; covered leg = not seen.
{
  const wounds = { legR: { type: "laceration", severity: "severe" } };
  const c = ctxOf({ s: state({ exposed: { legR: 1 } }), wounds });
  ok(shown("tq", c, "legR"), "exposed right leg wound: legR tq shown");
  ok(shown("pack", c, "legR"), "exposed right leg wound: legR pack shown");
  for (const r of ["legL", "armR", "armL"]) ok(!shown("tq", c, r), `exposed right leg wound: ${r} tq under More`);
  const covered = ctxOf({ wounds });
  ok(!shown("tq", covered, "legR"), "covered right leg wound: tq under More (body-map rule)");
}

// 4. Rhythm gates, with and without leads.
{
  const svt = { _cons: "awake", rr: 18, hr: 180, sbp: 100, rhythm: "svt" };
  const noLeads = ctxOf({ v: svt });
  ok(!shown("cardiovert", noLeads) && !shown("valsalva", noLeads), "SVT with nothing attached: cardiovert/valsalva under More");
  const leads = ctxOf({ s: state({ leadsOn: 1, devices: { leads: { at: 0 } }, vitals: { HR: { value: "180", at: 5 } } }), v: svt });
  ok(shown("cardiovert", leads), "SVT on leads: cardiovert shown");
  ok(shown("valsalva", leads), "SVT on leads: valsalva shown");
  ok(!shown("pacing", leads), "SVT on leads: pacing under More");
  ok(!shown("cpr", leads), "SVT on leads, awake: cpr under More");
  const chb = ctxOf({ s: state({ padsOn: 1, devices: { pads: { at: 0 } }, vitals: { HR: { value: "34", at: 5 } } }),
    v: { _cons: "awake", rr: 16, hr: 34, sbp: 80, rhythm: "chb" } });
  ok(shown("pacing", chb), "CHB on pads: pacing shown");
  ok(!shown("cardiovert", chb), "CHB on pads: cardiovert under More");
  const vfPads = ctxOf({ s: state({ padsOn: 1, devices: { pads: { at: 0 } } }), v: { _cons: "unconscious", rr: 14, rhythm: "VF" } });
  ok(shown("defib", vfPads) && shown("cpr", vfPads), "VF on pads: defib and cpr shown");
}

// 5. Obstetric vs adult male.
{
  const male = ctxOf();
  ok(!shown("fundalMassage", male) && !shown("fetalHeartTones", male), "adult male: obstetric rows under More");
  const preg = ctxOf({ s: state({ patient: { sex: "female", ageProfile: { age: 28 }, _pregnancy: { gestation: 36 } } }),
    SC: { title: "Female, 20s. Abdominal pain." }, ageYears: 28 });
  ok(shown("fundalMassage", preg) && shown("fetalHeartTones", preg), "visibly pregnant (36 wk): obstetric rows shown");
  const told = ctxOf({ s: state({ patient: { sex: "female", ageProfile: { age: 30 } } }),
    SC: { title: "Female, 30s. In labor, contractions two minutes apart." }, ageYears: 30 });
  ok(shown("fetalHeartTones", told), "dispatch says labor: fetal heart tones shown");
  const early = ctxOf({ s: state({ patient: { sex: "female", ageProfile: { age: 26 }, _pregnancy: { gestation: 7 } } }),
    SC: { title: "Female, 20s. Fainted." }, ageYears: 26 });
  ok(!shown("fetalHeartTones", early), "7-week pregnancy nobody can see or was told of: under More (no diagnosis leak)");
}

// 6. shown + more equals the input, order preserved, for every context above.
for (const c of [ctxOf(), ctxOf({ v: { _cons: "coma", rr: 0 } }),
  ctxOf({ s: state({ exposed: { legR: 1 } }), wounds: { legR: { type: "laceration" } } })]) {
  for (const region of ["head", "neck", "torso", "abdo", "armR", "armL", "legR", "legL"]) {
    const input = ALL.filter((a) => a.region === region);
    const { shown: s1, more: m1 } = splitByIndication(input, c);
    ok(s1.length + m1.length === input.length, `${region}: nothing dropped`);
    const merged = input.filter((a) => s1.includes(a) || m1.includes(a));
    ok(merged.length === input.length && s1.every((a, i, arr) => i === 0 || input.indexOf(arr[i - 1]) < input.indexOf(a))
      && m1.every((a, i, arr) => i === 0 || input.indexOf(arr[i - 1]) < input.indexOf(a)), `${region}: order preserved`);
  }
}

// 7. Declare death both ways.
{
  ok(!declareDeathIndicated(ctxOf({ v: { _cons: "unconscious", rr: 0 } })), "unresponsive apneic, pulse not checked: declare death under More");
  const checked = ctxOf({ s: state({ evidence: ["No central pulse."], done: { carotid: { at: 10 } } }), v: { _cons: "unconscious", rr: 0 } });
  ok(declareDeathIndicated(checked), "unresponsive, carotid found absent: declare death shown");
  const recovered = ctxOf({ s: state({ evidence: ["No central pulse."], done: { carotid: { at: 40 } }, vitals: { HR: { value: "72", at: 52 } } }),
    v: { _cons: "unconscious", rr: 0 } });
  ok(!declareDeathIndicated(recovered), "later carotid check found a pulse: declare death under More");
  const asys = ctxOf({ s: state({ leadsOn: 1, devices: { leads: { at: 0 } } }), v: { _cons: "unconscious", rr: 0, rhythm: "asystole" } });
  ok(declareDeathIndicated(asys), "asystole on leads: declare death shown");
  ok(!declareDeathIndicated(ctxOf({ s: state({ evidence: ["No central pulse."], done: { carotid: { at: 1 } } }) })),
    "awake patient: declare death under More whatever the evidence says");
  ok(declareDeathIndicated(ctxOf({ s: state({ evidence: ["Rigor mortis established — obvious death."] }), v: { _cons: "coma", rr: 0 } })),
    "obvious death found: declare death shown");
}

// 8. NO LEAK: true pulse, pressure, rhythm without a monitor, and ptx change nothing.
{
  const key = (c) => {
    const out = [];
    for (const region of ["head", "neck", "torso", "abdo", "armR", "armL", "legR", "legL"]) {
      const { shown: s1 } = splitByIndication(ALL.filter((a) => a.region === region), c);
      out.push(region + ":" + s1.map((a) => a.id).join(","));
    }
    return out.join("|") + "|death:" + declareDeathIndicated(c);
  };
  const pairs = [
    [{ _cons: "unconscious", rr: 0, hr: 80, sbp: 120, rhythm: "sinus" }, { _cons: "unconscious", rr: 0, hr: 0, sbp: 0, rhythm: "VF" }],
    [{ _cons: "awake", rr: 16, hr: 80, sbp: 124, rhythm: "sinus" }, { _cons: "awake", rr: 16, hr: 190, sbp: 70, rhythm: "VT" }],
    [{ _cons: "drowsy", rr: 20, hr: 90, sbp: 110, rhythm: "sinus" }, { _cons: "drowsy", rr: 20, hr: 35, sbp: 55, rhythm: "chb" }],
  ];
  for (const [a, b] of pairs) {
    const sA = state({ exposed: { torso: 1 }, patient: { sex: "male", ageProfile: { age: 45 }, ptx: null } });
    const sB = state({ exposed: { torso: 1 }, patient: { sex: "male", ageProfile: { age: 45 }, ptx: "tptx" } });
    ok(key(ctxOf({ s: sA, v: a })) === key(ctxOf({ s: sB, v: b })),
      `no leak: hidden ${a.rhythm}/${a.hr} vs ${b.rhythm}/${b.hr} (and ptx) give the same split`);
  }
  // Control: once the monitor is on, the rhythm is observed and the split may differ.
  const mon = (v) => ctxOf({ s: state({ leadsOn: 1, devices: { leads: { at: 0 } } }), v });
  ok(key(mon(pairs[1][0])) !== key(mon(pairs[1][1])), "control: with leads on, sinus vs VT does change the split");
  // The context itself holds no true hr/sbp/ptx field.
  const c = ctxOf({ v: pairs[0][1] });
  ok(!("hr" in c) && !("sbp" in c) && !("ptx" in c) && !("v" in c), "context has no raw vitals or ptx");
}

console.log(`verifyZth2Menu: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
