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
 * Returns { stance: "walk" | "watch" | "film" | "startled", face, from, nearMiss, shout, gather }:
 * face is what they turn to, from what they walk away from. gather is true while a watcher or
 * filmer is walking to the scene (stance stays "walk" so they keep the walk animation, and
 * crowd.js steers them along their sidewalk toward face).
 */
export function reactTo(w, index, what, dt) {
  const { truck, emergency, wary = false } = what;
  const out = { stance: "walk", face: null, from: null, nearMiss: false, shout: null, gather: false };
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
  // A person's own risk tolerance and trust in EMS decide whether they keep their distance.
  const risk = w.life?.riskTolerance ?? null;
  const trustEms = w.life?.trust?.ems ?? null;
  if ((risk != null && risk < 0.3) || (trustEms != null && trustEms < 0.3 && temper !== "minder")) {
    out.from = emergency;
    return out;
  }
  if (temper === "minder" || d < KEEP_M) return out;
  out.stance = temper === "filmer" ? "film" : "watch";
  out.face = emergency;
  if (d > STOP_M) {
    // Too far to watch from here, but close enough to have seen it: head along the sidewalk to the
    // point on their own street nearest the scene (crowd.js walks a gather stance toward `face`).
    // Somebody with no street to walk along, or already at that nearest point, just keeps going.
    if (!w.road || w.ux === undefined || w.uz === undefined) { out.stance = "walk"; out.face = null; return out; }
    const along = (emergency.x - w.x) * w.ux + (emergency.z - w.z) * w.uz;
    const margin = w.margin ?? 0, L = w.L ?? 0;
    const target = Math.max(margin, Math.min(L - margin, w.s + along));
    if (Math.abs(target - (w.s ?? 0)) < 0.5) return out; // already at the nearest point: watch from here
    out.stance = "walk";
    out.gather = true;
  }
  return out;
}
