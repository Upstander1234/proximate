// incidentLink.js: what the 3D call tells the shared incident state (../../incident/incident.js):
// where this unit is and who it is carrying to which hospital. It only reads the call and the
// transport, so neither of them needs to know the incident exists. No Babylon.

const UNIT_STATUS = { transporting: "transporting", atHospital: "atHospital", handoff: "atHospital", cleared: "clear" };

/**
 * linkCall(incident, { call, transport, address, scen, unit }) -> sync(t).
 * call: createSliceCall's result. transport: createTransport's. address: the call's building id.
 * Call sync every frame: a fact already known changes nothing.
 */
export function linkCall(incident, { call, transport, address, scen, unit = "medic1", statusFor = null }) {
  const id = `${scen}@${address}`;
  return function sync(t) {
    const phase = transport.state.phase, past = phase !== "scene";
    if (call.state.phase === "available" && !past) return;
    const onScene = call.state.phase === "onScene";
    const rolling = UNIT_STATUS[phase];
    const at = rolling ? transport.hospital.id : address;
    let status = statusFor ? statusFor() : (rolling ?? (onScene || past ? "onscene" : "enroute"));
    // "Patient contact" is the crew's own call on the radio (dispatch/radio/): being on scene does not undo it.
    if (status === "onscene" && incident.read("unit").byId[unit]?.status === "patientContact") status = "patientContact";
    incident.post("unit.status", { id: unit, agency: "ems", status, at }, t);
    // Nobody is a casualty of this incident until somebody has reached them.
    if (!onScene && !past) return;
    incident.post("casualty.found", { id, at: address, scen }, t);
    if (rolling) incident.post("casualty.bound", { id, hospital: transport.hospital.id }, t);
    if (transport.state.onBedAt != null || phase === "cleared") incident.post("casualty.delivered", { id }, t);
    else if (transport.state.patientAboard && !incident.read("casualty").byId[id].delivered) incident.post("casualty.aboard", { id, unit }, t);
  };
}
