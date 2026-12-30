// field.js: what one crew can put on the status board and on the air. The AI crews (./crews.js) and
// a player's radio both go through this, so dispatch hears the same thing from either one, and
// learns nothing that was not sent.
import { needLabel, minutes } from "./words.js";

export function crewRadio(dispatch, unitId, on = null) {
  // The call this crew is working. Remembered, because going clear releases the unit first.
  let last = on;
  const unit = () => dispatch.unit(unitId);
  const incident = () => (last = unit().incident ?? last);
  const place = (id) => dispatch.placeOf(id)?.name ?? "the address";
  const send = (kind, text, info = null, on = incident()) => dispatch.radio({ from: unitId, kind, text, info, incident: on });
  // Only the dispatcher puts an out of service unit back, so a crew's keys leave it where it is.
  const board = (status, at) => { incident(); if (unit().status !== "unavailable") dispatch.status(unitId, status, { at }); };

  return {
    incident,
    copy: (text = "Copy.") => send("ack", text),
    say: (text) => send("info", text),
    enroute(etaS = null) {
      const at = dispatch.incidentById(incident())?.address ?? undefined;
      board("enroute", at);
      send("status", etaS == null ? "Responding." : `Responding, ETA ${minutes(etaS)}.`);
    },
    onScene() { board("onscene"); send("status", "On scene."); },
    contact() { board("patientContact"); send("status", "Patient contact."); },
    /** info: reported fields (conscious, breathing, ...). They go on the incident record too. */
    report(text, info = null) {
      const on = incident();
      send("report", text, info, on);
      if (on && info) dispatch.report(on, info, { from: unitId });
    },
    request(need, why) { send("request", `Requesting ${needLabel(need).toLowerCase()}${why ? `, ${why}` : ""}.`, { need }); },
    askDestination() { send("request", "Ready to transport, requesting a destination.", { need: "destination" }); },
    transporting(hospital) {
      const on = incident();
      if (on) dispatch.destination(on, hospital);
      board("transporting", hospital);
      send("status", `Transporting to ${place(hospital)}.`);
    },
    atHospital(hospital) { board("atHospital", hospital); send("status", `At ${place(hospital)}.`); },
    /** The report at the hospital door (./handoff.js). It is a report, and it files with the incident. */
    handoff(hospital, text = "Handoff given.") { board("atHospital", hospital); send("report", text); },
    clear(text = "Clear and returning.") {
      const on = incident();
      board("clear");
      send("status", text, null, on);
    },
    available() {
      const home = unit().home;
      dispatch.status(unitId, "available", { at: home });
      send("status", `Available at ${place(home)}.`, null, null);
      last = null;
    },
  };
}
