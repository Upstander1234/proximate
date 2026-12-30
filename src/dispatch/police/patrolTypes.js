// patrolTypes.js: the police calls that come in besides medical calls: what the caller reports,
// which units the call usually gets, and what the officers find there. Plain data and small seeded
// pickers, so it runs in the dispatcher workstation and in a node check.
//
// Each PATROL_CALLS row:
//   places    place tags (../generate/places.js) the call can come from
//   weight    how common it is next to the other police calls [G]
//   hours     [[from, to, weight]]: when it is more or less common [G]
//   truth     [{ kind, weight }]: what is really behind the call, picked once when it rings [G]
//   fields    (rng, truth) -> { field: value }: what the caller tells the call taker
//   outcomes  { kind: { text, disposition, radio } }: what officers find and say [G]
// A type whose outcomes are empty (missingPerson, crowd, trafficStop, pedestrianStop, pursuit) is
// worked by its own module in this folder. The CAD type, its label, priority and usual units are
// in ../core/types.js INCIDENT_TYPES under the same key.
//
// None of this is a real department's procedure or dispatch policy. Every number is a game value.

import { NAME_POOL } from "../../names.js";

/** Every CAD type below is police only: police units are what it usually gets, and no patient. */
export const POLICE_TYPES = new Set(["welfareCheck", "suspicious", "noise", "domestic", "missingPerson",
  "alarm", "theft", "publicAssist", "crowd", "trafficStop", "pedestrianStop", "pursuit"]);

export const isPoliceOnly = (type) => POLICE_TYPES.has(type);

/** Reported fields the police call types use, with the label the dispatcher sees. */
export const PATROL_FIELD_WORDS = {
  concern: "Concern", calledBy: "Called by", lastContact: "Last contact", activity: "Activity",
  ongoing: "Still happening", suspect: "Suspect", noise: "Noise", source: "Coming from",
  situation: "Situation", weapons: "Weapons", injuries: "Injuries", children: "Children present",
  missingName: "Missing person", missingAge: "Age", description: "Description", lastSeen: "Last seen",
  onFoot: "On foot", searchArea: "Search area", searchStatus: "Search", sector: "Sector",
  alarm: "Alarm", premises: "Premises", audible: "Audible outside", zone: "Zone",
  item: "Item", inProgress: "In progress", value: "Value", need: "Needs", who: "Who",
  crowdFor: "Gathered for", size: "Crowd size", mood: "Crowd mood", policeLine: "Police line",
  stopReason: "Stop reason", stopKind: "Stop of", vehicle: "Vehicle", plate: "Plate",
  driver: "Driver", records: "Records check", outcome: "Outcome", foundSector: "Found in sector",
  pursuitReason: "Pursuit reason", speed: "Speed", pursuitStatus: "Pursuit status",
  policyReview: "Policy review", endedBy: "Ended by", stopTime: "Stop time",
};

const one = (rng, list) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
const yesNo = (rng, chance = 0.6) => (rng() < chance ? "yes" : "no");

/** One row of [{ kind, weight }] by weight from rng. */
export function pickTruth(rng, rows) {
  const total = rows.reduce((a, r) => a + r.weight, 0);
  let roll = rng() * total;
  for (const r of rows) {
    roll -= r.weight;
    if (roll <= 0) return structuredClone(r);
  }
  return structuredClone(rows[rows.length - 1]);
}

export const SUSPECTS = ["no description", "a man in a dark hoodie", "a woman in a red jacket",
  "two men on bicycles", "a person with a backpack", "a man in a gray van"];

const personName = (rng, gender = null) => {
  const pool = gender ? NAME_POOL.filter((n) => n.gender === gender) : NAME_POOL;
  return one(rng, pool).name;
};

const MISSING_DESCRIPTIONS = {
  child: ["blue jacket and a backpack", "red coat and sneakers", "green hoodie and dark pants"],
  elderly: ["gray coat, walking slowly", "tan jacket and a cap", "blue cardigan and slippers"],
  adult: ["dark coat and jeans", "white shirt and work pants", "black jacket and a cap"],
  vehicle: ["silver sedan", "white pickup", "blue van", "gray hatchback"],
};

const MISSING_LAST_SEEN = {
  child: ["left home on foot", "did not come home from school", "walked off from the park"],
  elderly: ["walked away from the care home", "left the house this morning", "did not come back from a walk"],
  adult: ["left home after an argument", "did not return from work", "walked out of the store"],
  vehicle: ["drove off from home", "did not come back from a delivery", "left the lot in a hurry"],
};

const MISSING_AGES = { child: [5, 13], elderly: [68, 92], adult: [19, 60] };

export const PATROL_CALLS = {
  welfareCheck: {
    places: ["home", "careHome", "dorm", "work"],
    weight: 2.2,
    hours: [[7, 22, 1.2], [22, 7, 0.7]],
    truth: [{ kind: "ok", weight: 5 }, { kind: "noAnswer", weight: 2 }, { kind: "needsHelp", weight: 1 }, { kind: "notHome", weight: 1.5 }],
    fields: (rng) => ({
      concern: one(rng, ["not seen for two days", "has not answered calls", "missed an appointment", "has not come out of the house"]),
      calledBy: one(rng, ["a neighbor", "family", "a coworker", "the property manager"]),
      lastContact: one(rng, ["yesterday morning", "two days ago", "last week"]),
    }),
    outcomes: {
      ok: { text: "Checked on, all is well", disposition: "Completed", radio: "Checked on, all is well. Clearing." },
      noAnswer: { text: "No answer at the door, premises checked", disposition: "Completed", radio: "No answer at the door. We checked the premises and are clearing." },
      needsHelp: { text: "Needs medical help, ambulance requested for them", disposition: "Completed", radio: "They need medical help. We are asking for an ambulance to this address." },
      notHome: { text: "Gone on arrival", disposition: "Gone on arrival", radio: "Nobody at home. Clearing." },
    },
  },

  suspicious: {
    places: ["street", "home", "store", "park", "work", "industrial", "restaurant"],
    weight: 2.5,
    hours: [[18, 3, 1.6], [3, 8, 0.6]],
    truth: [{ kind: "gone", weight: 5 }, { kind: "contact", weight: 3 }, { kind: "arrest", weight: 0.7 }, { kind: "unfounded", weight: 1.3 }],
    fields: (rng) => ({
      activity: one(rng, ["someone trying door handles", "someone looking into parked cars", "someone loitering behind the building", "a car circling the block", "someone watching the houses"]),
      ongoing: yesNo(rng, 0.5),
      suspect: one(rng, SUSPECTS),
    }),
    outcomes: {
      gone: { text: "Gone on arrival", disposition: "No person found", radio: "Nobody matching that description here. Clearing." },
      contact: { text: "Contact made, field interview completed", disposition: "Completed", radio: "Contact made and identified. Clearing." },
      arrest: { text: "Arrest made, one in custody", disposition: "Arrest made", radio: "One in custody on an open warrant. Transporting, then clearing." },
      unfounded: { text: "Unfounded, nothing found", disposition: "Unfounded", radio: "Nothing to it. Clearing." },
    },
  },

  noise: {
    places: ["home", "dorm", "bar", "restaurant", "park", "street"],
    weight: 2.3,
    hours: [[20, 2, 2.2], [2, 7, 1.5], [9, 19, 0.7]],
    truth: [{ kind: "quiet", weight: 1.5 }, { kind: "warning", weight: 3 }, { kind: "citation", weight: 1.2 }, { kind: "gone", weight: 1 }],
    fields: (rng) => ({
      noise: one(rng, ["loud music", "a party", "people arguing", "a dog barking", "construction work"]),
      source: one(rng, ["an apartment", "a back yard", "the street", "a parked car", "a business"]),
      ongoing: yesNo(rng, 0.6),
    }),
    outcomes: {
      quiet: { text: "Quiet on arrival", disposition: "Completed", radio: "Quiet on arrival. Clearing." },
      warning: { text: "Warning given", disposition: "Completed", radio: "Warning given, they are turning it down. Clearing." },
      citation: { text: "Citation issued", disposition: "Citation issued", radio: "Citation issued. Clearing." },
      gone: { text: "Gone on arrival", disposition: "Gone on arrival", radio: "No one around. Clearing." },
    },
  },

  domestic: {
    places: ["home", "dorm", "careHome"],
    weight: 2,
    hours: [[18, 3, 1.6], [3, 8, 0.6]],
    truth: [{ kind: "verbal", weight: 4 }, { kind: "arrest", weight: 1.6 }, { kind: "separated", weight: 2 }, { kind: "gone", weight: 1 }, { kind: "weapon", weight: 0.6 }],
    fields: (rng) => ({
      situation: one(rng, ["an argument", "a fight inside", "someone yelling for help", "things being thrown"]),
      weapons: one(rng, ["none reported", "a knife was mentioned", "a firearm was mentioned", "not known"]),
      injuries: one(rng, ["none reported", "someone is hurt", "not known"]),
      ongoing: yesNo(rng, 0.5),
      children: yesNo(rng, 0.25),
    }),
    outcomes: {
      verbal: { text: "Verbal only, report taken", disposition: "Report taken", radio: "Verbal only. Report taken, no arrest. Clearing." },
      arrest: { text: "Arrest made, one in custody", disposition: "Arrest made", radio: "One under arrest. Transporting to the station, then clearing." },
      separated: { text: "Parties separated", disposition: "Completed", radio: "Parties separated for the night. Clearing." },
      gone: { text: "Gone on arrival", disposition: "Gone on arrival", radio: "Nobody there. Clearing." },
      weapon: { text: "Weapon recovered, arrest made", disposition: "Arrest made", radio: "Weapon recovered and one in custody. Transporting, then clearing." },
    },
  },

  missingPerson: {
    places: ["home", "careHome", "dorm", "school", "park", "campus", "store", "street"],
    weight: 1.6,
    hours: [[7, 22, 1.2], [22, 7, 0.8]],
    truth: [{ kind: "child", weight: 1 }, { kind: "elderly", weight: 1.2 }, { kind: "adult", weight: 0.9 }, { kind: "vehicle", weight: 0.5 }],
    fields: (rng, truth) => {
      const cat = truth.kind;
      const fields = {
        missingName: personName(rng),
        description: one(rng, MISSING_DESCRIPTIONS[cat]),
        lastSeen: one(rng, MISSING_LAST_SEEN[cat]),
        onFoot: cat === "vehicle" ? "no" : "yes",
      };
      if (MISSING_AGES[cat]) {
        const [lo, hi] = MISSING_AGES[cat];
        fields.missingAge = lo + Math.floor(rng() * (hi - lo + 1));
      }
      return fields;
    },
    // The search area, the sectors and the outcome belong to missing.js.
    outcomes: {},
  },

  alarm: {
    places: ["home", "store", "work", "industrial", "pharmacy", "restaurant"],
    weight: 1.8,
    hours: [[0, 24, 1]],
    truth: [{ kind: "false", weight: 5 }, { kind: "open", weight: 1.5 }, { kind: "burglary", weight: 0.6 }],
    fields: (rng) => ({
      alarm: one(rng, ["a burglar alarm", "a glass break alarm", "a panic alarm"]),
      premises: one(rng, ["a house", "a business", "a school", "a warehouse"]),
      audible: yesNo(rng, 0.5),
      zone: one(rng, ["front door", "back window", "motion hall", "not known"]),
    }),
    outcomes: {
      false: { text: "False alarm, premises secure", disposition: "False alarm", radio: "False alarm, the building is secure. Clearing." },
      open: { text: "Open door found, building checked", disposition: "Completed", radio: "Found an open door. We checked the building and are clearing." },
      burglary: { text: "Break-in found, suspect arrested", disposition: "Arrest made", radio: "Break-in in progress, one in custody. Clearing." },
    },
  },

  theft: {
    places: ["store", "home", "street", "restaurant", "bar", "work", "industrial", "park"],
    weight: 2,
    hours: [[8, 20, 1.2], [20, 3, 0.9], [3, 8, 0.5]],
    truth: [{ kind: "report", weight: 5 }, { kind: "gone", weight: 2 }, { kind: "detained", weight: 0.7 }, { kind: "unfounded", weight: 0.8 }],
    fields: (rng) => ({
      item: one(rng, ["a bicycle", "a package", "a phone", "a wallet", "tools", "a catalytic converter"]),
      inProgress: yesNo(rng, 0.45),
      suspect: one(rng, SUSPECTS),
      value: one(rng, ["under $50", "about $100", "about $500", "over $1,000"]),
    }),
    outcomes: {
      report: { text: "Report taken, no suspect", disposition: "Report taken", radio: "Report taken, no suspect in the area. Clearing." },
      gone: { text: "Suspect gone on arrival", disposition: "Report taken", radio: "Suspect gone on arrival. Report taken. Clearing." },
      detained: { text: "Suspect detained, property recovered", disposition: "Arrest made", radio: "Suspect detained and property recovered. Clearing." },
      unfounded: { text: "Unfounded, nothing taken", disposition: "Unfounded", radio: "Nothing was taken. Clearing." },
    },
  },

  publicAssist: {
    places: ["street", "store", "park", "home", "pharmacy", "restaurant"],
    weight: 2.2,
    hours: [[8, 22, 1.2], [22, 8, 0.6]],
    truth: [{ kind: "assisted", weight: 5 }, { kind: "gone", weight: 1.5 }, { kind: "referred", weight: 1 }],
    fields: (rng) => ({
      need: one(rng, ["locked out of a car", "found a wallet", "directions", "a flat tire", "keys locked inside"]),
      who: one(rng, ["an older man", "a woman with a child", "a delivery driver", "a teenager"]),
    }),
    outcomes: {
      assisted: { text: "Assistance given", disposition: "Completed", radio: "We helped them out. Clearing." },
      gone: { text: "Gone on arrival", disposition: "Gone on arrival", radio: "No one there when we arrived. Clearing." },
      referred: { text: "Referred to another agency", disposition: "Completed", radio: "Referred them to the right office. Clearing." },
    },
  },

  crowd: {
    places: ["street", "park", "bar", "restaurant", "school", "campus", "store"],
    weight: 1.2,
    hours: [[18, 2, 1.8], [2, 8, 0.4]],
    truth: [{ kind: "gathering", weight: 2 }, { kind: "opposing", weight: 1 }, { kind: "hostile", weight: 0.6 }],
    fields: (rng) => ({
      crowdFor: one(rng, ["a street party", "a protest", "a fight between two groups", "a crowd outside a bar", "a gathering in the park"]),
      size: one(rng, ["about 15 people", "about 30 people", "about 50 people"]),
      mood: one(rng, ["noisy but calm", "tense", "angry"]),
    }),
    // The crowd, the police line and the outcome belong to crowd.js.
    outcomes: {},
  },

  trafficStop: {
    places: ["street"], weight: 0, hours: [], truth: [], fields: () => ({}), outcomes: {},
  },
  pedestrianStop: {
    places: ["street"], weight: 0, hours: [], truth: [], fields: () => ({}), outcomes: {},
  },
  pursuit: {
    places: ["street"], weight: 0, hours: [], truth: [], fields: () => ({}), outcomes: {},
  },
};

/** The types attachPatrol rings as calls and resolves on scene. The others have their own module. */
export const PATROL_CALL_TYPES = ["welfareCheck", "suspicious", "noise", "domestic", "alarm", "theft", "publicAssist"];

/** Every type the police call stream draws: the ones above plus the two worked by missing.js and crowd.js. */
export const PATROL_STREAM_TYPES = [...PATROL_CALL_TYPES, "missingPerson", "crowd"];

/** Reply fields for a drawn call: { priority, fields } with the rng already spent on the truth. */
export function callFields(type, rng) {
  const row = PATROL_CALLS[type];
  const truth = pickTruth(rng, row.truth);
  return { truth, fields: row.fields(rng, truth) };
}

export { one as pickOne, yesNo };
