// Physiology debug console. Open DevTools (F12), Console tab, and type
// proximate.help(). Read only: it reads raw patient fields and never calls
// vitals(), which would advance the monitor's noise state.
//
// The 2D game and the 3D call each register a source; the newest one wins.

const sources = [];
let timer = null;

const GROUPS = {
  "Vitals": ["consciousness", "rhythm", "hr", "sbp", "dbp", "map", "rr", "vt", "sao2", "coreTemp", "glucose", "clinicalState", "deathCause"],
  "Circulation": ["co", "sv", "edv", "esv", "ef", "svr", "cvp", "totalBloodVol", "targetBloodVol", "plasmaVol", "interstitialVol", "activeBleedRate", "atp", "energyFailure", "rhythmInstability"],
  "Breathing": ["va", "paco2", "pao2", "fio2", "effectiveFio2", "airway", "airwayFluid", "upperAirwayObstruction", "effectiveBroncho", "shuntFraction", "deadSpace", "respDriveSuppression", "respMuscleFatigue", "neuromuscularBlock"],
  "Blood": ["ph", "hco3", "lactate", "na", "k", "cl", "ca", "mg", "anionGap", "bun", "hb", "hct", "coagPct", "plateletCount", "cytokineLoad", "cohb", "metHb"],
  "Neuro": ["icp", "cpp", "sedationDepth", "agitation", "seizing", "seizureDrive", "brainInjury", "strokeWeakness", "neuralSymp", "catecholLevel"],
  "Organs": ["gfr", "kidneyInjury", "liverInjury", "gutInjury", "svO2"],
};

const fmt = (v) => (typeof v === "number" && Number.isFinite(v) ? +v.toFixed(3) : v);

function current() {
  for (let i = sources.length - 1; i >= 0; i--) {
    const got = sources[i].get();
    if (got?.patient) return { name: sources[i].name, ...got };
  }
  return null;
}

function vitals() {
  const c = current();
  if (!c) return "No patient loaded. Start a call first.";
  const p = c.patient;
  console.log(`%c${c.name} patient  t=${fmt(c.t ?? p.elapsedMin)}`, "font-weight:bold");
  for (const [group, keys] of Object.entries(GROUPS)) {
    const row = {};
    for (const k of keys) if (p[k] !== undefined) row[k] = fmt(p[k]);
    console.log(`%c${group}`, "font-weight:bold");
    console.table(row);
  }
  const drugs = (p.drugInstances ?? []).map((d) => ({ drug: d.id, dose: fmt(d.givenDose), route: d.route, effectSite: fmt(d.effectConc) }));
  if (drugs.length) { console.log("%cDrugs on board", "font-weight:bold"); console.table(drugs); }
}

// Every number, string and flag on the patient, for anything the groups skip.
function all() {
  const c = current();
  if (!c) return "No patient loaded. Start a call first.";
  return Object.fromEntries(Object.entries(c.patient)
    .filter(([k, v]) => !k.startsWith("_") && ["number", "string", "boolean"].includes(typeof v))
    .map(([k, v]) => [k, fmt(v)]));
}

// One compact line every few seconds, for following a patient through a call.
function watch(seconds = 5) {
  stop();
  const line = () => {
    const p = current()?.patient;
    if (!p) return;
    console.log(`t=${fmt(p.elapsedMin)}min ${p.consciousness} ${p.rhythm} HR ${fmt(Math.round(p.hr))} BP ${Math.round(p.sbp)}/${Math.round(p.dbp)} RR ${fmt(+p.rr?.toFixed(1))} SpO2 ${Math.round(p.sao2)} PaCO2 ${Math.round(p.paco2)} pH ${p.ph?.toFixed(2)}`);
  };
  line();
  timer = setInterval(line, Math.max(1, seconds) * 1000);
  return "Watching. proximate.stop() to end.";
}

function stop() {
  clearInterval(timer);
  timer = null;
}

const help = () => "proximate.vitals()  grouped tables\nproximate.watch(5)  one line every 5 s\nproximate.stop()    stop watching\nproximate.all()     every patient field\nproximate.patient   the live patient object";

/** Register where the live patient comes from. get() returns {patient, t} or null. Returns an unregister function. */
export function registerPatientSource(name, get) {
  const entry = { name, get };
  sources.push(entry);
  if (typeof window !== "undefined" && !window.proximate) {
    window.proximate = { help, vitals, all, watch, stop, get patient() { return current()?.patient ?? null; } };
    console.info("Physiology debug ready. Type proximate.help()");
  }
  return () => {
    const i = sources.indexOf(entry);
    if (i >= 0) sources.splice(i, 1);
  };
}
