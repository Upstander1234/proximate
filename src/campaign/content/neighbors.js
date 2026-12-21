// Neighbors pack: the building, the block, thin walls, gossip and favors.
// State lives under g.life.neighbors and defaults safely on old saves.
import { say, put, addMoney, addMood, addFatigue, clamp } from "./_util.js";

// Invented residents of the building (6 to 12 units; 8 here). `noise` is their baseline night noise 0-2.
const RESIDENTS = [
  { id: "nightShift", name: "Dana in 2B (night-shift nurse)", noise: 1 },
  { id: "newParent", name: "the Okafors in 3A (new baby)", noise: 2 },
  { id: "teacher", name: "Mr. Alvarez in 1A (retired teacher)", noise: 0 },
  { id: "student", name: "Kyle in 3C (loud student)", noise: 2 },
  { id: "landlord", name: "Mrs. Pruitt (landlord, lives on site)", noise: 0 },
];

// Complaint ladder: each rung needs the one before it. Thresholds on `strikes` are no anchor.
const LADDER = ["none", "note", "landlordWarning", "formalNotice", "evictionTrack"];
export const RUNG_NAME = { note: "a note on your door", landlordWarning: "a landlord warning", formalNotice: "a formal notice", evictionTrack: "eviction proceedings" };
export const STRIKES_PER_RUNG = 3; // no anchor
// Goodwill 0-100 starts neutral. The first week sets the street's opinion (item 2): the introduction and welcome
// bonuses are larger than later nudges because first impressions persist (no anchor).
const START = 50;
// WHO night-noise guideline: indoor noise above 40 dB disturbs sleep; used as the threshold `noise >= 2` here.
const DISTURBING = 2;

const DEFAULT = { goodwill: START, introduced: false, welcomed: false, ownNoise: 0, strikes: 0, rung: "none", gossip: [], petition: false };
export const neighborsOf = (g) => ({ ...DEFAULT, ...(g.life?.neighbors || {}) });

// Seed a fact into the block's gossip pipe. Other packs call this. `tone` is "good" or "bad".
export function gossip(g, fact, tone = "bad") {
  const n = neighborsOf(g);
  return put(g, "neighbors", { gossip: [...n.gossip, { fact, tone, day: g.life.day, spread: false }] });
}

// Favors the block can do, each needs a goodwill floor (no anchor). Reputation affects availability (item 5).
export const FAVORS = {
  ride: { min: 40, label: "Ask for a ride", cash: 12 },       // saves roughly a rideshare fare
  loan: { min: 65, label: "Ask for a small loan", cash: 60 },  // no anchor
  petSit: { min: 50, label: "Ask someone to watch your pet", cash: 20 },
  reference: { min: 70, label: "Ask for an apartment reference", cash: 0 },
};

const favorActivity = (key) => ({
  id: `favor_${key}`, at: ["block"], name: FAVORS[key].label, hours: 0.5, cooldownDays: 7,
  desc: `Neighbors with goodwill ${FAVORS[key].min} or more will do this.`,
  block: (g) => (neighborsOf(g).goodwill >= FAVORS[key].min ? null : "The neighbors do not know you well enough yet."),
  run: (g) => {
    const n = neighborsOf(g);
    let out = put(g, "neighbors", { goodwill: clamp(n.goodwill - 2, 0, 100) }); // favors spend goodwill; no anchor
    out = addMoney(out, FAVORS[key].cash);
    return say(addMood(out, 2), `A neighbor helps out: ${FAVORS[key].label.toLowerCase()}.`);
  },
});

const pack = {
  id: "neighbors",
  locations: {
    block: { name: "Your building's hallway", hours: [0, 24], blurb: "Eight units, a shared stairwell and walls you can hear through." },
  },
  geo: { block: { x: 0.9, y: -0.4, district: "downtown" } },

  activities: [
    {
      id: "nbIntroduce", at: ["block"], name: "Introduce yourself to the block", hours: 1, effects: { mood: 3 },
      desc: "Knock on a few doors and say hello.",
      block: (g) => (neighborsOf(g).introduced ? "You have already met the block." : null),
      run: (g) => say(put(g, "neighbors", { introduced: true, goodwill: clamp(neighborsOf(g).goodwill + 10, 0, 100) }), "You introduce yourself around the building."),
    },
    {
      id: "nbWelcome", at: ["block"], name: "Leave a welcome note and baked goods", hours: 0.5, effects: { money: -8 },
      desc: "A small gesture for the street.",
      block: (g) => (neighborsOf(g).welcomed ? "You already did this." : null),
      run: (g) => say(put(g, "neighbors", { welcomed: true, goodwill: clamp(neighborsOf(g).goodwill + 6, 0, 100) }), "You leave a plate with a note on each door."),
    },
    {
      id: "nbQuiet", at: ["block"], name: "Apologize and agree on quiet hours", hours: 1, cooldownDays: 3,
      desc: "Resolve noise complaints by talking.",
      block: (g) => (neighborsOf(g).strikes > 0 ? null : "Nobody has complained."),
      run: (g) => {
        const n = neighborsOf(g);
        const strikes = Math.max(0, n.strikes - 2);
        return say(put(g, "neighbors", { strikes, rung: LADDER[Math.min(LADDER.length - 1, Math.floor(strikes / STRIKES_PER_RUNG))], goodwill: clamp(n.goodwill + 4, 0, 100) }), "You agree on quiet hours with the neighbors.");
      },
    },
    {
      id: "nbHelp", at: ["block"], name: "Help a neighbor carry groceries", hours: 1, effects: { mood: 2 }, cooldownDays: 2,
      desc: "Small kindnesses add up.",
      run: (g, rng) => say(put(g, "neighbors", { goodwill: clamp(neighborsOf(g).goodwill + 4, 0, 100) }), `${RESIDENTS[Math.floor(rng() * RESIDENTS.length)].name} thanks you for the help.`),
    },
    {
      id: "nbPartyHost", at: ["block"], name: "Host a loud get-together", hours: 3, effects: { mood: 8, money: -20 }, cooldownDays: 6, social: true,
      desc: "Fun for you. The walls are thin.",
      run: (g, rng) => {
        const n = neighborsOf(g);
        const complaints = rng() < 0.6 ? 1 : 0; // no anchor: most loud nights draw a complaint
        return say(put(g, "neighbors", { ownNoise: 2, strikes: n.strikes + complaints, goodwill: clamp(n.goodwill - 4 * (1 + complaints), 0, 100) }), complaints ? "Someone bangs on the wall around midnight." : "The night ends without a complaint.");
      },
    },
    { ...favorActivity("ride") }, { ...favorActivity("loan") }, { ...favorActivity("petSit") }, { ...favorActivity("reference") },
    {
      id: "nbPetition", at: ["block"], name: "Sign the neighbors' petition", hours: 0.5, cooldownDays: 14,
      desc: "The block is petitioning the landlord about the construction next door.",
      block: (g) => (neighborsOf(g).petition ? null : "No petition is circulating."),
      run: (g) => say(put(g, "neighbors", { petition: false, goodwill: clamp(neighborsOf(g).goodwill + 5, 0, 100) }), "You sign. The block remembers who showed up."),
    },
  ],

  hooks: {
    // Midnight: noise resolves, sleep suffers (item 3), complaints escalate (item 3), gossip spreads (item 6).
    day(g, rng) {
      const n = neighborsOf(g);
      // Block noise tonight: baseline of the loudest resident, plus occasional spikes (no anchor), plus the player's own.
      const base = Math.max(...RESIDENTS.map((r) => r.noise));
      const tonight = Math.min(3, base + (rng() < 0.25 ? 1 : 0));
      let out = g;
      if (tonight >= DISTURBING) out = addFatigue(out, 5); // disturbed sleep. Magnitude: no anchor.
      let strikes = n.strikes + (n.ownNoise >= 2 ? 1 : 0);
      // Eviction track reads finance: late rent accelerates it.
      if ((g.life.rentLate || 0) > 0) strikes += 1;
      // Gossip: facts older than 2 days reach the block once and move goodwill (item 6).
      let goodwill = n.goodwill;
      const spreadList = n.gossip.map((f) => {
        if (f.spread || g.life.day - f.day < 2) return f;
        goodwill += f.tone === "good" ? 3 : -4; // bad news travels harder than good (no anchor)
        return { ...f, spread: true };
      });
      // First-week block events (item 4): party flyer and petition appear by chance.
      const petition = n.petition || rng() < 0.05;
      const rung = LADDER[Math.min(LADDER.length - 1, Math.floor(strikes / STRIKES_PER_RUNG))];
      out = put(out, "neighbors", { strikes, rung, goodwill: clamp(goodwill, 0, 100), gossip: spreadList.slice(-20), ownNoise: 0, petition });
      if (rung !== n.rung && rung !== "none") out = say(out, `Neighbor complaints escalate: ${RUNG_NAME[rung]}.`);
      return out;
    },
  },

  status(g) {
    const n = neighborsOf(g);
    const chips = [{ label: `Block goodwill ${Math.round(n.goodwill)}`, tone: n.goodwill >= 60 ? "good" : n.goodwill < 35 ? "bad" : "warn" }];
    if (n.rung !== "none") chips.push({ label: `Complaints: ${RUNG_NAME[n.rung] || n.rung}`, tone: "bad" });
    return chips;
  },
};

export default pack;
