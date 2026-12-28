// placePeople.js: the people at places (./placeSpots.js says who and where), shown in the buildings
// whose rooms are built. They are put in one at a time so no frame carries the whole load, taken out
// again behind the player, and look up when somebody comes close.

import { spawnPerson, randomLook } from "./person.js";
import { basePose } from "./pose.js";
import { placeSpots, toMap } from "./placeSpots.js";
import { SCRUBS } from "./bayLayout.js";

const NEAR = 35;      // [G] m: buildings this near the eye have their people
const FAR = 45;       // [G] m: past this they are taken out again
const MOST = 12;      // [G] people at once: each is several draw calls
const NOTICE = 4;     // [A] m: how near somebody gets looked at
const TURN = 1.2;     // [A] rad: how far a head turns
const SHOP_SHIRTS = ["#B8403A", "#2F6E4F", "#2B5C8A", "#C07A2C", "#6B4A7A"]; // a shop's staff shirt

const hash = (s) => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
const seeded = (a) => () => {
  a = (a + 0x6D2B79F5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

function lookFor(role, rng, shirt) {
  const look = randomLook(rng);
  if (role === "clerk") return { ...look, role: "staff", topTint: shirt };
  if (role === "triage" || role === "nurse") return { ...look, ...SCRUBS.nurse };
  return look;
}

function remove(q) {
  const own = new Set(q.person.root.getChildMeshes(false).map((m) => m.material).filter((m) => m?.name.startsWith(`${q.name}_`)));
  q.person.dispose();
  own.forEach((m) => m.dispose());
}

/** skip: building ids that are staged some other way (the call address, the player's home). */
export function createPlacePeople(scene, world, { skip = [] } = {}) {
  const people = new Map(); // building id -> [{ person, name, x, z, heading, turn }]
  const skipped = new Set(skip);
  let frame = 0, loading = false, gone = false;

  const away = (rec, eye) => Math.hypot(rec.pos.x - eye.x, rec.pos.y - eye.z) - Math.min(rec.fp.w, rec.fp.d) / 2;

  async function fill(id, rec) {
    loading = true;
    const rng = seeded(hash(id)), shirt = SHOP_SHIRTS[hash(id) % SHOP_SHIRTS.length];
    const list = [];
    try {
      for (const [i, spot] of placeSpots(rec.layout, rng).entries()) {
        const name = `staff_${id}_${i}`;
        const person = await spawnPerson(scene, lookFor(spot.role, rng, shirt), { name });
        const q = { person, name, role: spot.role, turn: 0, ...toMap(spot, rec.pos, rec.rotY) };
        person.root.position.set(q.x, 0, q.z);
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
    const active = new Set(world.interiors.active);
    for (const [id, list] of people) {
      if (active.has(id) && away(world.detail.record(id), eye) < FAR) continue;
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

  /** Whoever is near the eye turns their head to it. */
  function notice(eye, k) {
    for (const list of people.values()) for (const q of list) {
      const dx = eye.x - q.x, dz = eye.z - q.z, d = Math.hypot(dx, dz);
      let want = 0;
      if (d < NOTICE) {
        const off = Math.atan2(Math.sin(Math.atan2(dx, dz) - q.heading), Math.cos(Math.atan2(dx, dz) - q.heading));
        if (Math.abs(off) < 2) want = Math.max(-TURN, Math.min(TURN, off));
      }
      if (Math.abs(want - q.turn) < 0.01) continue;
      q.turn += (want - q.turn) * k;
      const pose = basePose("stand");
      // Minus: the rig's yaw runs the other way from a map heading.
      pose.a.Neck = [0, -q.turn * 0.4, 0];
      pose.a.Head = [0, -q.turn * 0.6, 0];
      q.person.drive(pose);
    }
  }

  return {
    people,
    /** Every frame. eye: the camera's position. */
    update(eye, dt = 1 / 60) {
      if (frame++ % 15 === 0) refresh(eye);
      notice(eye, 1 - Math.exp(-6 * dt));
    },
    dispose() { gone = true; for (const list of people.values()) list.forEach(remove); people.clear(); },
  };
}
