// memory.js: what people remember about the player from one call to the next. It listens to the
// shared incident state (../../incident/domains/people.js) and keeps, for each person, how much they
// trust the crew, how fed up or frightened of them they are, and how often they have met. Kept in
// the browser. No Babylon and no DOM, so it runs in Node, a test or a mod.

export const MEMORY_KEY = "proximate3d.people";
const MOST = 200; // people kept; the one not seen for longest is forgotten first

// What each thing that happens leaves behind. All gameplay settings.
export const DEEDS = {
  reassured: { trust: 0.25, frustration: -0.1 }, // one of the things they were afraid of, answered
  answered: { trust: 0.05 },                     // their question got a reply
  ignored: { frustration: 0.3, trust: -0.1 },    // their question was left hanging
  helped: { trust: 0.25, fear: -0.2 },           // the crew got their patient to hospital
  nearMiss: { fear: 0.4, trust: -0.2 },          // the truck nearly hit them
};
export const TRUSTS = 0.5, FED_UP = 0.25, WARY = 0.3;
export const TOWN = "town"; // passers-by are strangers one by one, so they remember together

const clamp = (x) => Math.max(0, Math.min(1, x));
const browserStorage = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };

/** How somebody takes the player: stranger, familiar, friendly, frustrated or wary. */
export function attitude(p) {
  if (!p?.met) return "stranger";
  if (p.fear >= WARY && p.fear >= p.trust) return "wary";
  if (p.frustration >= FED_UP && p.frustration >= p.trust) return "frustrated";
  if (p.trust >= FED_UP) return "friendly";
  return "familiar";
}

/** createPeopleMemory({ storage }) -> { about, meet, did, forgetAll }. storage: localStorage-like or null. */
export function createPeopleMemory({ storage = browserStorage() } = {}) {
  let all = {}, seq = 0;
  try {
    const raw = JSON.parse(storage?.getItem(MEMORY_KEY) ?? "null");
    if (raw?.version === 1) { all = raw.people ?? {}; seq = raw.seq ?? 0; }
  } catch { /* unreadable or blocked storage: nobody is remembered */ }
  function save(p) {
    p.seen = ++seq;
    const ids = Object.keys(all);
    if (ids.length > MOST) for (const id of ids.sort((a, b) => all[a].seen - all[b].seen).slice(0, ids.length - MOST)) delete all[id];
    try { storage?.setItem(MEMORY_KEY, JSON.stringify({ version: 1, seq, people: all })); } catch { /* private window or full */ }
  }
  const of = (id) => (all[id] ??= { met: 0, trust: 0, fear: 0, frustration: 0, seen: 0 });
  return {
    /** A copy of what is held about somebody; a stranger is all zeros. */
    about(id) {
      const p = all[id] ?? { met: 0, trust: 0, fear: 0, frustration: 0 };
      return { ...p, attitude: attitude(p) };
    },
    meet(id) { const p = of(id); p.met += 1; save(p); },
    did(id, deed, times = 1) {
      const by = DEEDS[deed];
      if (!by) return;
      const p = of(id);
      for (const [k, v] of Object.entries(by)) p[k] = clamp(p[k] + v * times);
      save(p);
    },
    forgetAll() { all = {}; try { storage?.removeItem(MEMORY_KEY); } catch { /* nothing to remove */ } },
  };
}

/**
 * Keeps `memory` up to date from what an incident is told. A casualty who reaches hospital counts
 * for whoever called about them: a caller's id is "caller:<casualty id>". Returns the undo.
 */
export function rememberIncident(incident, memory) {
  const had = new Map(); // "id deed" -> times already counted
  const off = [
    incident.on("person.met", ({ fact }) => memory.meet(fact.id)),
    incident.on("person.treated", ({ fact: { id, deed, n = 1 } }) => {
      const k = `${id} ${deed}`;
      memory.did(id, deed, n - (had.get(k) ?? 0));
      had.set(k, n);
    }),
    incident.on("casualty.delivered", ({ fact, t }) => {
      const id = `caller:${fact.id}`;
      if (incident.read("person").byId[id]) incident.post("person.treated", { id, deed: "helped" }, t);
      // Word gets round: a delivery eases whatever the street holds against the crew.
      if (memory.about(TOWN).fear > 0) memory.did(TOWN, "helped");
    }),
  ];
  return () => off.forEach((f) => f());
}

/**
 * linkCaller(incident, { family, casualty, at }) -> sync(t, inEarshot): tells the incident what has
 * passed between the crew and the person who called. family: call/family.js's object, only read.
 */
export function linkCaller(incident, { family, casualty, at = null }) {
  const id = `caller:${casualty}`;
  let met = false;
  const told = {};
  return function sync(t, inEarshot) {
    if (!met) {
      if (!inEarshot) return;
      met = true;
      incident.post("person.met", { id, role: "caller", at }, t);
    }
    const s = family.state;
    const counts = { reassured: Object.values(s.fears).filter((v) => v >= 1).length - s.trusted, answered: s.answered, ignored: s.ignored };
    for (const [deed, n] of Object.entries(counts)) {
      if (n > (told[deed] ?? 0)) { told[deed] = n; incident.post("person.treated", { id, deed, n }, t); }
    }
  };
}

/** A passer-by was nearly run down: the town hears of it. times counts them in this incident. */
export function nearMissed(incident, times, t) {
  incident.post("person.met", { id: TOWN, role: "town" }, t);
  incident.post("person.treated", { id: TOWN, deed: "nearMiss", n: times }, t);
}
