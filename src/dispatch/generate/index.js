// generate/: calls that come out of the city. STAND-IN: one overdose call at the game's call
// address, so the workstation has something to take. Replace this file, keeping the contract:
// attachGenerator(dispatch, { rng }) -> { step(t), spawn(t) -> call id, dispose() }.
export function attachGenerator(dispatch) {
  let spawned = null;
  function spawn(t) {
    const at = dispatch.map.callAddress;
    const p = dispatch.placeOf(at);
    return dispatch.ring({
      at, type: "overdose", scen: "od", patients: 1, patient: { age: 24, sex: "male", name: "Danny Reyes" }, hazards: [],
      caller: { name: "Marcus Webb", phone: "555-0142", relation: "friend", persona: "panicked", location: "exact" },
      ali: { x: p.x, y: p.y, accuracyM: 40 },
    }, { t });
  }
  return {
    spawn,
    step(t) { if (!spawned && t >= 3) spawned = spawn(t); },
    dispose() {},
  };
}
