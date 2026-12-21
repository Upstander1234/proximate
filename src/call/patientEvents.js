// patientEvents.js: two pure pieces of one call tick, extracted from App.jsx's tick effect (roadmap
// Phase 1). Both mutate `n`, the tick's working copy of the call state, exactly as the inline code did.
// Equivalence with that inline code is checked by src/scripts/verifyPatientEvents.mjs.

/**
 * Edges a bystander could SEE with no equipment: a seizure starting or stopping, a patient going
 * from responsive to unresponsive and back. Each fires once, against the previous tick's own flags.
 * The onset of arrest itself is deliberately not one of them: a rhythm change is not visible.
 * Returns null with no patient, else which edges crossed this tick. `drugExplained` marks
 * unresponsiveness under the player's own sedative or paralytic, which should not alarm anyone.
 */
export function visibleEventTick(n) {
  if (!n.patient) return null;
  const wasSeizing = !!n._seizingFlag, isSeizing = !!n.patient.seizing;
  const push = (id, text) => { n.eventAlertQueue = [...(n.eventAlertQueue || []), { id: `${id}_${Math.round(n.t)}`, text }]; };
  if (isSeizing && !wasSeizing) push("seize", "The patient begins seizing.");
  else if (!isSeizing && wasSeizing) push("seizeend", "The seizure has stopped.");
  n._seizingFlag = isSeizing;
  const wasUnresponsive = !!n._unresponsiveFlag,
    isUnresponsive = n.patient.consciousness === "unconscious" || n.patient.consciousness === "coma";
  if (isUnresponsive && !wasUnresponsive) push("unresp", "The patient stops responding.");
  else if (!isUnresponsive && wasUnresponsive) push("recover", "The patient starts responding again.");
  n._unresponsiveFlag = isUnresponsive;
  return {
    seizureStarted: isSeizing && !wasSeizing,
    seizureStopped: !isSeizing && wasSeizing,
    becameUnresponsive: isUnresponsive && !wasUnresponsive,
    recovered: !isUnresponsive && wasUnresponsive,
    drugExplained: (n.patient.sedationDepth || 0) > 0.25 || (n.patient.neuromuscularBlock || 0) > 0.5,
  };
}

// Liters per minute by oxygen-fed device. Mouth-to-mask uses no tank, so it is not listed.
export const O2_FLOW_LPM = { o2nc: 4, o2nrb: 15, bvm: 15, vent: 15, cric: 15 };

/**
 * Finite oxygen: a D cylinder is 0.16 L/psi with a 200 psi safe residual, so pressure falls at
 * flow/0.16 psi per minute. With more than one device running, the higher flow governs.
 */
export function oxygenSupplyTick(n, dt, doseActive) {
  if (n.phase !== "scene" && n.phase !== "transport") return;
  const active = Object.keys(O2_FLOW_LPM).filter((id) => doseActive(n, id));
  const flow = active.length ? Math.max(...active.map((id) => O2_FLOW_LPM[id])) : 0;
  if (!(flow > 0 && (n.o2Psi ?? 2000) > 200)) return;
  n.o2Psi = Math.max(0, (n.o2Psi ?? 2000) - (flow / 0.16) * (dt / 60));
  if (n.o2Psi <= 200) {
    n.doses = n.doses.filter((d) => !active.includes(d.id));
    n.log = [...n.log, { t: n.t, kind: "crit", text: "⚠ Oxygen tank hit its reserve. Delivery has stopped. Swap the cylinder." }];
  }
}
