// Golden-trace scripts (see ../goldenTrace.mjs). Each starts from a real
// character, jumps to the approach phase with the given state, and runs a
// fixed action list on the fake clock. `at` is seconds after the scene starts.
// Keep scripts short: every tick is a browser round trip.

const CREW = [{ id: "p1", name: "Sam Ortiz", level: "emt", role: "partner", morale: 90 }];
const KIT = { bags: ["monitor", "airway", "drug", "trauma"], pockets: ["scope", "penlight", "glucometer"] };
const base = (scen, extra = {}) => ({
  phase: "approach", gmode: "sandbox", scen, level: "paramedic", practiceScenarios: 1,
  t: 5000, speed: 1, crew: CREW, cBusy: {}, log: [], region: "head", tab: "assess", ...KIT, ...extra,
});

export const SCRIPTS = [
  // Untreated opioid overdose: the tick loop, physio() and the deterioration
  // edge detection with nothing done.
  { name: "od_passive", seed: 101, seconds: 60, sampleEvery: 1, start: base("od") },
  // Same patient with the oximeter and ECG on: device refresh and the
  // measured-vitals path (the observation layer the 3D client will read).
  { name: "od_monitored", seed: 101, seconds: 60, sampleEvery: 1, start: base("od"),
    steps: [{ at: 2, setFn: () => { const s = window.__proximateTestGetState(); window.__proximateTestSetState({ devices: { ...(s.devices || {}), leads: { at: s.t }, pulseox: { at: s.t } }, monitorPresent: 1 }); } }] },
];

// Real command path: player assessment then intranasal naloxone, clicked
// through the actual menus and the drug modal.
SCRIPTS.push({ name: "od_naloxone", seed: 101, seconds: 40, sampleEvery: 1, start: base("od"),
  steps: [
    { at: 1, click: "Level of consciousness (AVPU)" },
    { at: 12, set: { region: "legR", tab: "meds" } },
    { at: 13, click: "Naloxone (IN) · IN" },
    // The intranasal flow is now one push bar per nostril ("Push half the dose (1 of 2)"), not a single
    // "Hold to push" bar; the script follows the current modal.
    // (a drag of the plunger over about 2.5 s, the speed the game measures)
    { at: 14, drag: "Plunger", ms: 2500 },
    { at: 17, drag: "Plunger", ms: 2500 },
    { at: 21, click: "Continue", exact: true },
  ] });
