// views.mjs: camera positions for before/after pictures of chosen buildings, standing in the street
// each one faces (./exportCity.mjs and ./renderCity.py take them).
//
//   node tools/cityRender/views.mjs id[:label[:side]] ...   -> one line per view: label at cam look
// side (px, mx, pz, mz) picks the wall to look at; by default the one that faces the street.
import { NullEngine, Scene, Logger } from "@babylonjs/core";
import { gameMap } from "../../src/sim3d/world/maps/gameMap.js";
import { buildWorld } from "../../src/sim3d/world/buildWorld.js";
import { outward } from "../../src/sim3d/world/facades.js";
Logger.LogLevels = Logger.ErrorLogLevel;
const map = gameMap("city");
const world = buildWorld(new Scene(new NullEngine()), map, { colliders: false, preload: 0 });
for (const arg of process.argv.slice(2)) {
  const [id, label = id, pick] = arg.split(":");
  const rec = world.detail.record(id === "call" ? map.callAddress : id);
  if (!rec) { console.error("no building", id); continue; }
  const site = world.detail.siteOf(rec.id), side = pick ?? site.front ?? "px";
  const [ox, oz] = outward(side), c = Math.cos(rec.rotY), s = Math.sin(rec.rotY);
  // local (x, z) -> world direction, as buildWorld turns a building
  const dir = (x, z) => [x * c + z * s, -x * s + z * c];
  const n = dir(ox, oz), u = dir(-oz, ox);
  const halfDepth = side[1] === "x" ? rec.layout.X : rec.layout.Z, halfWidth = side[1] === "x" ? rec.layout.Z : rec.layout.X;
  // Stand on the middle of the street the building faces (the nearest road to that wall), a little
  // along it, and look back at the wall: in a narrow lane that keeps the camera out of the buildings
  // across the way.
  const fx = rec.pos.x + n[0] * (halfDepth + 0.5), fz = rec.pos.y + n[1] * (halfDepth + 0.5);
  let best = null;
  for (const r of world.roads) {
    const dx = r.b.x - r.a.x, dz = r.b.y - r.a.y, t = Math.max(0, Math.min(1, ((fx - r.a.x) * dx + (fz - r.a.y) * dz) / (dx * dx + dz * dz || 1)));
    const px = r.a.x + dx * t, pz = r.a.y + dz * t, d = Math.hypot(px - fx, pz - fz);
    if (!best || d < best.d) best = { d, px, pz, ux: dx / (Math.hypot(dx, dz) || 1), uz: dz / (Math.hypot(dx, dz) || 1), w: r.width };
  }
  const along = Math.max(6, halfWidth * 0.9) + rec.h * 0.25 + Math.max(0, 14 - best.d) * 0.6;
  const sgn = (best.ux * u[0] + best.uz * u[1]) >= 0 ? 1 : -1;
  const camY = Math.min(Math.max(1.7, rec.h * 0.12), 6), lookY = Math.min(Math.max(2.5, rec.h * 0.4), 14);
  // A wall picked by hand is looked at from above and in front of it, clear of the buildings round it.
  const out = halfDepth + 16 + halfWidth * 0.5;
  const cam = pick ? [rec.pos.x + n[0] * out + u[0] * out * 0.6, Math.max(20, rec.h + 10), rec.pos.y + n[1] * out + u[1] * out * 0.6]
    : [best.px + sgn * best.ux * along, camY, best.pz + sgn * best.uz * along];
  const look = [rec.pos.x + n[0] * halfDepth, lookY, rec.pos.y + n[1] * halfDepth];
  console.log(`${label} ${rec.pos.x.toFixed(1)},${rec.pos.y.toFixed(1)} ${cam.map((v) => v.toFixed(1)).join(",")} ${look.map((v) => v.toFixed(1)).join(",")}`);
}
