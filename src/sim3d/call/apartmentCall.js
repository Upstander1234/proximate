// apartmentCall.js: who is in the flat on the first apartment call, and what they know.
// Pure data and rules, no engine, no Babylon, so node can check it. The clinical case is
// unchanged: only which person is present and which of the scenario's own facts they can
// answer changes. Use by variation.js (selection and staging) and interview/runtime (answers).
export const APARTMENT_PEOPLE = {
  friend: {
    id: "friend", label: "friend", room: "hall", weight: 2,
    knows: { found: true, use: true, pills: true, allergies: true, meds: true, lastAte: false },
  },
  partner: {
    id: "partner", label: "partner", room: "hall", weight: 1,
    knows: { found: true, use: true, pills: false, allergies: true, meds: true, lastAte: false },
  },
  neighbor: {
    id: "neighbor", label: "neighbor", room: "hall", weight: 1,
    knows: { found: true, use: false, pills: true, allergies: false, meds: false, lastAte: false },
  },
  alone: {
    id: "alone", label: null, room: null, weight: 1,
    knows: { found: false, use: false, pills: false, allergies: false, meds: false, lastAte: false },
  },
};

export const APARTMENT_PRESENT = Object.keys(APARTMENT_PEOPLE);

// Pick the person present from a seeded number or an rng function. Deterministic for a seed.
export function pickApartmentPresent(source) {
  const rand = typeof source === "function" ? source : (() => {
    let a = (Number(source) || 0) >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  })();
  const list = APARTMENT_PRESENT.map((id) => APARTMENT_PEOPLE[id]);
  const total = list.reduce((sum, p) => sum + p.weight, 0);
  let roll = rand() * total;
  for (const p of list) { roll -= p.weight; if (roll < 0) return p; }
  return list[0];
}

export function hasApartmentBystander(present) {
  return !!APARTMENT_PEOPLE[present]?.label;
}

/** Apply the person to a copy of the staging row. Alone removes the bystander. */
export function apartmentStaging(staging, present) {
  const p = APARTMENT_PEOPLE[present];
  if (!p) return staging;
  if (!p.label) return { ...staging, present, bystander: null, withhold: [] };
  const room = staging.bystander?.room ?? p.room;
  return { ...staging, present, bystander: { ...(staging.bystander ?? {}), label: p.label, room } };
}

/**
 * The od history probes as this person can answer them. The friend keeps the written
 * probes exactly; partner and neighbor only give the facts they know. A neighbor who
 * came in after the fact does not say he uses, and does not know his allergies or meds.
 */
export function apartmentProbes(present, probes = {}) {
  if (present === "partner") {
    return {
      ...probes,
      opqrst: () => ({ say: 'The partner: "He was fine an hour ago. I found him like this, blue, not really breathing."', kind: "pt",
        evid: "Unwitnessed onset within the last hour; found unresponsive and hypoventilating.", find: "OPQRST unobtainable (unresponsive); found down <1h, hypoventilating." }),
      sample: () => ({ say: 'The partner: "He uses. He\'s got no allergies I know of, doesn\'t take any regular meds. I don\'t know when he last ate or what he took tonight."', kind: "pt",
        evid: "SAMPLE (partner): opioid use, NKDA, no regular meds, unknown last intake.", find: "SAMPLE: opioid use, NKDA, no meds, unknown last intake." }),
      history: () => ({ say: 'The partner: "He uses. I don\'t know what he took tonight."', kind: "pt",
        evid: "Opioid use with an unknown co-ingestant.", find: "Hx: opioid use, unknown co-ingestant." }),
    };
  }
  if (present === "neighbor") {
    return {
      ...probes,
      opqrst: () => ({ say: 'The neighbor: "I just came in and found him like this. He was blue and barely breathing. I called 911."', kind: "pt",
        evid: "Unwitnessed onset within the last hour; found unresponsive and hypoventilating.", find: "OPQRST unobtainable (unresponsive); found down <1h, hypoventilating." }),
      sample: () => ({ say: 'The neighbor: "I don\'t know. I just came in. I don\'t know his allergies or what he takes. There were pills on the table."', kind: "pt",
        evid: "SAMPLE (neighbor): no collateral history for allergies or medications; pills on the table.", find: "SAMPLE: unknown allergies and meds; pills on the table." }),
      history: () => ({ say: 'The neighbor: "I only just got here. I don\'t know what he took. There were pills on the table."', kind: "pt",
        evid: "Possible co-ingestant (pills on the table); no witnessed use.", find: "Hx: unknown exposure, pills on the table." }),
    };
  }
  return probes;
}

/** True when the person present was not there to know the fact. Used by the check. */
export function knowsApartmentDetail(present, detail) {
  return !!APARTMENT_PEOPLE[present]?.knows?.[detail];
}
