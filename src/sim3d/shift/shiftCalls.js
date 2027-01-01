// shiftCalls.js: draws the next call on a 3D Medical Education shift from the dispatch center's
// own city generator. Population, hour, weather, call type and address all come from drawCall;
// this module only supplies the map, the clock hour and the calls already played in this shift.
import { drawCall } from "../../dispatch/generate/calls.js";
import { gameMap } from "../world/maps/gameMap.js";

let cachedMap = null;
/** The city map shared by every call drawn for a 3D shift. */
export function shiftMap() {
  return (cachedMap ??= gameMap());
}

/** Local clock hour with minutes as a fraction, for the city's time-of-day rules. */
export function shiftHour(date = new Date()) {
  return date.getHours() + date.getMinutes() / 60;
}

/**
 * One call for a 3D shift, following the same population, time-of-day, place and weather rules as
 * the dispatch center. `played` is the scenario keys already run in this shift; none is drawn again
 * while another unplayed call exists.
 */
export function drawShiftCall({ hour = shiftHour(), weather = "clear", played = [], map = shiftMap(), rng = Math.random } = {}) {
  const keys = [...new Set(played)].filter(Boolean);
  let call = keys.length ? drawCall(map, rng, { hour, weather, busy: new Set(keys) }) : drawCall(map, rng, { hour, weather });
  if (!call && keys.length) call = drawCall(map, rng, { hour, weather });
  return call;
}
