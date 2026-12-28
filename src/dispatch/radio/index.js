// radio/: the field crews and what they say. STAND-IN: a dispatched unit acknowledges, drives to
// the address and reports on scene. Replace this file, keeping the contract:
// attachCrews(dispatch, { rng }) -> { say(unitId, text, t), step(t), dispose() }.
export function attachCrews(dispatch) {
  const offStatus = dispatch.on("unit.status", (e) => {
    if (e.fact.status !== "dispatched") return;
    const view = dispatch.fieldView(e.fact.id), unit = dispatch.unit(e.fact.id);
    if (!view?.address) return;
    dispatch.radio({ from: unit.id, kind: "ack", text: `${unit.callsign} copies, responding.` }, e.t);
    dispatch.status(unit.id, "enroute", { at: view.address, t: e.t });
    dispatch.drive(unit.id, view.address);
  });
  const offArrive = dispatch.onArrive(({ unit, to }, t) => {
    if (dispatch.unit(unit).status !== "enroute") return;
    dispatch.status(unit, "onscene", { at: to, t });
    dispatch.radio({ from: unit, kind: "status", text: `${dispatch.unit(unit).callsign} on scene.` }, t);
  });
  return {
    say(unitId, text, t) { dispatch.radio({ from: "dispatch", to: unitId, text }, t); },
    step() {},
    dispose() { offStatus(); offArrive(); },
  };
}
