// rail3d.js: the railway for a 3D scene, in one object: timetable (railLogic.js), what is drawn
// (railView.js) and heard (railSound.js). game/call3d.js and game/life3d.js each make one.
import { createRail } from "./railLogic.js";
import { createRailView } from "./railView.js";
import { createRailSound, HORN_START_S } from "./railSound.js";

const QUIET_M = 250; // m: where roads cross closer together than this only the first is whistled for [G]

/** createRail3d(scene, { map, hour, seed }) -> the railway, or null for a map without one. */
export function createRail3d(scene, { map, hour = 12, seed = 1 }) {
  const rail = createRail(map, { hour, seed });
  if (!rail) return null;
  const view = createRailView(scene, rail, { hour });
  let sound = null, volume = 1, struck = 0;

  /** Trains within HORN_START_S of a road that gets the horn, near enough to hear. */
  function horns(t, at) {
    const out = [];
    for (const q of view.state.trains) {
      if (q.v < 5) continue;
      for (const c of q.line.crossings) {
        const ahead = q.dir * (c.s - q.s), eta = ahead / q.v;
        if (ahead <= 0 || eta > HORN_START_S || eta < 6) continue;
        const d = Math.hypot(c.x - at.x, c.y - at.y);
        if (d > 700 || q.line.crossings.some((o) => o !== c && q.dir * (c.s - o.s) > 0 && q.dir * (c.s - o.s) < QUIET_M)) continue;
        out.push({ key: `${q.id}|${c.i}`, eta, d });
      }
    }
    return out;
  }
  return {
    rail, view, closed: rail.closed,
    /** What the partner driving must stop for, to go with the cars it watches (../vehicle/autoDriver.js). */
    blockers: rail.blockers,
    startSound(ctx, destination) { sound ??= createRailSound(ctx, destination ?? ctx.destination); sound.setVolume(volume); },
    setVolume(v) { volume = v; sound?.setVolume(v); },
    /** Once a frame. t: simulation seconds; eye: the camera's world position; dist: view distance; truck: see railView. */
    update(t, { eye, dist, truck = null, shelter = 0, inCab = false }) {
      const at = { x: eye.x, y: eye.z }, s = view.update(t, { eye, at, dist, truck });
      if (!sound) return;
      if (s.struck > struck) sound.snap();
      struck = s.struck;
      sound.update({ bells: s.bells, car: s.nearestCar, horns: horns(t, at), shelter, inCab });
    },
    dispose() { sound?.dispose(); view.dispose(); },
  };
}
