// ankleExam.js: the ankle-injury call's leg exam and ice pack, as plain data and rules. No Babylon,
// no DOM, so the wording and the gate can be checked in Node. The condition check is the 2D game's
// own ankle helper (campaign/ankle.js), so a call without an ankle injury gets neither.
//
// The findings are static observations for the sprained right ankle, in the same terms as the
// scenario's own probes: thigh, knee and calf above the injury, then pulse and feeling below it.
import { ankleFinding } from "../../campaign/ankle.js";

const ANKLE_REGION = "legR";

/** True when the call's condition data carries the sprained right ankle. */
export const hasAnkleInjury = (condition) => !!ankleFinding(condition, ANKLE_REGION);

export const ANKLE_LEG_STEPS = [
  { id: "leg_thigh", label: "Thigh", text: "Right thigh is soft and non-tender, with no swelling or deformity.",
    find: "Right thigh: soft, non-tender, no swelling or deformity." },
  { id: "leg_knee", label: "Knee", text: "Right knee has no swelling or tenderness and moves through a full range.",
    find: "Right knee: no swelling or tenderness, full range of motion." },
  { id: "leg_calf", label: "Calf", text: "Right calf is soft and non-tender. No swelling or deformity above the ankle.",
    find: "Right calf: soft, non-tender, no swelling or deformity above the ankle." },
  { id: "leg_pulse", label: "Pulse below the injury", text: "Pedal pulse present and equal to the left.",
    find: "Pedal pulse present and equal below the right ankle." },
  { id: "leg_feeling", label: "Feeling below the injury",
    text: "Toes warm and pink. Sensation and movement intact below the ankle. Swelling and tenderness stay at the outer ankle, with no deformity.",
    find: "PMS intact below the right ankle; swelling and tenderness confined to the outer ankle, no deformity." },
];

/** The extra leg exam steps for this call, or [] when the call is not an ankle injury. */
export const ankleLegSteps = (condition) => (hasAnkleInjury(condition) ? ANKLE_LEG_STEPS : []);

/** The ice-pack treatment for this call, or null when the call is not an ankle injury. */
export function ankleIceAction(condition) {
  if (!hasAnkleInjury(condition)) return null;
  return {
    id: "ice",
    label: "Ice pack on the right ankle",
    note: "Cold pack wrapped in a cloth and laid over the outside of the right ankle.",
  };
}
