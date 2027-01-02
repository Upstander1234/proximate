// abandonCall.js: leaving a call before it is closed, as plain data and text. Pure, no Babylon,
// no DOM and no protected imports, so the node checks can read it directly.
export const ABANDON_OUTCOME = "abandoned";
export const ABANDON_DISPATCH_NOTE = "Unit left the scene before closing the call. Patient was not transported.";

/** Add what the call result needs when the crew abandons the call. Returns a copy. */
export function abandonPatch(result = {}, { at = 0, phase = "scene" } = {}) {
  return {
    ...result,
    abandoned: true,
    outcome: ABANDON_OUTCOME,
    abandonedAt: at,
    abandonPhase: phase,
    dispatchNote: ABANDON_DISPATCH_NOTE,
  };
}

/** One plain sentence for the call review that says how the call ended. */
export function outcomeSummary(result = {}) {
  if (result.abandoned) return `Call abandoned before it was closed. Dispatch note: ${result.dispatchNote ?? ABANDON_DISPATCH_NOTE}`;
  if (result.disposition === "refused") return "Patient refused transport. A refusal of care form was filed.";
  if (result.disposition === "deceased") return "Patient was pronounced on scene. A record of death was filed.";
  if (result.handoff || result.kind === "patrol") return "Patient was handed over to the receiving team.";
  return "Call ended without a handoff.";
}

/** Dispatch note for the radio/log when a call is abandoned. */
export const abandonNote = () => ABANDON_DISPATCH_NOTE;
