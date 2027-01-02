// twelveLeadCall.js: the 12-lead in the 3D call. It joins the hands-on placement
// (twelveLeadSession.js) to the monitor: with all four limb electrodes on, the monitor has its ECG;
// printing takes a few seconds and comes out as the 2D game's paper (../ui/twelveLeadPaper.js),
// synthesized from the patient as they are and from where the electrodes were put. A printed strip
// can be sent to the receiving hospital, where a physician reads it back as in the 2D game.
import { createTwelveLeadSession } from "./twelveLeadSession.js";
import { printoutVitals } from "../../displayRules.js";
import { CHEST_ELECTRODES, electrodeRecipe, monitorGains } from "../../twelveLeadElectrodes.js";
import { ecgLiveRead, TRANSMIT_READ_S } from "../../ecg.js";
import { playHand } from "../audio/handSounds.js";

/** A standard 12-lead strip is ten seconds of signal. */
export const ACQUIRE_S = 10;

/** What the physician says about one sent strip. A badly wired one is sent back, not interpreted. */
export function physicianReply(scen, state, snap) {
  const { leads, axes } = electrodeRecipe(snap.electrodes);
  if (axes != null) return { read: null, line: "Your limb leads look crossed on this one. Check your wires and send me another." };
  if (CHEST_ELECTRODES.some((id) => !leads[id].length)) return { read: null, line: "I have flat chest leads here. Get all the stickers on and send me another." };
  const read = ecgLiveRead(scen, state, snap).replace(/\s*\u2014\s*/g, ", ");
  return { read, line: `We have your twelve-lead. Read is: ${read}` };
}

/**
 * monitor:    equipment/monitor.js            patientRt: call/patientRuntime.js
 * patient:    () => the patient's model        atPatient: () => the monitor's cables reach them
 * blocked:    () => something else has the screen or the hands, so the paper waits
 * hospital:   () => the receiving hospital's name, or null when there is none to send to
 * speak:      (line) => says the physician's reply aloud
 */
export function createTwelveLead({ scene, canvas, monitor, patientRt, patient, scenario, events, say, now, atPatient, blocked, hospital = () => null, speak = () => {}, paper: printerPaper = null, signal, onSpent }) {
  let unpacked = false, sending = null, session = null, paper = null, loading = null, acquiring = null, waiting = false, count = 0, last = null;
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
    session ??= createTwelveLeadSession({ scene, canvas, patient: patient(), signal, onChange: () => {
      monitor.setLimbGains(monitorGains(session.electrodes()));
      setLeads(!session.missingLimbs().length);
    } });
    return session;
  }
  function place() {
    if (!atPatient()) return false;
    const s = hands();
    if (!unpacked) { unpacked = true; onSpent?.("wrapper"); } // the stickers come off a backing card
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
    if (printerPaper && !printerPaper.canPrint()) { say(printerPaper.status().empty ? "The printer is out of paper. Restock the paper roll from the supply room." : printerPaper.status().text); return false; }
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

  function send() {
    if (!L().on) { say("The screen is dark."); return false; }
    if (!last || sending || !hospital()) return false;
    sending = { at: now(), ...physicianReply(scenario.S, patientRt.state, last) };
    say(`You transmit the 12-lead to ${hospital()}.`);
    return true;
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
        let paperResult = null;
        if (printerPaper) {
          paperResult = printerPaper.print();
          if (!paperResult.ok) { acquiring = null; say(paperResult.reason); return; }
        }
        last = snapshot();
        waiting = true;
        record("finding", { what: "ecg12", text: "12-lead printed." });
        playHand("printer");
        say("The monitor prints a 12-lead.");
        if (paperResult?.warning) say(paperResult.warning);
      }
    }
    if (sending && now() - sending.at >= TRANSMIT_READ_S) {
      const { read: finding, line } = sending;
      sending = null;
      if (finding) record("finding", { what: "ecg12:read", text: `A physician at ${hospital()} read your 12-lead: ${finding}` });
      say(`${hospital()}, physician: "${line.replace(/&/g, "&amp;").replace(/</g, "&lt;")}"`);
      speak(line);
    }
    if (waiting && !session?.active && !blocked()) read();
  }

  const entries = () => [
    { id: "mon_12print", label: "Print a 12-lead", disabled: () => !L().on, reason: "The screen is dark.", run: print },
    ...(last ? [{ id: "mon_12read", label: "Look at the 12-lead printout", run: read }] : []),
    ...(last && hospital() ? [{ id: "mon_12send", label: `Send the 12-lead to ${hospital()}`,
      disabled: () => !L().on || !!sending, reason: () => (sending ? "A physician is reading it." : "The screen is dark."), run: send }] : []),
  ];
  return {
    update, place, print, read, send,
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
