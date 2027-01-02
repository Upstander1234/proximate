// storyDepth.js: the compass, secrets and callbacks that make small choices
// echo later. Pure state helpers over g.life, used by story events and views.

export const COMPASS_AXES = [
  { id: "care", label: "Care", low: "Guarded", high: "Compassionate", blurb: "How much you spend yourself on other people." },
  { id: "honesty", label: "Honesty", low: "Evasive", high: "Straight", blurb: "Whether you write down what really happened." },
  { id: "duty", label: "Duty", low: "Loose", high: "Steady", blurb: "How tightly you hold to the job's rules and promises." },
];
export const COMPASS_MIN = -10;
export const COMPASS_MAX = 10;

const clamp = (v) => Math.max(COMPASS_MIN, Math.min(COMPASS_MAX, Math.round(v || 0)));

export function emptyCompass() {
  return { care: 0, honesty: 0, duty: 0 };
}

export function compassOf(g) {
  const c = g?.life?.compass || {};
  return { care: clamp(c.care), honesty: clamp(c.honesty), duty: clamp(c.duty) };
}

export function moveCompass(g, delta = {}) {
  const old = compassOf(g);
  const next = { ...old };
  for (const axis of COMPASS_AXES) {
    if (Number.isFinite(delta[axis.id])) next[axis.id] = clamp(old[axis.id] + delta[axis.id]);
  }
  return { ...g, life: { ...g.life, compass: next } };
}

export function compassLabel(value, axisId) {
  const axis = COMPASS_AXES.find((a) => a.id === axisId);
  const v = clamp(value);
  if (!axis) return "";
  if (v >= 5) return axis.high;
  if (v <= -5) return axis.low;
  return "Mixed";
}

export function compassView(g) {
  const c = compassOf(g);
  return {
    values: c,
    axes: COMPASS_AXES.map((axis) => ({ ...axis, axisLabel: axis.label, value: c[axis.id], label: compassLabel(c[axis.id], axis.id) })),
    line: COMPASS_AXES.map((axis) => `${axis.label}: ${compassLabel(c[axis.id], axis.id)} (${c[axis.id] >= 0 ? "+" : ""}${c[axis.id]})`).join(". ") + ".",
  };
}

export const SECRETS = {
  quietFix: {
    id: "quietFix", title: "The quiet fix",
    text: "You fixed a damaged kit on your own and did not write it up. Only the shift log knows the real story.",
    risk: 0.65,
  },
  coveredShift: {
    id: "coveredShift", title: "The covered shift",
    text: "You clocked in for a friend who had already gone home. The timesheet says you were both there.",
    risk: 0.5,
  },
  keptQuiet: {
    id: "keptQuiet", title: "What you kept quiet",
    text: "You heard something on shift that was not yours to repeat, and you have not repeated it.",
    risk: 0.35,
  },
};

const secretList = (g) => (Array.isArray(g?.life?.secrets) ? g.life.secrets : []);
export function heldSecrets(g) {
  return secretList(g).filter((s) => !s.leaked);
}
export function leakedSecrets(g) {
  return secretList(g).filter((s) => s.leaked);
}

/** Hold a secret. Repeating the same one does not create a duplicate. */
export function holdSecret(g, def, day = null) {
  const secret = typeof def === "string" ? SECRETS[def] : def;
  if (!secret?.id) return g;
  const list = secretList(g);
  if (list.some((s) => s.id === secret.id && !s.leaked)) return g;
  const due = secret.leakAfterDays ?? 2;
  const entry = { id: secret.id, title: secret.title, text: secret.text, risk: secret.risk ?? 0.5,
    heldOn: day ?? g?.life?.day ?? 1, leakDay: (day ?? g?.life?.day ?? 1) + due, leaked: false, leakedOn: null };
  return { ...g, life: { ...g.life, secrets: [...list, entry] } };
}

/** Leak a held secret now. Adds a durable flag and a log line. */
export function leakSecret(g, id, day = null, reason = "It came out.") {
  const list = secretList(g);
  const secret = list.find((s) => s.id === id && !s.leaked);
  if (!secret) return { state: g, leaked: null };
  const on = day ?? g?.life?.day ?? 1;
  const nextList = list.map((s) => (s.id === id ? { ...s, leaked: true, leakedOn: on } : s));
  const flag = `secretLeaked_${id}`;
  const state = { ...g, life: { ...g.life, secrets: nextList, flags: { ...(g.life.flags || {}), [flag]: true },
    log: [...(g.life.log || []), { day: on, hour: g.life.hour ?? 0, text: `${secret.title}: ${reason}` }] } };
  return { state, leaked: { ...secret, leakedOn: on, flag } };
}

/** A choice with an honest or careful tag can keep a secret from leaking for a while. */
export function guardedLeak(g, choice = {}, day = null) {
  const on = day ?? g?.life?.day ?? 1;
  const harmful = (choice.compass?.honesty ?? 0) < 0 || (choice.compass?.care ?? 0) < 0 || choice.leak === true;
  const shielded = (choice.compass?.honesty ?? 0) > 0 || choice.guardsSecret === true;
  const out = [];
  let state = g;
  for (const s of heldSecrets(g)) {
    const due = on >= (s.leakDay ?? Infinity);
    const leaks = choice.forceLeak === s.id || (due && (harmful || !shielded));
    if (!leaks) continue;
    const res = leakSecret(state, s.id, on, harmful ? "Somebody nearby heard the whole story." : "The details caught up with you.");
    state = res.state;
    if (res.leaked) out.push(res.leaked);
  }
  return { state, leaked: out };
}

// Small early choices that come back later. Each callback reads a durable flag.
export const CALLBACKS = {
  calledAtDiner: {
    id: "calledAtDiner", title: "You called 911 at the diner",
    line: "You called 911 and stayed on the line while Dana worked. She remembers that you moved first.",
    when: (g) => !!g?.life?.flags?.calledAtDiner,
  },
  frozeAtDiner: {
    id: "frozeAtDiner", title: "You froze at the diner",
    line: "Your hands locked up at the diner before Dana took over. She has never held it against you.",
    when: (g) => !!g?.life?.flags?.frozeAtDiner,
  },
  boxesPacked: {
    id: "boxesPacked", title: "You left the boxes",
    line: "You left the moving boxes that first day and went to see the town. It is why you were at the diner at all.",
    when: (g) => !!g?.life?.flags?.boxesPacked,
  },
  unpacked: {
    id: "unpacked", title: "You unpacked first",
    line: "You unpacked every box before you let yourself leave the apartment. That version of you still shows up on bad days.",
    when: (g) => g?.life?.seen?.arrival != null && !g?.life?.flags?.boxesPacked,
  },
};

export function callbacksFor(g) {
  return Object.values(CALLBACKS).filter((c) => c.when(g));
}

export function callbackLine(g, id) {
  const c = CALLBACKS[id];
  return c && c.when(g) ? c.line : null;
}

/** Relationship measures beyond friendship and romance. */
export function relationshipMeasures(rel) {
  const trust = Math.max(0, Math.min(100, Math.round(rel?.trust ?? 50)));
  const respect = Math.max(0, Math.min(100, Math.round(rel?.respect ?? 50)));
  return { friendship: rel?.friendship ?? 0, romance: rel?.romance ?? 0, trust, respect };
}

export function adjustTrust(rel, delta) {
  return { ...rel, met: true, trust: Math.max(0, Math.min(100, Math.round((rel?.trust ?? 50) + (delta || 0)))) };
}

export function adjustRespect(rel, delta) {
  return { ...rel, met: true, respect: Math.max(0, Math.min(100, Math.round((rel?.respect ?? 50) + (delta || 0)))) };
}

export function relationshipMeasureLine(rel) {
  const m = relationshipMeasures(rel);
  return `Friendship ${m.friendship}, trust ${m.trust}, respect ${m.respect}, romance ${m.romance}.`;
}
