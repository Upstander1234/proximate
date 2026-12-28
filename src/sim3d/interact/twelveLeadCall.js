// twelveLeadCall.js: the 12-lead in the 3D call. It joins the hands-on placement
// (twelveLeadSession.js) to the monitor: with all four limb electrodes on, the monitor has its ECG;
// printing takes a few seconds and comes out as the 2D game's paper (../ui/twelveLeadPaper.js),
// synthesized from the patient as they are and from where the electrodes were put.
import { createTwelveLeadSession } from "./twelveLeadSession.js";
import { printoutVitals } from "../../displayRules.js";

/** A standard 12-lead strip is ten seconds of signal. */
export const ACQUIRE_S = 10;

/**
 * monitor:    equipment/monitor.js            patientRt: call/patientRuntime.js
 * patient:    () => the patient's model        atPatient: () => the monitor's cables reach them
 * blocked:    () => something else has the screen or the hands, so the paper waits
 */
export function createTwelveLead({ scene, canvas, monitor, patientRt, patient, scenario, events, say, now, atPatient, blocked, signal }) {
  let session = null, paper = null, loading = null, acquiring = null, waiting = false, count = 0, last = null;
  const L = () => monitor.logic;
  const record = (kind, extra) => events.push({ t: now(), kind, ...extra });

  /** The monitor's ECG follows the limb electrodes. */
  function setLeads(on) {
    if (on === L().isAttached("ecg")) return;
    if (on) L().attach("ecg", now()); else L().detach("ecg");
    record(on ? "attach" : "detach", { id: "monitor_ecg" });
    if (patientRt) patientRt.state.devices.leads = on ? 1 : 0;
  }
  function hands() {
    session ??= createTwelveLeadSession({ scene, canvas, patient: patient(), signal, onChange: () => setLeads(!session.missingLimbs().length) });
    return session;
  }
  function place() {
    if (!atPatient()) return false;
    const s = hands();
    if (L().isAttached("ecg")) s.standardLimbs(); // put on already, by the plain action
    say(`You bare ${scenario.pr.poss} chest.`);
    s.start();
    return true;
  }

  function leadsOff() {
    const miss = hands().missingLimbs();
    if (miss.length) say(`The monitor shows LEADS OFF: ${miss.join(", ")}.`);
    return miss.length > 0;
  }
  function print() {
    if (!L().on) { say("The screen is dark."); return false; }
    if (L().isAttached("ecg")) hands().standardLimbs();
    if (leadsOff() || acquiring != null) return false;
    acquiring = now();
    say("The monitor is acquiring a 12-lead.");
    return true;
  }
  function snapshot() {
    const v = patientRt.vitals, s = patientRt.state;
    count += 1;
    return {
      n: count, t: s.onSceneAt == null ? 0 : s.t - s.onSceneAt, seed: Math.floor(s.t * 10) + 7 * count,
      hr: v.hr, ecg: v.ecg, qrsWidth: v.qrsWidth, k: v.k, infarctTerritory: v.infarctTerritory, pr: v.prInterval,
      info: { name: scenario.name, age: scenario.age, ...printoutVitals(L().state.readings), id: scenario.key },
      electrodes: hands().electrodes(),
    };
  }

  async function read() {
    if (!last) return false;
    waiting = false;
    loading ??= import("../ui/twelveLeadPaper.js");
    const { createTwelveLeadPaper } = await loading;
    if (signal?.aborted) return false;
    paper ??= createTwelveLeadPaper({ signal });
    paper.show(last);
    return true;
  }

  function update(dt) {
    session?.update(dt);
    if (acquiring != null) {
      if (!L().on) acquiring = null;
      else if (now() - acquiring >= ACQUIRE_S) {
        acquiring = null;
        if (leadsOff()) return;
        if (patientRt.patient?.seizing) { say(`The 12-lead is all motion artifact. ${scenario.Subj} ${scenario.pr.plural ? "are" : "is"} still seizing.`); return; }
        last = snapshot();
        waiting = true;
        record("finding", { what: "ecg12", text: "12-lead printed." });
        say("The monitor prints a 12-lead.");
      }
    }
    if (waiting && !session?.active && !blocked()) read();
  }

  const entries = () => [
    { id: "mon_12print", label: "Print a 12-lead", disabled: () => !L().on, reason: "The screen is dark.", run: print },
    ...(last ? [{ id: "mon_12read", label: "Look at the 12-lead printout", run: read }] : []),
  ];
  return {
    update, place, print, read,
    /** For the monitor's own ring. */
    entries,
    /** For the patient's Monitor branch. */
    patientEntries: () => [
      { id: "mon_12place", label: "Place the 12-lead electrodes", disabled: () => !atPatient(), reason: "The monitor is not beside the patient.", run: place },
      ...entries(),
    ],
    /** The plain "apply / take off the ECG electrodes" action was used. */
    leadsToggled(on) { if (on) hands().standardLimbs(); else session?.clear(); },
    /** Every electrode off, as picking the monitor up does. */
    clear() { acquiring = null; session?.clear(); },
    get active() { return !!(session?.active || paper?.open); },
    get hands() { return session; },
    get paperOpen() { return !!paper?.open; },
    get acquiring() { return acquiring != null; },
    get last() { return last; },
    dispose() { session?.dispose(); paper?.dispose(); },
  };
}
