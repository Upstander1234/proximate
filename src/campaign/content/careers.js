// Careers pack: ranks, promotion and the duties a rank unlocks on the Zero-To-Hero EMS ladder
// (campaign/career.js). A finished shift at a ladder job pays the step raise for the rank held and,
// when the next rank's requirements are met, promotes you at the end of that shift. Senior ranks
// unlock two duties, each with its own activity: teaching a CPR class, and after the field training
// officer course, precepting a new member. State lives in g.life.ranks, g.life.certs and
// g.life.career, all of which default safely on old saves.
import { DUTIES, FTO_CERT, TRACKS, hasCert, hasDuty, jobsWithDuty, promotionStatus, promotionReady, promote, rankIndexOf, rankPayStep } from "../career.js";
import { say } from "./_util.js";

export const FTO_COURSE_HOURS = 8;
export const FTO_COURSE_COST = 150;   // [A] a one-day course fee, in the same range as the ACLS and PALS cards in core.js
export const PRECEPT_PAY = 40;        // [A] preceptor stipend for one 4 hour shift
export const PRECEPT_POINTS = 4;      // career points at the job: two ordinary shifts' worth
export const CLASS_PAY = 35;          // [A] a three hour CPR class
export const SENIOR_RANK_INDEX = 2;   // the third rank on every ladder: Senior, Crew Chief or Crew Leader

const at = (o) => ({ needs: { energy: 20 }, ...o });

/** The ladder jobs you hold that sit at a senior rank or above. */
const seniorJobs = (g) => (g.life?.jobs || []).filter((id) => Object.hasOwn(TRACKS, id) && rankIndexOf(g, id) >= SENIOR_RANK_INDEX);

/** The senior job you hold at this place (for the precept shift). */
const preceptJobHere = (g) => jobsWithDuty(g, "precept").find((id) => TRACKS[id].location === g.life.location) || null;

export function ftoCourseBlock(g) {
  if (hasCert(g, FTO_CERT)) return "You already hold the field training officer qualification";
  if (!seniorJobs(g).length) return "Needs a senior EMS rank first";
  return null;
}

export function preceptBlock(g) {
  if (!hasDuty(g, "precept")) return "Needs a field training officer rank";
  if (!preceptJobHere(g)) return "Not at your station";
  return null;
}

export function instructBlock(g) {
  return hasDuty(g, "instruct") ? null : "Needs a senior EMS rank";
}

const pack = {
  id: "careers",
  locations: {},
  geo: {},

  activities: [
    at({ id: "careerFtoCourse", name: "Take the field training officer course", hours: FTO_COURSE_HOURS,
      at: ["college", "crosswind", "ems4", "station", "rescue"], needs: { energy: 25 },
      effects: { money: -FTO_COURSE_COST, fatigue: 8, knowledge: 1, mood: 2 },
      desc: "A one-day course for senior staff. Precepting a new member needs it.",
      block: ftoCourseBlock,
      run: (g) => say({ ...g, life: { ...g.life, certs: [...(g.life.certs || []), FTO_CERT] } },
        "You finished the field training officer course. The qualification is on your record.") }),

    at({ id: "careerPrecept", name: "Precept a new member", hours: 4,
      at: ["station", "rescue", "crosswind", "ems4"], needs: { energy: 20 },
      effects: { money: PRECEPT_PAY, fatigue: 8, knowledge: 1, confidence: 1, mood: 2, burnout: 1 },
      desc: "Ride with a new member and sign off their skills. Preceptor pay.",
      block: preceptBlock,
      run: (g) => {
        const jobId = preceptJobHere(g) || jobsWithDuty(g, "precept")[0];
        const career = { ...(g.life.career || {}), [jobId]: Math.min(60, ((g.life.career || {})[jobId] || 0) + PRECEPT_POINTS) };
        return say({ ...g, reputation: Math.min(100, (g.reputation || 0) + 1), life: { ...g.life, career } },
          "You precepted a new member on the truck and signed off their skills.");
      } }),

    at({ id: "careerInstruct", name: "Teach a CPR class", hours: 3, at: ["gym"],
      effects: { money: CLASS_PAY, fatigue: 6, confidence: 1, mood: 3 },
      desc: "Run a community CPR and first aid class at the Rec Center.",
      block: instructBlock,
      run: (g) => say({ ...g, reputation: Math.min(100, (g.reputation || 0) + 1) }, "You taught a CPR class at the Rec Center.") }),
  ],

  hooks: {
    shiftDone(g, jobId) {
      const track = TRACKS[jobId];
      if (!track || !(g.life?.jobs || []).includes(jobId)) return g;
      let out = g;
      // The step pay is for the rank held during this shift, so it is read before any promotion.
      const raise = Math.round(track.pay * track.hours * rankPayStep(out, jobId));
      if (raise > 0) {
        out = { ...out, money: Math.round(((out.money || 0) + raise) * 100) / 100 };
        out = say(out, `Rank step pay: +$${raise}.`);
      }
      if (promotionStatus(out, jobId).eligible) out = promote(out, jobId);
      return out;
    },
  },

  status(g) {
    return promotionReady(g).map((jobId) => ({ label: `Promotion ready: ${promotionStatus(g, jobId).next.title}`, tone: "good" }));
  },
};

export default pack;
// Re-exported so a test can name the duty ids without importing the whole ladder data.
export { DUTIES };
