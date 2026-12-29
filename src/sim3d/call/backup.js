// backup.js: a second ambulance or a fire engine asked for on the radio on a 3D call. The same
// shape as police.js asked for by hand: a request, a drive, a vehicle at the curb. No Babylon,
// so src/scripts/verifyDispatchRadio.mjs measures it under node; people/policeView.js draws it.
import { ETA_S } from "./police.js";

export const BACKUP = {
  ambulance: {
    unit: "backup_ambulance", agency: "ems", need: "als", label: "Request another ambulance",
    asked: 'You ask for another ambulance. Dispatch: "Copy, a second ambulance is on the way."',
    enroute: 'Dispatch: "The second ambulance is already on the way."',
    here: 'Dispatch: "The second ambulance is already with you."',
    arrives: "A second ambulance pulls up.",
  },
  engine: {
    unit: "backup_engine", agency: "fire", need: "engine", label: "Request an engine",
    asked: 'You ask for an engine. Dispatch: "Copy, an engine is on the way."',
    enroute: 'Dispatch: "The engine is already on the way."',
    here: 'Dispatch: "The engine is already with you."',
    arrives: "A fire engine pulls up.",
  },
};

/** note(text): a line for the call's feed. record(kind, extra): the call's own record. */
export function createBackup(kind, { rng = Math.random, note = () => {}, record = () => {} } = {}) {
  const spec = BACKUP[kind];
  // phase: "none" (nobody sent), "enroute", "here" (at the curb).
  const state = { phase: "none", dueAt: null };

  function request(t) {
    if (state.phase !== "none") { note(spec[state.phase]); return false; }
    state.phase = "enroute";
    // [G] the police figure and spread (police.js ETA_S): the city drive is the same.
    state.dueAt = t + ETA_S * (0.85 + rng() * 0.3);
    note(spec.asked);
    record("backup", { id: kind });
    return true;
  }

  function update(t) {
    if (state.phase !== "enroute" || t < state.dueAt) return;
    state.phase = "here";
    note(spec.arrives);
  }

  return { kind, spec, state, request, update };
}
