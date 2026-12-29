// partnerProtocol.js: the Northwood protocol and scope files, as the 3D partner reads them.
//
// The protocol (protocols/northwood.js) orders what the partner OFFERS. They never start a job by
// themselves: the player says yes or gives the order. The scope (scopes/northwood.js) says what
// their certification may do. Both files are imported directly, not through their registries, so
// this also runs in Node.
//
// The rules are read against what the crew can know, never the engine's own vitals: what a device
// measured, a pulse somebody felt for, and what a person in the room can see (patientSigns.js).
import northwood from "../../protocols/northwood.js";
import { evaluateProtocol } from "../../protocols/engine.js";
import scope from "../../scopes/northwood.js";
import { effectiveLvl } from "../../scopes/engine.js";

// Which line of the scope file each of the partner's jobs falls under. A job with no line there
// (checking pupils) keeps the level its crew task carries in gear.js.
const SCOPE_ITEM = {
  vitals: "manualBP", attachPulseOx: "pulseox", attachBpCuff: "manualBP",
  applyPads: "pads", o2: "o2nrb", glucoseCheck: "glucometer", bvm: "bvm", cpr: "cpr", cspine: "cspine",
};
/** The certification level a partner job needs under the Northwood scope. */
export const jobLevel = (id, fallback) => effectiveLvl(SCOPE_ITEM[id], fallback, scope);

// Protocol tasks the 3D call can act on. `suction` is the player's own hands: the partner only says it.
const OFFERABLE = new Set(["suction", "cpr", "bvm", "attachPulseOx", "attachBpCuff", "vitals", "glucoseCheck", "leads", "attachThermo", "applyPads", "o2"]);

/** The newest heart rate anybody has: a felt pulse (none = 0), a set of vitals or a device. */
function knownHeartRate({ observed, vitals, pulse }) {
  const all = [
    pulse && { hr: pulse.present ? undefined : 0, at: pulse.t },
    vitals?.HR && { hr: Number(vitals.HR.value), at: vitals.HR.at },
    observed.pr && { hr: observed.pr.value, at: observed.pr.at },
  ].filter(Boolean);
  return all.sort((a, b) => b.at - a.at)[0];
}

/**
 * What the partner says about something the player has just picked that the protocol file has no
 * place for on what has been found, or null. It never stops the player: these are only words.
 * A few clear cases (the `cpr`, `vent` and `opioidNaloxone` rules). `job` is what the partner
 * offers to do instead.
 * @param {"cpr"|"naloxone"} action
 * @returns {{key: string, text: string, job?: string} | null}
 */
export function challenge(action, { signs = null, pulse = null, ventilating = false, compressing = false, free = true }) {
  if (!signs) return null;
  const breathingWell = (signs.breathing === "normal" || signs.breathing === "deep") && signs.rate !== "slow";
  if (action === "cpr") {
    if (pulse?.present) return { key: "cprPulse", text: "You felt a pulse. Check it again before compressions?" };
    if (!pulse && breathingWell) return { key: "cprBreathing", text: "They're breathing. Check for a pulse before compressions?" };
  }
  if (action === "naloxone") {
    if (pulse && !pulse.present) {
      return { key: "narcanNoPulse", text: "No pulse. That's compressions, not Narcan.", ...(free && !compressing ? { job: "cpr" } : {}) };
    }
    if (breathingWell) return { key: "narcanBreathing", text: "They're breathing fine on their own. Sure about the Narcan?" };
    if (!ventilating) {
      return { key: "narcanNoAir", ...(free ? { text: "Breathing comes first. Want me to bag while you get that?", job: "bvm" }
        : { text: "Breathing comes first. Get some air in them." }) };
    }
  }
  return null;
}

/** What the crew know, in the shape the protocol file reads: { v, s }, and the newest heart rate. */
export function knownContext({ state, observed = {}, signs = null, pulse = null, now = 0 }) {
  const heart = knownHeartRate({ observed, vitals: state.vitals, pulse });
  // A chest that barely moves, or moves slowly, counts as inadequate breathing.
  const rr = !signs ? undefined : signs.breathing === "none" ? 1
    : signs.breathing === "shallow" || signs.rate === "slow" ? 7 : undefined;
  const bp = observed.bp?.value;
  const v = {
    hr: heart?.hr, rr, spo2: observed.spo2?.value, sbp: bp?.sys ?? bp?.sbp, dbp: bp?.dia ?? bp?.dbp,
    glu: observed.glu?.value,
    _cons: signs ? (signs.awake === false ? signs.cons ?? "unresponsive" : "awake") : undefined,
  };
  const s = {
    ...state,
    t: now,
    vitals: {
      ...state.vitals,
      ...(heart ? { HR: { at: heart.at } } : {}),
      ...(observed.glu ? { Glu: { at: observed.glu.at } } : {}),
    },
    devices: { ...state.devices, pulseox: state.devices?.pulseox || !!observed.spo2, bpcuff: state.devices?.bpcuff || !!observed.bp },
    done: { ...state.done, gluc: state.done?.gluc || !!observed.glu },
    vomited: signs?.noise === "gurgle",   // fluid they can hear now
    rolled: false,
  };
  return { v, s, heart };
}

/**
 * The protocol's next steps that the 3D call can act on, in the file's own order.
 * @returns {{task: string, ruleId: string}[]}
 */
export function protocolSteps({ state, observed = {}, signs = null, pulse = null, now = 0 }) {
  const { v, s, heart } = knownContext({ state, observed, signs, pulse, now });
  // Somebody is already doing it.
  const running = new Set((state.doses ?? []).map((d) => d.id).filter((id) => id === "bvm" || id === "cpr"));
  const seen = new Set();
  const steps = evaluateProtocol(northwood, { v, s }, running);
  // No pulse: pads go on to find out what the rhythm is, which the crew cannot know before them.
  if (heart?.hr === 0) steps.splice(steps.findLastIndex((r) => r.task === "cpr" || r.task === "bvm") + 1, 0, { task: "applyPads", ruleId: "arrestPads" });
  const on = { leads: !!s.devices.leads, applyPads: !!(s.done.pads || s.devices.pads),
    o2: !!s.doses?.some((d) => ["o2nc", "o2mask", "o2nrb"].includes(d.id)) };
  return steps.filter((r) => OFFERABLE.has(r.task) && !on[r.task] && !seen.has(r.task) && seen.add(r.task));
}
