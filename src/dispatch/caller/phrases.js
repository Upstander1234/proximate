// phrases.js: the words. `c` is the caller's way of talking about the patient (see words()): c.he,
// c.him, c.his, c.who, and c.p(third, first) for a sentence that changes when callers describe
// themselves. Lay words only: nobody on the phone says "syncope".

const cap = (s) => s[0].toUpperCase() + s.slice(1);

export function words(truth, relation, referred) {
  const female = truth.sex === "female";
  const self = relation === "self";
  const c = {
    self, female,
    he: self ? "I" : female ? "she" : "he",
    him: self ? "me" : female ? "her" : "him",
    his: self ? "my" : female ? "her" : "his",
    is: self ? "am" : "is",
    hes: self ? "I'm" : female ? "she's" : "he's",
    has: self ? "I've" : female ? "she's" : "he's",
    who: truth.age < 1 && ["mother", "father"].includes(relation) ? "my baby" : referred,
    p: (third, first) => (self ? first : third),
  };
  c.He = cap(c.he); c.His = cap(c.his); c.Hes = cap(c.hes); c.Who = cap(c.who);
  return c;
}

/** What they say has happened, by the kind of emergency (truth.js KINDS). */
export const COMPLAINT = {
  fire: () => "There's a fire! The building is on fire!",
  collision: (c) => c.p(`${c.Who} got hit. There was a crash.`, "I've been in a crash."),
  assault: (c) => c.p(`Somebody attacked ${c.who}. ${c.Hes} hurt bad.`, "Somebody attacked me."),
  fall: (c) => c.p(`${c.Who} fell.`, "I fell."),
  drown: (c) => c.p(`${c.Who} was in the water. We had to pull ${c.him} out.`, "I hit something in the water."),
  crush: (c) => c.p(`${c.Who} is trapped. Something heavy fell on ${c.him}.`, "I'm trapped under something heavy."),
  choking: (c) => c.p(`${c.Who} is choking!`, "I'm choking."),
  seizure: (c) => c.p(`${c.Who} is having a seizure, or just had one.`, "I think I just had a seizure."),
  pregnancy: (c) => c.p(`${c.Who} is pregnant and something's wrong.`, "I'm pregnant and something's wrong."),
  allergy: (c) => c.p(`${c.Who} is having some kind of allergic reaction.`, "I'm having an allergic reaction."),
  bite: (c) => c.p(`Something bit ${c.who}, or stung ${c.him}.`, "Something bit me."),
  poison: (c) => c.p(`I think ${c.who} got into something. Like a chemical, or something ${c.he} swallowed.`, "I think I breathed in or swallowed something bad."),
  overdose: (c) => c.p(`I think ${c.who} took too much of something.`, "I think I took too much of my medicine."),
  diabetic: (c) => c.p(`${c.Who} is diabetic and ${c.hes} not right.`, "I'm diabetic and I don't feel right."),
  stroke: (c) => c.p(`Something's wrong with ${c.who}. ${c.His} speech, or ${c.his} face.`, "Something's wrong with my face and my talking."),
  chest: (c) => c.p(`It's ${c.who}'s chest. ${c.Hes} really not right.`, "I've got this bad feeling in my chest."),
  breathing: (c) => c.p(`${c.Who} can't breathe right.`, "I can't catch my breath."),
  heart: (c) => c.p(`${c.Who} says ${c.his} heart is doing something weird.`, "My heart's going crazy."),
  bleeding: (c) => c.p(`${c.Who} is bleeding.`, "I'm bleeding."),
  faint: (c) => c.p(`${c.Who} just went down. ${c.He} passed out.`, "I passed out."),
  headache: (c) => c.p(`${c.Who} has this awful headache.`, "I've got an awful headache."),
  behavior: (c) => c.p(`${c.Who} is acting really strange.`, "I don't feel like myself."),
  confusion: (c) => c.p(`${c.Who} is confused. ${c.Hes} not making sense.`, "I can't think straight."),
  temperature: (c, t) => c.p(`${c.Who} is really sick. ${c.He} ${t.feels === "cold" ? "is ice cold" : "is burning up"}.`, t.feels === "cold" ? "I'm freezing, I can't get warm." : "I'm burning up, I feel awful."),
  belly: (c) => c.p(`${c.Who} has really bad stomach pain.`, "My stomach hurts so bad."),
  pain: (c, t) => (t.part ? c.p(`${c.Who} has really bad pain in ${c.his} ${t.part}.`, `My ${t.part} is killing me.`) : c.p(`${c.Who} is in a lot of pain.`, "I'm in a lot of pain.")),
  weak: (c) => c.p(`${c.Who} is so weak, ${c.he} can barely do anything.`, "I'm so weak I can barely stand."),
  unresponsive: (c) => c.p(`${c.Who} won't wake up.`, "I feel like I'm going to pass out."),
  sick: (c) => c.p(`${c.Who} is sick. I don't know what it is.`, "I feel really sick."),
};

// Where it hurts, for the person asking: the body part, or null for a kind that names none.
const SORE = { chest: "chest", headache: "head", belly: "stomach", pregnancy: "stomach", fall: "back" };
export const sorePart = (truth) => SORE[truth.kind] ?? truth.part;
export const HURTS = new Set(["assault", "collision", "bite", "crush", "pain"]);

export const HAZARD = {
  fire: "There's fire! Something's burning right over there.",
  assailant: "The one who did it, I think they're still here.",
  chemical: "There's a bad smell, it's stinging my eyes.",
  gas: "I don't know, I've got a headache too and it's stuffy in here.",
  traffic: "We're right by the road, cars are still going past.",
  weapon: "There's a weapon here.",
  violence: "There was a fight. I don't know if they're gone.",
  water: "There's water right here, be careful coming in.",
};

export const OPENERS = {
  calm: (what) => `Hi, I need an ambulance. ${what}`,
  anxious: (what) => `Hi, um, I need an ambulance, please. ${what}`,
  panicked: (what) => `Please, you have to send someone! ${what}`,
  confused: () => "Hello? Is this the ambulance? I'm not sure if I should be calling.",
  intoxicated: () => "Heyyy, yeah. So. Something's not good over here.",
  hostile: () => "I need an ambulance. Right now.",
  reserved: () => "Yes. I need some help, please.",
  chatty: (what) => `Oh, hello, I'm sorry to bother you, it may be nothing. ${what}`,
  unable: () => "Help... I can't... please.",
};

export const DEFLECT = {
  rushed: ["Please, just send someone!", "I don't know, just hurry!", "Oh my God, oh my God."],
  curt: ["What does that matter? Just send them.", "Are you sending someone or not?"],
  broken: ["I... I don't...", "What? I can't..."],
};

export const NAG = {
  rushed: ["Hello?! Are you there?", "Where are they? Why is nobody here yet?"],
  curt: ["Hello? I'm waiting.", "This is taking forever."],
  slurred: ["You still there?", "Hey. Heyyy."],
  other: ["Hello? Are you still there?", "Is someone coming?"],
};

export const REASSURED = ["Okay. Okay.", "All right. Thank you.", "Okay, I'm listening.", "Okay, please hurry."];
