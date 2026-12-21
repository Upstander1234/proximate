// Life-sim content pack: dating apps, casual encounters, adult nightlife,
// and content-creation income for Zero-To-Hero's open week.
//
// State lives under g.life.dating (emptyDatingState() below). Every field the
// pack writes is read somewhere in the pack, by conduct.js, or by a
// documented export. Scenes fade to black: nothing sexual or graphic is
// written or shown, only social, legal, health and financial consequences.
// No em or en dashes in player-facing text.

import { arrest } from "../conduct.js";
import { requireApp } from "./digital.js";

// ---------- Anchors ----------
// $15 per added profile photo: no anchor, game estimate.
const PROFILE_PHOTO_COST = 15;
// $12 coffee date: no anchor, game estimate.
const DATE_COFFEE_COST = 12;
// $30 dinner date: no anchor, game estimate.
const DATE_DINNER_COST = 30;
// $40 match background check: no anchor, game estimate.
const BACKGROUND_CHECK_COST = 40;
// $90 clinic STI test: no anchor, game estimate.
const STI_TEST_COST = 90;
// $45 emergency care / pregnancy test: no anchor, game estimate.
const PREGNANCY_CARE_COST = 45;
// $250 scammer demand: no anchor, game estimate.
const SEXTORTION_DEMAND = 250;
// $45 per sex-work encounter: no anchor, game estimate.
const SEXWORK_PAY = 45;
// $60 per bartender shift: no anchor, game estimate.
const BARTENDER_PAY = 60;
// $95 per dance shift: no anchor, game estimate.
const DANCER_PAY = 95;
// $110 per security shift: no anchor, game estimate.
const SECURITY_PAY = 110;
// $18 club cover charge: no anchor, game estimate.
const CLUB_COVER = 18;
// $40 cash lost to a robbery: no anchor, game estimate.
const ROBBERY_LOSS = 40;
// $400 lawyer fee to contain a leak: no anchor, game estimate.
const LAWYER_FEE = 400;
// 15% estimated self-employment tax share on content income: no anchor.
const CONTENT_TAX_RATE = 0.15;
// Reputation points lost after a group encounter: no anchor.
const GOSSIP_GROUP = 6;
// Reputation points lost after sex work: no anchor.
const GOSSIP_SEXWORK = 6;
// Mood points after a good date: no anchor.
const MOOD_GOOD_DATE = 3;
// Mood points after a bad date: no anchor.
const MOOD_BAD_DATE = -3;
// Hours per shift for nightlife jobs: no anchor, typical part-time shift.
const BARTENDER_HOURS = 5;
const DANCER_HOURS = 4;
const SECURITY_HOURS = 6;
// Need drain rates per hour awake, matching life.js advance().
const SATIETY_PER_HOUR = 4;
const MOOD_PER_HOUR = 0.8;
const FATIGUE_PER_HOUR_AWAKE = 2;
// A match with no contact for this many days goes silent: no anchor.
const MATCH_STALE_DAYS = 21;
// An STI test counts as recent within this many days: no anchor.
const STI_TEST_WINDOW_DAYS = 14;
// 20% chance an STI scare tests positive: no anchor, illustrative.
const STI_POSITIVE_CHANCE = 0.2;
// 70% chance a date goes well: no anchor, illustrative.
const DATE_GOOD_CHANCE = 0.7;
// Base chance a match is a catfish: no anchor.
const CATFISH_BASE_CHANCE = 0.2;
// Catfish chance with an embellished bio: no anchor.
const CATFISH_EMBELLISH_CHANCE = 0.4;
// Base chance a match is a scammer: no anchor.
const SCAMMER_BASE_CHANCE = 0.1;
// Chance a swipe produces a second match: no anchor.
const SECOND_MATCH_CHANCE = 0.3;
// Reputation drifts one point per midnight toward neutral: no anchor.
const REPUTATION_DRIFT = 1;
// Content earns this per follower per day: no anchor.
const CONTENT_PER_FOLLOWER = 0.25;

const MOOD_REPORT_PRESSURE = -2;
const MOOD_LEAVE_PRESSURE = -1;
const MOOD_SEXTORTION_PAY = -10;
const MOOD_SEXTORTION_REFUSE = -12;
const MOOD_SEXTORTION_REPORT = -2;
const MOOD_STI_IGNORE = -6;
const MOOD_STI_TEST = -4;
const MOOD_PREGNANCY_CARE = -3;
const MOOD_PREGNANCY_WAIT = -8;
const MOOD_EX_MEET = 2;
const MOOD_EX_DECLINE = -3;
const MOOD_ROBBERY_REPORT = -6;
const MOOD_ROBBERY_SILENT = -10;
const MOOD_LEAK_TAKEDOWN = -12;
const MOOD_LEAK_IGNORE = -15;
const MOOD_LEAK_LAWYER = -8;

const REP_SEXTORTION_REFUSE = -6;
const REP_ADDRESS_RUMOR = -4;
const REP_IGNORE_RUMOR = -8;
const REP_APOLOGIZE_RUMOR = -6;
const REP_ROBBERY = 2;
const REP_LEAK_TAKEDOWN = -6;
const REP_LEAK_IGNORE = -12;
const REP_LEAK_LAWYER = -4;

// ---------- Default state ----------
// State under g.life.dating. Old saves tolerate a missing key everywhere.
export const emptyDatingState = () => ({
  profile: { photos: 0, bioHonest: true, lookingFor: "dates", createdDay: 0 },
  matches: [],
  dates: [],
  encounters: [],
  decisions: [],
  health: {
    stiTestedDay: 0,
    stiResult: null, // "clean" | "positive"
    stiPositive: false,
    contraception: false,
    pregnantScare: { day: 0, resolved: true },
  },
  nightlife: {
    work: null, // { role, shifts, since, tips }
    banned: [],
    reputation: 50, // gossip score, 0-100, 50 neutral
    knownAtWork: false,
  },
  content: {
    followers: 0,
    posts: 0,
    privacy: "private", // "private" | "friends" | "public"
    leaked: false,
    earned: 0,
    taxOwed: 0,
    familyKnows: false,
    employerKnows: false,
  },
  legal: { arrested: false, courtDay: 0, fines: [] },
  flags: { exMet: false, rumorHeard: false, healthScare: false },
});

export function datingOf(g) {
  return g?.life?.dating || emptyDatingState();
}

// What a digital / background check can see from this pack's state.
export function adultContentFlag(g) {
  const c = datingOf(g).content;
  if (c.leaked) return "leaked";
  if (c.posts > 0 && c.privacy === "public") return "public";
  if (c.posts > 0) return "private";
  return "none";
}

// True while an unresolved pregnancy scare exists; the fertility pack may read this.
export function pregnancyScareActive(g) {
  const p = datingOf(g).health.pregnantScare;
  return p.day > 0 && !p.resolved;
}

// Flags a background check could read: arrest record, leaked content, discovery by family or employer.
export function backgroundFlags(g) {
  const d = datingOf(g);
  const conduct = g?.life?.conduct || {};
  const out = [];
  if (conduct.warrant) out.push("active warrant");
  const record = conduct.record || [];
  if (record.some((entry) => entry.level === "misdemeanor")) out.push("misdemeanor record");
  if (d.legal.arrested) out.push("recent arrest");
  if (d.content.leaked) out.push("leaked online content");
  if (d.content.employerKnows) out.push("employer knows about content");
  if (d.nightlife.knownAtWork) out.push("employer knows about nightlife work");
  return out;
}

// HUD chips.
export function status(g) {
  const d = datingOf(g);
  const chips = [];
  if (d.content.leaked) chips.push({ label: "Content leaked online", tone: "bad" });
  else if (adultContentFlag(g) === "public") chips.push({ label: "Public content profile", tone: "warn" });
  if (d.legal.arrested) chips.push({ label: "Court date pending", tone: "bad" });
  if (pregnancyScareActive(g)) chips.push({ label: "Health scare pending", tone: "warn" });
  return chips;
}

// ---------- Helpers ----------
function advanceClock(g, hours) {
  const total = (g.life.day ?? 1) * 24 + (g.life.hour ?? 0) + hours;
  return { ...g, life: { ...g.life, day: Math.floor(total / 24), hour: total % 24 } };
}

function drainNeeds(g, hours) {
  const life = { ...g.life };
  life.satiety = Math.max(0, life.satiety - SATIETY_PER_HOUR * hours);
  life.mood = Math.max(0, life.mood - MOOD_PER_HOUR * hours);
  return { ...g, life, fatigue: Math.min(100, (g.fatigue ?? 0) + FATIGUE_PER_HOUR_AWAKE * hours) };
}

function addLog(g, text) {
  return {
    ...g,
    life: {
      ...g.life,
      log: [...(g.life.log || []), { day: g.life.day ?? 1, hour: g.life.hour ?? 0, text }],
    },
  };
}

const MATCH_FIRST = ["Sam", "Jordan", "Casey", "Riley", "Alex", "Taylor", "Jamie", "Quinn", "Drew", "Morgan"];
const MATCH_LAST = ["Reyes", "Anand", "Webb", "Lin", "Ortiz", "Cole", "Moreno"];

function newMatch(day, rng, photos, bioHonest) {
  let catfishChance = CATFISH_BASE_CHANCE;
  if (!bioHonest) catfishChance = CATFISH_EMBELLISH_CHANCE;
  const scammerChance = SCAMMER_BASE_CHANCE;
  return {
    id: `match-${day}-${Math.floor(rng() * 10000)}`, // 10000: id spread, no anchor
    name: `${MATCH_FIRST[Math.floor(rng() * MATCH_FIRST.length)]} ${MATCH_LAST[Math.floor(rng() * MATCH_LAST.length)]}`,
    dayMet: day,
    catfish: rng() < catfishChance,
    scammer: rng() < scammerChance,
    ghosted: false,
    blocked: false,
    met: false,
    chatted: false,
    lastContact: 0,
    backgroundChecked: false,
    redFlags: [],
  };
}

function eligibleMatch(d) {
  return d.matches.find((m) => !m.ghosted && !m.blocked);
}

// ---------- Locations ----------
const locations = {
  redLight: {
    name: "Dockside District",
    hours: [17, 24],
    blurb: "Industrial-block nightlife: bars, adult venues, street-based sex work. Legal and illegal activity both carry consequences.",
    access: () => null,
  },
  neonClub: {
    name: "Neon Club",
    hours: [20, 24],
    blurb: "Adult venue. Cover charge, dim rooms, late crowds.",
    access: () => null,
  },
  stiClinic: {
    name: "Northwood Sexual Health Clinic",
    hours: [8, 20],
    blurb: "STI testing, treatment, contraception advice. Confidential.",
    access: () => null,
  },
};

const geo = {
  redLight: { x: 5.0, y: -1.2, district: "industrial" },
  neonClub: { x: 2.9, y: -1.0, district: "downtown" },
  stiClinic: { x: 2.8, y: -0.4, district: "downtown" },
};

// ---------- Activities ----------
const activities = [
  // --- Dating apps: profile ---
  {
    id: "profilePhotos",
    at: ["home"],
    name: "Add photos to your dating profile",
    hours: 0.5,
    desc: "Upload clear, recent photos. More photos get more matches; prints cost money.",
    cooldownDays: 1,
    block: (g) => {
      const d = datingOf(g);
      if (d.profile.photos >= 3) return "Your profile already has three photos.";
      if ((g.money ?? 0) < PROFILE_PHOTO_COST) return "Can't afford the photo prints.";
      return null;
    },
    run: (g, rng) => {
      void rng;
      const d = datingOf(g);
      const photos = Math.min(3, d.profile.photos + 1);
      const profile = { ...d.profile, photos, createdDay: d.profile.createdDay || g.life.day };
      let n = { ...g, money: (g.money ?? 0) - PROFILE_PHOTO_COST };
      n = advanceClock(n, 0.5);
      n = drainNeeds(n, 0.5);
      n = { ...n, life: { ...n.life, dating: { ...d, profile } } };
      return addLog(n, "Added a photo to your dating profile.");
    },
  },
  {
    id: "profileBioHonest",
    at: ["home"],
    name: "Write an honest bio",
    hours: 0.25,
    desc: "Describe yourself truthfully. Draws fewer matches, but the ones you get trust you.",
    cooldownDays: 1,
    block: () => null,
    run: (g, rng) => {
      void rng;
      const d = datingOf(g);
      const profile = { ...d.profile, bioHonest: true };
      let n = { ...g };
      n = advanceClock(n, 0.25);
      n = drainNeeds(n, 0.25);
      n = { ...n, life: { ...n.life, dating: { ...d, profile } } };
      return addLog(n, "You wrote an honest bio.");
    },
  },
  {
    id: "profileBioEmbellish",
    at: ["home"],
    name: "Embellish your bio",
    hours: 0.25,
    desc: "Exaggerate a little. Draws more attention, and less trust.",
    cooldownDays: 1,
    block: () => null,
    run: (g, rng) => {
      void rng;
      const d = datingOf(g);
      const profile = { ...d.profile, bioHonest: false };
      let n = { ...g };
      n = advanceClock(n, 0.25);
      n = drainNeeds(n, 0.25);
      n = { ...n, life: { ...n.life, dating: { ...d, profile } } };
      return addLog(n, "You embellished your bio. It may draw more attention - and less trust.");
    },
  },
  // --- Dating apps: swiping and messaging ---
  {
    id: "swipeApps",
    at: ["home"],
    name: "Swipe on dating apps",
    hours: 1,
    desc: "Swipe through profiles. Matches appear based on your photos and bio.",
    cooldownDays: 1,
    block: (g) => (requireApp(g, "dating") ? null : "Install a dating app first."),
    run: (g, rng) => {
      const d = datingOf(g);
      const matches = [...d.matches, newMatch(g.life.day, rng, d.profile.photos, d.profile.bioHonest)];
      if (rng() < SECOND_MATCH_CHANCE) {
        matches.push(newMatch(g.life.day, rng, d.profile.photos, d.profile.bioHonest));
      }
      const profile = { ...d.profile, createdDay: d.profile.createdDay || g.life.day };
      let n = { ...g };
      n = advanceClock(n, 1);
      n = drainNeeds(n, 1);
      n = { ...n, life: { ...n.life, dating: { ...d, profile, matches } } };
      return addLog(n, "You swiped through profiles and got a match or two.");
    },
  },
  {
    id: "messageMatch",
    at: ["home"],
    name: "Message a match",
    hours: 0.5,
    desc: "Start or continue a conversation with someone you matched with.",
    cooldownDays: 0,
    block: (g) => {
      if (!requireApp(g, "dating")) return "Install a dating app first.";
      if (!eligibleMatch(datingOf(g))) return "No one to message right now.";
      return null;
    },
    run: (g, rng) => {
      void rng;
      const d = datingOf(g);
      const match = eligibleMatch(d);
      const matches = [...d.matches];
      const index = matches.findIndex((m) => m.id === match.id);
      matches[index] = { ...match, chatted: true, lastContact: g.life.day };
      let n = { ...g };
      n = advanceClock(n, 0.5);
      n = drainNeeds(n, 0.5);
      n = { ...n, life: { ...n.life, dating: { ...d, matches } } };
      return addLog(n, `You messaged ${match.name}.`);
    },
  },
  {
    id: "backgroundCheckMatch",
    at: ["home"],
    name: "Run a background check on a match",
    hours: 0.5,
    desc: "Pay for a background check on someone you matched with. Reveals scammers and catfishes.",
    cooldownDays: 7,
    block: (g) => {
      if (!requireApp(g, "dating")) return "Install a dating app first.";
      const d = datingOf(g);
      if (!d.matches.length) return "No matches to check.";
      if ((g.money ?? 0) < BACKGROUND_CHECK_COST) return "Can't afford the check.";
      return null;
    },
    run: (g, rng) => {
      void rng;
      const d = datingOf(g);
      const match = d.matches[0];
      const matches = [...d.matches];
      const index = matches.findIndex((m) => m.id === match.id);
      const redFlags = [...match.redFlags];
      if (match.catfish) redFlags.push("catfish");
      if (match.scammer) redFlags.push("scammer");
      matches[index] = { ...match, backgroundChecked: true, redFlags };
      let n = { ...g, money: (g.money ?? 0) - BACKGROUND_CHECK_COST };
      n = advanceClock(n, 0.5);
      n = drainNeeds(n, 0.5);
      const decisions = [...d.decisions, { day: g.life.day, kind: "backgroundCheck", text: `Background check on ${match.name} complete.` }];
      n = { ...n, life: { ...n.life, dating: { ...d, matches, decisions } } };
      return addLog(n, `You ran a background check on ${match.name}.`);
    },
  },
  {
    id: "dateCoffee",
    at: ["coffee", "diner"],
    name: "Coffee date",
    hours: 1.5,
    desc: "Meet a match for coffee. Cheap and short.",
    cooldownDays: 2,
    block: (g) => {
      if (!requireApp(g, "dating")) return "Install a dating app first.";
      const d = datingOf(g);
      if (!d.matches.some((m) => m.met && !m.ghosted && !m.blocked)) return "You have no one to go on a date with.";
      if ((g.money ?? 0) < DATE_COFFEE_COST) return "Can't afford it.";
      return null;
    },
    run: (g, rng) => {
      return dateRun(g, rng, DATE_COFFEE_COST, "coffee date");
    },
  },
  {
    id: "dateDinner",
    at: ["bar", "diner"],
    name: "Dinner date",
    hours: 2,
    desc: "Meet a match for dinner. More expensive, more time.",
    cooldownDays: 2,
    block: (g) => {
      if (!requireApp(g, "dating")) return "Install a dating app first.";
      const d = datingOf(g);
      if (!d.matches.some((m) => m.met && !m.ghosted && !m.blocked)) return "You have no one to go on a date with.";
      if ((g.money ?? 0) < DATE_DINNER_COST) return "Can't afford it.";
      return null;
    },
    run: (g, rng) => {
      return dateRun(g, rng, DATE_DINNER_COST, "dinner date");
    },
  },
  {
    id: "dateWalk",
    at: ["park"],
    name: "Walk date",
    hours: 1,
    desc: "Meet a match for a walk in the park. Free.",
    cooldownDays: 2,
    block: (g) => {
      if (!requireApp(g, "dating")) return "Install a dating app first.";
      const d = datingOf(g);
      if (!d.matches.some((m) => m.met && !m.ghosted && !m.blocked)) return "You have no one to go on a date with.";
      return null;
    },
    run: (g, rng) => {
      return dateRun(g, rng, 0, "walk date");
    },
  },
  // --- Casual and group encounters (fade to black) ---
  {
    id: "casualEncounter",
    at: ["home", "redLight"],
    name: "Casual encounter",
    hours: 1,
    desc: "A one-night encounter with protection. Fade to black; the health and social consequences are real.",
    cooldownDays: 7,
    block: () => null,
    run: (g, rng) => {
      return encounterRun(g, rng, { kind: "casual", protection: true, withCoworker: false }, "Casual encounter with protection used.");
    },
  },
  {
    id: "casualEncounterNoProtection",
    at: ["home", "redLight"],
    name: "Casual encounter without protection",
    hours: 1,
    desc: "A one-night encounter without protection. Fade to black; STI and pregnancy risks are real.",
    cooldownDays: 7,
    block: () => null,
    run: (g, rng) => {
      return encounterRun(g, rng, { kind: "casual", protection: false, withCoworker: false }, "Casual encounter without protection.");
    },
  },
  {
    id: "groupEncounter",
    at: ["redLight"],
    name: "Group encounter",
    hours: 2,
    desc: "A threesome at the adult venue, with protection. Fade to black; gossip travels fast.",
    cooldownDays: 14,
    block: () => null,
    run: (g) => {
      const d = datingOf(g);
      let n = { ...g };
      n = advanceClock(n, 2);
      n = drainNeeds(n, 2);
      const reputation = Math.max(0, Math.min(100, (d.nightlife.reputation ?? 50) - GOSSIP_GROUP));
      const encounters = [...d.encounters, { day: g.life.day, kind: "group", protection: true, withCoworker: false }];
      const decisions = [...d.decisions, { day: g.life.day, kind: "group", text: "Group encounter with protection used." }];
      n = {
        ...n,
        reputation,
        life: { ...n.life, dating: { ...d, nightlife: { ...d.nightlife, reputation }, encounters, decisions } },
      };
      return addLog(n, "You had a group encounter at the adult venue with protection used.");
    },
  },
  {
    id: "coworkerEncounter",
    at: ["bar"],
    name: "Encounter with a coworker",
    hours: 1.5,
    desc: "A casual encounter with someone you work with. If word gets out, your job could hear about it.",
    cooldownDays: 7,
    block: () => null,
    run: (g, rng) => {
      return encounterRun(g, rng, { kind: "casual", protection: true, withCoworker: true }, "Casual encounter with a coworker, protection used.");
    },
  },
  // --- Adult nightlife ---
  {
    id: "redLightWalk",
    at: ["redLight"],
    name: "Walk the Red Light block",
    hours: 1,
    desc: "Walk through the industrial-block nightlife district after dark.",
    cooldownDays: 0,
    block: (g) => {
      const hour = g.life.hour ?? 0;
      if (hour < 17) return "The district is quiet before 5 p.m.";
      return null;
    },
    run: (g, rng) => {
      const d = datingOf(g);
      const reputation = Math.max(0, Math.min(100, (d.nightlife.reputation ?? 50) + (rng() < 0.5 ? 1 : -1)));
      let n = { ...g, reputation };
      n = advanceClock(n, 1);
      n = drainNeeds(n, 1);
      n = { ...n, life: { ...n.life, dating: { ...d, nightlife: { ...d.nightlife, reputation } } } };
      return addLog(n, "You walked the Red Light block. The night noticed you.");
    },
  },
  {
    id: "neonClubEntry",
    at: ["neonClub"],
    name: "Go to Neon Club",
    hours: 2,
    desc: "Cover charge, music, dim rooms. The adult venue on the block.",
    cooldownDays: 1,
    block: (g) => {
      const hour = g.life.hour ?? 0;
      if (hour < 20) return "The club opens at 8 p.m.";
      return null;
    },
    run: (g, rng) => {
      void rng;
      const d = datingOf(g);
      const reputation = Math.min(100, (d.nightlife.reputation ?? 50) + 1);
      let n = { ...g, money: (g.money ?? 0) - CLUB_COVER, reputation };
      n = advanceClock(n, 2);
      n = drainNeeds(n, 2);
      n = { ...n, life: { ...n.life, dating: { ...d, nightlife: { ...d.nightlife, reputation } } } };
      return addLog(n, "You went to Neon Club. Cover charge paid.");
    },
  },
  {
    id: "sexWork",
    at: ["redLight"],
    name: "Sex work",
    hours: 2,
    desc: "Sell sexual services on the block. Fade to black; the pay, the robbery risk and the reputation cost are real.",
    cooldownDays: 7,
    block: () => null,
    run: (g, rng) => {
      const d = datingOf(g);
      let money = (g.money ?? 0) + SEXWORK_PAY;
      const reputation = Math.max(0, Math.min(100, (d.nightlife.reputation ?? 50) - GOSSIP_SEXWORK));
      let n = { ...g, money, reputation };
      n = advanceClock(n, 2);
      n = drainNeeds(n, 2);
      const encounters = [...d.encounters, { day: g.life.day, kind: "paid", protection: true, withCoworker: false }];
      const decisions = [...d.decisions, { day: g.life.day, kind: "paid", text: "Sex work on the Red Light block." }];
      n = {
        ...n,
        life: { ...n.life, dating: { ...d, nightlife: { ...d.nightlife, reputation }, encounters, decisions } },
      };
      n = addLog(n, "You did sex work on the Red Light block. The scene fades to black; the money and reputation cost are real.");
      if (rng() < 0.1) {
        money = Math.max(0, money - ROBBERY_LOSS);
        n = { ...n, money };
        n = addLog(n, "You were robbed on the block. Cash gone, no one hurt.");
      }
      return n;
    },
  },
  {
    id: "workBartender",
    at: ["bar", "neonClub"],
    name: "Bartender shift",
    hours: BARTENDER_HOURS,
    desc: "Work behind the bar. Cash pay, tired feet, little reputation cost.",
    cooldownDays: 1,
    block: (g) => {
      const hour = g.life.hour ?? 0;
      if (hour + BARTENDER_HOURS > 24) return "The shift runs past midnight.";
      return null;
    },
    run: (g, rng) => {
      return jobRun(g, rng, BARTENDER_PAY, BARTENDER_HOURS, 0, "bartender shift");
    },
  },
  {
    id: "workDancer",
    at: ["neonClub"],
    name: "Dancer shift",
    hours: DANCER_HOURS,
    desc: "Dance at the adult venue. Better pay, higher reputation cost.",
    cooldownDays: 1,
    block: (g) => {
      const hour = g.life.hour ?? 0;
      if (hour + DANCER_HOURS > 24) return "The shift runs past midnight.";
      return null;
    },
    run: (g, rng) => {
      return jobRun(g, rng, DANCER_PAY, DANCER_HOURS, -3, "dancer shift");
    },
  },
  {
    id: "workSecurity",
    at: ["neonClub"],
    name: "Security shift",
    hours: SECURITY_HOURS,
    desc: "Work security at the adult venue. Best pay of the three nightlife jobs.",
    cooldownDays: 1,
    block: (g) => {
      const hour = g.life.hour ?? 0;
      if (hour + SECURITY_HOURS > 24) return "The shift runs past midnight.";
      return null;
    },
    run: (g, rng) => {
      return jobRun(g, rng, SECURITY_PAY, SECURITY_HOURS, 0, "security shift");
    },
  },
  // --- Content creation income ---
  {
    id: "contentPostPublic",
    at: ["home"],
    name: "Post content publicly",
    hours: 1,
    desc: "Post to your subscription page with public visibility. Earnings and exposure both rise.",
    cooldownDays: 1,
    block: () => null,
    run: (g, rng) => {
      return contentRun(g, rng, 6, 2, "public");
    },
  },
  {
    id: "contentPostPrivate",
    at: ["home"],
    name: "Post content for subscribers only",
    hours: 1,
    desc: "Post to your subscription page with subscriber-only visibility. Smaller earnings, less exposure.",
    cooldownDays: 1,
    block: () => null,
    run: (g, rng) => {
      return contentRun(g, rng, 3, 1, null);
    },
  },
  {
    id: "contentPrivacyPublic",
    at: ["home"],
    name: "Make your content public",
    hours: 0.25,
    desc: "Set your subscription profile to public. More reach, less privacy.",
    cooldownDays: 0,
    block: (g) => (datingOf(g).content.privacy === "public" ? "Your profile is already public." : null),
    run: (g, rng) => {
      void rng;
      const d = datingOf(g);
      let n = { ...g };
      n = advanceClock(n, 0.25);
      n = drainNeeds(n, 0.25);
      n = {
        ...n,
        life: { ...n.life, dating: { ...d, content: { ...d.content, privacy: "public" } } },
      };
      return addLog(n, "Your content profile is now public.");
    },
  },
  {
    id: "contentPrivacyPrivate",
    at: ["home"],
    name: "Make your content private",
    hours: 0.25,
    desc: "Set your subscription profile to private. Less reach, more privacy.",
    cooldownDays: 0,
    block: (g) => (datingOf(g).content.privacy === "private" ? "Your profile is already private." : null),
    run: (g, rng) => {
      void rng;
      const d = datingOf(g);
      let n = { ...g };
      n = advanceClock(n, 0.25);
      n = drainNeeds(n, 0.25);
      n = {
        ...n,
        life: { ...n.life, dating: { ...d, content: { ...d.content, privacy: "private" } } },
      };
      return addLog(n, "Your content profile is now private.");
    },
  },

  // run helpers below
];

function dateRun(g, rng, cost, kind) {
  const d = datingOf(g);
  const match = d.matches.find((m) => m.met && !m.ghosted && !m.blocked);
  const matches = [...d.matches];
  const index = matches.findIndex((m) => m.id === match.id);
  matches[index] = { ...match, met: true };
  const good = rng() < DATE_GOOD_CHANCE;
  const dates = [...d.dates, { id: `date-${g.life.day}`, matchId: match.id, day: g.life.day, outcome: good ? "good" : "bad" }];
  const decisions = [...d.decisions, { day: g.life.day, kind: "date", text: `Date with ${match.name}: ${kind}.` }];
  const moodDelta = good ? MOOD_GOOD_DATE : MOOD_BAD_DATE;
  let n = { ...g, money: (g.money ?? 0) - cost };
  const hours = kind === "walk date" ? 1 : kind === "coffee date" ? 1.5 : 2;
  n = advanceClock(n, hours);
  n = drainNeeds(n, hours);
  const mood = Math.max(0, Math.min(100, (n.life.mood ?? 60) + moodDelta));
  n = { ...n, life: { ...n.life, mood, dating: { ...d, matches, dates, decisions } } };
  return addLog(n, good ? `Your ${kind} with ${match.name} went well.` : `Your ${kind} with ${match.name} did not go well.`);
}

function encounterRun(g, rng, enc, text) {
  void rng;
  const d = datingOf(g);
  let n = { ...g };
  const hours = enc.kind === "group" ? 2 : 1;
  n = advanceClock(n, hours);
  n = drainNeeds(n, hours);
  const encounters = [...d.encounters, { day: g.life.day, ...enc }];
  const decisions = [...d.decisions, { day: g.life.day, kind: enc.kind, text }];
  n = { ...n, life: { ...n.life, dating: { ...d, encounters, decisions } } };
  return addLog(n, text + " It fades to black.");
}

function jobRun(g, rng, pay, hours, repDelta, label) {
  void rng;
  let n = { ...g, money: (g.money ?? 0) + pay };
  n = advanceClock(n, hours);
  n = drainNeeds(n, hours);
  const d = datingOf(g);
  const reputation = Math.max(0, Math.min(100, (d.nightlife.reputation ?? 50) + repDelta));
  n = { ...n, reputation };
  n = { ...n, life: { ...n.life, dating: { ...d, nightlife: { ...d.nightlife, reputation } } } };
  return addLog(n, `You worked a ${label}. Paid $${pay}.`);
}

function contentRun(g, rng, earnedAmount, followerGain, privacy) {
  void rng;
  const d = datingOf(g);
  const posts = d.content.posts + 1;
  const followers = d.content.followers + followerGain;
  const earned = d.content.earned + earnedAmount;
  const taxOwed = d.content.taxOwed + earnedAmount * CONTENT_TAX_RATE;
  const content = { ...d.content, posts, followers, earned, taxOwed };
  if (privacy) content.privacy = privacy;
  let n = { ...g, money: (g.money ?? 0) + earnedAmount };
  n = advanceClock(n, 1);
  n = drainNeeds(n, 1);
  n = { ...n, life: { ...n.life, dating: { ...d, content } } };
  return addLog(n, "You posted to your subscription page. Earnings are real; so is the exposure.");
}

// ---------- Events ----------
// Each choice either carries plain data (effects, flags, dating ops) or a
// run(g, rng) function for random outcomes. The test runner applies them.
const events = [
  {
    id: "ghosted",
    title: "Ghosted",
    where: ["home", "bar"],
    interrupt: false,
    once: false,
    cooldown: 7,
    when: (g) => datingOf(g).matches.some((m) => m.chatted && !m.ghosted && !m.blocked),
    lines: [{ who: "", text: "The person you have been messaging stops replying. Your messages go unanswered." }],
    choices: [
      {
        text: "Send one more message",
        reply: [{ who: "", text: "Still no reply." }],
        effects: { mood: -6 },
        dating: { decisions: [{ kind: "ghosted", text: "You messaged them again. Still no reply." }], match: { index: 0, patch: { ghosted: true } } },
      },
      {
        text: "Let it go",
        reply: [{ who: "", text: "You delete the thread." }],
        effects: { mood: -3 },
        dating: { decisions: [{ kind: "ghosted", text: "You let the conversation go." }], match: { index: 0, patch: { blocked: true } } },
      },
    ],
  },
  {
    id: "catfishDiscovered",
    title: "Catfish",
    where: ["home", "coffee"],
    interrupt: false,
    once: false,
    cooldown: 14,
    when: (g) => datingOf(g).matches.some((m) => m.catfish && !m.blocked),
    lines: [{ who: "", text: "Your date turns out to be someone else: older photos, a different name, a different life." }],
    choices: [
      {
        text: "Confront them",
        reply: [{ who: "", text: "They block you before you finish." }],
        effects: { mood: -2 },
        dating: { decisions: [{ kind: "confronted", text: "You confronted the catfish." }], match: { index: 0, patch: { blocked: true } } },
      },
      {
        text: "Block them quietly",
        reply: [{ who: "", text: "Gone from your phone." }],
        effects: { mood: -1 },
        dating: { decisions: [{ kind: "blocked", text: "You blocked the catfish without a word." }], match: { index: 0, patch: { blocked: true } } },
      },
      {
        text: "Report them to the app",
        reply: [{ who: "", text: "The app bans the profile." }],
        effects: { mood: 1 },
        dating: { decisions: [{ kind: "reported", text: "You reported the catfish to the app." }], match: { index: 0, patch: { blocked: true } } },
      },
    ],
  },
  {
    id: "sextortionScam",
    title: "Sextortion demand",
    where: ["home"],
    interrupt: false,
    once: false,
    cooldown: 30,
    when: (g) => datingOf(g).matches.some((m) => m.scammer && !m.blocked),
    lines: [{ who: "", text: "A match you shared intimate photos with messages you: pay, or the photos go public. The scene fades to black; the demand and your answer are what matter." }],
    choices: [
      {
        text: "Pay the demand",
        reply: [{ who: "", text: "The money is gone. They still ask for more." }],
        effects: { money: -SEXTORTION_DEMAND, mood: MOOD_SEXTORTION_PAY },
        dating: { decisions: [{ kind: "sextortionPaid", text: "You paid the scammer." }], match: { index: 0, patch: { blocked: true } } },
      },
      {
        text: "Refuse and block",
        reply: [{ who: "", text: "They post nothing. You worry anyway." }],
        effects: { mood: MOOD_SEXTORTION_REFUSE, reputation: REP_SEXTORTION_REFUSE },
        dating: { decisions: [{ kind: "sextortionRefused", text: "You refused and blocked the scammer." }], match: { index: 0, patch: { blocked: true } } },
      },
      {
        text: "Report to the police",
        reply: [{ who: "", text: "You filed a report. Nothing more comes of it." }],
        effects: { mood: MOOD_SEXTORTION_REPORT },
        dating: { decisions: [{ kind: "sextortionReported", text: "You filed a police report." }], match: { index: 0, patch: { blocked: true } } },
      },
    ],
  },
  {
    id: "stiScare",
    title: "Possible exposure",
    where: ["home"],
    interrupt: false,
    once: false,
    cooldown: 30,
    when: (g) => {
      const d = datingOf(g);
      const recent = d.health.stiTestedDay > 0 && g.life.day - d.health.stiTestedDay <= STI_TEST_WINDOW_DAYS;
      return !d.health.stiPositive && !recent && d.encounters.some((e) => e.protection === false);
    },
    lines: [{ who: "", text: "A partner from a recent encounter tells you they tested positive for an STI. You do not know whether you were exposed." }],
    choices: [
      {
        text: "Go to the clinic for testing",
        run: (g, rng) => {
          const d = datingOf(g);
          const positive = rng() < STI_POSITIVE_CHANCE;
          let n = { ...g, money: (g.money ?? 0) - STI_TEST_COST };
          n = advanceClock(n, 1);
          n = drainNeeds(n, 1);
          const health = { ...d.health, stiTestedDay: g.life.day, stiResult: positive ? "positive" : "clean", stiPositive: positive || d.health.stiPositive };
          n = { ...n, life: { ...n.life, mood: Math.max(0, (n.life.mood ?? 60) + MOOD_STI_TEST), dating: { ...d, health } } };
          n = addLog(n, positive ? "You tested positive. Treatment starts now." : "You tested negative at the clinic.");
          const decisions = [...n.life.dating.decisions, { day: n.life.day, kind: "stiTested", text: positive ? "You tested positive after an unprotected encounter. Treatment is underway." : "You tested negative at the clinic." }];
          n = { ...n, life: { ...n.life, dating: { ...n.life.dating, decisions } } };
          return n;
        },
      },
      {
        text: "Wait and see",
        reply: [{ who: "", text: "You wait. The worry waits with you." }],
        effects: { mood: MOOD_STI_IGNORE },
        flags: { healthScare: true },
        dating: { decisions: [{ kind: "stiIgnored", text: "You ignored the possible exposure." }] },
      },
    ],
  },
  {
    id: "pregnancyScare",
    title: "Pregnancy scare",
    where: ["home"],
    interrupt: false,
    once: false,
    cooldown: 30,
    when: (g) => {
      const d = datingOf(g);
      const ps = d.health.pregnantScare;
      return ps.resolved && d.encounters.some((e) => e.protection === false && !d.health.contraception);
    },
    lines: [{ who: "", text: "A period is late. It could be nothing, or it could be a scare." }],
    choices: [
      {
        text: "Get emergency care and a test",
        reply: [{ who: "", text: "The clinic sees you the same day." }],
        effects: { money: -PREGNANCY_CARE_COST, mood: MOOD_PREGNANCY_CARE },
        dating: { fields: { health: { pregnantScare: { day: (g) => g.life.day, resolved: true } } }, decisions: [{ kind: "pregnancyTested", text: "You took a pregnancy test. Negative." }] },
      },
      {
        text: "Wait for your period",
        reply: [{ who: "", text: "You wait. The worry waits with you." }],
        effects: { mood: MOOD_PREGNANCY_WAIT },
        dating: { fields: { health: { pregnantScare: { day: (g) => g.life.day, resolved: false } } }, decisions: [{ kind: "pregnancyWaited", text: "You are waiting out a pregnancy scare." }] },
      },
    ],
  },
  {
    id: "exReturns",
    title: "An ex returns",
    where: ["home", "bar"],
    interrupt: false,
    once: true,
    when: (g) => datingOf(g).dates.length > 0 && !g.life.flags.exMet,
    lines: [{ who: "", text: "Your ex shows up at your door and asks to meet for coffee." }],
    choices: [
      {
        text: "Meet them",
        reply: [{ who: "", text: "You meet. Old feelings, old problems." }],
        effects: { money: -12, mood: MOOD_EX_MEET },
        flags: { exMet: true },
        dating: { decisions: [{ kind: "exMet", text: "You met your ex for coffee." }] },
      },
      {
        text: "Decline and close the door",
        reply: [{ who: "", text: "You close the door. It feels right, and it hurts." }],
        effects: { mood: MOOD_EX_DECLINE },
        flags: { exMet: true },
        dating: { decisions: [{ kind: "exDeclined", text: "You declined to meet your ex." }] },
      },
    ],
  },
  {
    id: "rumorSpreading",
    title: "Rumor at work",
    where: ["home"],
    interrupt: false,
    once: true,
    when: (g) => datingOf(g).encounters.some((e) => e.withCoworker) && !g.life.flags.rumorHeard,
    lines: [{ who: "", text: "People at work are talking. Someone saw you with a coworker outside of work, and the story is growing." }],
    choices: [
      {
        text: "Address it at work",
        reply: [{ who: "", text: "You clear the air with your supervisor." }],
        effects: { mood: -2, reputation: REP_ADDRESS_RUMOR },
        flags: { rumorHeard: true },
        dating: { fields: { nightlife: { knownAtWork: true } }, decisions: [{ kind: "rumorConfronted", text: "You confronted the rumor at work." }] },
      },
      {
        text: "Ignore it",
        reply: [{ who: "", text: "You say nothing. The story keeps growing." }],
        effects: { mood: -4, reputation: REP_IGNORE_RUMOR },
        flags: { rumorHeard: true },
        dating: { fields: { nightlife: { knownAtWork: true } }, decisions: [{ kind: "rumorIgnored", text: "You ignored the rumor at work." }] },
      },
      {
        text: "Apologize at work",
        reply: [{ who: "", text: "You apologize. It changes nothing." }],
        effects: { mood: -3, reputation: REP_APOLOGIZE_RUMOR },
        flags: { rumorHeard: true },
        dating: { fields: { nightlife: { knownAtWork: true } }, decisions: [{ kind: "rumorApologized", text: "You apologized at work over the rumor." }] },
      },
    ],
  },
  {
    id: "policeSting",
    title: "Police sting",
    where: ["redLight"],
    interrupt: true,
    once: false,
    cooldown: 14,
    when: (g) => (g.life.hour ?? 0) >= 20 && datingOf(g).nightlife.work != null,
    lines: [{ who: "", text: "A police sting sweeps the Red Light block. You are arrested for soliciting." }],
    choices: [
      {
        text: "Pay the fine now",
        run: (g, rng) => {
          void rng;
          const n1 = arrest(g, "soliciting", { fine: 500, courtInDays: 10 });
          const d = datingOf(n1);
          const fines = [...(d.legal.fines || []), { day: n1.life.day, amount: 500, reason: "soliciting", paid: true }];
          let n = { ...n1, money: (n1.money ?? 0) - 500 };
          n = { ...n, life: { ...n.life, dating: { ...d, legal: { ...d.legal, arrested: true, fines } } } };
          return addLog(n, "You paid the $500 soliciting fine.");
        },
      },
      {
        text: "Go to court on the date",
        run: (g, rng) => {
          void rng;
          const n1 = arrest(g, "soliciting", { fine: 500, courtInDays: 10 });
          const d = datingOf(n1);
          let n = { ...n1 };
          n = { ...n, life: { ...n.life, dating: { ...d, legal: { ...d.legal, arrested: true } } } };
          return addLog(n, "You will answer the soliciting charge in court.");
        },
      },
    ],
  },
  {
    id: "robberyNight",
    title: "Robbed at night",
    where: ["neonClub", "redLight"],
    interrupt: false,
    once: false,
    cooldown: 14,
    when: (g) => datingOf(g).nightlife.work != null,
    lines: [{ who: "", text: "Walking home from a nightlife shift, someone grabs your wallet and runs. You are shaken but not hurt." }],
    choices: [
      {
        text: "Report to the police",
        reply: [{ who: "", text: "You file a report. The wallet is gone." }],
        effects: { money: -ROBBERY_LOSS, mood: MOOD_ROBBERY_REPORT },
        dating: { decisions: [{ kind: "robberyReported", text: "You reported the robbery to the police." }] },
      },
      {
        text: "Do not report it",
        reply: [{ who: "", text: "You say nothing. Word gets around anyway." }],
        effects: { money: -ROBBERY_LOSS, mood: MOOD_ROBBERY_SILENT, reputation: -REP_ROBBERY },
        dating: { decisions: [{ kind: "robberyUnreported", text: "You did not report the robbery." }] },
      },
    ],
  },
  {
    id: "contentLeak",
    title: "Content leak",
    where: ["home"],
    interrupt: false,
    once: false,
    cooldown: 30,
    when: (g) => {
      const c = datingOf(g).content;
      return c.posts > 0 && c.privacy === "public" && !c.leaked;
    },
    lines: [{ who: "", text: "Your subscription content is leaked and shared publicly, with your name attached." }],
    choices: [
      {
        text: "Take everything down",
        reply: [{ who: "", text: "The pages are down. Copies may still exist." }],
        effects: { mood: MOOD_LEAK_TAKEDOWN, reputation: REP_LEAK_TAKEDOWN },
        dating: { fields: { content: { posts: 0, followers: Math.floor((g) => (datingOf(g).content.followers || 0) / 2), leaked: true, familyKnows: true, employerKnows: true } }, decisions: [{ kind: "contentLeaked", text: "You took your content down after the leak." }] },
      },
      {
        text: "Leave it up and ignore",
        reply: [{ who: "", text: "You say nothing and hope it fades." }],
        effects: { mood: MOOD_LEAK_IGNORE, reputation: REP_LEAK_IGNORE },
        dating: { fields: { content: { leaked: true, familyKnows: true, employerKnows: true } }, decisions: [{ kind: "contentLeaked", text: "You ignored the leak." }] },
      },
      {
        text: "Get a lawyer",
        reply: [{ who: "", text: "The lawyer sends takedown notices. It costs." }],
        effects: { money: -LAWYER_FEE, mood: MOOD_LEAK_LAWYER, reputation: REP_LEAK_LAWYER },
        dating: { fields: { content: { leaked: true, familyKnows: true, employerKnows: false } }, decisions: [{ kind: "contentLeaked", text: "You hired a lawyer after the leak." }] },
      },
    ],
  },
  {
    id: "coercionPressure",
    title: "Pressure to go further",
    where: ["bar", "redLight", "home"],
    interrupt: false,
    once: false,
    cooldown: 7,
    when: (g) => datingOf(g).matches.length > 0 || datingOf(g).nightlife.work != null,
    lines: [
      { who: "", text: "Someone you met through the app pressures you to go further than you want to tonight." },
      { who: "", text: "You can refuse. You can leave. You can report. No one owes anyone anything." },
    ],
    choices: [
      {
        text: "Say no and leave",
        reply: [{ who: "", text: "You left. That was your right." }],
        effects: { mood: MOOD_LEAVE_PRESSURE },
        dating: { decisions: [{ kind: "consentRefused", text: "You said no and left. That was your right." }] },
      },
      {
        text: "Report it to the app",
        reply: [{ who: "", text: "The app bans the profile." }],
        effects: { mood: MOOD_REPORT_PRESSURE },
        dating: { decisions: [{ kind: "consentReported", text: "You reported the pressure to the app." }], match: { index: 0, patch: { blocked: true } } },
      },
      {
        text: "Get support",
        reply: [{ who: "", text: "A local advocacy line can help you figure out next steps, with no pressure and no judgment." }],
        effects: { mood: 0 },
        dating: { decisions: [{ kind: "consentSupport", text: "You reached out for support." }] },
      },
    ],
  },
];

// ---------- Hooks ----------
// Pure functions: never mutate input, tolerate a missing g.life.dating key.
const hooks = {
  hour: (g) => g,
  day: (g, rng) => {
    void rng;
    const d = datingOf(g);
    let earned = 0;
    if (d.content.followers > 0) {
      earned += d.content.followers * CONTENT_PER_FOLLOWER;
    }
    const taxOwed = d.content.taxOwed + earned * CONTENT_TAX_RATE;
    let reputation = d.nightlife.reputation ?? 50;
    if (reputation > 50) reputation = Math.max(50, reputation - REPUTATION_DRIFT);
    else if (reputation < 50) reputation = Math.min(50, reputation + REPUTATION_DRIFT);
    const matches = d.matches.map((m) => {
      if (m.lastContact > 0 && g.life.day - m.lastContact > MATCH_STALE_DAYS && !m.ghosted && !m.blocked) {
        return { ...m, ghosted: true };
      }
      return m;
    });
    let n = { ...g, money: (g.money ?? 0) + earned };
    n = { ...n, life: { ...n.life, dating: { ...d, content: { ...d.content, earned: d.content.earned + earned, taxOwed }, nightlife: { ...d.nightlife, reputation }, matches } } };
    return n;
  },
  week: (g, rng) => {
    void rng;
    const d = datingOf(g);
    const taxOwed = d.content.taxOwed;
    let n = { ...g };
    let fines = [...(g.life?.conduct?.fines || [])];
    if (taxOwed > 0) {
      if ((g.money ?? 0) >= taxOwed) {
        n = { ...n, money: (g.money ?? 0) - taxOwed };
        n = addLog(n, "You paid your content-creation taxes.");
      } else {
        fines = [...fines, { day: g.life.day, amount: Math.ceil(taxOwed), reason: "unpaid content taxes", paid: false }];
      }
    }
    n = { ...n, life: { ...n.life, dating: { ...d, content: { ...d.content, taxOwed: 0 } } } };
    if (fines.length !== (g.life?.conduct?.fines || []).length) {
      const conduct = { ...(g.life?.conduct || {}), fines };
      n = { ...n, life: { ...n.life, conduct } };
    }
    return n;
  },
  callDone: (g) => g,
  shiftDone: (g) => g,
};

export default {
  id: "dating",
  locations,
  geo,
  activities,
  jobs: {},
  events,
  hooks,
  status,
  panels: {},
};
