// patientBody.js: renders a patient's presentation values (patientRuntime.pres) on a
// spawned person: chest rise, eyes open or closed, pupil diameter. Presentation only.
import { VertexBuffer, Quaternion } from "@babylonjs/core";

// Rest-state pupil in the model is drawn at about 3.5 mm (adult in room light). [A]
const MODEL_PUPIL_MM = 3.5;
// Chest anterior-posterior excursion for a 0.5 L breath, as a fraction of chest depth:
// about 1-1.5 cm on a 20-23 cm chest, so about 5%. No firmer anchor.
const CHEST_FRAC = 0.05;

/** armRest: the forearm angle of the pose the patient is in (lying by default). */
export function attachPatientBody(person, { armRest = -0.12, limbs = true } = {}) {
  const meshes = person.root.getChildMeshes(false);
  const matName = (m) => m.material?.name ?? "";
  const torso = meshes.filter((m) => /P_Top/.test(matName(m)) && isUnder(m, person.joints.Spine));
  const eyeParts = meshes.filter((m) => /EyeWhite|P_Iris|Iris|Pupil|EyeHi|MH_eyes|MH_Lash/.test(matName(m)));
  const pupilMeshes = meshes.filter((m) => /Pupil/.test(matName(m)));
  // Each pupil mesh holds both pupils: remember vertices and each side's centroid.
  const pupilRest = pupilMeshes.map((m) => {
    m.makeGeometryUnique(); // instances share geometry; only this patient's pupils change
    const pos = Float32Array.from(m.getVerticesData(VertexBuffer.PositionKind));
    const n = pos.length / 3, side = [], c = { L: [0, 0, 0, 0], R: [0, 0, 0, 0] };
    for (let i = 0; i < n; i++) {
      const k = pos[3 * i] < 0 ? "L" : "R"; side.push(k);
      c[k][0] += pos[3 * i]; c[k][1] += pos[3 * i + 1]; c[k][2] += pos[3 * i + 2]; c[k][3]++;
    }
    for (const k of ["L", "R"]) if (c[k][3]) for (let j = 0; j < 3; j++) c[k][j] /= c[k][3];
    return { m, pos, side, c };
  });
  let lastMm = -1, lastGx = 0, lastGy = 0, t = 0, turn = 0;
  const PUPIL_GAZE_M = 0.003; // [G] a few millimetres of look across the eye
  const { Head, LowerArm_L, LowerArm_R, Chest } = person.joints;
  // The skinned patient has lid shells over its eyes, and breathes with a chest bone.
  const lids = meshes.filter((m) => /MH_Lid/.test(matName(m)));

  function update(pres, dt = 0) {
    // Movement by level of consciousness: an unresponsive patient is still, a drowsy or confused
    // one rolls the head and stirs the forearms, an awake one holds the head turned to look.
    if (limbs) posture(pres, dt); // otherwise peopleAnim.js moves the head and arms
    face(pres);
  }
  function posture(pres, dt) {
    t += dt;
    const stir = pres.cons === "drowsy" || pres.cons === "confused" ? 1 : 0;
    const want = pres.cons === "awake" ? 0.6 : stir * 0.35 * Math.sin(t * 1.1);
    turn += (want - turn) * Math.min(1, dt * 2);
    if (Head) Quaternion.RotationYawPitchRollToRef(turn, 0, 0, Head.rotationQuaternion);
    const arm = armRest - stir * 0.25 * Math.max(0, Math.sin(t * 0.7));
    if (LowerArm_L) Quaternion.RotationYawPitchRollToRef(0, arm, 0, LowerArm_L.rotationQuaternion);
    if (LowerArm_R) Quaternion.RotationYawPitchRollToRef(0, armRest, 0, LowerArm_R.rotationQuaternion);
  }
  function face(pres) {
    const s = 1 + CHEST_FRAC * pres.chest;
    for (const t of torso) t.scaling.z = s;
    Chest?.scaling.set(1, 1, s);
    for (const l of lids) l.isVisible = !pres.eyesOpen;
    for (const e of eyeParts) e.isVisible = pres.eyesOpen;
    // Pupil diameter and gaze: scale each pupil about its own center, then shift it a little
    // toward the responder when the eyes can see them.
    const g = pres.gaze?.visible ? pres.gaze : { x: 0, y: 0 };
    if (Math.abs(pres.pupilMm - lastMm) > 0.05 || Math.abs(g.x - lastGx) > 0.01 || Math.abs(g.y - lastGy) > 0.01) {
      lastMm = pres.pupilMm; lastGx = g.x; lastGy = g.y;
      const k = pres.pupilMm / MODEL_PUPIL_MM;
      const gx = g.x * PUPIL_GAZE_M, gy = g.y * PUPIL_GAZE_M;
      for (const p of pupilRest) {
        const out = new Float32Array(p.pos.length);
        for (let i = 0; i < p.side.length; i++) {
          const c = p.c[p.side[i]];
          out[3 * i] = c[0] + (p.pos[3 * i] - c[0]) * k + gx;
          out[3 * i + 1] = c[1] + (p.pos[3 * i + 1] - c[1]) * k + gy;
          out[3 * i + 2] = p.pos[3 * i + 2];
        }
        p.m.setVerticesData(VertexBuffer.PositionKind, out, true);
      }
    }
  }
  return { update, info: { torso: torso.length, eyes: eyeParts.length, pupils: pupilMeshes.length, lids: lids.length } };
}

function isUnder(node, ancestor) {
  for (let p = node.parent; p; p = p.parent) if (p === ancestor) return true;
  return false;
}
