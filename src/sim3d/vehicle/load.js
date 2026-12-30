// load.js: what the truck carries and how that changes the body the physics drives. Pure, no
// engine, so raycastVehicle.js and the checks share the same numbers.
//
// The chassis runs at its nominal weight (AMBULANCE_TYPE_*.mass: a stocked Type III with one
// crew member up front, close to its 6,577 kg GVWR, see raycastVehicle.js). The load here is
// what is added above that when the patient and cot come aboard and a crew member rides in
// the box: 230 kg with everything aboard, still inside the GVWR. Masses are [A] placeholders
// (web lookup was down on 2026-12-30; check them against a published cot weight sheet): a
// powered cot about 50 kg, an adult patient 80 kg, a crew member 80 kg, the carried bags 20 kg.
// Positions are meters in the chassis frame (origin at the box center, +z forward, +y up),
// taken from the Type III interior: the cot mount sits 1.35 m behind the model origin on a
// 0.86 m floor (stretcher.js FLOOR_H, COT_MOUNT in call3d).

export const LOAD_MASS = { cot: 50, patient: 80, attendant: 80, bags: 20 }; // kg, [A]

/** Where each item of load sits, in the chassis frame of a vehicle with params p. */
export function loadSpots(p) {
  const centerY = p.wheelRadius + p.restLength + p.halfExtents.y; // chassis origin height at rest, m
  const floor = 0.86; // box floor above the ground, m
  const zCot = -p.halfExtents.z + 2.45; // from the box center; the cot is about 2.45 m ahead of the rear wall
  return {
    cot: { x: -0.43, y: floor + 0.12 - centerY, z: zCot },
    patient: { x: -0.43, y: floor + 0.38 - centerY, z: zCot },
    attendant: { x: 0.1, y: floor + 0.42 - centerY, z: zCot + 1.85 },
    bags: { x: 0.35, y: floor + 0.15 - centerY, z: zCot + 0.9 },
  };
}

/**
 * The load being carried: { cot, patient, attendant, bags } flags. Returns { kg, at: {x,y,z} }
 * with the combined center of mass of the load, or null when nothing is aboard.
 */
export function boxLoad(p, { cot = false, patient = false, attendant = false, bags = false } = {}) {
  const spots = loadSpots(p);
  let kg = 0, x = 0, y = 0, z = 0;
  for (const [k, on] of Object.entries({ cot, patient, attendant, bags })) {
    if (!on) continue;
    const m = LOAD_MASS[k], at = spots[k];
    kg += m; x += m * at.x; y += m * at.y; z += m * at.z;
  }
  if (kg <= 0) return null;
  return { kg, at: { x: x / kg, y: y / kg, z: z / kg } };
}

/** The mass properties of the bare vehicle: a solid box with the module's center of mass. */
export function baseMassProperties(p) {
  const he = p.halfExtents, centerY = p.wheelRadius + p.restLength + he.y;
  const w = he.x * 2, h = he.y * 2, l = he.z * 2;
  return {
    mass: p.mass,
    centerOfMass: { x: 0, y: p.comHeight - centerY, z: 0 },
    // Inertia about the body's own center per unit mass (Havok's `inertia`), solid box [A].
    inertia: { x: (h * h + l * l) / 12, y: (w * w + l * l) / 12, z: (w * w + h * h) / 12 },
  };
}

/**
 * Base body plus a load point mass at `load.at` (chassis frame). Returns { mass, centerOfMass,
 * inertia } in the shape body.setMassProperties takes, inertia per unit of the total mass.
 * The composite center of mass and the parallel-axis terms make the truck turn in more slowly
 * and lean more once loaded; the suspension already carries the extra weight on its springs.
 */
export function loadedMassProperties(p, load = null) {
  const base = baseMassProperties(p);
  const m1 = Math.max(0, Number.isFinite(load?.kg) ? load.kg : 0);
  if (m1 <= 0 || !load.at) return base;
  const m0 = base.mass, m = m0 + m1, c0 = base.centerOfMass, a = load.at;
  const com = { x: (m0 * c0.x + m1 * a.x) / m, y: (m0 * c0.y + m1 * a.y) / m, z: (m0 * c0.z + m1 * a.z) / m };
  const d0 = { x: c0.x - com.x, y: c0.y - com.y, z: c0.z - com.z };
  const d1 = { x: a.x - com.x, y: a.y - com.y, z: a.z - com.z };
  // Parallel-axis terms: the load is a point mass, so it brings no inertia of its own.
  const axis = (i0, dA, dB) => (m0 * (i0 + dA.y * dA.y + dA.z * dA.z) + m1 * (dB.y * dB.y + dB.z * dB.z)) / m;
  const axisY = (i0, dA, dB) => (m0 * (i0 + dA.x * dA.x + dA.z * dA.z) + m1 * (dB.x * dB.x + dB.z * dB.z)) / m;
  const axisZ = (i0, dA, dB) => (m0 * (i0 + dA.x * dA.x + dA.y * dA.y) + m1 * (dB.x * dB.x + dB.y * dB.y)) / m;
  return {
    mass: m, centerOfMass: com,
    inertia: { x: axis(base.inertia.x, d0, d1), y: axisY(base.inertia.y, d0, d1), z: axisZ(base.inertia.z, d0, d1) },
  };
}
