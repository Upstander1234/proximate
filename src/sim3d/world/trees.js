// trees.js: the city's trees and shrubs as pieces for ./detailMesh.js: tapered trunks and limbs in
// bark, and crowns of cut-out leaf cards (textures from tools/textures/makeTreeTextures.py, dressed
// by ../render/foliage.js). No Babylon here, so shapes can be checked in Node. Leaf tints follow
// ./seasons.js; broadleaf trees and shrubs are bare in winter.
//
// Sizes are [A] ordinary established street and yard trees: street trees 7 to 9 m tall with a 4 to
// 5 m spread and the crown lifted to about 2.5 m over the walk (usual municipal clearance is 8 ft),
// pines to about 9 m, fan and feather palms 8 to 11 m, shrubs under 1 m. Card counts are [G].

/** The widest a crown reaches from its trunk, so planners can keep them out of walls. */
import { DEFAULT_SEASON, seasonLook, seasonOf } from "./seasons.js";

export const CROWN_MAX = 2.5;

const BARK = "fx_bark", LEAF = "fx_leaf", NEEDLE = "fx_needle", FROND = "fx_frond";
// Vertex colors multiply the textures, so these stay near white.
const BARK_TINTS = ["#FFFFFF", "#E8DCD0", "#D8D8D8"];
const leafTint = (look, rnd) => look.leafTints[Math.floor(rnd() * look.leafTints.length)];
const TAU = Math.PI * 2;

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const norm = (a) => mul(a, 1 / (Math.hypot(...a) || 1));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const meshPiece = (k, c) => ({ k, c, mesh: { p: [], n: [], uv: [], shade: [], i: [] } });

function vert(m, p, n, u, v, shade = 1) {
  m.p.push(p[0], p[1], p[2]); m.n.push(n[0], n[1], n[2]); m.uv.push(u, v); m.shade.push(shade);
  return m.shade.length - 1;
}
const quad = (m, a, b, c, d) => m.i.push(a, b, c, a, c, d);

/** A tapering round limb from a to b; UVs in meters for the bark. Also lamp posts and poles. */
export function limb(out, a, b, r0, r1, sides = 6, v0 = 0) {
  const m = out.mesh, axis = norm(sub(b, a)), len = Math.hypot(...sub(b, a));
  const e1 = norm(cross(axis, Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), e2 = cross(axis, e1);
  const base = m.shade.length;
  for (let k = 0; k <= sides; k++) {
    const t = (k / sides) * TAU, d = add(mul(e1, Math.cos(t)), mul(e2, Math.sin(t)));
    const u = (k / sides) * TAU * Math.max(r0, 0.08);
    vert(m, add(a, mul(d, r0)), d, u, v0);
    vert(m, add(b, mul(d, r1)), d, u, v0 + len);
  }
  for (let k = 0; k < sides; k++) { const i = base + 2 * k; quad(m, i, i + 2, i + 3, i + 1); }
}

/**
 * One leaf card at p, `size` square, facing `face`. Its lighting normal is `n` at every corner, so
 * a crown shades as one rounded mass and not as a pile of flat plates.
 */
function card(out, p, face, size, roll, n, shade, flip) {
  const m = out.mesh, f = norm(face);
  const s0 = norm(cross(f, Math.abs(f[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), t0 = cross(f, s0);
  const c = Math.cos(roll) * size / 2, s = Math.sin(roll) * size / 2;
  const du = add(mul(s0, c), mul(t0, s)), dv = add(mul(s0, -s), mul(t0, c));
  const u0 = flip ? 1 : 0, u1 = 1 - u0;
  quad(m, vert(m, sub(sub(p, du), dv), n, u0, 0, shade), vert(m, sub(add(p, du), dv), n, u1, 0, shade),
    vert(m, add(add(p, du), dv), n, u1, 1, shade), vert(m, add(sub(p, du), dv), n, u0, 1, shade));
}

/** A direction spread evenly over the sphere. */
function anyDir(rnd) {
  const y = rnd() * 2 - 1, t = rnd() * TAU, r = Math.sqrt(1 - y * y);
  return [r * Math.cos(t), y, r * Math.sin(t)];
}

/**
 * Fill an ellipsoid (center c, radii r) with leaf cards, mostly toward its surface. Darker inside
 * and underneath, as light does not reach there.
 */
function crown(out, c, r, n, size, rnd) {
  for (let i = 0; i < n; i++) {
    // Even cover: walk the sphere on a golden spiral, then jitter.
    const y = 1 - (2 * (i + 0.5)) / n, t = i * 2.39996 + rnd() * 0.6, q = Math.sqrt(1 - y * y);
    const d = norm(add([q * Math.cos(t), y, q * Math.sin(t)], mul(anyDir(rnd), 0.35)));
    const depth = i % 4 === 3 ? 0.35 + rnd() * 0.3 : 0.72 + rnd() * 0.28;
    const s = size * (0.8 + rnd() * 0.4);
    const reach = [Math.max(0.1, r[0] - s * 0.45), Math.max(0.1, r[1] - s * 0.45), Math.max(0.1, r[2] - s * 0.45)];
    const p = [c[0] + d[0] * reach[0] * depth, c[1] + d[1] * reach[1] * depth, c[2] + d[2] * reach[2] * depth];
    const nn = norm([d[0] / r[0], d[1] / r[1] + 0.45 / r[1], d[2] / r[2]]);
    const shade = (0.5 + 0.5 * depth) * (0.8 + 0.2 * (d[1] + 1) / 2);
    card(out, p, add(add(d, mul(anyDir(rnd), 0.9)), [0, 0.3, 0]), s, rnd() * TAU, nn, shade, rnd() < 0.5);
  }
}

// ---- kinds ----

/** Trunk to a fork, then limbs up into the crown. Returns the pieces. */
function broadleaf(rnd, { fork, center, radii, limbs, cards, size, trunk }, { base, s, lean, lod, season }) {
  const look = seasonLook(season), bare = look.bare;
  const bark = meshPiece(BARK, BARK_TINTS[Math.floor(rnd() * BARK_TINTS.length)]);
  const leaves = bare ? null : meshPiece(LEAF, leafTint(look, rnd));
  const up = Math.sqrt(s);
  const r = [radii[0] * s, radii[1] * up, radii[2] * s];
  const c = [(rnd() - 0.5) * 0.3, base + fork + (center - fork) * up, lean + (rnd() - 0.5) * 0.3];
  const top = [c[0] * 0.2, base + fork, c[2] * 0.2];
  limb(bark, [0, base, 0], [0, base + 0.35, 0], trunk * 1.5, trunk * 1.05, 7);
  limb(bark, [0, base + 0.35, 0], top, trunk * 1.05, trunk * 0.8, 7, 0.35);
  const turn = rnd() * TAU, count = lod ? 2 : limbs;
  for (let i = 0; i < count; i++) {
    const t = turn + (i / count) * TAU, out = i === 0 ? 0.1 : 0.45 + rnd() * 0.25;
    const end = [c[0] + Math.cos(t) * r[0] * out, c[1] + r[1] * (i === 0 ? 0.6 : (rnd() - 0.3) * 0.5), c[2] + Math.sin(t) * r[2] * out];
    const mid = [top[0] + (end[0] - top[0]) * 0.35, top[1] + (end[1] - top[1]) * 0.55, top[2] + (end[2] - top[2]) * 0.35];
    limb(bark, top, mid, trunk * 0.6, trunk * 0.42, 5);
    limb(bark, mid, end, trunk * 0.42, trunk * 0.14, 4);
    if (bare) {
      // Winter: a few smaller branches reach out where the leaves would be.
      for (let k = 0; k < 2; k++) {
        const f = k ? 0.72 : 0.42, turn2 = t + (k ? 0.55 : -0.55);
        const from = [top[0] + (end[0] - top[0]) * f, top[1] + (end[1] - top[1]) * f, top[2] + (end[2] - top[2]) * f];
        const tip = [end[0] + Math.cos(turn2) * 0.45, end[1] + 0.25 + rnd() * 0.35, end[2] + Math.sin(turn2) * 0.45];
        limb(bark, from, tip, trunk * 0.18, trunk * 0.05, 4);
      }
    }
  }
  if (leaves) crown(leaves, c, r, lod ? Math.ceil(cards / 3) : cards, size * up * (lod ? 1.7 : 1), rnd);
  return leaves ? [bark, leaves] : [bark];
}

const SHAPES = {
  maple: { fork: 2.6, center: 5.0, radii: [2.4, 2.1, 2.4], limbs: 5, cards: 84, size: 1.25, trunk: 0.16 },
  zelkova: { fork: 2.4, center: 5.5, radii: [2.5, 1.9, 2.5], limbs: 6, cards: 80, size: 1.2, trunk: 0.17 },
  pear: { fork: 2.3, center: 4.7, radii: [1.6, 2.3, 1.6], limbs: 4, cards: 78, size: 1.0, trunk: 0.12 },
  apple: { fork: 1.3, center: 2.9, radii: [1.7, 1.5, 1.7], limbs: 4, cards: 48, size: 0.95, trunk: 0.11 },
};

function pine(rnd, { base, s, lod, season }) {
  const look = seasonLook(season), bark = meshPiece(BARK, "#C9B7A8"), leaves = meshPiece(NEEDLE, look.needleTints[Math.floor(rnd() * look.needleTints.length)]);
  const tall = (6 + rnd() * 3) * Math.sqrt(s), wide = (1.6 + rnd() * 0.5) * s;
  limb(bark, [0, base, 0], [0, base + tall * 0.55, 0], 0.17, 0.1, 6);
  limb(bark, [0, base + tall * 0.55, 0], [0, base + tall * 0.95, 0], 0.1, 0.02, 4, tall * 0.55);
  const tiers = lod ? 4 : 9;
  for (let i = 0; i < tiers; i++) {
    const f = i / (tiers - 1), y = base + 1.4 + f * (tall - 1.6), r = wide * (1 - f * 0.85);
    const n = lod ? 3 : 6, turn = rnd() * TAU;
    for (let j = 0; j < n; j++) {
      const t = turn + (j / n) * TAU, d = [Math.cos(t), 0, Math.sin(t)];
      const size = Math.max(0.6, r * 1.15);
      const p = [d[0] * (r - size * 0.42), y + (rnd() - 0.5) * 0.3, d[2] * (r - size * 0.42)];
      // Boughs lie nearly flat and droop a little at the tip.
      card(leaves, p, [d[0] * 0.35, 1, d[2] * 0.35], size, rnd() * TAU, norm([d[0], 0.8, d[2]]), 0.7 + 0.3 * f, rnd() < 0.5);
      if (!lod && j % 2 === 0) card(leaves, mul(p, 0.6).map((v, k) => (k === 1 ? y + 0.15 : v)), [d[2], 0.25, -d[0]], size * 0.8, rnd() * TAU, norm([d[0], 0.5, d[2]]), 0.6, false);
    }
  }
  for (let j = 0; j < 3; j++) card(leaves, [0, base + tall - 0.25, 0], [Math.cos(j * 1.05), 0.1, Math.sin(j * 1.05)], 0.8, Math.PI / 2, [0, 1, 0], 1, false);
  return [bark, leaves];
}

function palm(rnd, { base, lean, season }) {
  const look = seasonLook(season), bark = meshPiece(BARK, "#E8D8C0"), leaves = meshPiece(FROND, look.frondTints[Math.floor(rnd() * look.frondTints.length)]);
  const tall = 7.5 + rnd() * 2.5, bend = [(rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.7 + lean];
  const at = (f) => [bend[0] * f * f, base + tall * f, bend[1] * f * f];
  limb(bark, at(0), at(0.06), 0.3, 0.2, 7);
  for (let i = 0; i < 4; i++) limb(bark, at(0.06 + i * 0.235), at(0.06 + (i + 1) * 0.235), 0.2 - i * 0.012, 0.19 - i * 0.012, 7, tall * (0.06 + i * 0.235));
  const head = at(1), fronds = 20, turn = rnd() * TAU;
  const m = leaves.mesh;
  for (let i = 0; i < fronds; i++) {
    const t = turn + i * 2.39996, lift = 0.95 - (i / fronds) * 1.35, len = 2.4 + rnd() * 0.5;
    const d = [Math.cos(t), 0, Math.sin(t)], side = [-d[2], 0, d[0]];
    let p = head, a = lift;
    let prev = null;
    for (let k = 0; k <= 4; k++) {
      const f = k / 4, half = 0.5 * (1 - 0.25 * f);
      const nn = norm([d[0] * -Math.sin(a), Math.cos(a) + 0.2, d[2] * -Math.sin(a)]);
      const row = [vert(m, add(p, mul(side, -half)), nn, f, 0, 0.75 + 0.25 * f), vert(m, add(p, mul(side, half)), nn, f, 1, 0.75 + 0.25 * f)];
      if (prev) quad(m, prev[0], prev[1], row[1], row[0]);
      prev = row;
      p = add(p, mul([d[0] * Math.cos(a), Math.sin(a), d[2] * Math.cos(a)], len / 4));
      a -= 0.38;
    }
  }
  return [bark, leaves];
}

/**
 * One tree, its foot at the origin.
 *   kind: "maple" | "zelkova" | "pear" | "apple" | "pine" | "palm"
 *   base: the height of the ground it stands on; s: scales the spread; lean: m the crown sits
 *   toward +z; lod: a lighter build for trees only seen from far off.
 */
export function treePieces(kind, rnd, { base = 0, s = 1, lean = 0, lod = false, season = DEFAULT_SEASON } = {}) {
  const opts = { base, s, lean, lod, season: seasonOf(season) };
  if (kind === "pine") return pine(rnd, opts);
  if (kind === "palm") return palm(rnd, opts);
  return broadleaf(rnd, SHAPES[kind] ?? SHAPES.maple, opts);
}

/** A low shrub about `r` m round, sitting on height y at (x, z). Bare twigs in winter. */
export function shrubPieces(rnd, x, y, z, r, season = DEFAULT_SEASON) {
  const look = seasonLook(season);
  if (look.bare) {
    const twigs = meshPiece(BARK, BARK_TINTS[Math.floor(rnd() * BARK_TINTS.length)]);
    for (let i = 0; i < 5; i++) {
      const a = rnd() * TAU, len = r * (0.7 + rnd() * 0.5);
      limb(twigs, [x, y, z], [x + Math.cos(a) * len * 0.7, y + len * 0.7, z + Math.sin(a) * len * 0.7], r * 0.09, r * 0.025, 4);
    }
    return twigs;
  }
  const leaves = meshPiece(LEAF, leafTint(look, rnd));
  crown(leaves, [x, y + r * 0.75, z], [r * 1.15, r, r * 1.15], 18, r * 1.25, rnd);
  return leaves;
}
