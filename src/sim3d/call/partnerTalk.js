// partnerTalk.js: talking with the partner: orders, questions about the call, ideas in both directions
// and a shared plan. The partner knows only what has been measured, asked or seen, offers what an EMT
// would offer, and never names a diagnosis. A model, if the player chose one, only handles talk the
// rules below cannot place, and can only propose from the same list of jobs.
import { parseReply, buildPartnerPrompt } from "../../dialogue/conversation/brain.js";
import { truthfulLine } from "../../dialogue/dialogueFactGuard.js";
import { askModel } from "../../dialogue/conversation/providers.js";
import { volunteerGapS } from "../../call/partnerTraits.js";
import { protocolSteps, jobLevel, challenge } from "./partnerProtocol.js";
import { TASKS } from "../../gear.js";
import { LEVELS } from "../../scope.js";

// What can go in a plan. `task` is a job the partner can do with their hands (call/partner.js).
export const STEPS = [
  { id: "vitals", task: "vitals", label: "a set of vitals", re: /vital/i },
  { id: "attachPulseOx", task: "attachPulseOx", label: "the pulse ox", re: /pulse ?ox|\bsats?\b.*on|oximeter/i },
  { id: "attachBpCuff", task: "attachBpCuff", label: "the BP cuff", re: /cuff|blood pressure on|take (a |the |his |her )?(bp|pressure)/i },
  { id: "assessPupils", task: "assessPupils", label: "pupils", re: /pupil/i },
  { id: "glucoseCheck", task: "glucoseCheck", label: "a blood sugar", re: /\bsugar\b|glucose|\bbgl\b|\bcbg\b|finger ?stick|\bdextro/i },
  // Taken up from an offer only: the words that order it are voiceCommands.js's own.
  { id: "cpr", task: "cpr", label: "compressions", re: /(?!)/ },
  { id: "bvm", task: "bvm", label: "bagging", re: /\bbag (him|her|them|the patient)|\bbvm\b|start bagging|ventilat/i },
  { id: "leads", task: "leads", label: "the monitor leads", re: /\b(leads|electrodes|ecg|ekg|(12|twelve)[- ]?lead)\b|\bon(to)? the monitor\b/i },
  { id: "applyPads", task: "applyPads", label: "the pads", re: /\bpads\b/i },
  // Not a question about it, not their oxygen at home, not taking it off, and not another device.
  { id: "o2", task: "o2", label: "oxygen", re: /^(?!\s*(is|are|does|do|did|has|have|how|what)\b)(?!.*\b(off|remove|home|cannula|simple mask)\b).*(\b(oxygen(?! (sat|level))|o2(?! sat)|nrb|high[- ]?flow)\b|non.?rebreather)/i },
  { id: "attachThermo", task: "attachThermo", label: "a temperature", re: /\btemp(erature)?\b|thermometer/i },
  { id: "fetchMonitor", task: "fetchMonitor", label: "the monitor", re: /(get|grab|bring|fetch).*monitor/i },
  // No task: suction is the player's hands (interact/suction.js). The partner can see a mouth
  // full of fluid and say so, and it goes on the plan as the player's job, the way the history does.
  { id: "suction", label: "suctioning the airway", re: /suction|yankauer|\bsuck/i },
  { id: "history", label: "the history", re: /history|meds|medication|allerg|\bsample\b|\bopqrst\b|talk to/i },
  { id: "load", label: "getting on the cot", re: /cot|stretcher|load/i },
  { id: "transport", label: "transport", re: /transport|hospital|\bgo\b|roll(ing)? out|drive/i },
];
const READINGS = [["bp", /pressure|\bbp\b/i, "Pressure"], ["spo2", /\bsats?\b|spo2|saturation|oxygen level/i, "Sat"], ["pr", /pulse|heart rate|\bhr\b|\brate\b/i, "Pulse"], ["glu", /\bsugar\b|glucose|\bbgl\b|\bcbg\b/i, "Sugar"], ["temp", /\btemp(erature)?\b|thermometer/i, "Temp"]];
/** What the partner offers when asked for a reading nobody has taken. Keyed by READINGS' own key. */
const NO_READING = {
  bp: { id: "attachBpCuff", text: "Don't have one. Want me to put the cuff on?" },
  spo2: { id: "attachPulseOx", text: "Don't have one. Want me to put the pulse ox on?" },
  pr: { id: "attachPulseOx", text: "Don't have one. Want me to put the pulse ox on?" },
  glu: { id: "glucoseCheck", text: "Haven't got a sugar. Want me to check one?" },
  temp: { id: "attachThermo", text: "Haven't taken one. Want me to get a temperature?" },
};
const YES = /^\s*(yes|yeah|yep|sure|ok(ay)?|do it|go ahead|please( do)?|sounds good|agreed|let'?s do (it|that)|copy)\b/i;
const NO = /^\s*(no|nope|not yet|hold (on|off)|wait|negative|don'?t)\b/i;
const mins = (s) => (s < 60 ? `${Math.round(s)} seconds` : `${Math.floor(s / 60)} minute${s < 120 ? "" : "s"}`);
const listed = (a) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} then ${a.at(-1)}`);
const shown = (v) => (v && typeof v === "object" ? `${v.sys ?? v.sbp ?? "?"} over ${v.dia ?? v.dbp ?? "?"}` : String(v));

/**
 * @param {object} p.partner   call/partner.js
 * @param {function} p.order   gives a job the way the ring does; returns {say, kind}
 * @param {function} p.observed measured readings {vital: {value, at}}
 * @param {function} p.seated   true while the partner is in a cab seat: they offer nothing for the patient
 * @param {function} p.can      false for a job the scene cannot do now, which is then not offered
 * @param {function} p.away     true while the partner cannot reach the patient: a planned job waits
 */
export function createPartnerTalk({ partner, order, state, observed = () => ({}), now = () => state.t ?? 0,
  signs = () => null, pulse = () => null, seated = () => false, away = () => false, cotEnd = () => null, can = () => true,
  reminders = () => false, pr = { subj: "he", obj: "him", poss: "his" }, config, ask = askModel }) {
  let plan = [], offer = null, lastVolunteer = 0, start = null;
  const offered = new Set(), challenged = new Set();
  const name = partner.name.toUpperCase();
  const line = (text) => ({ say: `${name}: "${text}"` });
  const step = (id) => STEPS.find((s) => s.id === id);

  const done = (s) => (s.who === "partner" ? s.given : s.id === "history" ? !!(state.sampleAsked && state.opqrstAsked) : s.done);
  const remaining = () => plan.filter((s) => !done(s));
  const describe = () => {
    const mine = remaining().filter((s) => s.who === "partner").map((s) => step(s.id).label);
    const yours = remaining().filter((s) => s.who === "you").map((s) => step(s.id).label);
    return [mine.length ? `I've got ${listed(mine)}.` : "", yours.length ? `You've got ${listed(yours)}.` : ""].filter(Boolean).join(" ") || "Nothing left on it.";
  };

  /** Hands the partner their next job when they are free. Returns what they say. */
  function advance() {
    if (partner.job || away()) return [];
    const next = plan.find((s) => s.who === "partner" && !s.given);
    if (!next) return [];
    next.given = true;
    const r = order(step(next.id).task);
    return r ? [r] : [];
  }

  /**
   * What the partner offers when nobody has asked. The jobs on the patient come from the Northwood
   * protocol, in its order and within the partner's scope (partnerProtocol.js). Pupils, history and
   * the cot are not crew tasks in that file, so they follow.
   *
   * It reads only what has been measured or felt and call/patientSigns.js, which is the same thing
   * the family reads: what a person in the room can see or hear, never a number off the monitor. So
   * an offer here can be wrong about the cause and never wrong about the patient, and it names no
   * diagnosis.
   */
  function suggestion() {
    const o = observed();
    const sat = o.spo2?.value, sys = o.bp?.value?.sys ?? o.bp?.value?.sbp;
    const sg = signs() ?? {};
    const level = LEVELS[partner.person?.level ?? "emt"].n;
    const vitalsAt = state.vitals?.HR?.at ?? o.pr?.at;
    const offers = {
      suction: () => ({ text: "There's fluid in there. You want to suction that?" }),
      cpr: () => ({ text: "No pulse. Want me on compressions?" }),
      bvm: () => ({ text: `${sg.breathing === "none" ? "Not breathing" : "Barely moving air"}. Want me on the bag?` }),
      attachPulseOx: () => ({ text: sg.cyanosis === "mild" || sg.cyanosis === "severe" ? "Lips are going. Want the pulse ox on?" : "Want the pulse ox on?" }),
      attachBpCuff: () => ({ text: "No pressure yet. Want the cuff on?" }),
      // A repeat is offered again for each new set, so it is keyed by the set it follows.
      vitals: (rule) => (rule === "vitals" ? { text: "Want me to get a set of vitals?" }
        : { text: rule === "vitalsAfterDrug" ? "Want a fresh set of vitals after that?" : "It's been a while. Want another set of vitals?", key: `${rule}@${vitalsAt}` }),
      leads: () => ({ text: "Want the monitor leads on?" }),
      applyPads: (rule) => ({ text: rule === "arrestPads" ? "No pulse. Want the pads on?" : "Want me to put the pads on?" }),
      o2: () => ({ text: sat != null && sat < 94 ? `Sat's ${sat}. Want oxygen on?` : "Want oxygen on?", key: "o2" }),
      attachThermo: () => ({ text: "Want me to take a temperature?" }),
      glucoseCheck: (rule) => ({ text: rule === "glucoseRecheck" ? "Want me to check that sugar again?"
        : sg.awake === false ? `Can't get a word out of ${pr.obj}. Want me to check a sugar?` : "Want me to check a sugar?" }),
    };
    // Rechecks are the player's own call unless they opt in (settings.js recheckReminders): the
    // timer-based repeats, the set after a drug and a repeat sugar are not offered unprompted.
    const recheck = new Set(["vitalsCritical", "vitalsStable", "vitalsAfterDrug", "glucoseRecheck"]);
    const options = [
      ...protocolSteps({ state, observed: o, signs: signs(), pulse: pulse(), now: now() })
        .filter((r) => can(r.task) && jobLevel(r.task, TASKS.find((t) => t.id === r.task)?.lvl ?? 0) <= level
          && (reminders() || !recheck.has(r.ruleId)))
        .map((r) => ({ id: r.task, ...offers[r.task](r.ruleId) })),
      sg.awake === false && { id: "assessPupils", text: "Want me to look at the pupils?" },
      !state.sampleAsked && { id: "history", text: "Have we asked about meds and allergies yet? You talk, I'll listen." },
      ((sat != null && sat < 90) || (sys != null && sys < 90)) && { id: "load", text: `${sat != null && sat < 90 ? `Sat's ${sat}.` : `Pressure's ${sys}.`} I'd get them on the cot and get moving.` },
      !state.opqrstAsked && { id: "history", text: "Do we know when this started?" },
      { id: "load", text: "I think we've got what we can here. Cot?" },
    ].filter(Boolean);
    return options.find((x) => !offered.has(x.key ?? x.text)) ?? options.at(-1);
  }
  function make(s) { offer = s; offered.add(s.key ?? s.text); return line(s.text); }
  /**
   * The player has picked `action` ("cpr" or "naloxone"). The partner says something once if what
   * has been found argues against it (partnerProtocol.js challenge). Nothing is blocked.
   * @param {boolean} ventilating the player already has the bag on the patient's face
   */
  function picked(action, { ventilating = false } = {}) {
    if (away()) return [];
    const running = (id) => partner.job?.task?.id === id || !!state.doses?.some((d) => d.id === id);
    const c = challenge(action, { signs: signs(), pulse: pulse(), ventilating: ventilating || running("bvm"), compressing: running("cpr"), free: !partner.job });
    if (!c || challenged.has(c.key)) return [];
    challenged.add(c.key);
    lastVolunteer = now();
    // A "yes" answers this and not an older offer.
    offer = c.job ? { id: c.job, text: c.text } : null;
    return [line(c.text)];
  }

  const fromSeat = () => line(state.onSceneAt == null ? "Let's get there first." : "Can't do much for them from up front.");

  /** A plan out of "vitals, then the cot" or "you get a pressure and I'll do the history". */
  function proposed(text) {
    const out = [];
    for (const clause of text.split(/[,.;]|\bthen\b|\bafter that\b|\band\b/i)) {
      const s = STEPS.find((x) => x.re.test(clause));
      if (!s || out.some((y) => y.id === s.id)) continue;
      const mine = /\b(i'?ll|i will|i'?m going to|let me|i)\b/i.test(clause);
      out.push({ id: s.id, who: mine || !s.task ? "you" : "partner" });
    }
    return out;
  }

  async function model(text) {
    const c = config?.get();
    if (!c || c.provider === "off") return [line("Say again?")];
    const readings = Object.entries(observed()).map(([k, v]) => `${k} ${shown(v.value)}, ${mins(now() - v.at)} ago`).join("; ") || "nothing measured yet";
    const prompt = buildPartnerPrompt({ partner: partner.name, readings, plan: plan.length ? describe() : "none", seated: seated(), jobs: STEPS.map((x) => x.id), text });
    try {
      const out = parseReply(await ask(prompt, c));
      const known = `${readings} ${describe()}`.match(/\d+/g) ?? [];
      if (!out?.reply || out.reply.length > 240 || (out.reply.match(/\d+/g) ?? []).some((n) => !known.includes(n))) return [line("Say again?")];
      // W073: the partner may use readings, the plan and what was said, never invented history or findings.
      const truth = truthfulLine(out.reply, { readings, plan: describe(), partner: partner.name, question: text });
      if (!truth.ok) return [line("Say again?")];
      const ids = seated() ? [] : out.facts.filter(step);
      if (ids.length) offer = { id: ids[0], ids, text: out.reply };
      return [line(out.reply.replace(/"/g, "'"))];
    } catch { return [line("Say again?")]; }
  }

  /** What the partner says back. Always a promise of lines. */
  async function hear(text) {
    const t = text.trim();
    if (offer && YES.test(t)) {
      // Only ids that are jobs. The model's own path already filters; this one did not, so an
      // offer naming anything not in STEPS took the whole conversation down on the word "yes".
      const ids = (offer.ids ?? [offer.id]).filter(step);
      offer = null;
      for (const id of ids) if (!plan.some((s) => s.id === id && !done(s))) plan.push({ id, who: step(id).task ? "partner" : "you" });
      const said = advance();
      if (said.length) return said;
      return [line(plan.some((s) => s.who === "partner" && !s.given) && away() ? "Okay. Once I'm with them." : "Okay. That one's yours.")];
    }
    if (offer && NO.test(t)) { offer = null; return [line("Copy, holding off.")]; }
    // "Don't put the cuff on" names a job but is not an order to do it.
    if (/^\s*(no,? )?(don'?t|do not|hold off( on)?)\b(?! (forget|wait|stop))/i.test(t)) return [line("Copy, holding off.")];
    if (/\b(never ?mind|cancel|forget|scrap) (that|it|the plan)\b|^\s*stop\b/i.test(t)) {
      plan = []; offer = null;
      if (partner.job) partner.cancel();
      cotEnd(false);
      return [line("Okay, stopping.")];
    }
    if (/\blet go\b/i.test(t)) { const r = cotEnd(false); if (r) return [r]; }
    // Asking for a second pair of hands on the cot, as against putting "the cot" on the plan.
    if (/\b(other end|help (me )?(with )?(the |this )?(cot|stretcher|gurney)|(grab|take|get|hold) (the |that |this )?(cot|stretcher|gurney))\b/i.test(t)) {
      const r = cotEnd(true);
      if (r) return [r];
    }
    if (/how long|what time|\btimer?\b|time check/i.test(t)) return [line(`${mins(now() - (start ?? 0))} on scene.`)];
    if (/what('?s| is) (the |our )?plan|where are we|what's left/i.test(t)) return [line(plan.length ? describe() : "No plan yet. What are you thinking?")];
    if (/what (do|would) you think|any (ideas?|thoughts)|suggest|what('?s)? (next|now)|what should|what else|am i missing/i.test(t)) return [seated() ? fromSeat() : make(suggestion())];
    const asking = /\?\s*$|^\s*(what|whats|what's|did|do we|is|are|how)\b/i.test(t);
    const reading = READINGS.find(([, re]) => re.test(t));
    if (reading && asking) {
      const [key, , label] = reading, got = observed()[key];
      if (!got) return [seated() ? line("Don't have one.") : make(NO_READING[key] ?? NO_READING.spo2)];
      return [line(`${label} was ${shown(got.value)}, ${mins(now() - got.at)} ago.`)];
    }
    const steps = proposed(t);
    if (steps.length >= 2 || (steps.length && /\b(let'?s|we('ll| will| should)?|i'?ll|plan)\b/i.test(t))) {
      plan = steps; offer = null;
      const said = [line(`Copy. ${describe()}`)];
      return [...said, ...advance()];
    }
    if (steps.length && steps[0].who === "partner") {
      const r = order(step(steps[0].id).task);
      return r ? [r] : [];
    }
    return model(t);
  }

  /** Called as the call runs: gets on with the plan, and speaks up now and then. */
  function tick() {
    if (start == null && state.onSceneAt != null) start = now();
    const said = advance();
    if (said.length || start == null) return said;
    // [G] once a minute and a half at most, never over a job or an offer still waiting
    // How long this partner leaves it before offering something nobody asked for: a green one
    // waits to be told, a seasoned one speaks up (call/partnerTraits.js). 90 s for the median,
    // which is the one number this was for everybody before.
    if (seated() || partner.job || offer || plan.some((s) => !done(s))
      || now() - Math.max(start, lastVolunteer) < volunteerGapS(partner.person)) return [];
    const s = suggestion();
    if (offered.has(s.key ?? s.text)) return [];
    lastVolunteer = now();
    return [make(s)];
  }

  return { hear, tick, picked, get offering() { return !!offer; }, get plan() { return plan.map((s) => ({ ...s, done: !!done(s) })); }, markDone(id) { for (const s of plan) if (s.id === id) s.done = true; } };
}
