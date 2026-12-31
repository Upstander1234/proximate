// session.js: one dispatch shift: the core with the call generator, the caller and the crews
// attached, and the police side (police/traffic.js traffic control, plus patrol calls, officer
// stops, missing-person searches, crowds and pursuits in police/patrol.js, trafficStop.js,
// missing.js, crowd.js and pursuit.js). The patrol shift adds beats, trust, vehicle checks,
// community contacts, on-scene call flows and crowd public order choices.
// The workstation creates one of these and calls step(t) as sim time passes.
// Each module is attach<Name>(dispatch, opts) -> { step(t), dispose(), ... }.
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { createDispatch } from "./core/index.js";
import { attachGenerator } from "./generate/index.js";
import { attachCaller } from "./caller/index.js";
import { attachCrews } from "./radio/index.js";
import { attachFireground } from "./fireground/index.js";
import { attachTrafficControl } from "./police/traffic.js";
import { attachPatrol } from "./police/patrol.js";
import { attachTrafficStops } from "./police/trafficStop.js";
import { attachMissing } from "./police/missing.js";
import { attachCrowds } from "./police/crowd.js";
import { attachPursuits } from "./police/pursuit.js";
import { attachPatrolShift } from "./police/patrolDistricts.js";
import { attachVehicleChecks } from "./police/vehicleCheck.js";
import { attachCommunity } from "./police/community.js";
import { attachPublicOrder } from "./police/publicOrder.js";
import { attachPatrolFlows } from "./police/patrolFlows.js";
import { attachMci } from "../mci/controller.js";
import { attachAir } from "./air/index.js";
import { ambientConditions } from "../sim3d/world/ambientConditions.js";

export const SHIFT_VERSION = 1;

// saved: an earlier save() of a shift. Plain JSON, so it can go in browser storage or a file.
export function createDispatchSession({ map = gameMap(), rng = Math.random, saved = null, ...opts } = {}) {
  if (saved && saved.version !== SHIFT_VERSION) throw new Error("This saved shift is from another version.");
  // Air limits and road times read the live weather (world/ambientConditions.js) while the 3D
  // world runs, instead of a fixed settings value. An explicit weather option still wins, and a
  // resumed shift keeps the weather saved with it.
  const liveWeather = opts.weather ?? (saved ? undefined : () => ambientConditions().kind);
  const dispatch = createDispatch({ map, saved: saved?.core, ...opts, ...(liveWeather !== undefined ? { weather: liveWeather } : {}) });
  const generator = attachGenerator(dispatch, { rng, saved: saved?.generator });
  const caller = attachCaller(dispatch, { rng, saved: saved?.caller });
  const crews = attachCrews(dispatch, { rng, saved: saved?.crews });
  const fireground = attachFireground(dispatch, { saved: saved?.fireground });
  const traffic = attachTrafficControl(dispatch, { rng, saved: saved?.traffic });
  const pursuits = attachPursuits(dispatch, { rng, saved: saved?.pursuits });
  const patrol = attachPatrol(dispatch, { rng, saved: saved?.patrol });
  const missing = attachMissing(dispatch, { rng, saved: saved?.missing });
  const crowds = attachCrowds(dispatch, { rng, saved: saved?.crowds });
  // The patrol shift is made before the stops it reads for its summary. Its stops getter is
  // resolved when a handover or summary runs, after the stop module exists.
  let stops = null;
  const shiftBoard = attachPatrolShift(dispatch, { saved: saved?.patrolShift, stops: () => stops?.list() ?? [] });
  const vehicleChecks = attachVehicleChecks(dispatch, { saved: saved?.vehicleChecks });
  const community = attachCommunity(dispatch, { shift: shiftBoard, saved: saved?.community });
  const publicOrder = attachPublicOrder(dispatch, { shift: shiftBoard, crowds, saved: saved?.publicOrder });
  const flows = attachPatrolFlows(dispatch, { shift: shiftBoard, saved: saved?.patrolFlows });
  stops = attachTrafficStops(dispatch, {
    rng, saved: saved?.stops,
    // A driver who flees a stop goes to the pursuit policy: a serious matter is pursued, a traffic
    // infraction is not, and the officer says so and clears.
    onFlee: (info, t) => {
      const r = pursuits.start({ unit: info.unit, at: info.at, offense: info.offense, vehicle: info.vehicle, reason: info.reason }, t);
      return r.started ? { taken: true } : { denialText: r.message };
    },
  });
  // Major incidents (mci/controller.js): state lives in the shared incident domains, so save() needs no change.
  const mci = attachMci(dispatch);
  // Air ambulance landing zones (air/index.js): the helicopter's own fuel, maintenance and limits
  // are in the dispatch core; the landing zone work per incident is saved here.
  const air = attachAir(dispatch, { saved: saved?.air });
  return {
    dispatch, generator, caller, crews, fireground, traffic, pursuits, patrol, missing, crowds, stops, mci, air,
    shiftBoard, vehicleChecks, community, publicOrder, flows,
    step(t) {
      dispatch.step(t); generator.step(t); caller.step(t); crews.step(t); fireground.step(t); traffic.step(t);
      patrol.step(t); missing.step(t); crowds.step(t); stops.step(t); pursuits.step(t); air.step(t);
      shiftBoard.step(t);
    },
    save: () => ({
      version: SHIFT_VERSION, core: dispatch.save(), generator: generator.save(), caller: caller.save(),
      crews: crews.save(), fireground: fireground.save(), traffic: traffic.save(), patrol: patrol.save(),
      missing: missing.save(), crowds: crowds.save(), stops: stops.save(), pursuits: pursuits.save(), air: air.save(),
      patrolShift: shiftBoard.save(), vehicleChecks: vehicleChecks.save(), community: community.save(),
      publicOrder: publicOrder.save(), patrolFlows: flows.save(),
    }),
    dispose() {
      generator.dispose(); caller.dispose(); crews.dispose(); fireground.dispose(); traffic.dispose();
      patrol.dispose(); missing.dispose(); crowds.dispose(); stops.dispose(); pursuits.dispose(); air.dispose();
      shiftBoard.dispose(); vehicleChecks.dispose(); community.dispose(); publicOrder.dispose(); flows.dispose();
    },
  };
}
