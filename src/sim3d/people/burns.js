// burns.js: a thermal burn drawn on the patient's skin and clothes. The case says only how much of
// the body surface is burned, so the places are taken in a fixed order by the rule of nines (a flame
// burn from the front: a hand and arm first, then the chest, the other arm, the face, the belly, the
// legs, the back). Colors multiply what is there, so every skin tone shifts from where it starts.
// Presentation only; it decides nothing.
import { VertexBuffer } from "@babylonjs/core";

// Percent of body surface, rule of nines. `order` is which way the burn grows over that part, as
// [axis, sign] in the model's rest shape (y up, z forward, the patient's left at +x).
export const BURN_AREAS = [
  { id: "armR", share: 9, order: [1, 1] },      // from the hand up
  { id: "chest", share: 9, order: [0, 1] },     // from the right side across
  { id: "armL", share: 9, order: [1, 1] },
  { id: "face", share: 9, order: [2, -1] },     // head and neck, the face first
  { id: "abdo", share: 9, order: [1, -1] },
  { id: "legR", share: 9, order: [1, -1] },     // front of the leg, from the top down
  { id: "legL", share: 9, order: [1, -1] },
  { id: "back", share: 18, order: [1, -1] },
  { id: "legRback", share: 9, order: [1, -1] },
  { id: "legLback", share: 9, order: [1, -1] },
];

/** How much of each part is burned, 0 to 1, for a burn over `fraction` of the body. */
export function burnedParts(fraction) {
  let left = Math.max(0, Math.min(1, Number(fraction) || 0)) * 100;
  return Object.fromEntries(BURN_AREAS.map(({ id, share }) => {
    const part = Math.min(1, left / share);
    left = Math.max(0, left - share);
    return [id, part];
  }));
}

/** Which part a vertex belongs to, from the bone that moves it most and the way its surface faces. */
export function partOf(bone, front) {
  const side = bone.endsWith("_R") ? "R" : "L";
  if (/(UpperArm|LowerArm|Hand)_[LR]$/.test(bone)) return `arm${side}`;
  if (/(Thigh|Shin|Foot)_[LR]$/.test(bone)) return front ? `leg${side}` : `leg${side}back`;
  if (/(Head|Neck)$/.test(bone)) return "face";
  if (/Chest$/.test(bone)) return front ? "chest" : "back";
  return front ? "abdo" : "back";
}

// What the eye reports: only the places attachBurns painted. "face" is split into the head and the
// neck, which the survey looks at separately.
const NAMES = { head: "face", neck: "neck", chest: "chest", abdo: "belly", armR: "right arm", armL: "left arm",
  legR: "front of the right leg", legL: "front of the left leg", back: "back",
  legRback: "back of the right leg", legLback: "back of the left leg" };
// Survey region (call/exam.js) to the places it looks at; BEHIND only with the patient sat forward or rolled.
const FRONT = { head: ["head"], neck: ["neck"], torso: ["chest"], abdo: ["abdo"], armR: ["armR"], armL: ["armL"], legR: ["legR"], legL: ["legL"] };
const BEHIND = { torso: ["back"], legR: ["legRback"], legL: ["legLback"] };

/**
 * burn: what attachBurns returned. region: a survey region, or null for a look over the whole body.
 * Returns { burned, text }.
 */
export function burnFinding({ parts, seen }, region = null, behind = false) {
  const looked = (region ? [region] : Object.keys(FRONT))
    .flatMap((r) => [...FRONT[r], ...(behind ? BEHIND[r] ?? [] : [])]);
  const names = looked.filter((s) => seen.has(s))
    .map((s) => `${parts[s === "head" || s === "neck" ? "face" : s] < 1 ? "part of " : ""}the ${NAMES[s]}`);
  if (!names.length) return { burned: false, text: `No burns on the ${region ? NAMES[FRONT[region][0]] : "skin you can see"}.` };
  const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
  return { burned: true, text: `Burns on ${list}.` };
}

// Smooth noise in space, 0 to 1, so the patches and their ragged edge are the same every time.
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  const ease = (t) => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
  const u = ease(x - i), v = ease(y - j), w = ease(z - k);
  const plane = (c) => mix(mix(hash(i, j, c), hash(i + 1, j, c), u), mix(hash(i, j + 1, c), hash(i + 1, j + 1, c), u), v);
  return mix(plane(k), plane(k + 1), w);
}

// Patch and edge sizes in m, and the colors. All by eye [G].
const PATCH_M = 0.045, SPECK_M = 0.014, RAGGED = 0.3, MARGIN = 0.12;
const SKIN = { reddened: [1.05, 0.72, 0.68], burned: [1.02, 0.5, 0.45], raw: [1.28, 0.4, 0.4], blister: [1.3, 0.98, 0.82], deep: [0.42, 0.24, 0.18] };
// The patient models wear dark blue, which plain darkening would not show on: the singed edge is warmer
// than the cloth, so it reads brown.
const CLOTH = { singed: [2.6, 1.15, 0.5], scorched: [0.9, 0.42, 0.22], char: [0.05, 0.035, 0.028] };

/** The color multiplier at a point `depth` into the burned area (in shares of a part; 0 is its edge). */
export function burnColor(depth, [x, y, z], cloth, face = false) {
  const patch = noise(x / PATCH_M, y / PATCH_M, z / PATCH_M), speck = noise(x / SPECK_M + 40, y / SPECK_M, z / SPECK_M);
  if (cloth) {
    if (depth < MARGIN) return CLOTH.singed;
    return patch > 0.52 ? CLOTH.char : patch < 0.34 ? CLOTH.singed : CLOTH.scorched;
  }
  if (depth < MARGIN) return SKIN.reddened;
  // No leathery spots on the face: at this size they read as a black eye.
  if (patch > 0.72) return speck > 0.55 && !face ? SKIN.deep : SKIN.raw;
  if (speck > 0.68) return SKIN.blister;
  return patch > 0.5 ? SKIN.raw : SKIN.burned;
}

/**
 * person: a spawned skinned patient. fraction: the case's burned body surface, 0 to 1. Colors the
 * skin and clothes; each skin mesh keeps its colors in metadata.burn so patientLook.js can paint
 * cyanosis over them. Returns what was painted, for burnFinding.
 */
export function attachBurns(person, fraction) {
  const parts = burnedParts(fraction);
  const meshes = person.root.getChildMeshes(false).flatMap((m) => {
    const name = m.material?.name ?? "", cloth = /suit/i.test(name);
    if (!cloth && !/MH_skin|MH_Lid/.test(name)) return [];
    const bones = m.skeleton?.bones;
    const pos = m.getVerticesData(VertexBuffer.PositionKind), normals = m.getVerticesData(VertexBuffer.NormalKind);
    const ids = m.getVerticesData(VertexBuffer.MatricesIndicesKind), weights = m.getVerticesData(VertexBuffer.MatricesWeightsKind);
    if (!bones || !pos || !normals || !ids || !weights) return [];
    const byIndex = new Map(bones.map((b) => [b.getIndex(), b.name]));
    const neck = [];
    const part = Array.from({ length: pos.length / 3 }, (_, v) => {
      let top = 4 * v;
      for (let i = 4 * v + 1; i < 4 * v + 4; i++) if (weights[i] > weights[top]) top = i;
      const bone = byIndex.get(ids[top]) ?? "Spine";
      neck[v] = /Neck$/.test(bone);
      return partOf(bone, normals[3 * v + 2] >= 0);
    });
    return [{ m, cloth, pos, part, neck }];
  });

  // Each part's extent along its own direction, over skin and clothes together, so they agree.
  const order = Object.fromEntries(BURN_AREAS.map((a) => [a.id, a.order]));
  const reach = {};
  for (const { pos, part } of meshes) {
    part.forEach((id, v) => {
      const [axis, sign] = order[id], at = pos[3 * v + axis] * sign;
      const r = (reach[id] ??= [at, at]);
      r[0] = Math.min(r[0], at); r[1] = Math.max(r[1], at);
    });
  }

  let painted = 0;
  const count = {}; // place: [painted, all]
  for (const { m, cloth, pos, part, neck } of meshes) {
    const colors = new Float32Array(part.length * 4).fill(1);
    part.forEach((id, v) => {
      const tally = (count[id === "face" ? (neck[v] ? "neck" : "head") : id] ??= [0, 0]);
      tally[1]++;
      if (!parts[id]) return;
      const [axis, sign] = order[id], [lo, hi] = reach[id];
      const p = [pos[3 * v], pos[3 * v + 1], pos[3 * v + 2]];
      const along = hi > lo ? (p[axis] * sign - lo) / (hi - lo) : 0;
      const edge = (noise(p[0] / PATCH_M, p[1] / PATCH_M + 9, p[2] / PATCH_M) - 0.5) * RAGGED;
      // A part that is wholly burned has no edge of its own.
      const depth = parts[id] >= 1 ? 1 : parts[id] - along + edge;
      if (depth <= 0) return;
      const c = burnColor(depth, p, cloth, id === "face");
      colors.set(c, 4 * v);
      painted++;
      tally[0]++;
    });
    m.makeGeometryUnique(); // instances share geometry; only this patient is burned
    m.setVerticesData(VertexBuffer.ColorKind, colors, true);
    if (!cloth) m.metadata = { ...m.metadata, burn: colors };
  }
  // A few stray points past the ragged edge are not a burned place [G].
  const seen = new Set(Object.keys(count).filter((s) => count[s][0] > 0.05 * count[s][1]));
  return { painted, parts, seen };
}
