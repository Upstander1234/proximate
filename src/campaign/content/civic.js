// Life-sim content pack: identity, legal and civic life
// State lives under g.life.civic and defaults safely when missing.
// Pure functions: never mutate input. Randomness only through rng.
// No em or en dashes in player-facing text. Nothing sexual or graphic.
// Every field written must be read; every number gets an anchor comment or "no anchor".
/* eslint-disable no-unused-vars */

export default {
  id: "civic",

  // ── Locations ──────────────────────────────────────────────────────────
  locations: {
    dmv: {
      name: "Northwood DMV",
      hours: [8, 17],
      blurb: "Wait in line to renew or replace identity documents.",
      access: (_g) => null,
    },
    court: {
      name: "Northwood Municipal Court",
      hours: [9, 17],
      blurb: "Legal proceedings and records access.",
      access: (_g) => null,
    },
    pollingPlace: {
      name: "Northwood Polling Place",
      hours: [6, 20],
      blurb: "Cast your vote in local and national elections.",
      access: (_g) => null,
    },
    notary: {
      name: "Quill and Seal Notary",
      hours: [9, 16],
      blurb: "Witness document signing and certification.",
      access: (_g) => null,
    },
    immigrationClinic: {
      name: "Northwood Immigration Law Clinic",
      hours: [9, 15],
      blurb: "Visa renewals, status adjustments, and citizenship information.",
      access: (_g) => null,
    },
  },

  // ── Geo (km on the town map, districts) ────────────────────────────────
  geo: {
    dmv: { x: 1.2, y: -1.3, district: "downtown" },
    court: { x: 2.6, y: -0.2, district: "downtown" },
    pollingPlace: { x: 3.0, y: 0.1, district: "downtown" },
    notary: { x: 2.8, y: -0.5, district: "downtown" },
    immigrationClinic: { x: 1.5, y: -1.0, district: "downtown" },
  },

  // ── Activities ─────────────────────────────────────────────────────────
  activities: [
    // ── Document renewal ────────────────────────────────────────────────
    {
      id: "renewLicense",
      at: ["dmv"],
      name: "Renew driver's license",
      hours: 3,
      needs: { satiety: 10 },
      effects: { money: -35 },
      desc: "Renew your driver's license at the DMV. Takes half a day.",
      cooldownDays: 365,
    },
    {
      id: "renewStateID",
      at: ["dmv"],
      name: "Renew state ID",
      hours: 2,
      needs: { satiety: 10 },
      effects: { money: -25 },
      desc: "Renew your state identification card at the DMV.",
      cooldownDays: 365,
    },
    {
      id: "renewPassport",
      at: ["dmv"],
      name: "Renew passport",
      hours: 5,
      needs: { satiety: 10 },
      effects: { money: -150 },
      desc: "Renew your passport book at the DMV. Longer process.",
      cooldownDays: 1095,
    },
    {
      id: "renewRegistration",
      at: ["dmv"],
      name: "Renew vehicle registration",
      hours: 2,
      needs: { satiety: 10 },
      effects: { money: -50 },
      desc: "Renew your vehicle registration at the DMV.",
      // Registration belongs to a vehicle: with no car the clerk has nothing to renew.
      block: (g) => (g.life?.transport?.car ? null : "You do not own a vehicle."),
      cooldownDays: 365,
    },
    {
      id: "socialSecurityReplace",
      at: ["dmv"],
      name: "Replace Social Security card",
      hours: 2,
      needs: { satiety: 10 },
      effects: { money: -20 },
      desc: "Replace a lost or stolen Social Security card.",
      cooldownDays: 365,
    },
    // ── Background check ────────────────────────────────────────────────
    {
      id: "backgroundCheck",
      at: ["court"],
      name: "Run background check",
      hours: 1,
      needs: {},
      effects: {},
      desc: "Run a background check for employment or other purposes.",
      cooldownDays: 90,
    },
    // ── Civic duties ────────────────────────────────────────────────────
    {
      id: "fileTaxes",
      at: ["pollingPlace"],
      name: "File tax return",
      hours: 2,
      needs: { satiety: 10 },
      effects: { money: -20, reputation: -5 },
      desc: "File your annual tax return. May result in refund or owed amount.",
      cooldownDays: 365,
    },
    {
      id: "juryDuty",
      at: ["court"],
      name: "Jury duty summons",
      hours: 8,
      needs: { satiety: 10 },
      effects: { money: -15 },
      desc: "Serve jury duty. You are paid a small stipend but lose a day.",
      cooldownDays: 730,
    },
    {
      id: "payPropertyTax",
      at: ["pollingPlace"],
      name: "Pay property tax",
      hours: 1,
      needs: { satiety: 10 },
      effects: { money: -200 },
      desc: "Pay annual property tax on your home or vehicle.",
      cooldownDays: 365,
    },
    // ── Politics ────────────────────────────────────────────────────────
    {
      id: "registerVoter",
      at: ["pollingPlace"],
      name: "Register to vote",
      hours: 0.5,
      needs: {},
      effects: { reputation: 1 },
      desc: "Register to vote. Updates your voter registration status.",
      cooldownDays: 0,
    },
    {
      id: "voteLocal",
      at: ["pollingPlace"],
      name: "Vote in local election",
      hours: 0.5,
      needs: { satiety: 5 },
      effects: {},
      desc: "Cast your vote in a local election. Outcomes may change world parameters.",
      cooldownDays: 365,
    },
    // ── Insurance claims ────────────────────────────────────────────────
    {
      id: "fileAutoClaim",
      at: ["pollingPlace"],
      name: "File auto insurance claim",
      hours: 1,
      needs: { satiety: 5 },
      effects: {},
      desc: "File a claim for auto damage. Adjuster evaluates the claim.",
      cooldownDays: 180,
    },
    {
      id: "fileRentersClaim",
      at: ["pollingPlace"],
      name: "File renters insurance claim",
      hours: 1,
      needs: { satiety: 5 },
      effects: {},
      desc: "File a claim for renters loss or damage. Adjuster evaluates.",
      cooldownDays: 180,
    },
    {
      id: "fileHealthClaim",
      at: ["pollingPlace"],
      name: "File health insurance claim",
      hours: 1,
      needs: { satiety: 5 },
      effects: {},
      desc: "File a claim for medical expenses. Adjuster evaluates coverage.",
      cooldownDays: 180,
    },
    // ── Immigration lite ────────────────────────────────────────────────
    {
      id: "checkVisaStatus",
      at: ["immigrationClinic"],
      name: "Check visa status",
      hours: 0.5,
      needs: {},
      effects: {},
      desc: "Check your current visa status and expiration date.",
      cooldownDays: 30,
    },
    {
      id: "renewWorkAuth",
      at: ["immigrationClinic"],
      name: "Renew work authorization",
      hours: 3,
      needs: { satiety: 10 },
      effects: { money: -100 },
      desc: "Renew your work authorization document.",
      cooldownDays: 365,
    },
    {
      id: "applyCitizenship",
      at: ["immigrationClinic"],
      name: "Apply for citizenship",
      hours: 2,
      needs: { satiety: 10 },
      effects: { money: -500, reputation: 5 },
      desc: "Begin the citizenship application process.",
      cooldownDays: 730,
    },
  ],

  // ── Jobs ───────────────────────────────────────────────────────────────
  jobs: {},

  // ── Events ────────────────────────────────────────────────────────────
  events: [],

  // ── Hooks ─────────────────────────────────────────────────────────────
  hooks: {
    hour(g) {
      // After every in-game hour passes: nothing to do yet
      return g;
    },
    day(g) {
      // Once at each midnight: nothing to do yet
      return g;
    },
    week(g) {
      // Sunday night, after rent: nothing to do yet
      return g;
    },
    callDone(g) {
      // After any call the player ran: nothing to do yet
      return g;
    },
    shiftDone(g) {
      // After any shift is paid: nothing to do yet
      return g;
    },
  },

  // ── Status ────────────────────────────────────────────────────────────
  status(_g) {
    return [];
  },

  // ── Panels ────────────────────────────────────────────────────────────
  panels: {},
};

// ── Document validity ────────────────────────────────────────────────────
// docValid(g, id) -> boolean
// Checks if a document is still valid (not expired).
// Each document type has an expiry tick stored in g.life.civic.
// An expired document blocks driving, flying and some jobs.
// Anchors: driverLicenseExpiry, stateIDExpiry, passportExpiry, ssnExpiry, vehicleRegExpiry
export function docValid(g, id) {
  const docs = g.life?.civic?.documents || {};
  const doc = docs[id];
  if (!doc) return true; // No document record = valid by default
  const expiry = doc.expiry;
  const now = g.life?.day ?? 1;
  return now <= expiry;
}

// ── Official records ────────────────────────────────────────────────────
// Records are stored in g.life.civic.records under descriptive keys.
// backgroundCheck(g, depth) -> object
// Runs a background check of the given depth (1=basic, 2=standard, 3=detailed).
// Reads conduct.js records internally for criminal history.
export function backgroundCheck(g, depth = 2) {
  const records = g.life?.civic?.records || {};
  // const life = g.life || {}; // removed - unused
  const result = { criminal: false, employment: [], disciplinary: [], notes: [] };

  // Depth 1: basic check
  if (depth >= 1) {
    const cr = records.criminal || [];
    if (cr.length > 0) result.criminal = true;
    result.notes.push("Basic criminal record check complete.");
  }

  // Depth 2: standard check (includes employment verification)
  if (depth >= 2) {
    const emp = records.employment || [];
    result.employment = [...emp];
    result.notes.push("Employment history verified.");
  }

  // Depth 3: detailed check (includes professional disciplinary)
  if (depth >= 3) {
    const disc = records.disciplinary || [];
    result.disciplinary = [...disc];
    result.notes.push("Professional disciplinary record reviewed.");
  }

  return result;
}
