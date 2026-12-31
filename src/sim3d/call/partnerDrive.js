// partnerDrive.js: when the "have your partner drive to the hospital" action is offered (W007).
// It is offered only when a patient is in the ambulance, loaded on the cot in the mount, or the
// partner already has the wheel (so the player can take it back). Never before a patient exists.

export function partnerDriveOffered({ partnerDriving = false, patientAboard = false, transportPhase = null,
  cotHasPatient = false, cotSite = null } = {}) {
  if (partnerDriving) return true;
  if (patientAboard && (transportPhase === "loading" || transportPhase === "transporting" || transportPhase === "diverted")) return true;
  return !!cotHasPatient && cotSite === "mount" && (transportPhase === "scene" || transportPhase === "loading");
}
