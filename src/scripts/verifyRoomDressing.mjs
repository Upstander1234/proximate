// verifyRoomDressing.mjs: the story rooms that had bare shells now carry real fit-out.
// Checks the data in ../sim3d/story/roomDressing.js: each named room has furniture, wall fixtures,
// signage, floor coverings and clutter, one warm practical light, real-sized props, and clear
// walking paths and doorways. Run: node src/scripts/verifyRoomDressing.mjs
import {
  ROOM_DRESSING, DRESSED_ROOMS, REQUIRED_CATEGORIES, propBlocksWalk, propFootprint, rectsOverlap, pathRect,
} from "../sim3d/story/roomDressing.js";

let pass = 0, fail = 0;
const ok = (name, cond, note = "") => { if (cond) pass++; else { fail++; console.log(`  FAIL ${name} ${note}`); } };

const NAMED = ["campus_quad_day", "campus_quad_night", "hospital_bay", "volunteer_rescue", "station_dusk",
  "patrol_station", "crosswind", "community_college", "bikeshop", "dispatch"];

console.log("[ROOM DRESSING]");
for (const id of NAMED) {
  const room = ROOM_DRESSING[id];
  ok(`${id}: has dressing data`, !!room);
  if (!room) continue;
  const cats = new Set(room.props.map((p) => p.category));
  for (const c of REQUIRED_CATEGORIES) ok(`${id}: has ${c}`, cats.has(c), `categories: ${[...cats].join(", ")}`);
  ok(`${id}: enough props`, room.props.length >= 10, `${room.props.length} props`);
  ok(`${id}: warm light`, !!room.light && /^#[0-9A-Fa-f]{6}$/.test(room.light.color ?? "")
    && room.light.intensity > 0.2 && room.light.intensity <= 2.5 && room.light.range >= 5 && room.light.range <= 40,
    JSON.stringify(room.light));
  const ids = new Set();
  for (const p of room.props) {
    ok(`${id}/${p.id}: unique id`, !ids.has(p.id));
    ids.add(p.id);
    ok(`${id}/${p.id}: real size`, p.size.length === 3 && p.size.every((v) => v >= 0.008 && v < 4.5),
      p.size.join(" x "));
    ok(`${id}/${p.id}: color`, /^#[0-9A-Fa-f]{6}$/.test(p.color ?? ""));
    ok(`${id}/${p.id}: position`, p.at?.length === 3 && p.at.every(Number.isFinite) && p.at[1] >= 0);
  }
  // Walking paths and doorways must be clear of every standing prop.
  ok(`${id}: has walk paths`, room.paths.length > 0);
  const solid = room.props.filter(propBlocksWalk).map((p) => ({ p, rect: propFootprint(p) }));
  for (const seg of room.paths) {
    const pr = pathRect(seg);
    for (const { p, rect } of solid) {
      ok(`${id}: path "${seg.id}" clear of ${p.id}`, !rectsOverlap(pr, rect),
        `path x ${seg.from[0]}..${seg.to[0]} z ${seg.from[1]}..${seg.to[1]} hits x ${p.at[0]} z ${p.at[2]}`);
    }
  }
  ok(`${id}: has doorways`, room.doors.length > 0);
  for (const d of room.doors) {
    const dr = { x0: d.x0, x1: d.x1, z0: d.z0, z1: d.z1 };
    for (const { p, rect } of solid) {
      ok(`${id}: doorway "${d.id}" clear of ${p.id}`, !rectsOverlap(dr, rect), `hits x ${p.at[0]} z ${p.at[2]}`);
    }
  }
}

ok("every dressed room is listed", DRESSED_ROOMS.length === NAMED.length && NAMED.every((id) => DRESSED_ROOMS.includes(id)),
  DRESSED_ROOMS.join(", "));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
