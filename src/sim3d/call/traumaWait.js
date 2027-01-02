// traumaWait.js: the receiving trauma team while the crew is still on scene.
//
// A trauma alert called from the scene starts the team gathering, whether or not the crew has packed
// the patient yet. Once the team is ready it waits for the patient, and after a long wait it stands
// down and the trauma bay is released. Pure: no renderer, no physiology, no DOM. The team times come
// from the same activation table the receiving desk uses (hospital/receiving.js).
import { ACTIVATION } from "../../hospital/receiving.js";
import { durationText } from "./review.js";

/** [G] How long a ready trauma team waits on scene before it stands down: ten minutes. */
export const TRAUMA_STANDDOWN_S = 600;

/** The activation time for a destination's trauma level, or the full team if none was given. */
export function traumaTeamS({ traumaLevel = null } = {}) {
  const a = ACTIVATION.trauma;
  return traumaLevel === 3 || traumaLevel === 4 ? a.limitedS : a.teamS;
}

/** One trauma alert: when it was called, when the team is ready and when a long wait ends it. */
export function createTraumaAlert({ calledAt = 0, hospitalName = "the hospital", traumaLevel = null } = {}) {
  const t = Math.max(0, Number(calledAt) || 0);
  const teamS = traumaTeamS({ traumaLevel });
  return {
    calledAt: t, teamS, readyAt: t + teamS, standDownAt: t + teamS + TRAUMA_STANDDOWN_S,
    hospitalName, label: ACTIVATION.trauma.label,
  };
}

/**
 * The destination-facing status at `now`: gathering, waiting or stood down. `waitingFor` is what
 * the team is waiting on, `readyForS` how long it has been ready, and `lines` the compact panel
 * rows. No event is invented: before `readyAt` the team is still assembling, and after
 * `standDownAt` it has stood down.
 */
export function traumaWaitStatus(alert, now = 0) {
  if (!alert) return null;
  const t = Math.max(0, Number(now) || 0);
  const base = { active: true, waitingFor: "the patient", hospitalName: alert.hospitalName ?? "" };
  if (t < alert.readyAt) {
    const readyInS = alert.readyAt - t;
    return {
      ...base, state: "gathering", label: "Trauma team gathering", readyInS, readyForS: 0,
      standDownInS: alert.standDownAt - t,
      lines: [`Trauma team: gathering, ready in ${durationText(readyInS)}.`, "Waiting for: the patient."],
    };
  }
  if (t >= alert.standDownAt) {
    const waitedS = alert.standDownAt - alert.readyAt;
    return {
      ...base, state: "stoodDown", label: "Trauma team stood down", readyInS: 0, readyForS: waitedS, standDownInS: 0,
      lines: [`Trauma team: stood down after ${durationText(waitedS)} ready.`, "Waiting for: the patient.",
        "Trauma bay released for another patient."],
    };
  }
  const readyForS = t - alert.readyAt, standDownInS = alert.standDownAt - t;
  return {
    ...base, state: "waiting", label: "Trauma team waiting", readyInS: 0, readyForS, standDownInS,
    lines: ["Trauma team: waiting for the patient.", `Ready for: ${durationText(readyForS)}.`,
      `Stands down in: ${durationText(standDownInS)}.`],
  };
}
