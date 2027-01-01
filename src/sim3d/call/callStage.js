// callStage.js: puts a loaded scenario into the call house: the furniture, the patient in their
// posture, and whoever is with them.
import { Vector3, Ray } from "@babylonjs/core";
import { furnishHouse } from "../world/furnish.js";
import { FLOOR_TOP as FLOOR } from "../world/interiors.js";
import { spawnPerson, randomLook } from "../people/person.js";
import { attachPatientBody } from "../people/patientBody.js";
import { attachPatientLook } from "../people/patientLook.js";
import { createPeopleAnim } from "../people/peopleAnim.js";
import { createHandsOn } from "../people/handsOn.js";
import { savedLook, DEFAULT_LOOK } from "../ui/customize.js";
import { hipHeightFor } from "../people/childBody.js";
import { sitRootY } from "../people/sitLean.js";

const BODY_HALF = 0.09;     // [A] half the depth of a supine trunk
// Hip joint above the feet of a standing rig: 0.90 m for build a (1.75 m), 0.849 for b (1.65 m).
const HIP = { a: 0.9, b: 0.849 };
// [A] the hips sit about 10 cm in front of the middle of a sofa or armchair seat, on its cushion.
const SEAT_IN = 0.1;
export const ANIM_POSTURE = { sofaSit: "bedSit", chairSit: "bedSit", sofaLie: "bed" };

/** Height of the top surface of a piece of furniture under a point. */
function surfaceAt(scene, root, name, at) {
  const piece = root.getChildren().find((n) => n.name === `f_${name}`);
  const meshes = new Set(piece?.getChildMeshes() ?? []);
  const hit = scene.pickWithRay(new Ray(new Vector3(at.x, 2, at.y), new Vector3(0, -1, 0), 2), (m) => meshes.has(m));
  return hit?.hit ? hit.pickedPoint.y : 0.5; // [A] an ordinary mattress top
}

export async function spawnCallScene(scene, house, sc, { rng }) {
  // A walk-up brings its own furniture (../world/walkUp.js): the ranch house's set does not go in it.
  const furniture = await furnishHouse(scene, house, house.plan === "walkUp" ? [] : undefined);
  const { X, Z, bx, bz } = house.local;
  // The sofa and armchair anchors, as furnish.js places them (both against the -z wall, facing +z).
  const SOFA = { x: X - 4.6, z: -Z + 0.6, half: 1.05 }, CHAIR = { x: X - 2.4, z: -Z + 0.6 };
  const { posture } = sc.staging;
  const female = sc.sex === "female", build = female ? "b" : "a";
  const pt = await spawnPerson(scene, { ...randomLook(rng), build, model: female ? "patient_f" : "patient_m" }, { name: "patient", age: sc.age });
  const child = pt.child, profile = pt.profile, bodyHalf = profile?.bodyHalf ?? child?.bodyHalf ?? BODY_HALF, hip = hipHeightFor(HIP[build], profile);
  const heightScale = profile?.heightScale ?? 1, baseStature = female ? 1.65 : 1.75;
  // A smaller body keeps its middle where the adult's was, so the feet move toward the head.
  const shift = (baseStature - baseStature * heightScale) / 2;
  const look = attachPatientLook(pt); // while the head is still square to the body
  pt.root.rotationQuaternion = null;
  // With the quaternion cleared the model faces local -z at yaw 0.
  const faceFront = house.rotY + Math.PI; // toward the house's own +z
  const put = (at, y, rx, ry) => { pt.root.position.set(at.x, y, at.y); pt.root.rotation.set(rx, ry, 0); };
  let facing = null, kneelOff, seatTop = null;
  if (posture === "supine") {
    // Face up, head toward local +z: along the bathroom's long side, feet toward the door wall.
    // A smaller body keeps its middle where the adult's was, so the feet move toward the head.
    pt.setPose("stand");
    put(house.toW(bx - 0.75, bz + 0.35 + shift), FLOOR + bodyHalf, Math.PI / 2, house.rotY);
  } else if (posture === "bed" || posture === "bedProp" || posture === "bedLegUp" || posture === "bedLeft" || posture === "bedRight") {
    // The bed's long side runs along x with its head to the -x wall.
    pt.setPose("stand");
    const z = -Z + 1.2, top = surfaceAt(scene, furniture, "bedSingle", house.toW(-X + 1.1, z));
    put(house.toW(-X + 1.98 + shift, z), top + bodyHalf, Math.PI / 2, house.rotY - Math.PI / 2);
    kneelOff = 0.8;
  } else if (posture === "sofaLie") {
    // Lying along the sofa seat, head at its -x arm, feet at the other end (the sofa faces +z).
    pt.setPose("stand");
    const z = SOFA.z + SEAT_IN, top = surfaceAt(scene, furniture, "loungeSofa", house.toW(SOFA.x, z));
    put(house.toW(SOFA.x + SOFA.half - 0.15 + shift, z), top + bodyHalf, Math.PI / 2, house.rotY - Math.PI / 2);
  } else {
    // Sitting: on the near edge of the bed, on the sofa or the armchair (both face +z), or on the
    // floor with their back to the front of the sofa. `at` is where the hips are.
    const seat = {
      bedSit: [house.toW(-X + 1.3, -Z + 1.6), "bedSingle", house.toW(-X + 1.1, -Z + 1.2)],
      sofaSit: [house.toW(SOFA.x - 0.5, SOFA.z + SEAT_IN), "loungeSofa"],
      chairSit: [house.toW(CHAIR.x, CHAIR.z + SEAT_IN), "loungeChair"],
    }[posture];
    const at = seat ? seat[0] : house.toW(X - 5.55, -Z + 1.2);
    seatTop = seat ? surfaceAt(scene, furniture, seat[1], seat[2] ?? seat[0]) : FLOOR;
    pt.setPose(seat ? "sit" : "floorSit");
    put(at, seat ? sitRootY(seatTop, hip) : seatTop + bodyHalf - hip, 0, faceFront);
    if (!seat) seatTop = null;
    facing = new Vector3(Math.sin(house.rotY), 0, Math.cos(house.rotY));
  }
  const face = attachPatientBody(pt, { limbs: false });

  let by = null;
  if (sc.staging.bystander) {
    by = await spawnPerson(scene, { ...randomLook(rng), build: "a" }, { name: "bystander" });
    by.setPose("stand");
    by.root.rotationQuaternion = null;
    // A case staged for a place, played on a map without it (?map=slice), has no such room.
    const spot = house[sc.staging.bystander.room] ?? house.living;
    by.root.position.set(spot.x, FLOOR, spot.y);
    by.root.rotation.y = house.rotY - Math.PI / 2;
  }

  // The body's own posture rules (pose.js) know four: a seat is an edge, as the bed's is, and
  // lying on the sofa is lying on a bed.
  const anim = createPeopleAnim({ scene, patient: pt, posture: ANIM_POSTURE[posture] ?? posture, facing, bystander: by, painAt: sc.staging.painAt ?? null, legUp: !!sc.staging.legUp, seatTop });
  // body.update drives the face and chest, then everyone's posture.
  const body = { info: face.info, look: look.info, anim, update(pres, dt, ctx) { anim.update(pres, dt, ctx); face.update(pres, dt); look.update(pres, dt); } };

  const handsOn = createHandsOn({ scene, patient: pt, skin: (savedLook() ?? DEFAULT_LOOK).skin });

  return { patient: pt, body, handsOn, bystander: by, facing, kneelOff, floorY: FLOOR };
}
