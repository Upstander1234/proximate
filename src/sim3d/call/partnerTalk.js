// partnerTalk.js: talking with the partner: orders, questions about the call, ideas in both directions
// and a shared plan. The partner knows only what has been measured, asked or seen, offers what an EMT
// would offer, and never names a diagnosis. A model, if the player chose one, only handles talk the
// rules below cannot place, and can only propose from the same list of jobs.
import { parseReply } from "../../dialogue/conversation/brain.js";
import { askModel } from "../../dialogue/conversation/providers.js";
import { volunteerGapS } from "../../call/partnerTraits.js";

// What can go in a plan. `task` is a job the partner can do with their hands (call/partner.js).
export const STEPS = [
  { id: "vitals", task: "vitals", label: "a set of vitals", re: /vital/i },
  { id: "attachPulseOx", task: "attachPulseOx", label: "the pulse ox", re: /pulse ?ox|\bsats?\b.*on|oximeter/i },
  { id: "attachBpCuff", task: "attachBpCuff", label: "the BP cuff", re: /cuff|blood pressure on|take (a |the |his |her )?(bp|pressure)/i },
  { id: "assessPupils", task: "assessPupils", label: "pupils", re: /pupil/i },
  { id: "bvm", task: "bvm", label: "bagging", re: /\bbag (him|her|them|the patient)|\bbvm\b|start bagging|ventilat/i },
  { id: "fetchMonitor", task: "fetchMonitor", label: "the monitor", re: /(get|grab|bring|fetch).*monitor/i },
  { id: "history", label: "the history", re: /history|meds|medication|allerg|\bsample\b|\bopqrst\b|talk to/i },
  { id: "load", label: "getting on the cot", re: /cot|stretcher|load/i },
  { id: "transport", label: "transport", re: /transport|hospital|\bgo\b|roll(ing)? out|drive/i },
];
const READINGS = [["bp", /pressure|\bbp\b/i, "Pressure"], ["spo2", /\bsats?\b|spo2|saturation|oxygen level/i, "Sat"], ["pr", /pulse|heart rate|\bhr\b|\brate\b/i, "Pulse"]];
const YES = /^\s*(yes|yeah|yep|sure|ok(ay)?|do it|go ahead|please( do)?|sounds good|agreed|let'?s do (it|that)|copy)\b/i;
const NO = /^\s*(no|nope|not yet|hold (on|off)|wait|negative|don'?t)\b/i;
const mins = (s) => (s < 60 ? `${Math.round(s)} seconds` : `${Math.floor(s / 60)} minute${s < 120 ? "" : "s"}`);
const listed = (a) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} then ${a.at(-1)}`);
const shown = (v) => (v && typeof v === "object" ? `${v.sys ?? v.sbp ?? "?"} over ${v.dia ?? v.dbp ?? "?"}` : String(v));

/**
 * @param {object} p.partner   call/partner.js
 * @param {function} p.order   gives a job the way the ring does; returns {say, kind}
 * @param {function} p.observed measured readings {vital: {value, at}}
 */
export function createPartnerTalk({ partner, order, state, observed = () => ({}), now = () => state.t ?? 0, config, ask = askModel }) {
  let plan = [], offer = null, lastVolunteer = 0, start = null;
  const offered = new Set();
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
    if (partner.job) return [];
    const next = plan.find((s) => s.who === "partner" && !s.given);
    if (!next) return [];
    next.given = true;
    const r = order(step(next.id).task);
    return r ? [r] : [];
  }

  function suggestion() {
    const o = observed(), has = (k) => o[k] != null;
    const sat = o.spo2?.value, sys = o.bp?.value?.sys ?? o.bp?.value?.sbp;
    const options = [
      !has("bp") && !has("spo2") && { id: "vitals", text: "Want me to get a set of vitals?" },
      !state.sampleAsked && { id: "history", text: "Have we asked about meds and allergies yet? You talk, I'll listen." },
      ((sat != null && sat < 90) || (sys != null && sys < 90)) && { id: "load", text: `${sat != null && sat < 90 ? `Sat's ${sat}.` : `Pressure's ${sys}.`} I'd get them on the cot and get moving.` },
      !has("bp") && { id: "attachBpCuff", text: "No pressure yet. Want the cuff on?" },
      !has("spo2") && { id: "attachPulseOx", text: "Want the pulse ox on?" },
      !state.opqrstAsked && { id: "history", text: "Do we know when this started?" },
      { id: "load", text: "I think we've got what we can here. Cot?" },
    ].filter(Boolean);
    return options.find((x) => !offered.has(x.text)) ?? options.at(-1);
  }
  function make(s) { offer = s; offered.add(s.text); return line(s.text); }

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
    const system = [
      `You are ${partner.name}, an EMT partner on an ambulance call. Answer your partner in one or two short spoken sentences, like a coworker.`,
      "Never name or guess a diagnosis, never give a drug or a dose, never state a reading that is not listed.",
      `Readings: ${readings}.`,
      `Plan: ${plan.length ? describe() : "none"}.`,
      `Jobs that exist: ${STEPS.map((s) => s.id).join(", ")}.`,
      'Reply with JSON only: {"reply": "what you say", "facts": ["ids of jobs you are proposing, if any"]}.',
    ].join("\n");
    try {
      const out = parseReply(await ask({ system, user: text }, c));
      const known = `${readings} ${describe()}`.match(/\d+/g) ?? [];
      if (!out?.reply || out.reply.length > 240 || (out.reply.match(/\d+/g) ?? []).some((n) => !known.includes(n))) return [line("Say again?")];
      const ids = out.facts.filter(step);
      if (ids.length) offer = { id: ids[0], ids, text: out.reply };
      return [line(out.reply.replace(/"/g, "'"))];
    } catch { return [line("Say again?")]; }
  }

  /** What the partner says back. Always a promise of lines. */
  async function hear(text) {
    const t = text.trim();
    if (offer && YES.test(t)) {
      const ids = offer.ids ?? [offer.id];
      offer = null;
      for (const id of ids) if (!plan.some((s) => s.id === id && !done(s))) plan.push({ id, who: step(id).task ? "partner" : "you" });
      const said = advance();
      return said.length ? said : [line("Okay. That one's yours.")];
    }
    if (offer && NO.test(t)) { offer = null; return [line("Copy, holding off.")]; }
    if (/\b(never ?mind|cancel|forget|scrap) (that|it|the plan)\b|^\s*stop\b/i.test(t)) {
      plan = []; offer = null;
      if (partner.job) partner.cancel();
      return [line("Okay, stopping.")];
    }
    if (/how long|what time|\btimer?\b|time check/i.test(t)) return [line(`${mins(now() - (start ?? 0))} on scene.`)];
    if (/what('?s| is) (the |our )?plan|where are we|what's left/i.test(t)) return [line(plan.length ? describe() : "No plan yet. What are you thinking?")];
    if (/what (do|would) you think|any (ideas?|thoughts)|suggest|what('?s)? (next|now)|what should|what else|am i missing/i.test(t)) return [make(suggestion())];
    const asking = /\?\s*$|^\s*(what|whats|what's|did|do we|is|are|how)\b/i.test(t);
    const reading = READINGS.find(([, re]) => re.test(t));
    if (reading && asking) {
      const [key, , label] = reading, got = observed()[key];
      if (!got) return [make({ id: key === "bp" ? "attachBpCuff" : "attachPulseOx", text: `Don't have one. Want me to put ${key === "bp" ? "the cuff" : "the pulse ox"} on?` })];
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
    if (partner.job || offer || plan.some((s) => !done(s))
      || now() - Math.max(start, lastVolunteer) < volunteerGapS(partner.person)) return [];
    const s = suggestion();
    if (offered.has(s.text)) return [];
    lastVolunteer = now();
    return [make(s)];
  }

  return { hear, tick, get plan() { return plan.map((s) => ({ ...s, done: !!done(s) })); }, markDone(id) { for (const s of plan) if (s.id === id) s.done = true; } };
}
