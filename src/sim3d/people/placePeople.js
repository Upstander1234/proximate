// placePeople.js: the people at places (./placeSpots.js says who and where), shown in the buildings
// whose rooms are built. They are put in one at a time so no frame carries the whole load, taken out
// again behind the player, breathe and shift their weight, and look up when somebody comes close.

import { spawnPerson, randomLook, EMS_UNIFORM } from "./person.js";
import { basePose } from "./pose.js";
import { SIT_IDLE } from "./clipPose.js";
import { standIdle } from "./standIdle.js";
import { placeSpots, toMap } from "./placeSpots.js";
import { SCRUBS } from "./bayLayout.js";
import { createLives, presentAt } from "./npcLives.js";
import { placeHoursAt } from "../world/placesWithHours.js";

const NEAR = 35;      // [G] m: buildings this near the eye have their people
const FAR = 45;       // [G] m: past this they are taken out again
const MOST = 12;      // [G] people at once: each is several draw calls
const NOTICE = 4;     // [A] m: how near somebody gets looked at
const TURN = 1.2;     // [A] rad: how far a head turns
const MOVES = 20;     // [G] m: past this nobody can see them breathe, so they are left as they stand
const FIRE_UNIFORM = { role: "ems", topTint: "#A8A8B0", shoes: "#16161A" }; // station wear, greyer than EMS navy
const POLICE_UNIFORM = { role: "police", shoes: "#16161A" };
const SHOP_SHIRTS = ["#B8403A", "#2F6E4F", "#2B5C8A", "#C07A2C", "#6B4A7A"]; // a shop's staff shirt

const hash = (s) => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
const seeded = (a) => () => {
  a = (a + 0x6D2B79F5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

function lookFor(role, rng, shirt, type) {
  const look = randomLook(rng);
  if (role === "crew") return { ...look, ...(type === "fireStation" ? FIRE_UNIFORM : EMS_UNIFORM) };
  if (type === "policeStation") return { ...look, ...POLICE_UNIFORM };
  if (role === "clerk") return { ...look, role: "staff", topTint: shirt };
  if (role === "triage" || role === "nurse") return { ...look, ...SCRUBS.nurse };
  return look;
}

/** What kind of workplace this building is, for the lives model. */
function workKindFor(rec) {
  const plan = rec.layout?.plan;
  if (rec.type === "hospital") return "hospital";
  if (["store", "counter", "market"].includes(plan) || rec.type === "business" || rec.type === "skyscraper") return "shop";
  if (["station", "quarters", "crewRoom"].includes(plan) || rec.type === "emsStation" || rec.type === "fireStation") return "station";
  if (rec.type === "school" || rec.type === "university") return "school";
  return "office";
}

const STAFF_ROLES = new Set(["clerk", "staff", "triage", "nurse", "crew", "coworker"]);

function remove(q) {
  const own = new Set(q.person.root.getChildMeshes(false).map((m) => m.material).filter((m) => m?.name.startsWith(`${q.name}_`)));
  q.person.dispose();
  own.forEach((m) => m.dispose());
}

/** skip: building ids that are staged some other way (the call address, the player's home), or a
 *  function returning them where they can change (Story Mode's moving day). */
export function createPlacePeople(scene, world, { skip = [], hour = 12, seed = 7 } = {}) {
  const people = new Map(); // building id -> [{ person, name, x, z, heading, turn }]
  const skippedNow = () => new Set(typeof skip === "function" ? skip() : skip);
  const hourNow = () => (typeof hour === "function" ? hour() : hour);
  let frame = 0, t = 0, loading = false, gone = false;

  const away = (rec, eye) => Math.hypot(rec.pos.x - eye.x, rec.pos.y - eye.z) - Math.min(rec.fp.w, rec.fp.d) / 2;

  async function fill(id, rec) {
    loading = true;
    const rng = seeded(hash(id)), shirt = SHOP_SHIRTS[hash(id) % SHOP_SHIRTS.length];
    const spots = placeSpots(rec.layout, rng);
    const hours = placeHoursAt(rec, hourNow());
    // Each spot is an existing place-person record. Their own routine decides whether they are
    // in this building at this hour: staff at work, residents home and awake, customers out.
    // A shop that is shut has nobody at its counter or among its customers.
    const records = spots.map((spot, i) => {
      const record = { id: `place:${id}:${i}`, role: spot.role, label: spot.role, building: id };
      if (spot.role === "resident") record.homeBuilding = id;
      if (STAFF_ROLES.has(spot.role)) { record.workKind = workKindFor(rec); record.workplace = id; }
      return record;
    });
    const lives = createLives({ seed: seed + hash(id), hour: hourNow(), records });
    const list = [];
    try {
      for (const [i, spot] of spots.entries()) {
        if (hours.kind === "shop" && hours.closed && spot.role !== "resident") continue;
        const life = lives.list()[i];
        if (!presentAt(life, hourNow(), { buildingId: id, role: spot.role })) continue;
        const name = `staff_${id}_${i}`;
        const look = lookFor(spot.role, rng, shirt, rec.type);
        const person = await spawnPerson(scene, look, { name });
        const q = { person, name, role: spot.role, seat: spot.seat, turn: 0, offset: rng() * 14, life, displayName: life?.name ?? null, ...toMap(spot, rec.pos, rec.rotY) };
        person.root.position.set(q.x, spot.seat ? spot.seat - person.seatDrop : 0, q.z);
        person.root.rotationQuaternion = null;
        person.root.rotation.set(0, q.heading + Math.PI, 0); // the model faces local -z at yaw 0
        list.push(q);
        if (gone || !world.interiors.active.includes(id)) break;
      }
    } finally {
      loading = false;
      if (gone || !world.interiors.active.includes(id)) list.forEach(remove); else people.set(id, list);
    }
  }

  function refresh(eye) {
    const active = new Set(world.interiors.active), skipped = skippedNow();
    for (const [id, list] of people) {
      if (!skipped.has(id) && active.has(id) && away(world.detail.record(id), eye) < FAR) continue;
      list.forEach(remove); people.delete(id);
    }
    if (loading) return;
    let count = 0;
    for (const list of people.values()) count += list.length;
    if (count >= MOST) return;
    let best = null, bd = NEAR;
    for (const id of active) {
      if (skipped.has(id) || people.has(id)) continue;
      const rec = world.detail.record(id), d = rec ? away(rec, eye) : Infinity;
      if (d < bd) { bd = d; best = [id, rec]; }
    }
    if (best) fill(...best).catch((e) => console.warn("[3d] people at a place", e));
  }

  /** Whoever is in sight idles, and one near the eye turns their head to it. */
  function animate(eye, dt) {
    const k = 1 - Math.exp(-6 * dt);
    for (const list of people.values()) for (const q of list) {
      const dx = eye.x - q.x, dz = eye.z - q.z, d = Math.hypot(dx, dz);
      if (d > MOVES) continue;
      let want = 0;
      if (d < NOTICE) {
        const off = Math.atan2(Math.sin(Math.atan2(dx, dz) - q.heading), Math.cos(Math.atan2(dx, dz) - q.heading));
        if (Math.abs(off) < 2) want = Math.max(-TURN, Math.min(TURN, off));
      }
      q.turn += (want - q.turn) * k;
      const pose = q.seat ? basePose("sitIdle", (t + q.offset) / SIT_IDLE.seconds) : standIdle(t + q.offset);
      // Minus: the rig's yaw runs the other way from a map heading.
      for (const [joint, share] of [["Neck", 0.4], ["Head", 0.6]]) (pose.a[joint] ??= [0, 0, 0])[1] -= q.turn * share;
      q.person.drive(pose);
    }
  }

  return {
    people,
    /** Every frame. eye: the camera's position. */
    update(eye, dt = 1 / 60) {
      t += dt;
      if (frame++ % 15 === 0) refresh(eye);
      animate(eye, dt);
    },
    dispose() { gone = true; for (const list of people.values()) list.forEach(remove); people.clear(); },
  };
}
