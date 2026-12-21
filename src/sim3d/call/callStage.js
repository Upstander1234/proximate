// callStage.js: puts a loaded scenario into the call house: the furniture, the patient in their
// posture, and whoever is with them.
import { Vector3, Ray } from "@babylonjs/core";
import { furnishHouse } from "../world/furnish.js";
import { spawnPerson, randomLook } from "../people/person.js";
import { attachPatientBody } from "../people/patientBody.js";
import { createPeopleAnim } from "../people/peopleAnim.js";
import { createHandsOn } from "../people/handsOn.js";
import { savedLook, DEFAULT_LOOK } from "../ui/customize.js";

const FLOOR = 0.04;         // top of the floor finish
const BODY_HALF = 0.09;     // [A] half the depth of a supine trunk
// Hip joint above the feet of a standing rig: 0.90 m for build a (1.75 m), 0.849 for b (1.65 m).
const HIP = { a: 0.9, b: 0.849 };

/** Height of the top surface of a piece of furniture under a point. */
function surfaceAt(scene, root, name, at) {
  const piece = root.getChildren().find((n) => n.name === `f_${name}`);
  const meshes = new Set(piece?.getChildMeshes() ?? []);
  const hit = scene.pickWithRay(new Ray(new Vector3(at.x, 2, at.y), new Vector3(0, -1, 0), 2), (m) => meshes.has(m));
  return hit?.hit ? hit.pickedPoint.y : 0.5; // [A] an ordinary mattress top
}

export async function spawnCallScene(scene, house, sc, { rng }) {
  const furniture = await furnishHouse(scene, house);
  const { X, Z, bx, bz } = house.local;
  const { posture } = sc.staging;
  const female = sc.sex === "female", build = female ? "b" : "a";
  const pt = await spawnPerson(scene, { ...randomLook(rng), build, model: female ? "patient_f" : "patient_m" }, { name: "patient" });
  pt.root.rotationQuaternion = null;
  // With the quaternion cleared the model faces local -z at yaw 0.
  const faceFront = house.rotY + Math.PI; // toward the house's own +z
  const put = (at, y, rx, ry) => { pt.root.position.set(at.x, y, at.y); pt.root.rotation.set(rx, ry, 0); };
  let facing = null, kneelOff;
  if (posture === "supine") {
    // Face up, head toward local +z: along the bathroom's long side, feet toward the door wall.
    pt.setPose("stand");
    put(house.toW(bx - 0.75, bz + 0.35), FLOOR + BODY_HALF, Math.PI / 2, house.rotY);
  } else if (posture === "bed") {
    // The bed's long side runs along x with its head to the -x wall.
    pt.setPose("stand");
    const z = -Z + 1.2, top = surfaceAt(scene, furniture, "bedSingle", house.toW(-X + 1.1, z));
    put(house.toW(-X + 1.98, z), top + BODY_HALF, Math.PI / 2, house.rotY - Math.PI / 2);
    kneelOff = 0.8;
  } else {
    const bed = posture === "bedSit";
    // Sitting on the near edge of the bed, or on the floor with their back to the front of the sofa.
    const at = bed ? house.toW(-X + 1.3, -Z + 1.6) : house.toW(X - 5.55, -Z + 1.2);
    const seatTop = bed ? surfaceAt(scene, furniture, "bedSingle", house.toW(-X + 1.1, -Z + 1.2)) : FLOOR;
    pt.setPose(bed ? "sit" : "floorSit");
    put(at, seatTop + BODY_HALF - HIP[build], 0, faceFront);
    facing = new Vector3(Math.sin(house.rotY), 0, Math.cos(house.rotY));
  }
  const face = attachPatientBody(pt, { limbs: false });

  const by = await spawnPerson(scene, { ...randomLook(rng), build: "a" }, { name: "bystander" });
  by.setPose("stand");
  by.root.rotationQuaternion = null;
  const spot = house[sc.staging.bystander.room];
  by.root.position.set(spot.x, 0.02, spot.y);
  by.root.rotation.y = house.rotY - Math.PI / 2;

  const anim = createPeopleAnim({ scene, patient: pt, posture, facing, bystander: by, painAt: sc.staging.painAt ?? null });
  // body.update drives the face and chest, then everyone's posture.
  const body = { info: face.info, anim, update(pres, dt, ctx) { face.update(pres, dt); anim.update(pres, dt, ctx); } };

  const handsOn = createHandsOn({ scene, patient: pt, skin: (savedLook() ?? DEFAULT_LOOK).skin });

  return { patient: pt, body, handsOn, bystander: by, facing, kneelOff, floorY: FLOOR };
}
