// review.js: the call told back in sentences. It turns the call's own record (what the
// player measured, gave or saw) into what the review screens print: the debrief's lines,
// the timeline replay's moments and the story. Pure text: no DOM, no renderer, no
// physiology, and no judgement, so any platform can draw it its own way.

export const REVIEW_STYLES = ["debrief", "replay", "story", "compare"];

export function clockText(sec) {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** A length of time as somebody would say it: "40 seconds", "3 minutes 10 seconds". */
export function durationText(sec) {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60), r = s % 60;
  const unit = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
  if (!m) return unit(r, "second");
  return r ? `${unit(m, "minute")} ${unit(r, "second")}` : unit(m, "minute");
}

import { SITE_NAME } from "./siteName.js";
import { deviceName, STRAP_NAME } from "../../ems/extrication/devices.js";
const extDev = (id) => deviceName(id).toLowerCase().replace("ked vest", "KED");
const extStrap = (part) => (part === "all" ? "all the straps" : `the ${STRAP_NAME[part] ?? part} strap`);
const DEVICE_NAMES = {
  pulseox: "the pulse oximeter", bpcuff: "the blood pressure cuff", capno: "the capnography line",
  artline: "the arterial line", thermometer: "the thermometer", leads: "the monitor leads", pads: "the defib pads",
  o2nc: "the nasal cannula", o2mask: "the face mask", o2nrb: "the non-rebreather mask",
  opa: "the oral airway", npa: "the nasal airway",
  monitor_ecg: "the ECG electrodes", monitor_spo2: "the monitor's SpO2 probe", monitor_nibp: "the monitor's blood pressure cuff",
  monitor_pads: "the defib pads", monitor_capno: "the capnography line",
};
const DRUG_NAMES = { naloxone_in: "naloxone", naloxoneIN: "naloxone",
  otcAnalgesic: "over the counter pain reliever", epiAuto: "epinephrine auto-injector",
  aedShock: "AED shock", defib: "defibrillation", cardiovert: "synchronized shock" };
const ROOM_NAMES = { living: "living room" };

const pronouns = (pr) => ({
  subj: pr?.Subj ?? "The patient", obj: pr?.obj ?? "the patient", poss: pr?.poss ?? "the patient's",
});

/** Scenario teaching text with its long dashes turned into commas, which the screens do not use. */
export const plain = (text) => String(text ?? "").replace(/\s*\u2014\s*/g, ", ");
const words = (id) => String(id ?? "").replace(/_/g, " ").trim();

/** What was given, as "naloxone 4 mg" items. */
export const givenText = (doses = []) => doses
  .map((e) => `${DRUG_NAMES[e.id] ?? words(e.id)}${e.amount != null ? ` ${e.amount} mg` : ""}`).join(", ");

/** One record as a sentence, or "" for one that is bookkeeping and not something that happened. */
function sentence(e, pr) {
  const { subj, obj, poss } = pronouns(pr);
  const device = DEVICE_NAMES[e.id] ?? `the ${words(e.id)}`;
  switch (e.kind) {
    case "attach":
      if (e.id === "bvm") return `You put the bag mask on ${poss} face.`;
      if (e.flowLpm != null) return `You put ${device} on ${obj} at ${e.flowLpm} liters a minute.`;
      return e.by === "partner" ? `Your partner put on ${device}.` : `You put on ${device}.`;
    case "detach":
      if (e.reason === "gagged") return `${subj} spat out ${device}.`;
      return e.id === "bvm" ? "You took the mask off." : `You took off ${device}.`;
    case "dose": {
      const at = e.energy ? ` at ${e.energy} joules` : "";
      if (e.id === "aedShock") return `You shocked ${obj} with the AED.`;
      if (e.id === "defib") return `You defibrillated ${obj}${at}.`;
      if (e.id === "cardiovert") return `You gave ${obj} a synchronized shock${at}.`;
      if (e.injector) {
        // The auto-injector by hand (interact/epiSession.js).
        const early = e.early ? ` You pulled it out after ${e.held} seconds, so not all of it went in.` : "";
        return `You gave the epinephrine auto-injector into ${poss} thigh.${early}`;
      }
      if (e.sprayed) {
        // Nitroglycerin spray by hand (interact/nitroSession.js).
        const bp = e.sbp == null ? " You had no blood pressure reading." : ` The last systolic pressure you had was ${e.sbp}.`;
        const ed = e.askedEdDrugs ? "" : " You had not asked about erectile dysfunction drugs.";
        const part = e.part ? " Only part of a dose came out." : "";
        const shook = e.shaken ? " You had shaken the canister." : "";
        return `You sprayed nitroglycerin under ${poss} tongue.${part}${shook}${bp}${ed}`;
      }
      if (e.held) return `You put ${e.mg} mg of ${e.name} in ${poss} mouth, and none of it went down.`;
      if (e.mg != null) {
        // Tablets by hand (interact/aspirinSession.js).
        const what = `${e.mg} mg of ${e.name ?? words(e.id)}`;
        const line = e.chewed ? `You had ${obj} chew ${what}.` : `You gave ${obj} ${what}, swallowed whole.`;
        return e.name === "aspirin" && e.askedAllergies === false ? `${line} You had not asked about allergies.` : line;
      }
      const name = DRUG_NAMES[e.id] ?? words(e.id);
      const amount = e.amount != null ? `${e.amount} mg of ` : "";
      return /naloxone_?in/i.test(e.id ?? "") ? `You gave ${amount}${name} up ${poss} nose.` : `You gave ${amount}${name}.`;
    }
    case "wasted":
      if (e.id === "epiAuto") return "You fired the epinephrine auto-injector into your own thumb.";
      if (e.id === "nitro") return e.how === "self" ? "You sprayed nitroglycerin back at yourself." : e.how === "lips" ? `A spray of nitroglycerin wet ${poss} closed lips.` : "A spray of nitroglycerin missed the mouth.";
      return e.how === "air" ? "A naloxone spray went off in the air and was wasted." : `The naloxone spray ran down ${poss} face and was wasted.`;
    case "known": return e.text ?? "";
    // W261: preparing a medicine; W277: opening a sealed pack; W328: where the report was written.
    case "medPrep": return e.text ?? "";
    case "medFault": return e.text ?? `Medicine preparation fault: ${e.fault ?? ""}`;
    case "packOpen": return e.text ?? "";
    case "chartWritten": return e.text ?? "";
    // W333: a separate crew report, and W182: the controlled medicine box.
    case "crewReport": return e.text ? `You filed a separate crew report: ${e.text}` : "";
    case "controlledBox": return e.text ?? "";
    case "traumaAlert": return e.text ?? "";
    case "finding": {
      const what = e.what ?? "", text = e.text ?? "";
      if (!text) return "";
      if (what === "vomit") return `${subj} vomited.`;
      if (what.startsWith("history:")) return e.found ? `History: ${text}` : `You were told: ${text}`;
      if (what === "scene:lowered" || what === "scene:moved") return text;
      if (what.startsWith("scene:")) return `You noticed: ${text}`;
      return text;
    }
    // A repeat check beside its last result (call/reassess.js): the line says whether it changed.
    case "reassess": return e.text ?? "";
    case "procedure":
      if (e.id === "ppe") return "You put on gloves and eye protection.";
      if (e.id === "cpr") return e.by === "partner" ? "Your partner started chest compressions." : "You did chest compressions.";
      if (e.id === "lucas") {
        const pause = Number(e.pauseS) || 0;
        const when = e.restart ? "You restarted the mechanical CPR device." : "You applied the mechanical CPR device and started it.";
        const gap = pause > 0.05 ? ` Compressions were paused for ${durationText(pause)} before it started.` : " Compressions were not paused.";
        return `${when}${gap}${e.longPause ? " That pause was longer than 10 seconds." : ""}`;
      }
      if (e.id === "pacing") return `You paced ${obj} at ${e.mA} milliamps.`;
      if (e.id === "shock") return `You shocked ${obj} at ${e.energy} joules.`;
      if (e.id === "opa" || e.id === "npa") {
        if (e.seated === false) return `You tried ${device}, but it would not pass and ${poss} nose bled.`;
        return e.opens === false ? `You put in ${device}, but the breathing did not change.` : `You put in ${device}.`;
      }
      if (e.id === "suction") return `You suctioned ${poss} mouth.`;
      if (e.id === "directPressure") return `You held pressure on the wound on ${poss} ${SITE_NAME[e.site] ?? "body"}.`;
      if (e.id === "tq") return `You put a tourniquet on ${poss} ${SITE_NAME[e.site] ?? "limb"}.`;
      if (e.id === "tqTime") return `You wrote ${e.clock} on the tourniquet on ${poss} ${SITE_NAME[e.site] ?? "limb"}.`;
      if (e.id === "cspine") return `You had your partner hold ${poss} head in line.`;
      if (e.id === "cCollar") return e.headMoved ? `You put a neck collar on ${obj}, and ${poss} head moved because nobody was holding it.` : `You put a neck collar on ${obj}.`;
      if (e.id === "shears") return e.wound === false ? `You cut ${poss} clothing open over the ${e.site}.` : `You cut ${poss} clothing open over the ${e.site} wound.`;
      if (e.id === "expose") return `You removed ${poss} clothing from the ${e.site}.`;
      if (e.id === "shoe") return `You took off ${poss} shoe on the ${e.site}.`;
      if (e.id === "chestSeal") return `You put a vented chest seal on the wound on ${poss} chest.`;
      if (e.id === "splint") return `You splinted ${poss} ${e.site ?? "limb"}.`;
      if (e.id === "ice") return `You put a cold pack on ${poss} ${e.site ?? "ankle"}.`;
      if (e.id === "pack") return `You packed the wound on ${poss} ${SITE_NAME[e.site] ?? "body"} and held pressure on it.`;
      if (e.id === "impaled") return `You steadied the object in ${poss} ${SITE_NAME[e.site] ?? "body"} wound and padded around it.`;
      if (e.id === "impaledPull") return `You started to pull the object out of ${poss} ${SITE_NAME[e.site] ?? "body"} wound, then stopped. It stays in place.`;
      if (e.id === "gluc") return e.error ? "The sugar meter showed an error." : `You checked ${poss} blood sugar: ${e.mgdl} mg/dL.`;
      if (e.id === "headTilt") return `You tipped ${poss} head back and lifted the chin.`;
      if (e.id === "jawThrust") return "You pushed the jaw forward to open the airway.";
      if (e.id === "recovery" || (e.id === "position" && e.to === "recovery")) return `You put ${obj} in the recovery position.`;
      if (e.id === "position") return e.to === "supine" ? `You rolled ${obj} onto ${poss} back.` : `You changed how ${obj === "the patient" ? "the patient was" : `${obj} was`} lying.`;
      if (e.id === "lowerPatient") return `You got ${obj} down onto the floor.`;
      if (e.id === "movePatient") return `You moved ${obj} to the ${ROOM_NAMES[e.to] ?? words(e.to)}.`;
      return "";
    case "position":
      if (e.how === "sitForward") return `You sat ${obj} forward.`;
      if (e.how === "logroll") return `You rolled ${obj} toward you to see ${poss} back.`;
      if (e.how === "rollBack") return `You rolled ${obj} back.`;
      return "";
    case "safety": return `A ${e.id}.`;
    case "weather": return e.text ?? "";
    case "extrication": {
      const dev = extDev(e.device);
      switch (e.action) {
        case "apply": return `You applied ${dev} to ${obj}.`;
        case "remove": return `You removed ${dev} from ${obj}.`;
        case "split": return "You split the scoop stretcher into two halves.";
        case "slide": return `You slid the scoop halves under ${obj}.`;
        case "latch": return `You latched the scoop stretcher around ${obj}.`;
        case "unlatch": return "You unlatched the scoop stretcher.";
        case "close": return "You closed the scoop stretcher.";
        case "draw": return `You drew the air out of the vacuum mattress; it set rigid around ${obj}.`;
        case "open": return "You opened the vacuum valve and the vacuum mattress went soft.";
        case "strap": return `You fastened ${extStrap(e.part)} on ${dev}.`;
        case "unstrap": return `You undid ${extStrap(e.part)} on ${dev}.`;
        case "collar": return e.on ? "You fitted the KED collar." : "You took the KED collar off.";
        case "lift": return `You took the weight of ${dev} with ${e.people ?? 2} rescuers${e.headEnd ? ", a partner at the head end" : ""}.`;
        case "pickUp": return `You picked up ${dev}.`;
        case "setDown": return `You set ${dev} down.`;
        default: return "";
      }
    }
    case "floorLift":
      if (e.event !== "done") return "";
      if (e.mode === "drag") return "You dragged the patient to the cot alone. It was slow and rough.";
      return "You and your partner lifted the patient from the floor onto the cot.";
    case "unitStatus": return e.text ?? "";
    case "monitorSelfTest":
      if (e.event !== "done") return "";
      return e.skipped ? "You skipped the monitor self-test." : `The monitor self-test ${e.passed ? "passed" : "failed"}.`;
    case "fluids":
      switch (e.action) {
        case "spike": return `You spiked the ${e.name ?? "fluid"} bag.`;
        case "chamber": return "You squeezed and released the drip chamber.";
        case "prime": return "You primed the IV line.";
        case "clear": return "You cleared the bubbles out of the IV line.";
        case "hang": return `You hung the fluid bag at ${e.heightM} meters.`;
        case "attach": return `You attached the IV line to ${obj}.`;
        case "clamp": return e.open ? "You opened the roller clamp." : "You closed the roller clamp.";
        case "drip": return `You set the drip at ${e.dropsPerMinute} drops a minute.`;
        case "pressure": return e.on ? "You squeezed the pressure bag." : "You deflated the pressure bag.";
        case "takeDown": return "You took the IV line down.";
        default: return "";
      }
    case "ppe": return e.on ? "You put gloves on." : "You took your gloves off.";
    case "hazard": return e.what === "needlestick" ? e.text ?? "You were stuck by a needle."
      : e.what === "cut" || e.what === "splash" || e.what === "scene" ? e.text ?? "" : "";
    case "medcontrol":
      if (e.id === "called") return "You called medical control.";
      if (e.id === "accepted") return "You accepted medical control's order.";
      if (e.id === "refused") return "You refused medical control's order and cited your finding.";
      if (e.id === "approved") return `Medical control approved ${e.what}.`;
      if (e.id === "standing") return `Medical control said ${e.what} was already on your standing orders.`;
      if (e.id === "scope") return `You asked medical control for ${e.what}, which is above your certification.`;
      return `Medical control turned down ${e.what}.`;
    case "ride": return e.id === "hit" ? "You hit something with the patient aboard." : e.id === "corner" ? "You cornered hard with the patient aboard." : "You braked hard with the patient aboard.";
    case "backup": return e.id === "ambulance" ? "You asked dispatch for another ambulance." : "You asked dispatch for an engine.";
    case "police": return e.id === "requested" ? "You asked dispatch for police." : "Police took charge of the scene.";
    case "wash": return e.id === "eyes" ? "You rinsed your eyes under the tap." : "You washed your hands with soap and water.";
    case "reported": return `You reported the ${e.id}.`;
    case "reassure":
      if (e.who === "patient" && e.answer) {
        if (!e.said) return "The patient asked if they would be okay, and you said nothing.";
        return `The patient asked if they would be okay. You said, "${e.said}"`;
      }
      return e.who === "patient" ? "You reassured the patient." : "You reassured the bystander.";
    case "looseHit": return e.text ?? "Loose equipment slid into someone in the ambulance.";
    case "direct": return "You asked the bystander to stand back.";
    case "casualty": return e.id === "look" ? `You looked ${e.who} over.` : e.id === "history" ? `You asked ${e.who} about allergies and medicines.` : `You spoke to ${e.who}.`;
    case "disposition": return e.id === "refused" ? "You filed the refusal of care." : e.id === "deceased" ? `You recorded ${poss} death.` : "";
    case "refusal": return /agrees/.test(e.id ?? "") ? `${subj} agreed to go.` : `${subj} refused care.`;
    case "treatmentRefusal": return `${subj} refused ${e.label ?? "a treatment"}${e.text ? `: "${e.text}"` : ""}.`;
    case "testimony":
      if (e.action === "first") return `You heard the first account from ${e.who} at ${clockText(e.t ?? 0)}.`;
      return `You asked ${e.who} to tell it again. ${e.summary ?? "The second telling was recorded."}${e.note ? ` ${e.note}` : ""}`;
    case "patrol": return e.text ?? "";
    case "sceneWork": return e.text ?? "";
    case "sceneHazard": return e.text ?? "";
    case "sceneNoise": return e.text ?? "";
    case "sceneClutter": return e.text ?? "";
    case "cotGround": {
      const label = e.type === "sill" ? "door sill" : e.type ?? "ground";
      if (e.action === "problem") {
        if (e.type === "curb" || e.type === "sill") return `The cot reached the ${label} without lifting it.`;
        return e.text ?? "";
      }
      if (e.action === "stopped") return `${e.text ?? `The ${label} stopped the cot.`} The cot was not lifted.`;
      if (e.action === "tipped") return `${e.text ?? `The cot tipped at the ${label}.`} The cot was not lifted.`;
      if (e.action === "crossed") return e.lifted ? `You lifted the cot over the ${label}.` : e.text ?? "";
      return e.text ?? "";
    }
    case "sceneSafety": return e.text ?? "";
    case "shorePower": return e.mark ? e.mark : e.text ?? "";
    case "lastLook": return e.text ?? "";
    case "belongings": return e.withPatient ? `You took ${poss} ${words(e.label).toLowerCase()} for the trip with ${obj}.` : "";
    case "gatherLines": return e.text ?? "";
    case "equipmentLeft": return (e.items ?? []).length ? `Left at the scene: ${e.items.join(", ")}.` : "";
    case "doorAccess": return e.text ?? "";
    case "sceneAccess": return e.text ?? "";
    case "radioMode": return e.text ?? "";
    case "gear": return e.text ?? "";
    case "camera": return e.text ?? "";
    case "privateDeferred": return `${subj} would not answer a private question with somebody else in the room.`;
    case "privateAnswer": return `${subj} answered a private question once you were alone.`;
    case "patientComfort":
      if (e.phase === "handled") return e.need === "water" ? `You gave ${obj} water.` : `You covered ${obj} and made ${pr.obj} more comfortable.`;
      if (e.phase === "ignored") return `${subj} asked for cover or water and it was not given.`;
      return "";
    case "radioHeard": return e.text ?? "";
    case "pet": return e.text ?? "";
    case "radioHabit": return e.text ?? "";
    case "radioHabits": return e.text ?? "";
    case "rigSupply": return e.text ?? "";
    case "studentClear": return e.text ?? "";
    default: return "";
  }
}

// [G] Squeezes closer together than this are one spell of bagging.
const BAG_GAP_S = 20;

/** Every squeeze is on the record; the review says it once for each spell of bagging. */
function bagSpells(breaths, pr) {
  const spells = [];
  for (const b of breaths) {
    const last = spells[spells.length - 1];
    if (last && (b.t ?? 0) - last.end <= BAG_GAP_S) { last.end = b.t ?? 0; last.list.push(b); }
    else spells.push({ t: b.t ?? 0, end: b.t ?? 0, list: [b] });
  }
  const { obj } = pronouns(pr);
  return spells.map(({ t, end, list }) => {
    const n = list.length;
    const partner = list.filter((b) => b.by === "partner").length;
    if (n === 1) return { t, text: partner ? `Your partner gave ${obj} one breath with the bag.` : `You gave ${obj} one breath with the bag.` };
    const who = partner === n ? "Your partner" : "You";
    const rate = end > t ? `, about ${Math.round(((n - 1) * 60) / (end - t))} a minute` : "";
    const help = partner && partner < n ? " Your partner squeezed the bag for some of them." : "";
    return { t, text: `${who} gave ${n} breaths with the bag over ${durationText(end - t)}${rate}.${help}` };
  });
}

/** The drive and the bay, from the transport's own state: the moments the record does not carry. */
export function transportMoments(state = {}, hospital = "") {
  const at = (t, text) => (t == null ? [] : [{ t, text }]);
  return [
    ...at(state.loadedAt, "You loaded the patient into the ambulance."),
    ...at(state.departedAt, "You pulled away."),
    ...at(state.arrivedAt, `You arrived at ${hospital || "the hospital"}.`),
    ...at(state.handoffAt, "You gave your report to the team."),
  ];
}

/**
 * What happened, in order: [{ t, text }]. `pr` is the patient's pronoun set (pronouns.js);
 * `also` is moments to fold in, such as transportMoments().
 */
export function callMoments(events = [], { pr, also = [] } = {}) {
  const sorted = [...events].sort((a, b) => (a.t ?? 0) - (b.t ?? 0));
  const moments = sorted.filter((e) => e.kind !== "bvm")
    .map((e) => ({ t: e.t ?? 0, text: sentence(e, pr) }))
    .filter((m) => m.text);
  moments.push(...bagSpells(sorted.filter((e) => e.kind === "bvm"), pr), ...also);
  moments.sort((a, b) => a.t - b.t);
  // The same thing done twice in a row (a glance and a second glance) reads once.
  return moments.filter((m, i) => !(i && moments[i - 1].text === m.text && m.t - moments[i - 1].t <= BAG_GAP_S));
}

/** The drive and the bay as sentences, from transport.times(). A time not reached is left out. */
export function timeSentences(times = {}) {
  const out = [];
  const say = (key, line) => { if (times[key] != null) out.push(line(durationText(times[key]))); };
  say("loaded to rolling", (d) => `From loading to rolling took ${d}.`);
  say("transport", (d) => `The drive to the hospital took ${d}.`);
  if (times["team waiting"]) say("team waiting", (d) => `The receiving team needed another ${d} to gather.`);
  say("atBay", (d) => `You gave your report ${d} after arriving.`);
  say("bay to bed", (d) => `The patient was on the hospital bed ${d} after you arrived.`);
  if (times["offload wait"]) say("offload wait", (d) => `A bed took ${d} to free up after you arrived.`);
  say("turnover", (d) => `You were clear of the hospital ${d} after arriving.`);
  say("total", (d) => `From loading to clearing the hospital was ${d}.`);
  return out;
}

const READINGS = {
  spo2: ["Oxygen saturation", "%"], pr: ["Pulse", ""], rr: ["Breathing rate", ""],
  bp: ["Blood pressure", ""], glu: ["Blood sugar", " mg/dL"], temp: ["Temperature", ""],
};

/** A monitor or meter reading as words. */
export function readingText(key, value) {
  const [label, unit] = READINGS[key] ?? [words(key), ""];
  const v = String(value);
  return `${label} ${v}${unit && !v.endsWith(unit.trim()) ? unit : ""}`;
}

/** The last value of each reading taken at or before `t`, from [{ t, key, value }] in time order. */
export function readingsAt(history = [], t = Infinity) {
  const latest = new Map();
  for (const r of history) if (r.t <= t) latest.set(r.key, r.value);
  return [...latest].map(([key, value]) => readingText(key, value));
}

/**
 * The call as a story: paragraphs, no clock and no score. `said` is the player's own report,
 * `asked` the bay's questions ({ line, answer }), `verdict` what the scenario says it was.
 */
export function callStory({ events = [], pr, also = [], complaint = "", said = "", asked = [], impression = null, verdict = null } = {}) {
  const out = [complaint ? `The call came in as: ${complaint.replace(/\.$/, "")}.` : "The call came in."];
  const moments = callMoments(events, { pr, also });
  // A new paragraph after a lull, or before one grows too long to read.
  let para = [], start = null, last = null;
  const flush = () => {
    if (!para.length) return;
    const min = Math.round(start / 60);
    const when = min < 1 ? "In the first minute" : `About ${min === 1 ? "a minute" : `${min} minutes`} in`;
    const [first, ...rest] = para;
    const lead = /^(You|Your|The)\b/.test(first) ? `${when}, ${first[0].toLowerCase()}${first.slice(1)}` : `${when}. ${first}`;
    out.push([lead, ...rest].join(" "));
    para = [];
  };
  for (const m of moments) {
    if (para.length && (m.t - last > 60 || para.length >= 5)) flush();
    if (!para.length) start = m.t;
    para.push(m.text); last = m.t;
  }
  flush();
  if (said) out.push(`At the bay you told the team: "${said}"`);
  for (const q of asked) out.push(q.answer ? `${q.line}\nYou answered: "${q.answer}"` : `${q.line}\nYou had no answer.`);
  if (verdict?.truth) {
    const call = impression ? ` You had called it ${impression}.` : "";
    out.push(`It turned out to be: ${verdict.truth}.${call}`);
    if (verdict.died && verdict.cause) out.push(plain(verdict.cause));
  }
  return out.join("\n\n");
}
