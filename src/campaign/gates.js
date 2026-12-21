// Central gating for the open week: which places and buttons a player should even see, and which are visible but
// blocked with a reason. Content packs were written independently, so most of their buttons had no preconditions at
// all (an 18 year old saw "Throw wild party" with no roommates, "Pay rent" that duplicates the automatic rent, rehab
// with no addiction). Rules live here so one file shows what unlocks what. Pure; imports only conduct.js helpers.
import { SUBSTANCES, dependence, courtVisible } from "./conduct.js";

const YEAR_DAYS = 112;   // 28-day seasons, four per year (life.js)
const FALLBACK_BIRTH = (day) => day - 18 * YEAR_DAYS;
export const ageOf = (g) => {
  const l = g.life || {};
  return Math.max(0, Math.floor((l.day - (l.birthDay ?? FALLBACK_BIRTH(l.day))) / YEAR_DAYS));
};
const L = (g) => g.life || {};
const roommates = (g) => (L(g).friends?.roommates || []).length;
const addicted = (g) => Object.keys(SUBSTANCES).some((s) => dependence(g, s));

// Activity ids that duplicate another button or do nothing: never shown. (Keep the base-game version.)
const HIDDEN = new Set([
  "familyCall",                 // duplicates callFamily
  "doLaundry",                  // duplicates laundry
  "lifestyle_cook",             // duplicates cook (pantry)
  "lifestyle_exercise_running", // duplicates run
  "checkStatus",                // the status chips are always on screen
  "payRent",                    // rent is paid automatically on Sunday night
  // paperwork buttons with no effect on any state yet (needs real behavior before they ship)
  "backgroundCheck", "registerVoter", "voteLocal", "fileAutoClaim", "fileRentersClaim", "fileHealthClaim",
  "checkVisaStatus", "standings", "businessWeek",
]);

// Blocked with a reason (visible, greyed): a rule returns a reason string, or null when the button is fine.
const ADULT18 = new Set(["casualEncounter", "casualEncounterNoProtection", "groupEncounter", "redLightWalk", "sexWork",
  "contentPostPublic", "contentPostPrivate", "contentPrivacyPublic"]);
const AGE21 = /^(gambleCasino|gamble_casino|neonClubEntry|workDancer)$|gambl|sportsbet/i;
const ROOMMATE_ONLY = new Set(["dishesFight", "hotMess", "stealRoommate", "cleanChore", "wildParty"]);
const COOLDOWN_DAYS = { hangOut: 1, lieToFriend: 7, ghostFamily: 7, siblingTrouble: 14, parentHealthScare: 28,
  paydayLoan: 14, casualEncounter: 3, casualEncounterNoProtection: 3, groupEncounter: 7, stealRoommate: 28 };

export function activityShown(act) {
  return !HIDDEN.has(act.id);
}

export function gateReason(act, g) {
  const age = ageOf(g);
  if (ADULT18.has(act.id) && age < 18) return "Adults only";
  if (AGE21.test(act.id) && age < 21) return "You must be 21";
  if (ROOMMATE_ONLY.has(act.id) && roommates(g) === 0) return "You live alone";
  if (act.id === "rehabProgram" && !addicted(g)) return "Nothing to treat";
  const cd = COOLDOWN_DAYS[act.id];
  const last = L(g).lastDone?.[act.id];
  if (cd && last != null && L(g).day < last + cd) return `Again in ${last + cd - L(g).day} day${last + cd - L(g).day === 1 ? "" : "s"}`;
  return null;
}

// Places a player should not see yet (hidden, not just greyed). Returns a reason or null.
const NEVER_LISTED = new Set(["dorm", "rentedRoom", "studio", "oneBedroom",   // reached by the move-out buttons
  "beachTown", "mountainCabin", "bigCity", "hometown"]);                         // reached by the trip buttons
const FRIEND_AT = 10; // one more good moment than a first meeting (the diner is worth 8); no anchor
export function placeGate(g, id) {
  const age = ageOf(g);
  if (NEVER_LISTED.has(id)) return "Reached another way";
  if (id === "rehab" && !addicted(g)) return "No reason to be here";
  if (["adoptionAgency", "fertilityCenter", "familyClinic"].includes(id) && age < 21) return "Adults only";
  if (id === "casino" && age < 21) return "You must be 21";
  if (id === "neonClub" && age < 21) return "You must be 21";
  if (id === "redLight" && age < 18) return "Adults only";
  if (id === "immigrationClinic" && !L(g).civic?.immigrant) return "No reason to be here";
  if (id === "businessOffice" && !(L(g).business?.registered || L(g).business?.active)) return "No business to run";
  if (id === "insuranceOffice" && age < 19) return "No reason to be here";
  if (id === "pollingPlace" && !L(g).civic?.electionDay) return "Closed outside elections";
  if (id === "notary") return "By appointment";
  if (id === "hangout" && !Object.values(g.relationships || {}).some((r) => (r.friendship || 0) >= FRIEND_AT)) return "No friend has invited you over yet";
  if (id === "court" && !courtVisible(g)) return "No court date is scheduled.";
  return null;
}
