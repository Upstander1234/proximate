// deskCall3d.js: hand a desk call to the 3D world and bring the outcome back.
// Pure planning and result rules; no React, no Babylon, no DOM.
//
// The desk call already has an incident (with the caller's reported fields and any units already
// sent). In 3D the call makes its own dispatch core, incident and radio, and every crew is AI:
// the player watches the incident and hears it worked over the air, and the outcome returns to
// the desk as a note and a close.

const FIRST = 0;

/** Can this incident be taken into 3D? Returns a plain reason string, or null when it can. */
export function deskCallBlock(incident) {
  if (!incident) return "Pick an incident first.";
  if (incident.status === "cleared" || incident.status === "closed") return "That incident is already closed.";
  if (!incident.address) return "Set the address before taking it into 3D.";
  return null;
}

/**
 * The plan for startCall3d. incident is the dispatch core's incident view (incidentById).
 * Returns { params, address, type, complaint, scen } or throws when it cannot be played.
 * The scenario key comes from the incident's own reported fields and dispatch text; nothing here
 * invents a patient.
 */
export function planDeskCall3d(incident, { scen = null, hour = 10.5 } = {}) {
  const why = deskCallBlock(incident);
  if (why) throw new Error(why);
  const reported = incident.reported || {};
  const complaint = reported.complaint?.value ?? "";
  const type = incident.type || reported.type?.value || "sick";
  const chosen = scen || guessScen(type, complaint);
  return {
    address: incident.address,
    type,
    complaint: String(complaint),
    scen: chosen,
    hour,
    params: { scen: chosen, hour: String(hour), desk: "1", at: incident.address, address: incident.address,
      type, complaint: String(complaint), dispatch: "2" },
  };
}

/** A 3D-playable scenario that fits the desk incident's type and complaint when the desk knows it. */
export function guessScen(type, complaint = "") {
  const text = `${type} ${complaint}`.toLowerCase();
  const table = [
    [/overdose|opioid|heroin|od\b|unresponsive/, "od"],
    [/chest|cardiac|heart/, "chest"],
    [/breath|asthma|wheeze|copd/, "resp"],
    [/chok|airway/, "fbao"],
    [/allerg|anaphyl|bee|sting/, "anaph"],
    [/seizure|convuls/, "seizure"],
    [/stroke|slurred|face droop|weakness/, "ischemicStrokeSudden"],
    [/bleed/, "upperGIBleed"],
    [/fall|fell/, "fall"],
    [/diabet|sugar|glucose/, "severeHypoglycemiaFound"],
    [/burn/, "heatStroke"],
  ];
  for (const [re, key] of table) if (re.test(text)) return key;
  return "chest";
}

/**
 * What happened in 3D, in plain words for the desk record. result is the callResult() from
 * call3d, or null when the player left before the call ended. Never throws on partial results.
 */
export function deskOutcomeText(result, { addressName = "", scen = "" } = {}) {
  const where = addressName ? ` at ${addressName}` : "";
  if (!result) return `The 3D call${where} was left before it finished.`;
  const bits = [];
  if (result.correct) bits.push("the crew completed the call");
  else if (result.died) bits.push("the patient did not survive");
  else bits.push("the call ended without a clean finish");
  if (result.handoff) bits.push("handoff given");
  if (result.destination) bits.push(`transport: ${result.destination}`);
  if (result.impression) bits.push(`impression: ${result.impression}`);
  const title = result.title || scen || "Call";
  return `3D call${where}: ${title}. ${bits.join("; ")}.`;
}

/** The desk fields to report back: a note, and a close disposition when the call ended. */
export function deskOutcomePatch(result) {
  if (!result) return { note: null, close: null };
  return {
    note: deskOutcomeText(result),
    close: result.died ? "Patient refused" : result.correct ? "Completed" : "No patient found",
  };
}

/** The number of the call line linked to this incident, or null. */
export function linkedCallId(incident) {
  const calls = incident?.calls || [];
  return calls.length ? calls[FIRST] ?? null : null;
}

/** Short line for the incident record showing that 3D is running or finished on this call. */
export function deskCall3dLine(state) {
  if (!state) return "";
  if (state.phase === "starting") return "Opening the call in 3D...";
  if (state.phase === "running") return `In 3D: ${state.title || "call running"}`;
  if (state.phase === "done") return state.text || "The 3D call finished.";
  return "";
}

