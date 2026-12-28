// patientLight.js: how much light is actually falling on the patient, and whether it is enough to
// judge color by. No Babylon, so src/scripts/verifyPatientLight.mjs measures all of it under node.
//
// Until now a bare hand in the dark could find a needle (call/scenePpe.js) but the same dark did
// nothing to the eyes: "severe cyanosis at the lips" read the same on an unlit bathroom floor as
// under the bathroom light. This works out the light at the spot where the patient is lying, from
// the plan of the building (world/walkUpPlan.js), the windows the shell really cuts in it
// (world/facades.js), the lamps that are on, the doors that are open and the height of the sun.
//
// Three ways light gets to them:
//   - a lamp: the part that falls straight on them, which dies away with distance and stops at a
//     wall, plus the part that bounces round the room the lamp is in;
//   - daylight, in a room with a window. This flat's bathroom has none, and neither has the stair;
//   - what spills in through an open door from the next room.
//
// What it does NOT do: a beam of direct sun on the floor, the fall-off of daylight away from the
// window, street light through a window at night, and light through more than one doorway.
//
// Numbers:
//   [E] PHOTOPIC_CD_M2: color vision is only fully there in photopic light, taken as above 5 cd/m2
//       (CIE 191:2010, the upper bound of the mesopic range). Below that, color fades before shape.
//   [A] SKIN_REFLECTANCE 0.4: light to medium skin reflects roughly a third to a half of the light
//       on it. Darker skin reflects less and would need more light; the patient's own tone is not
//       read here.
//   Those two give SEE_COLOR_LUX, for a matte surface: E = pi * L / reflectance, about 39 lx. The
//       100 to 1000 lx clinical lighting guides ask for is for comfort and accuracy, not this floor.
//   [A] ROOM_REFLECTANCE 0.5: the usual mean for a pale painted room with furniture in it.
//   [E] Skylight on open ground, clear sky: 800 + 15500 * sin(sun height)^0.5 lx (IES daylight
//       availability equations). [E] about 3.4 lx at the end of civil twilight, sun 6 degrees down.
//   [E] Average daylight factor, percent: T * window area * sky angle / (room surfaces * (1 - R^2))
//       (Crisp and Littlefair, 1984). [A] T 0.7 is a double pane that is not clean; [A] a 60 degree
//       sky angle is a window with a building across the street.
//   [A] A doorway is treated as a lamp the size of the opening, as bright as the room behind it is
//       on average: the integrating-sphere rule, flux / (surfaces * (1 - R)).
import { CEILING } from "../world/walkUpPlan.js";
import { SILL, HEAD, SIDES, sideOf, wallWindows } from "../world/facades.js";
import { sunPosition } from "../render/daylight.js";

const PHOTOPIC_CD_M2 = 5, SKIN_REFLECTANCE = 0.4;
/** The least light on skin that color can be told by. */
export const SEE_COLOR_LUX = (Math.PI * PHOTOPIC_CD_M2) / SKIN_REFLECTANCE;
const ROOM_REFLECTANCE = 0.5, GLASS_T = 0.7, SKY_ANGLE_DEG = 60;
const DOOR_H = 2.04;                       // [A] a standard 80 in leaf, as walkUpPlan.js's leafProps has it

/** Rooms with no wall between them, which light crosses freely. The check proves it off the plan. */
const OPEN_PLAN = [["living", "kitchen", "nook"], ["landing", "core"]];
const FLAT = ["kitchen", "bathroom", "living", "nook", "bedroom", "closet"];

const inRect = (r, p) => p.x >= r.x0 && p.x <= r.x1 && p.z >= r.z0 && p.z <= r.z1;
const areaOf = (r) => (r.x1 - r.x0) * (r.z1 - r.z0);
const overlap = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));

/** Skylight on open ground for a sun height in degrees, in lux. */
export function skyLux(elevation) {
  if (elevation > 0) return 800 + 15500 * Math.sqrt(Math.sin((elevation * Math.PI) / 180));
  return 800 * (3.4 / 800) ** (-elevation / 6);
}

/** Which room a point is in on this storey, or null. */
export function roomAt(plan, p, floor = plan.unitFloor) {
  const names = floor === plan.unitFloor ? [...FLAT, "landing", "core"] : floor === 0 ? ["landing", "core", "hall"] : ["landing", "core"];
  return names.find((n) => plan.rects[n] && inRect(plan.rects[n], p)) ?? null;
}

/** Does a straight line on this storey run into a partition? An open door lets it through. */
export function wallBetween(plan, floor, p, q, doorOpen = () => false) {
  return (plan.walls[floor] ?? []).some((w) => {
    const [across, along] = w.axis === "x" ? ["z", "x"] : ["x", "z"];
    const a = p[across] - w.fixed, b = q[across] - w.fixed;
    if (a * b >= 0) return false;                             // both on the same side of it
    const s = p[along] + (q[along] - p[along]) * (a / (a - b));
    if (s < w.a || s > w.b) return false;
    return !plan.doors.some((d) => d.floor === floor && !d.locked && d.axis === w.axis
      && Math.abs(d.fixed - w.fixed) < 0.01 && Math.abs(s - d.at) < d.w / 2 && doorOpen(d.id));
  });
}

/** Window area (m2) in a room of the flat, off the openings the shell cuts on every storey. */
export function windowArea(plan, room) {
  const r = plan.rects[room];
  let width = 0;
  for (const side of SIDES) {
    const f = sideOf(side, plan.X, plan.Z);
    const [edges, lo, hi] = f.axis === "z" ? [[r.x0, r.x1], r.z0, r.z1] : [[r.z0, r.z1], r.x0, r.x1];
    if (!edges.some((e) => Math.abs(e - f.fixed) < 0.01)) continue;   // not an outside wall of this room
    for (const w of wallWindows(f.half, plan.shellDoors[side] ?? [], plan.walls[0], f.axis, f.fixed)) {
      width += overlap(w.w0, w.w1, lo, hi);
    }
  }
  return width * (HEAD - SILL);
}

/** One undivided space: its rooms, floor area, wall, floor and ceiling surface, and daylight factor. */
function spaceOf(plan, room) {
  const rooms = OPEN_PLAN.find((g) => g.includes(room)) ?? [room];
  const rects = rooms.map((n) => plan.rects[n]);
  let around = 0;
  rects.forEach((r, i) => {
    around += 2 * (r.x1 - r.x0 + r.z1 - r.z0);
    for (const q of rects.slice(i + 1)) {                      // an edge two rooms share is not a wall
      if (Math.abs(r.z0 - q.z1) < 0.01 || Math.abs(r.z1 - q.z0) < 0.01) around -= 2 * overlap(r.x0, r.x1, q.x0, q.x1);
      if (Math.abs(r.x0 - q.x1) < 0.01 || Math.abs(r.x1 - q.x0) < 0.01) around -= 2 * overlap(r.z0, r.z1, q.z0, q.z1);
    }
  });
  const area = rects.reduce((n, r) => n + areaOf(r), 0);
  const surfaces = 2 * area + around * CEILING;
  const glass = rooms.reduce((n, name) => n + (FLAT.includes(name) ? windowArea(plan, name) : 0), 0);
  const factor = (GLASS_T * glass * SKY_ANGLE_DEG) / (surfaces * (1 - ROOM_REFLECTANCE ** 2)) / 100;
  return { rooms, area, surfaces, factor };
}

/**
 * `lamps()` is what is switched on right now, in the building's own frame: [{ x, z, floor, h, lux }],
 * lux being what the fixture is meant to give its room (render/interiorLight.js). `doorOpen(id)` is
 * the plan's doors. `hour` is the call's local clock hour, on `date`, the same as the sky outside.
 */
export function createPatientLight({ plan, lamps = () => [], doorOpen = () => false, hour = 12, date = new Date() }) {
  const sky = skyLux(sunPosition(date, hour).elevation);
  const spaces = new Map();
  const space = (room) => spaces.get(room) ?? spaces.set(room, spaceOf(plan, room)).get(room);
  const lampRoom = (l) => roomAt(plan, l, l.floor);
  /** A space's daylight. Only the flat has windows. */
  const daylight = (s) => sky * s.factor;
  /** How lit a whole space is on average, for what it gives the next one through a door. */
  const average = (room, floor) => {
    const s = space(room);
    return lamps().reduce((sum, l) => {
      const at = l.floor === floor ? lampRoom(l) : null;
      return s.rooms.includes(at) ? sum + (l.lux * areaOf(plan.rects[at])) / s.area : sum;
    }, daylight(s));
  };

  /** Illuminance on somebody lying at `p` on this storey, in lux. */
  function luxAt(p, floor = plan.unitFloor) {
    const room = roomAt(plan, p, floor);
    if (!room) return 0;
    const s = space(room);
    let lux = daylight(s);
    for (const l of lamps()) {
      if (l.floor !== floor) continue;
      const at = lampRoom(l);
      // The bounced share fills the lamp's own room, and thins out over whatever is open to it.
      if (at === room) lux += l.lux * ROOM_REFLECTANCE;
      else if (s.rooms.includes(at)) lux += (l.lux * ROOM_REFLECTANCE * areaOf(plan.rects[at])) / s.area;
      // The direct share, by the inverse square and cosine laws from right under the lamp.
      if (!wallBetween(plan, floor, l, p, doorOpen)) {
        const d2 = (l.x - p.x) ** 2 + (l.z - p.z) ** 2;
        lux += l.lux * (1 - ROOM_REFLECTANCE) * (l.h ** 2 / (l.h ** 2 + d2)) ** 1.5;
      }
    }
    for (const d of plan.doors) {
      if (d.floor !== floor || d.locked || !doorOpen(d.id)) continue;
      const side = (o) => roomAt(plan, d.axis === "x" ? { x: d.at, z: d.fixed + o } : { x: d.fixed + o, z: d.at }, floor);
      const [a, b] = [side(-0.2), side(0.2)];
      const next = s.rooms.includes(a) ? b : s.rooms.includes(b) ? a : null;
      if (!next || s.rooms.includes(next)) continue;
      lux += (average(next, floor) * d.w * DOOR_H) / (s.surfaces * (1 - ROOM_REFLECTANCE));
    }
    return lux;
  }

  return { luxAt, seesColor: (p, floor) => luxAt(p, floor) >= SEE_COLOR_LUX };
}

// ---- what a dim room leaves of a finding -----------------------------------------------------

export const TOO_DIM = "It is too dim to tell color.";

/** The signs somebody can see in this light: with too little of it, the color ones are gone. */
export const signsInLight = (signs, color) => (color || !signs ? signs
  : { ...signs, cyanosis: "none", pale: false, flushed: false });

const TEMP = /\b(cold|cool|warm|hot)\b/i;
const WET = /(?<!not )\b(clammy|soaked|wringing wet|sweating|sweaty|diaphoretic|damp|wet|dry)\b/i;

/**
 * What a hand still finds of a skin exam when the eyes cannot: temperature, moisture, and anything
 * raised or swollen. The words are picked out of the finding the exam already wrote, so a
 * scenario's own skin still wins and nothing is added to it (the way palpation.js reports part of
 * an abdomen).
 */
export function skinByTouch(say = "") {
  const felt = [TEMP.exec(say)?.[1], WET.exec(say)?.[1]].filter(Boolean).map((w) => w.toLowerCase());
  const bits = [];
  if (felt.length) bits.push(`${felt.join(", ")} to the touch`);
  if (/\bwelts\b/i.test(say)) bits.push("raised welts");
  if (/(lips and tongue are visibly swollen)/i.test(say)) bits.push("swollen lips and tongue");
  return bits.map((b) => `${b[0].toUpperCase()}${b.slice(1)}.`).join(" ");
}
