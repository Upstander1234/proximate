// caller.js: one 911 caller. The dispatcher types (or says) anything; the caller answers from what
// they know and can see, which is not the same as what is true.
//
// Every call that moves the conversation returns { lines, reports, events }:
//   lines:   [{ who: "caller", text, t }]                what is heard
//   reports: [{ field, value, said, t }]                 what the caller CLAIMED; a later one of the
//                                                         same field replaces the earlier
//   events:  [{ type, t, ... }]                          answered, went_to_patient, disconnected, ...
// Time is the caller's own clock in seconds, passed in by whoever runs it. Nothing here touches the
// patient's physiology; a change in the scene comes in through update().
import { SCEN } from "../../data/scenarios.js";
import { truthFor, seeded, pick } from "./truth.js";
import { profileFor, referredAs } from "./profile.js";
import { intentsOf } from "./questions.js";
import { words, COMPLAINT, sorePart, HURTS, HAZARD, OPENERS, DEFLECT, NAG, REASSURED } from "./phrases.js";
import { guessMedical } from "./guess.js";
import { CALL_SOURCES, sourceDetails, sourceOpening, sourceWhat, sourceDoubt, sourceRelation } from "./sources.js";
import { callerDeflects, fragmentLine, breathingDetail, misguessColor } from "./skillPanic.js";

// Questions that need eyes on the patient.
const LOOK = new Set(["conscious", "breathing", "breathingCount", "bleeding", "color", "seizure", "stroke", "pain"]);
// Told, not asked: never deflected.
const TOLD = new Set(["goodbye", "stay", "reassure", "cpr", "heimlich", "naloxone", "epipen", "pressure", "recovery", "still", "aspirin", "nothingByMouth", "door", "gather", "goCheck"]);
// Questions an uncooperative caller sees no point in.
const PRYING = new Set(["callerName", "relation", "history", "meds", "allergies", "age", "patientName", "onset", "drugs"]);
// Seconds between breaths a caller would count off.
const BREATH_GAP = { normal: 4, labored: 2, agonal: 11 };

const clamp = (x) => Math.max(0, Math.min(1, x));
const list = (a) => (a.length < 2 ? a[0] : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`);
const swapDigits = (n) => Number(String(n).replace(/^(\d*)(\d)(\d)$/, "$1$3$2"));

/**
 * @param {object} o  scen + map + at (building id), or a ready truth. seed: same seed, same caller.
 *                    profile: pins parts of the caller (profile.js).
 */
export function createCaller({ scen, map = null, at = null, truth = null, seed = null, id = null, profile = {} } = {}) {
  const key = seed ?? `${scen ?? truth?.scen}:${at}`;
  const real = { ...(truth ?? truthFor(scen, { map, at, seed: key })) };
  const rng = seeded(`${key}:caller`);
  // Guesswork has its own stream, so how often a caller is wrong does not move anything else they
  // say or do for the same seed.
  const guessRng = seeded(`${key}:guess`);
  const who = profileFor(SCEN[real.scen] ?? {}, real, rng, profile);
  const c = words(real, who.relation, referredAs(who.relation, real.sex));
  const place = real.place;
  const source = who.source && who.source !== "person" && CALL_SOURCES[who.source] ? CALL_SOURCES[who.source] : null;
  const sourceInfo = source ? sourceDetails(source.id, real, key) : null;

  const state = {
    status: "ringing", distress: who.start, withPatient: who.withPatient,
    answeredAt: null, lastAt: 0, heldAt: null, talked: 0, nags: 0, reassurances: 0,
    asked: {}, addressGiven: null, clueTold: !real.clue,
  };
  const transcript = [];
  let queue = [];
  let colorWrong = false;

  const make = () => ({ lines: [], reports: [], events: [] });

  function style(text) {
    let out = text;
    if (who.talk === "rushed" && state.distress > 0.6 && rng() < 0.45) out = `${pick(rng, ["Oh God.", "Please.", "Okay, okay."])} ${out}`;
    else if (who.talk === "slurred" && rng() < 0.6) out = `Uhh... ${out}`;
    else if (who.talk === "curt" && rng() < 0.4) out = `Look. ${out}`;
    else if (who.talk === "broken" && rng() < 0.6) out = `I... I don't... ${out}`;
    else if (who.talk === "rambling" && rng() < 0.35) out = `${out} I was only just saying this morning, you never know, do you.`;
    return fragmentLine(out, { distress: state.distress, skill: who.skill });
  }
  function say(out, t, text, reports = {}, { plain = false } = {}) {
    const line = { who: "caller", text: plain ? text : style(text), t };
    out.lines.push(line);
    transcript.push(line);
    for (const [field, value] of Object.entries(reports)) out.reports.push({ field, value, said: line.text, t });
    return out;
  }
  const later = (at, fn) => queue.push({ at, fn });
  const event = (out, type, t, extra = {}) => { out.events.push({ type, t, ...extra }); return out; };
  const feel = (d) => { state.distress = clamp(state.distress + d); };
  const complaint = () => {
    const base = COMPLAINT[real.kind](c, real);
    return !c.self && !real.conscious && !["unresponsive", "seizure", "faint"].includes(real.kind) ? `${base} And ${c.hes} not responding!` : base;
  };

  function hangUp(out, t, type = "disconnected", why = "line") {
    state.status = type === "ended" ? "ended" : "disconnected";
    queue = [];
    return event(out, type, t, { why });
  }

  // ---- what they know ---------------------------------------------------------------------------

  function address(out, t, times, verify) {
    if (!place) return say(out, t, "I don't know where this is.");
    if (place.road) {
      const res = say(out, t, `We're out in the road, at ${place.road}.`, { location: { text: place.road, id: place.id, exact: true } });
      if (verify) event(out, "addressCheck", t, { kind: "confirm", text: place.road, corrected: false });
      return res;
    }
    const knowsNumber = place.number == null || who.knowsAddress || (!who.vague && (who.knows === "family" || (who.knows === "friend" && who.sight > 0.5)));
    if (!knowsNumber) {
      if (times === 1) return say(out, t, `I don't know the number. We're on ${place.street}.`, { location: { text: place.street, exact: false } });
      say(out, t, "Hang on, let me look for a number.");
      later(t + 6, (o, now) => { state.addressGiven = place.address; say(o, now, `Okay, it says ${place.number}. ${place.number} ${place.street}.`, { location: { text: place.address, exact: true } }); });
      return out;
    }
    if (state.addressGiven === null) {
      const slip = place.number > 9 && rng() < (1 - who.sight) * 0.5 + (state.distress > 0.75 ? 0.15 : 0);
      const n = slip ? swapDigits(place.number) : place.number;
      state.addressGiven = place.number == null ? place.address : `${n} ${place.street}`;
      return say(out, t, `It's ${state.addressGiven}.`, { location: { text: state.addressGiven, exact: true } });
    }
    if (state.addressGiven !== place.address) {
      const from = state.addressGiven;
      state.addressGiven = place.address;
      const res = say(out, t, `No, wait, sorry. It's ${place.address}. ${String(place.number).split("").join(" ")}.`, { location: { text: place.address, exact: true } });
      event(out, "addressCheck", t, { kind: "confirm", text: place.address, from, corrected: true });
      return res;
    }
    const res = say(out, t, verify ? `Yes, ${place.address}. That's right.` : `${place.address}. I told you.`, { location: { text: place.address, exact: true, verified: verify } });
    if (verify) event(out, "addressCheck", t, { kind: "confirm", text: place.address, corrected: false });
    return res;
  }

  function age() {
    if (real.age < 1) { const m = Math.max(1, Math.round(real.age * 12)); return [`${m} months.`, m / 12]; }
    if (c.self) return [`I'm ${real.age}.`, real.age];
    if (who.knows === "family") return [`${c.Hes} ${real.age}.`, real.age];
    if (who.knows === "friend") { const a = Math.max(1, Math.round(real.age / 5) * 5); return [`About ${a}, I think.`, a]; }
    if (real.age < 13) return [`Just a kid. Maybe ${real.age + (rng() < 0.5 ? 1 : 0)}?`, real.age];
    const a = Math.max(20, Math.floor((real.age + (rng() - 0.5) * 20) / 10) * 10);
    return [`I don't know. Maybe in ${c.his} ${a}s?`, a];
  }

  function medical(out, t, field, has, line, none) {
    if (who.knows === "stranger") return say(out, t, `No idea. I don't know ${c.him}.`, { [field]: "unknown" });
    if (who.knows === "friend" && rng() < 0.5) return say(out, t, "I'm not sure, honestly.", { [field]: "unknown" });
    // A caller who does not share a household with the patient can be confidently wrong about it
    // (guess.js). The record keeps what they claimed, not the truth.
    if (guessMedical({ knows: who.knows, has: !!has, rng: guessRng }) === "wrongNone")
      return say(out, t, field === "allergies" ? "No allergies that I know of." : "I don't think so.", { [field]: "none known" });
    if (!has) return say(out, t, none, { [field]: "none known" });
    return say(out, t, line, { [field]: has });
  }

  function breathing(out, t, probing) {
    const b = real.breathing;
    const count = breathingDetail(b, who.skill);
    if (b === "normal") return say(out, t, c.p(`Yes, ${c.hes} breathing okay.${count ? ` ${count}` : ""}`, `I'm breathing okay.${count ? ` ${count}` : ""}`), { breathing: "normal" });
    if (b === "labored") return say(out, t, c.p(`${c.Hes} breathing, but it's really hard for ${c.him}.${count ? ` ${count}` : ""}`, `It's... hard... to breathe.${count ? ` ${count}` : ""}`), { breathing: "difficult" });
    // Agonal breathing sounds like breathing to somebody who has never heard it.
    if (b === "agonal") {
      if (!probing && who.sight < 0.8) return say(out, t, `Yes, ${c.hes} breathing. Kind of snoring.`, { breathing: "normal" });
      return say(out, t, "No, it's weird. Like a gasp, and then nothing for a while.", { breathing: "abnormal" });
    }
    if (!probing && who.sight < 0.5) return say(out, t, "I don't know! I can't tell!", { breathing: "unknown" });
    return say(out, t, `No. ${c.Hes} not breathing.`, { breathing: "none" });
  }

  function countBreaths(out, t) {
    say(out, t, "Okay, I'll say when.", {}, { plain: true });
    const gap = BREATH_GAP[real.breathing];
    if (!gap) {
      later(t + 8, (o, now) => say(o, now, "Nothing. I'm not seeing anything.", { breathing: "none" }));
      return out;
    }
    for (let i = 1; i <= 3; i++) later(t + gap * i, (o, now) => say(o, now, "Now.", i < 3 ? {} : { breathGapSeconds: gap }, { plain: true }));
    return out;
  }

  function instruction(out, t, value, ok, yes, no) {
    return say(out, t, ok ? yes : no, { instruction: { value, accepted: ok } });
  }

  function reassure(out, t, text) {
    const onlyCalm = /calm down/i.test(text) && !/coming|sending|on (the|their|its) way|help/i.test(text);
    if (onlyCalm) {
      if (who.talk === "curt" || state.distress > 0.7) { feel(0.05); return say(out, t, "Don't tell me to calm down!", {}, { plain: true }); }
      feel(-0.02);
    } else {
      // The first time somebody hears help is coming does the most.
      feel(-0.25 / (1 + state.reassurances));
      state.reassurances++;
    }
    return say(out, t, pick(rng, REASSURED));
  }

  function volunteer(out, t) {
    if (state.clueTold || !state.withPatient) return out;
    state.clueTold = true;
    return say(out, t, `Oh, and ${real.clue}.`, { clue: real.clue });
  }

  // What a source can answer, and what it says when the question is outside its slice of the call.
  function sourceAnswer(out, t, intent) {
    const soft = intent === "goodbye" || intent === "stay" || intent === "reassure";
    if (!soft && !TOLD.has(intent) && !source.knows.includes(intent)) return say(out, t, sourceDoubt(source.id, intent), {}, { plain: true });
    if (TOLD.has(intent) && source.noVoice && !soft) {
      return instruction(out, t, intent, false, "", source.id === "pendant"
        ? "The pendant cannot hear you. There is no one on the line."
        : "I'm at the alarm company. There is no one at the address to do that.");
    }
    if (intent === "what") {
      const said = sourceWhat(source.id, real, c);
      return say(out, t, said, { complaint: { kind: real.kind, text: said } }, { plain: true });
    }
    if (intent === "address" || intent === "verify") {
      if (!place) return say(out, t, "I don't have an address for this call.", {}, { plain: true });
      const where = place.road ?? place.address ?? place.street;
      const res = say(out, t, `It's ${where}.`, { location: { text: where, id: place.id, exact: true, ...(intent === "verify" ? { verified: true } : {}) } }, { plain: true });
      if (intent === "verify") event(out, "addressCheck", t, { kind: "confirm", text: where, corrected: false });
      return res;
    }
    if (intent === "gate") {
      const acc = sourceInfo?.access;
      const code = acc?.kind === "key safe" ? acc.code : null;
      const text = code ? `The key safe is by the door. The code is ${code}.`
        : acc ? `There is no gate code. ${acc.text}` : "There is no gate code. The front door is open.";
      const res = say(out, t, text, { gateCode: code ?? "none" }, { plain: true });
      event(out, "addressCheck", t, { kind: "gate", text: code ?? "none" });
      return res;
    }
    if (intent === "cross" || intent === "unit" || intent === "landmark") {
      const value = intent === "cross" ? place?.cross : intent === "unit" ? place?.unit : place?.landmark;
      const text = value ? { cross: `The cross street is ${value}.`, unit: `It's ${value}.`, landmark: `We're near ${value}.` }[intent]
        : { cross: "I don't know the cross street.", unit: "It's just the one place, no apartment number.", landmark: "There's nothing much around, just buildings." }[intent];
      const field = intent === "cross" ? "crossStreet" : intent;
      const res = say(out, t, text, { [field]: value ?? "none" }, { plain: true });
      event(out, "addressCheck", t, { kind: intent, text: value ?? "none" });
      return res;
    }
    if (intent === "access") return say(out, t, sourceInfo?.access?.text ?? "The door is open, you can come right in.", { access: sourceInfo?.access?.kind ?? "open" }, { plain: true });
    if (intent === "relation") return say(out, t, sourceRelation(source.id), { relation: who.relation }, { plain: true });
    if (intent === "callback") return say(out, t, `The callback number is ${who.callback}.`, { callback: who.callback }, { plain: true });
    if (intent === "callerName") return say(out, t, `It's ${who.name}.`, { callerName: who.name }, { plain: true });
    if (intent === "age" && source.id === "clinic") {
      const a = real.age;
      return say(out, t, a < 1 ? `${Math.max(1, Math.round(a * 12))} months.` : `${a}.`, { age: a }, { plain: true });
    }
    return null;
  }

  function answerOne(out, t, intent, text) {
    const times = (state.asked[intent] = (state.asked[intent] ?? 0) + 1);
    if (source) {
      const handled = sourceAnswer(out, t, intent);
      if (handled) return handled;
    }
    switch (intent) {
      case "what": return say(out, t, times === 1 ? complaint() : `Like I said. ${complaint()}`, { complaint: { kind: real.kind, text: COMPLAINT[real.kind](c, real) } });
      case "address": return address(out, t, times, false);
      case "verify": return state.addressGiven === null ? address(out, t, (state.asked.address = (state.asked.address ?? 0) + 1), true) : address(out, t, times, true);
      case "cross": {
        if (place?.cross && (who.knows !== "stranger" || times > 1)) {
          const res = say(out, t, `The cross street is ${place.cross}.`, { crossStreet: place.cross });
          event(out, "addressCheck", t, { kind: "cross", text: place.cross });
          return res;
        }
        const res = say(out, t, "I don't know the cross street.");
        event(out, "addressCheck", t, { kind: "cross", text: "none" });
        return res;
      }
      case "landmark": {
        if (place?.landmark) {
          const res = say(out, t, `We're near ${place.landmark}.`, { landmark: place.landmark });
          event(out, "addressCheck", t, { kind: "landmark", text: place.landmark });
          return res;
        }
        const res = say(out, t, "There's nothing much around, just buildings.");
        event(out, "addressCheck", t, { kind: "landmark", text: "none" });
        return res;
      }
      case "unit": {
        if (place?.unit) {
          const res = say(out, t, `It's ${place.unit}.`, { unit: place.unit });
          event(out, "addressCheck", t, { kind: "unit", text: place.unit });
          return res;
        }
        if (place && place.floors > 1) {
          const res = say(out, t, `We're inside, one of the floors. There are ${place.floors} floors here.`, { access: "multi-story" });
          event(out, "addressCheck", t, { kind: "unit", text: "none" });
          return res;
        }
        const res = say(out, t, "It's just the one place, no apartment number.");
        event(out, "addressCheck", t, { kind: "unit", text: "none" });
        return res;
      }
      case "gate": {
        if (place?.gateCode) {
          const res = say(out, t, `The gate code is ${place.gateCode}.`, { gateCode: place.gateCode });
          event(out, "addressCheck", t, { kind: "gate", text: place.gateCode });
          return res;
        }
        const res = say(out, t, "There's no gate code. The front door is open.", { gateCode: "none" });
        event(out, "addressCheck", t, { kind: "gate", text: "none" });
        return res;
      }
      case "callback": {
        if (who.temperament === "intoxicated" && times === 1) return say(out, t, "My number? It's... hang on. I never call myself.");
        return say(out, t, `It's ${who.callback}.`, { callback: who.callback });
      }
      case "callerName": return say(out, t, `It's ${who.name}.`, { callerName: who.name });
      case "relation": return say(out, t, c.self ? "It's me. I'm the one who needs help."
        : who.knows === "stranger" ? `I don't know ${c.him}. I just walked up.` : `${c.Hes} ${c.who}.`, { relation: who.relation });
      case "count": {
        const n = real.patients + (real.patients > 1 && who.sight < 0.6 ? -1 : 0);
        return say(out, t, n === 1 ? c.p(`Just ${c.him}.`, "Just me.") : `There's ${n} of them, I think.`, { patientCount: n });
      }
      case "conscious": {
        if (real.conscious) return say(out, t, c.p(`Yes, ${c.hes} awake.`, "I'm awake. I'm talking to you."), { conscious: true });
        // Somebody making noises can pass for awake until the caller actually tries them.
        if (times === 1 && real.breathing === "agonal" && who.sight < 0.6 && !/shake|shout|wake|respond|talk/i.test(text))
          return say(out, t, `I think so? ${c.Hes} making noises.`, { conscious: true });
        feel(times === 1 ? 0.05 : 0);
        return say(out, t, `No. ${c.Hes} not waking up.`, { conscious: false });
      }
      case "breathing": return breathing(out, t, times > 1 || /normal|properly|regular/i.test(text));
      case "breathingCount": return countBreaths(out, t);
      case "bleeding": return say(out, t, { none: "No, I don't see any blood.", some: "Yes, there's some blood.", heavy: "Yes! There's a lot of blood!" }[real.bleeding], { bleeding: real.bleeding });
      case "color": {
        const [line, value] = real.breathing === "none" || real.breathing === "agonal" ? [`${c.His} lips look bluish, kind of gray.`, "blue or gray"]
          : real.breathing === "labored" || real.bleeding === "heavy" ? [c.p(`${c.He} looks really pale.`, "I guess I look pale."), "pale"] : ["Looks normal to me.", "normal"];
        if (colorWrong) { colorWrong = false; return say(out, t, `Wait, no. Sorry. ${line}`, { color: value }); }
        if (value !== "normal" && misguessColor({ distress: state.distress, skill: who.skill, rng: guessRng })) {
          colorWrong = true;
          return say(out, t, "Looks normal to me.", { color: "normal" });
        }
        return say(out, t, line, { color: value });
      }
      case "stroke": {
        if (!real.conscious) return say(out, t, `${c.He} can't do that, ${c.hes} not responding.`, { stroke: "cannot check" });
        return real.kind === "stroke"
          ? say(out, t, c.p(`One side of ${c.his} face is drooping and the words come out wrong.`, "One side of my face feels like it's drooping."), { stroke: "signs present" })
          : say(out, t, c.p(`No, ${c.his} face looks normal and ${c.he} sounds normal.`, "No, my face feels normal."), { stroke: "no signs" });
      }
      case "pain": {
        if (!real.conscious) return say(out, t, `${c.He} can't tell me.`, { pain: "unknown" });
        const part = sorePart(real);
        if (part) return say(out, t, c.p(`${c.He} says it's ${c.his} ${part}.`, `It's my ${part}.`), { pain: part });
        return HURTS.has(real.kind) ? say(out, t, c.p(`${c.He} says it hurts all over.`, "It hurts all over."), { pain: "all over" })
          : say(out, t, c.p(`${c.He} hasn't said anything hurts.`, "Nothing really hurts."), { pain: "none reported" });
      }
      case "seizure": return real.seizing ? say(out, t, `${c.Hes} still shaking!`, { seizing: true })
        : say(out, t, real.kind === "seizure" ? c.p(`The shaking stopped. ${c.Hes} just out of it now.`, "I think it stopped.") : "No, no shaking.", { seizing: false });
      case "safety": {
        if (real.hazard) return say(out, t, HAZARD[real.hazard], { hazard: real.hazard });
        return say(out, t, "Yes, it's safe. Nothing like that.", { hazard: "none" });
      }
      case "age": { const [line, value] = age(); return say(out, t, line, { age: value }); }
      case "sex": return say(out, t, c.p(`${c.Hes} ${c.female ? "a woman" : "a man"}.`, c.female ? "I'm a woman." : "I'm a man."), { sex: real.sex });
      case "patientName": return who.knows === "stranger" ? say(out, t, "I don't know their name.")
        : say(out, t, c.p(`${c.His} name is ${real.name}.`, `It's ${real.name}.`), { patientName: real.name });
      case "history": return medical(out, t, "history", real.history.length ? real.history : null, `${c.p(c.Hes, "I've")} got ${list(real.history.length ? real.history : [""])}.`, "Nothing that I know of.");
      case "meds": return medical(out, t, "meds", real.meds.length ? real.meds : null, `${c.p(`${c.He} takes`, "I take")} ${list(real.meds.length ? real.meds : [""])}.`, c.p(`I don't think ${c.he} takes anything.`, "I don't take anything."));
      case "allergies": return medical(out, t, "allergies", real.allergy === "none" ? null : real.allergy, `Yes, ${real.allergy}.`, "No allergies that I know of.");
      case "drugs": {
        const used = real.kind === "overdose" || /needle|pill|bottle/.test(real.clue ?? "");
        if (!used) return say(out, t, c.p("Not that I know of.", "No."), { drugs: "denied" });
        if (real.fears?.includes("police") && !state.reassurances) return say(out, t, "No. Nothing like that. You're not sending the cops, are you?", { drugs: "denied" });
        state.clueTold = true;
        return say(out, t, `Yeah. I think ${c.he} took something. ${real.clue ? `And ${real.clue}.` : ""}`.trim(), { drugs: "suspected", ...(real.clue ? { clue: real.clue } : {}) });
      }
      case "pregnant": return say(out, t, real.pregnant ? c.p(`Yes, ${c.hes} pregnant.`, "Yes, I'm pregnant.") : c.female ? "No, I don't think so." : "What? No.", { pregnant: !!real.pregnant });
      case "onset": return who.knows === "stranger" ? say(out, t, "I don't know, I just got here.", { onset: "unknown" })
        : say(out, t, real.onset.startsWith("it's") ? `${real.onset[0].toUpperCase()}${real.onset.slice(1)}.` : `It started ${real.onset}.`, { onset: real.onset });
      case "access": return say(out, t, place && place.floors > 1 ? "The front door's probably locked, you'd have to be let in." : "The door's open, you can come right in.", { access: place && place.floors > 1 ? "locked entry" : "open" });

      // ---- instructions before anybody arrives ----
      case "cpr": {
        const need = !real.conscious && real.breathing !== "normal" && real.breathing !== "labored";
        return instruction(out, t, "cpr", need, "Okay. I'm pushing. One, two, three, four...", real.conscious ? c.p(`Why? ${c.Hes} awake!`, "But I'm awake!") : `But ${c.hes} still breathing!`);
      }
      case "heimlich": return instruction(out, t, "heimlich", real.kind === "choking" && !c.self, "Okay, I'm trying it.", "Nobody's choking.");
      case "naloxone": return instruction(out, t, "naloxone", who.knows !== "stranger" && real.kind !== "diabetic" && /needle/.test(real.clue ?? ""), "There's some in the drawer. Okay, spraying it in the nose.", "We don't have any of that.");
      case "epipen": return instruction(out, t, "epipen", real.kind === "allergy", c.p(`Okay, I've got ${c.his} pen. Putting it in the leg.`, "Okay, I'm using my pen."), "We don't have one.");
      case "pressure": return instruction(out, t, "pressure", real.bleeding !== "none", "Okay, I'm pressing on it hard.", "There's nothing bleeding.");
      case "recovery": return instruction(out, t, "recovery", !real.conscious && !c.self, `Okay, I've rolled ${c.him} onto ${c.his} side.`, c.p(`${c.He} won't let me.`, "Okay, I'll try."));
      case "still": return instruction(out, t, "still", true, c.p(`Okay, I won't let ${c.him} move.`, "Okay, I won't move."), "");
      case "aspirin": return instruction(out, t, "aspirin", real.conscious && real.allergy !== "aspirin", c.p(`Okay, ${c.hes} chewing one.`, "Okay, chewing it."), `${c.He} can't take anything right now.`);
      case "nothingByMouth": return instruction(out, t, "nothingByMouth", true, "Okay, nothing to eat or drink.", "");
      case "door": return instruction(out, t, "door", true, "Okay, I'll make sure they can get in.", "");
      case "gather": return instruction(out, t, "gather", true, "Okay, I'll grab the medicine bottles.", "");
      case "goCheck": {
        if (c.self) return say(out, t, "I'm right here. It's me.");
        if (state.withPatient) return say(out, t, `I'm right here with ${c.him}.`);
        say(out, t, "Okay, I'm going. Hang on.");
        later(t + 5, (o, now) => { state.withPatient = true; event(o, "went_to_patient", now); say(o, now, `Okay, I'm with ${c.him} now.`); volunteer(o, now); });
        return out;
      }
      case "reassure": return reassure(out, t, text);
      case "stay": return say(out, t, "Okay, I'm staying on.");
      case "goodbye": { say(out, t, "Okay. Please hurry.", {}, { plain: true }); return hangUp(out, t, "ended", "released"); }
      default: return out;
    }
  }

  /** Answer one intent, going to look first where that needs eyes, or refusing where upset. */
  function respond(out, t, intent, text) {
    // A fire seen from outside: there is nobody in front of them to check.
    if (real.patients === 0 && (LOOK.has(intent) || intent === "age" || intent === "patientName")) return say(out, t, "I don't know if anybody's in there.");
    if (LOOK.has(intent) && !state.withPatient) {
      say(out, t, "I'm in the other room. Hang on, let me go look.");
      later(t + 5, (o, now) => { state.withPatient = true; event(o, "went_to_patient", now); answerOne(o, now, intent, text); });
      return out;
    }
    // Asking for the address a second time counts as asking again, however it is put.
    const key = intent === "verify" ? "address" : intent;
    if (!TOLD.has(intent) && !state.asked[key]) {
      const panics = callerDeflects({ distress: state.distress, skill: who.skill, talk: who.talk, intent });
      const balks = who.talk === "curt" && state.distress >= 0.4 && PRYING.has(intent);
      // A dispatcher who simply asks again gets the answer (repetitive persistence).
      if ((panics || balks) && rng() < 0.6) {
        state.asked[key] = 1;
        return say(out, t, pick(rng, DEFLECT[who.talk] ?? DEFLECT.rushed), {}, { plain: true });
      }
    }
    return answerOne(out, t, intent, text);
  }

  // ---- the line ---------------------------------------------------------------------------------

  const api = {
    id: id ?? `call-${key}`, truth: real, profile: who, state, transcript,

    /** What the phone network tells the console before anybody says a word. */
    ali() {
      if (who.phoneType === "wireline") return { type: "wireline", callback: who.callback, subscriber: who.name, address: place?.address ?? null, pos: place?.pos ?? null, radiusM: 0 };
      const r = seeded(`${key}:ali`);
      const radiusM = Math.round(40 + r() * 220);
      const a = r() * Math.PI * 2, d = r() * radiusM * 0.8;
      const pos = place?.pos ? { x: Math.round(place.pos.x + Math.cos(a) * d), y: Math.round(place.pos.y + Math.sin(a) * d) } : null;
      return { type: "wireless", callback: who.callback, subscriber: null, address: null, pos, radiusM };
    },

    answer(t = 0) {
      const out = make();
      if (state.status !== "ringing") return out;
      state.status = "talking"; state.answeredAt = state.lastAt = t;
      event(out, "answered", t);
      if (real.prank) return say(out, t, "Yeah, um, my buddy's not breathing.", { complaint: { kind: "unresponsive", text: "My buddy's not breathing." } }, { plain: true });
      if (source) {
        const text = sourceOpening(source.id, real, c, who, sourceInfo);
        const generic = source.id === "careHome" || source.id === "clinic" ? sourceWhat(source.id, real, c)
          : `Medical ${source.id === "pendant" ? "alert pendant" : "alarm"} activation.`;
        return say(out, t, text, {
          complaint: { kind: real.kind, text: generic },
          ...(place?.address ? { location: { text: place.address, id: place.id, exact: true } } : {}),
          ...(sourceInfo ? { access: sourceInfo.access.kind } : {}),
        }, { plain: true });
      }
      const text = OPENERS[who.temperament](complaint());
      const told = ["calm", "anxious", "panicked", "chatty"].includes(who.temperament);
      return say(out, t, text, told ? { complaint: { kind: real.kind, text: COMPLAINT[real.kind](c, real) } } : {}, { plain: true });
    },

    /** Anything the dispatcher types or says. */
    ask(text, t = state.lastAt) {
      const out = make();
      if (state.status !== "talking") return out;
      transcript.push({ who: "dispatcher", text, t });
      state.lastAt = t; state.talked++; state.nags = 0;
      if (real.prank) { say(out, t, "(Laughter.)", {}, { plain: true }); return hangUp(out, t, "disconnected", "hung up"); }
      let intents = intentsOf(text);
      if (!intents.length) {
        event(out, "unmatched", t, { text });
        return say(out, t, state.distress > 0.6 ? "What? I don't understand what you're asking!" : "Sorry, what do you mean?", {}, { plain: true });
      }
      // Very upset people take in one thing at a time.
      if ((who.talk === "rushed" && state.distress >= 0.7) || who.talk === "broken") intents = intents.slice(0, 1);
      for (const i of intents) { if (state.status !== "talking") break; respond(out, t, i, text); }
      if (state.status === "talking" && state.talked === 4) volunteer(out, t);
      return out;
    },

    /** Call often. Delayed answers, the caller breaking the silence, and the line dropping. */
    tick(t) {
      const out = make();
      if (state.status === "hold" && t - state.heldAt > who.patience) return hangUp(out, t, "disconnected", "gave up on hold");
      if (state.status !== "talking") return out;
      const due = queue.filter((q) => q.at <= t).sort((a, b) => a.at - b.at);
      queue = queue.filter((q) => q.at > t);
      for (const q of due) { q.fn(out, t); state.lastAt = t; }
      if (who.dropsAfter != null && t - state.answeredAt >= who.dropsAfter) {
        who.dropsAfter = null;
        return hangUp(out, t, "disconnected", "line dropped");
      }
      const wait = who.talk === "rushed" ? 16 : 30;
      if (!queue.length && t - state.lastAt >= wait && state.nags < 3) {
        state.nags++; state.lastAt = t; feel(0.08);
        say(out, t, pick(rng, NAG[who.talk] ?? NAG.other), {}, { plain: true });
        if (state.nags === 2) volunteer(out, t);
      }
      return out;
    },

    /** The scene changed (the simulation says so). The caller notices if they are looking. */
    update(patch, t = state.lastAt) {
      const was = { ...real };
      Object.assign(real, patch);
      const notice = (o, now) => {
        if (was.conscious && !real.conscious) { feel(0.2); say(o, now, `Wait. ${c.Hes} not answering me anymore!`, { conscious: false }); }
        if (was.breathing !== "none" && real.breathing === "none") { feel(0.25); say(o, now, `${c.Hes} stopped breathing! ${c.He} stopped!`, { breathing: "none" }); }
        else if (was.breathing !== real.breathing && real.breathing === "agonal") { feel(0.15); say(o, now, `${c.His} breathing sounds really strange now.`, { breathing: "abnormal" }); }
        else if (was.breathing !== real.breathing && real.breathing === "labored") { feel(0.1); say(o, now, `${c.Hes} struggling to breathe now.`, { breathing: "difficult" }); }
        if (was.bleeding !== "heavy" && real.bleeding === "heavy") { feel(0.2); say(o, now, "There's so much more blood now!", { bleeding: "heavy" }); }
        if (!was.seizing && real.seizing) { feel(0.2); say(o, now, `${c.Hes} shaking! I think it's a seizure!`, { seizing: true }); }
      };
      if (!c.self && state.withPatient) later(t + 2 + (1 - who.sight) * 14, notice);
      return make();
    },

    hold(t = state.lastAt) {
      if (state.status === "talking") { state.status = "hold"; state.heldAt = t; }
      return make();
    },
    resume(t) {
      const out = make();
      if (state.status !== "hold") return out;
      const waited = t - state.heldAt;
      state.status = "talking"; state.lastAt = t;
      // Anything that was due while they waited is said late, not lost.
      queue = queue.map((q) => ({ ...q, at: Math.max(q.at, t + 1) }));
      feel(Math.min(0.3, waited / 200));
      return say(out, t, waited > 20 ? "Hello?! I've been waiting!" : "Yes, I'm here.", {}, { plain: true });
    },

    /** The line is closed from the console, answered or not. */
    release(t = state.lastAt) {
      const out = make();
      return ["ringing", "talking", "hold"].includes(state.status) ? hangUp(out, t, "ended", "released") : out;
    },

    /** Ring them back on the number the console has. */
    callBack(t) {
      const out = make();
      if (state.status !== "disconnected" && state.status !== "ended") return out;
      if (real.prank || rng() < 0.15) return event(out, "no_answer", t);
      state.status = "talking"; state.answeredAt = state.lastAt = t; state.nags = 0;
      event(out, "answered", t, { callBack: true });
      return say(out, t, "Hello? Sorry, we got cut off. Is someone coming?", {}, { plain: true });
    },
  };
  return api;
}
