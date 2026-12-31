// response.js: how a call's units respond: with lights and siren or quietly. Plain rules, no DOM,
// so the dispatch core, the crews, the screens and a node check all read the same answer.
//
// Automatic keeps the old rule: priority 1 and 2 get lights and siren, priority 3 and 4 go quietly.
// A dispatcher can set any open call to lights or quiet before the units move.

export const RESPONSE_MODES = ["auto", "lights", "quiet"];
export const RESPONSE_LABELS = { auto: "Automatic by priority", lights: "Lights and siren", quiet: "Quiet" };

/** "lights" or "quiet" for an incident: the dispatcher's pick, else the priority rule. */
export function responseModeOf(incident) {
  const m = incident?.responseMode;
  if (m === "lights" || m === "quiet") return m;
  return (incident?.priority ?? 3) <= 2 ? "lights" : "quiet";
}

/** Plain words for what the units will do. */
export const responseText = (incident) => (responseModeOf(incident) === "lights" ? "Lights and siren" : "Quiet");

/** A saved choice to store: "auto" clears the override and goes back to the priority rule. */
export const responseSetting = (mode) => (RESPONSE_MODES.includes(mode) ? mode : null);
