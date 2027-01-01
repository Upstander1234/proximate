// patientLook.js: the patient's skin, lips, nail beds and mouth, drawn from what patientSigns.js
// and the stroke check already work out. Presentation only; it decides nothing.
import { Color3, VertexBuffer } from "@babylonjs/core";
import { mouthAt } from "./showPose.js";

// Multipliers on the skin's own color, so every skin tone shifts from where it starts. [G] by eye.
export const SKIN_TINT = {
  usual: [1, 1, 1],
  pale: [1.08, 1.14, 1.2],
  flushed: [1.08, 0.8, 0.78],
  cyanosis: [0.86, 0.91, 1.04],   // on top of the above, when it is severe
};
export const BLUE = { mild: [0.72, 0.74, 1], severe: [0.48, 0.52, 0.95] };

export function skinTint({ pale, flushed, cyanosis } = {}) {
  const base = flushed ? SKIN_TINT.flushed : pale ? SKIN_TINT.pale : SKIN_TINT.usual;
  return cyanosis === "severe" ? base.map((c, i) => c * SKIN_TINT.cyanosis[i]) : base;
}

// Mouth, from the model's own face point (person.js FACES), in m.
const CORNER_X = 0.022, CORNER_R = 0.016, LIFT = 0.008, DROP = 0.009, PULL = 0.004;
const LIP_RX = 0.025, LIP_RY = 0.008, LIP_LOW = 0.003, LIP_DEPTH = 0.03;
// Fingertips: the lowest few centimetres of the hanging hands in the model's rest shape.
const TIP_M = 0.028, HAND_X = 0.18;

const fall = (d, r) => (d >= r ? 0 : (1 - (d / r) ** 2) ** 2);

/**
 * person: a spawned skinned patient, still standing as spawned (the head square), since the
 * mouth is found from where the head joint is then.
 */
export function attachPatientLook(person) {
  const meshes = person.root.getChildMeshes(false);
  const skin = meshes.filter((m) => /MH_skin|MH_Lid$/.test(m.material?.name ?? ""));
  if (!skin.length || !person.face) return { update() {}, info: { skin: 0, lips: 0, tips: 0 } };
  const mats = new Map();
  for (const m of skin) {
    if (!mats.has(m.material)) {
      const own = m.material.clone(`${m.material.name}_look`);
      mats.set(m.material, { mat: own, color: own.albedoColor.clone(), roughness: own.roughness });
    }
    m.material = mats.get(m.material).mat;
  }

  // The head joint and the mouth, in each body mesh's own space.
  const body = skin.filter((m) => /MH_skin/.test(m.material.name)).map((m) => {
    m.makeGeometryUnique(); // instances share geometry; only this patient's face changes
    const pos = Float32Array.from(m.getVerticesData(VertexBuffer.PositionKind));
    m.computeWorldMatrix(true);
    person.joints.Head.computeWorldMatrix(true);
    const head = person.joints.Head.getAbsolutePosition();
    const inv = m.getWorldMatrix().clone().invert();
    const e = inv.m, x = head.x, y = head.y, z = head.z;
    const at = [0, 1, 2].map((i) => x * e[i] + y * e[4 + i] + z * e[8 + i] + e[12 + i]);
    const [mx, my, mz] = person.face.mouth.map((o, i) => at[i] + o);
    const lips = [], tips = [], corners = { L: [], R: [] };
    let low = Infinity;
    for (let i = 0; i < pos.length; i += 3) if (Math.abs(pos[i] - mx) > HAND_X) low = Math.min(low, pos[i + 1]);
    for (let i = 0; i < pos.length; i += 3) {
      const dx = pos[i] - mx, dy = pos[i + 1] - my, dz = pos[i + 2] - mz;
      if (Math.abs(dx) > HAND_X) { if (pos[i + 1] < low + TIP_M) tips.push(i / 3); continue; }
      if (dz < -LIP_DEPTH) continue;
      const lip = (dx / LIP_RX) ** 2 + ((dy + LIP_LOW) / LIP_RY) ** 2;
      if (lip < 1) lips.push([i / 3, 1 - lip]);
      // The patient's own left is at +x in the model.
      for (const [side, sign] of [["L", 1], ["R", -1]]) {
        const k = fall(Math.hypot(dx - sign * CORNER_X, dy, dz + 0.012), CORNER_R);
        if (k) corners[side].push([i / 3, k]);
      }
    }
    const colors = new Float32Array((pos.length / 3) * 4).fill(1);
    m.setVerticesData(VertexBuffer.ColorKind, colors, true);
    m.setVerticesData(VertexBuffer.PositionKind, pos, true);
    return { m, pos, colors, lips, tips, corners };
  });

  let lastSkin = "", lastMouth = "";
  function paint(signs) {
    const key = `${!!signs.pale}|${!!signs.flushed}|${signs.cyanosis}|${(signs.sweat ?? 0) > 0.5}`;
    if (key === lastSkin) return;
    lastSkin = key;
    const t = skinTint(signs);
    for (const { mat, color, roughness } of mats.values()) {
      mat.albedoColor = new Color3(color.r * t[0], color.g * t[1], color.b * t[2]);
      if (roughness != null) mat.roughness = (signs.sweat ?? 0) > 0.5 ? roughness * 0.55 : roughness;
    }
    const blue = BLUE[signs.cyanosis];
    for (const b of body) {
      const burn = b.m.metadata?.burn; // burns.js: the blue goes on top of a burn
      if (burn) b.colors.set(burn); else b.colors.fill(1);
      if (blue) {
        for (const [i, k] of b.lips) for (let c = 0; c < 3; c++) b.colors[4 * i + c] *= 1 + (blue[c] - 1) * Math.min(1, k * 2);
        for (const i of b.tips) for (let c = 0; c < 3; c++) b.colors[4 * i + c] *= blue[c];
      }
      b.m.updateVerticesData(VertexBuffer.ColorKind, b.colors);
    }
  }
  function mouth(at) {
    const key = `${at.L.toFixed(2)}|${at.R.toFixed(2)}`;
    if (key === lastMouth) return;
    lastMouth = key;
    for (const b of body) {
      const out = Float32Array.from(b.pos);
      for (const [side, sign] of [["L", 1], ["R", -1]]) {
        const v = at[side];
        for (const [i, k] of b.corners[side]) {
          out[3 * i + 1] += k * (v > 0 ? v * LIFT : v * DROP);
          out[3 * i] += k * sign * Math.max(0, v) * PULL;
        }
      }
      b.m.updateVerticesData(VertexBuffer.PositionKind, out);
    }
  }
  function update(pres, dt = 0) {
    if (pres.show) pres.show.t += dt;
    if (pres.signs) paint(pres.signs);
    mouth(mouthAt(pres.show, pres.stroke, pres.expression));
  }
  const first = body[0];
  return { update, info: { skin: skin.length, lips: first?.lips.length ?? 0, tips: first?.tips.length ?? 0, corner: first?.corners.L.length ?? 0 } };
}
