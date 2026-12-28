// reactions.js: what a passer-by does about the player. Some stop to watch an emergency, some film
// it, some walk off, most carry on. A truck that nearly hits somebody makes them jump back, and
// they give it room from then on. Pure rules (no Babylon, no DOM); crowd.js moves the walkers and
// call3d.js poses them. All numbers are gameplay settings.

export const TEMPERS = ["watcher", "minder", "filmer", "minder", "wary", "watcher"];
export const SEE_M = 25;      // an emergency is noticed this close
export const STOP_M = 15;     // and watched from this close
export const KEEP_M = 5;      // nearer than this nobody stops: they walk on by
export const NEAR_M = 2.6;    // middle of the truck to a walker: closer than this at speed is a near miss
const NEAR_MPS = 6;           // faster than this is "at speed"
const STARTLED_S = 3;         // how long somebody stands shaken
const AFRAID_M = 15, MOVING_MPS = 1;
export const STILL_PHASE = 0.2; // the walk loop's feet-together frame, for somebody who stops (far view)

/**
 * What one walker does this tick. w: a crowd.js walker (afraid and startled are kept on it).
 * what: { truck: { x, z, speed, siren } | null, emergency: { x, z } | null, wary: boolean (this
 * town has reason to distrust the crew) }. index picks the walker's temper.
 * Returns { stance: "walk" | "watch" | "film" | "startled", face, from, nearMiss, shout }:
 * face is what they turn to, from what they walk away from.
 */
export function reactTo(w, index, what, dt) {
  const { truck, emergency, wary = false } = what;
  const out = { stance: "walk", face: null, from: null, nearMiss: false, shout: null };
  const dTruck = truck ? Math.hypot(w.x - truck.x, w.z - truck.z) : Infinity;
  if (truck && truck.speed > NEAR_MPS && dTruck < NEAR_M && !(w.startled > 0)) {
    w.startled = STARTLED_S;
    w.afraid = true;
    out.nearMiss = true;
    // With the siren going, people know what nearly hit them and why.
    if (!truck.siren) out.shout = "Hey! Watch it!";
  }
  if (w.startled > 0) {
    w.startled -= dt;
    out.stance = "startled"; out.face = truck;
    return out;
  }
  if ((w.afraid || wary) && truck && truck.speed > MOVING_MPS && dTruck < AFRAID_M) {
    out.stance = "startled"; out.face = truck;
    return out;
  }
  if (!emergency) return out;
  const d = Math.hypot(w.x - emergency.x, w.z - emergency.z);
  if (d > SEE_M) return out;
  const temper = TEMPERS[index % TEMPERS.length];
  if (temper === "wary" || wary && temper !== "minder") { out.from = emergency; return out; }
  if (temper === "minder" || d > STOP_M || d < KEEP_M) return out;
  out.stance = temper === "filmer" ? "film" : "watch";
  out.face = emergency;
  return out;
}
