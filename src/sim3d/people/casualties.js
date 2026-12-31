// casualties.js: the other patients at a call with more than one. The crew's own patient is the
// call's; these are on the scene where the place stages them (stage.others), solid, breathing at
// their own engine rate, and can be spoken to and looked over. They are not treated here: the
// second unit takes them, as the scenario's own debrief says. Reads the engine, writes nothing.
import { Vector3, Quaternion } from "@babylonjs/core";
import { spawnPerson, randomLook } from "./person.js";
import { attachPatientBody } from "./patientBody.js";
import { standIdle } from "./standIdle.js";
import { statureFor } from "./childBody.js";

const BODY_HALF = 0.09;   // [A] as ./../world/places/placeScene.js
const READ_S = 1;         // [G] how often their vitals are read
const INSP = 0.4;         // [A] inspiration's share of a breath, as call/patientRuntime.js

/**
 * others: [{ id (the roster's), name, posture: "supine" | "stand", x, z, face, gender }] in the
 * place's frame. `at(p, up)` is that frame's point in the world, standing on the ground there,
 * `yawTo` its facing, `collider` makes something to walk into.
 */
export async function spawnCasualties(scene, others, { at, yawTo, collider, rng }) {
  const list = [];
  for (const [i, o] of others.entries()) {
    const female = o.gender === "female";
    const person = await spawnPerson(scene, { ...randomLook(rng), build: female ? "b" : "a", model: female ? "patient_f" : "patient_m" }, { name: `casualty_${o.id}`, age: o.age ?? null });
    const child = person.child, profile = person.profile, bodyHalf = profile?.bodyHalf ?? child?.bodyHalf ?? BODY_HALF;
    const root = person.root, [fx, fz] = o.face, lying = o.posture === "supine";
    // `o` is the middle of a lying body; the root is at the feet.
    const stat = statureFor(female ? 1.65 : 1.75, profile), wide = 0.55 * (profile?.widthScale ?? 1);
    const half = stat / 2;
    const feet = lying ? { x: o.x - fx * half, z: o.z - fz * half } : o, up = lying ? bodyHalf : 0;
    person.setPose("stand");
    if (lying) {
      const p = at(feet, up);
      root.position.set(p.x, p.y, p.z);
      root.rotationQuaternion = Quaternion.RotationAxis(Vector3.Up(), yawTo(o.face))
        .multiply(Quaternion.RotationAxis(Vector3.Right(), Math.PI / 2));
      collider({ x: o.x, z: o.z, w: Math.abs(fz) * wide + Math.abs(fx) * stat, d: Math.abs(fz) * stat + Math.abs(fx) * wide, h: 0.5 * (profile?.widthScale ?? 1) });
    } else {
      const p = at(o);
      root.position.set(p.x, p.y, p.z);
      root.rotationQuaternion = null;
      root.rotation.set(0, yawTo(o.face) + Math.PI, 0);
      collider({ x: o.x, z: o.z, w: 0.5 * (profile?.widthScale ?? 1), d: 0.5 * (profile?.widthScale ?? 1), h: stat });
    }
    const body = attachPatientBody(person, { limbs: false });
    // The sidewalk is only known once the streets round here are built, after the call is loaded.
    const settle = () => { root.position.y = at(feet, up).y; };
    list.push({ ...o, person, root, body, lying, settle, t: i * 3.7, breath: i * 0.37, read: 0, vitals: null });
  }

  return {
    list,
    /** The one a mesh belongs to, or null. */
    of(mesh) {
      for (let p = mesh; p; p = p.parent) { const c = list.find((q) => q.root === p); if (c) return c; }
      return null;
    },
    /** One frame. `roster` is the engine's (physiology.js), one entry to a patient. */
    update(dt, roster = []) {
      for (const c of list) {
        const pat = roster.find((e) => e.id === c.id)?.patient;
        c.t += dt;
        if (!c.detached) c.settle();
        c.read -= dt;
        if (pat && c.read <= 0) { c.read = READ_S; c.vitals = pat.vitals(); }
        const v = c.vitals, dead = !!pat?.deathCause;
        const rr = dead ? 0 : Math.max(0, v?.rr ?? 16);
        c.breath = (c.breath + (rr / 60) * dt) % 1;
        const u = c.breath;
        const chest = rr > 0 ? (u < INSP ? Math.sin((u / INSP) * Math.PI / 2) : Math.cos(((u - INSP) / (1 - INSP)) * Math.PI / 2)) : 0;
        c.body.update({ chest, eyesOpen: !dead && (v?._cons ?? "awake") === "awake", pupilMm: 3.5 }, dt);
        if (!c.lying) c.person.drive(standIdle(c.t, { arms: "side" }), Math.min(1, 10 * dt));
      }
    },
  };
}
