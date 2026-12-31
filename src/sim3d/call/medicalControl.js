// medicalControl.js: the base hospital physician on the crew's radio, on a 3D call.
//
// It is the 2D game's Contact Base: the case's own order (scenarios.js micn), which the crew can
// accept, question, or refuse with a finding of their own. The physician cannot see the patient and
// is not always right, and nothing here says whether they are.
//
// The crew can also ask for a drug or procedure. The two Northwood files decide what needs an order:
//   scope     above the player's certification: medical control cannot give it to them.
//   protocol  a rule that calls for it now: it is a standing order and needs nobody.
//   otherwise it needs an order. The physician gives it when it is what they already ordered, or
//             when the protocol would call for it if the standing doses had not been used up.
// "Now" is what the crew know (partnerProtocol.js knownContext), never the engine's own vitals.
// No Babylon and no DOM, so src/scripts/verifyMedicalControl.mjs measures it under node.
import { TASKS } from "../../gear.js";
import northwood from "../../protocols/northwood.js";
import { evaluateProtocol } from "../../protocols/engine.js";
import scope from "../../scopes/northwood.js";
import { effectiveLvl } from "../../scopes/engine.js";
import { LEVELS } from "../../scope.js";

/** As in the 2D game, a paramedic is who calls the base hospital. */
export const CALLS_BASE = LEVELS.paramedic.n;

// What can be asked for: the name said back, the words that ask for it, and its scope file ids.
const ITEMS = [
  ["naloxone", "naloxone|narcan", ["naloxone_in", "naloxone_im", "naloxone_iv"]],
  ["aspirin", "aspirin", ["aspirin"]],
  ["nitroglycerin", "nitro(glycerin)?", ["nitro", "nitroOwn"]],
  ["fentanyl", "fentanyl", ["fentanyl"]],
  ["morphine", "morphine", ["morphine"]],
  ["nitrous oxide", "nitrous|entonox", ["nitrous"]],
  ["ketorolac", "ketorolac|toradol", ["ketorolac"]],
  ["acetaminophen", "acetaminophen|tylenol|paracetamol", ["acetaminophenIV", "otcAnalgesic"]],
  ["oral glucose", "oral glucose", ["oralGlucose"]],
  ["dextrose", "dextrose|d10|d50", ["d10"]],
  ["glucagon", "glucagon", ["glucagon"]],
  ["fluids", "saline|fluids?|(fluid )?bolus", ["saline", "salineMinor"]],
  ["push-dose epinephrine", "push[- ]?dose( epi(nephrine)?)?|push epi", ["pushEpi"]],
  ["epinephrine", "(?<!push[- ]?dose )(?<!push )(epi|epinephrine|adrenaline)", ["epiIM", "epiAuto", "epiIV", "nebEpi"]],
  ["norepinephrine", "norepi(nephrine)?|levophed", ["norepi"]],
  ["albuterol", "albuterol|salbutamol", ["albuterol"]],
  ["ipratropium", "ipratropium|atrovent", ["ipratropium"]],
  ["dexamethasone", "dexamethasone|decadron|steroids?", ["dexamethasone", "hydrocortisone"]],
  ["diphenhydramine", "diphenhydramine|benadryl", ["diphen"]],
  ["midazolam", "midazolam|versed", ["midazolam"]],
  ["ketamine", "ketamine", ["ketamine"]],
  ["olanzapine", "olanzapine", ["olanzapine"]],
  ["ondansetron", "ondansetron|zofran", ["ondansetron"]],
  ["atropine", "atropine", ["atropine"]],
  ["adenosine", "adenosine", ["adenosine"]],
  ["amiodarone", "amiodarone", ["amiodarone", "amiodarone2"]],
  ["lidocaine", "lidocaine", ["lidocaine"]],
  ["magnesium", "magnesium|mag sulfate", ["magnesium"]],
  ["calcium", "calcium", ["calcium"]],
  ["bicarb", "(sodium )?bicarb(onate)?", ["bicarb"]],
  ["TXA", "txa|tranexamic", ["txa"]],
  ["blood", "whole blood|blood products?|plasma", ["blood", "plasma"]],
  ["CPAP", "cpap", ["cpap"]],
  ["pacing", "pacing|pace (him|her|them)", ["pacing"]],
  ["cardioversion", "cardiover\\w*", ["cardiovert"]],
  ["defibrillation", "defib\\w*", ["defib"]],
  ["needle decompression", "needle( decompression)?|decompress\\w*", ["needleD"]],
  ["intubation", "intubat\\w*", ["ett"]],
  ["a surgical airway", "cric\\w*|surgical airway", ["cric"]],
].map(([name, words, ids]) => ({ name, re: new RegExp(`\\b(?:${words})\\b`, "i"), ids }));

const REQUEST = /\b(request(?:ing)?|can (?:i|we)|may (?:i|we)|permission|orders? (?:for|to)|authoriz\w*|i want|we want|i'?d like|we'?d like|we would like|i would like|need)\b/i;

/** The items a line asks for. A report that only names what was given asks for nothing. */
export function askedFor(text) {
  const words = String(text ?? "").trim();
  const ask = words.match(REQUEST);
  // After the asking words, or the whole of a short line ("morphine?").
  const part = ask ? words.slice(ask.index) : words.split(/\s+/).length <= 3 ? words : "";
  return ITEMS.filter((i) => i.re.test(part));
}

const TASK_DOSE = new Map(TASKS.map((t) => [t.id, t.dose ?? t.id]));
const fires = (ctx, item) => evaluateProtocol(northwood, ctx, [])
  .some((r) => item.ids.includes(TASK_DOSE.get(r.task) ?? r.task));
/** The order with the parts that tell the crew to hold something split off. */
const parts = (text) => {
  const all = String(text ?? "").split(/[.!?;]+/);
  const held = (s) => /\b(hold|don'?t|do not|no)\b/i.test(s);
  return { give: all.filter((s) => !held(s)).join(". "), held: all.filter(held).join(". ") };
};

/** Where one item stands: "scope", "held", "standing", "approved" or "denied". */
export function decide(item, { level, ctx, ordered = "", scope: chosen = scope }) {
  if (Math.min(...item.ids.map((id) => (chosen?.override?.[id] ? 0 : effectiveLvl(id, 5, chosen)))) > level) return "scope";
  const said = parts(ordered);
  if (item.re.test(said.held)) return "held";
  if (ctx && fires(ctx, item)) return "standing";
  if (item.re.test(said.give)) return "approved";
  // Past the standing doses: the indication is still there, only the count has run out.
  const fresh = ctx && { v: ctx.v, s: { ...ctx.s, doses: (ctx.s.doses ?? []).filter((d) => !item.ids.includes(d.id)) } };
  return fresh && fires(fresh, item) ? "approved" : "denied";
}

const tidy = (text) => String(text ?? "").replace(/\s*\u2014\s*/g, ", ").replace(/^"+|"+$/g, "").replace(/""/g, '"');
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const REPLY = {
  scope: (n) => `${cap(n)} is above your certification. I can't order it.`,
  held: (n) => `We're holding ${n}. Negative.`,
  standing: (n) => `${cap(n)} is on your standing orders. Go ahead.`,
  approved: (n) => `Approved: ${n}. Go ahead.`,
  denied: (n) => `Negative. I'm not ordering ${n} on what you've told me.`,
};

/**
 * level()    the player's certification number
 * order()    the case's micn(), or null when the case wrote none
 * context()  { v, s } as the crew know it
 * evidence() the findings the player has to refuse with, as strings
 * flag(name) marks the call for the case's own debrief: base, badOrder, refused
 */
export function createMedicalControl({ level, order = () => null, context = () => null, evidence = () => [], flag = () => {}, record = () => {}, onLine = () => {}, callsign = "Medic 1", scope: chosenScope = () => scope }) {
  const lines = [];
  let open = false, called = false, answered = false, given = null, refusedText = null;
  const me = (t, text) => lines.push({ t, who: callsign, text });
  const base = (t, text) => { const said = tidy(text); lines.push({ t, who: "Medical control", text: said }); onLine(said); };
  const pending = () => !!given && !answered;

  function call(t) {
    if (open || level() !== CALLS_BASE) return false;
    open = true;
    me(t, `Medical control, ${callsign}, requesting a consult.`);
    if (!called) {
      called = true;
      given = order();
      flag("base");
      record("medcontrol", { id: "called" });
    }
    base(t, pending() ? given.order : "Medical control. Go ahead.");
    return true;
  }

  function options() {
    if (!open) return [];
    return [
      ...(pending() ? [
        { id: "mc_accept", label: 'Accept: "Copy, base."' },
        { id: "mc_question", label: "Question it" },
        { id: "mc_refuse", label: "Refuse, and cite your finding" },
      ] : []),
      { id: "mc_end", label: "Clear with medical control" },
    ];
  }

  function send(id, t) {
    if (!options().some((o) => o.id === id)) return false;
    if (id === "mc_end") { me(t, "Clear with medical control."); open = false; }
    else if (id === "mc_accept") {
      me(t, "Copy, base.");
      answered = true;
      if (!given.correct) flag("badOrder");
      record("medcontrol", { id: "accepted" });
    } else if (id === "mc_question") {
      me(t, "Doc, can we talk about that?");
      base(t, given.onQuestion);
    } else {
      const have = evidence();
      const finding = have.find((e) => (given.refuteKeys ?? []).some((k) => e.toLowerCase().includes(k.toLowerCase())));
      me(t, finding ? `Negative on that order. ${tidy(finding)}` : "Negative on that order.");
      if (finding) {
        answered = true;
        refusedText = given.onRefuseYes;
        flag("refused");
        record("medcontrol", { id: "refused" });
        base(t, given.onRefuseYes);
      } else base(t, given.onRefuseNo);
    }
    return true;
  }

  /** The player's own words to the physician. */
  function say(text, t) {
    const words = String(text ?? "").trim();
    if (!open || !words) return false;
    me(t, words);
    const items = askedFor(words);
    if (!items.length) { base(t, "Copy. What are you asking me for?"); return true; }
    // An order still waiting for an answer is not one the crew has: it cannot approve itself.
    const ordered = refusedText ?? (answered ? given?.order : "") ?? "";
    const ctx = context();
    base(t, items.map((item) => {
      const verdict = decide(item, { level: level(), ctx, ordered, scope: chosenScope() });
      record("medcontrol", { id: verdict, what: item.name });
      return REPLY[verdict](item.name);
    }).join(" "));
    return true;
  }

  return {
    call, options, send, say,
    close() { open = false; },
    available: () => level() === CALLS_BASE,
    get open() { return open; },
    log: () => lines.slice(),
  };
}
