// accessoryShapes.js: the wardrobe's accessories and legwear as geometry fitted to a body. Pure: no Babylon.
// Everything is built in the body's bind pose (meters, y up, the face toward +z, the character's left toward
// +x) from that body's own vertices, so it fits either build and any shape sliders. Each vertex gets skin
// weights (one bone for rigid pieces, the nearest body vertex's otherwise), so it moves with the person.
// Sizes are those of the real objects. accessories.js turns the parts into meshes.

// id (campaign/clothing.js outfitKey) -> the color it has when the save names none.
export const ACCESSORIES = {
  acc_rectglasses: "#1c1b1f", acc_roundglasses: "#6b5235", acc_goggles: "#2a2d33", acc_hairclips: "#c9546b", acc_patrolcap: "#1f2a40",
  acc_studs: "#d9dde2", acc_hoops: "#d4af5a", acc_plugs: "#151417",
  acc_gothchoker: "#141316", acc_pendant: "#d4af5a", acc_scarf: "#8c3b36", acc_lanyard: "#2f4f8f", acc_stethoscope: "#1b1c20", acc_whistle: "#c8ccd2",
  acc_bracelets: "#b4553d", acc_silverbracelet: "#cfd3d8", acc_watch: "#1d1d21", acc_glowbands: "#8dff6a",
  acc_leatherbelt: "#5a3a26", acc_chainbelt: "#c2c6cc", acc_dutybelt: "#17181a", acc_fannypack: "#2f6f6a", acc_navelring: "#cfd3d8",
  legwear_tights: "#17161a", legwear_thighhighs: "#1c1a20", legwear_fishnets: "#121114", legwear_garter: "#1a181c", legwear_bikeshorts: "#202024",
};
export const hasAccessory3d = (id) => Object.hasOwn(ACCESSORIES, id);

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => mul(a, 1 / (len(a) || 1));
const UP = [0, 1, 0];
const mid = (a, b, t = 0.5) => add(a, mul(sub(b, a), t));

// ── The body ────────────────────────────────────────────────────────────────

/**
 * body: { positions, normals, indices (the skin now shown), joints, weights (4 a vertex) },
 * bones: matrix slot -> bone name, eyes: eye vertex positions, garments: [{ positions, joints, weights }],
 * under: the shown underwear (as body), which legwear goes over.
 */
export function measureBody({ body, bones, eyes, garments = [], under = [] }) {
  const slot = {};
  bones.forEach((n, i) => { if (n) slot[n] = i; });
  const points = (g) => {
    const out = [];
    for (let v = 0; v < g.positions.length / 3; v++) {
      let best = 0;
      for (let k = 1; k < 4; k++) if (g.weights[4 * v + k] > g.weights[4 * v + best]) best = k;
      out.push({ p: [g.positions[3 * v], g.positions[3 * v + 1], g.positions[3 * v + 2]], bone: bones[g.joints[4 * v + best]] ?? "", v, g });
    }
    return out;
  };
  const skin = points(body);
  const outer = skin.concat(...garments.map(points));
  const H = skin.reduce((m, q) => Math.max(m, q.p[1]), 0);
  // Where two bones share the skin is where the joint between them is.
  const joint = (a, b) => {
    let n = 0, s = [0, 0, 0];
    for (const q of skin) {
      let wa = 0, wb = 0;
      for (let k = 0; k < 4; k++) {
        if (body.joints[4 * q.v + k] === slot[a]) wa += body.weights[4 * q.v + k];
        if (body.joints[4 * q.v + k] === slot[b]) wb += body.weights[4 * q.v + k];
      }
      const w = Math.min(wa, wb);
      if (w > 0.1) { n += w; s = add(s, mul(q.p, w)); }
    }
    return n ? mul(s, 1 / n) : [0, 0, 0];
  };
  const eye = (side) => {
    const own = [];
    for (let i = 0; i < eyes.length; i += 3) if (eyes[i] * side > 0) own.push([eyes[i], eyes[i + 1], eyes[i + 2]]);
    const lo = [1, 9, 9].map((_, c) => Math.min(...own.map((p) => p[c]))), hi = [0, 1, 2].map((c) => Math.max(...own.map((p) => p[c])));
    return [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, hi[2]];
  };
  return { body, under, bones, slot, skin, outer, H, joint, eyeL: eye(1), eyeR: eye(-1), cache: {} };
}

/** The nearest skin vertex's weights, among vertices of the given bones (a hand by the hip is not the hip). */
function weightsNear(m, p, bones) {
  const key = bones.join();
  let grid = m.cache[key];
  const CELL = 0.04;
  const at = (x, y, z) => `${x},${y},${z}`;
  if (!grid) {
    grid = m.cache[key] = new Map();
    const want = new Set(bones);
    for (const q of m.skin) {
      if (!want.has(q.bone)) continue;
      const k = at(...q.p.map((c) => Math.floor(c / CELL)));
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(q);
    }
  }
  const c = p.map((x) => Math.floor(x / CELL));
  let best = null, d = Infinity;
  for (let r = 1; r <= 8 && !(best && r > 2); r++) {
    for (let x = -r; x <= r; x++) for (let y = -r; y <= r; y++) for (let z = -r; z <= r; z++) {
      for (const q of grid.get(at(c[0] + x, c[1] + y, c[2] + z)) ?? []) {
        const e = (q.p[0] - p[0]) ** 2 + (q.p[1] - p[1]) ** 2 + (q.p[2] - p[2]) ** 2;
        if (e < d) { d = e; best = q; }
      }
    }
  }
  if (!best) return null;
  const j = [], w = [];
  for (let k = 0; k < 4; k++) { j.push(best.g.joints[4 * best.v + k]); w.push(best.g.weights[4 * best.v + k]); }
  return [j, w];
}

/**
 * The outline of the body cut across `axis` at `c`: { c, at(angle, off) }, angle 0 toward the character's left
 * (for an upright axis) and PI/2 toward the front. c is re-centered on what is found.
 */
function ring(points, c, axis, bones, { slab = 0.012, reach = 0.3, bins = 48 } = {}) {
  const want = new Set(bones);
  const a = norm(axis);
  const u = norm(sub([1, 0, 0], mul(a, a[0])));
  let v = cross(u, a);
  if (v[2] < 0) v = mul(v, -1);
  const found = [];
  for (const q of points) {
    if (!want.has(q.bone)) continue;
    const d = sub(q.p, c), t = dot(d, a);
    if (Math.abs(t) > slab) continue;
    const x = dot(d, u), y = dot(d, v);
    if (Math.hypot(x, y) <= reach) found.push([x, y]);
  }
  if (found.length < 3) return null;
  const lo = [0, 1].map((i) => Math.min(...found.map((f) => f[i]))), hi = [0, 1].map((i) => Math.max(...found.map((f) => f[i])));
  const off = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2];
  const center = add(add(c, mul(u, off[0])), mul(v, off[1]));
  const r = new Array(bins).fill(0);
  for (const [x, y] of found) {
    const dx = x - off[0], dy = y - off[1];
    const i = ((Math.round((Math.atan2(dy, dx) / (2 * Math.PI)) * bins) % bins) + bins) % bins;
    r[i] = Math.max(r[i], Math.hypot(dx, dy));
  }
  // Fill empty bins from their neighbors, then smooth without cutting in.
  for (let i = 0; i < bins; i++) {
    if (r[i]) continue;
    let p = 1, n = 1;
    while (!r[(i - p + bins) % bins] && p < bins) p++;
    while (!r[(i + n) % bins] && n < bins) n++;
    r[i] = (r[(i - p + bins) % bins] * n + r[(i + n) % bins] * p) / (n + p);
  }
  const s = r.map((x, i) => Math.max(x, (r[(i - 1 + bins) % bins] + x + r[(i + 1) % bins]) / 3));
  const radius = (ang) => {
    const f = ((ang / (2 * Math.PI)) * bins % bins + bins) % bins, i = Math.floor(f), t = f - i;
    return s[i % bins] * (1 - t) + s[(i + 1) % bins] * t;
  };
  const dir = (ang) => add(mul(u, Math.cos(ang)), mul(v, Math.sin(ang)));
  return { c: center, axis: a, dir, radius, at: (ang, out = 0) => add(center, mul(dir(ang), radius(ang) + out)) };
}

/** The frontmost z of the surface near (x, y). */
function front(points, x, y, near = 0.02) {
  let z = -Infinity;
  for (let r = near; z === -Infinity && r < 0.12; r *= 1.6)
    for (const q of points) if (Math.abs(q.p[0] - x) < r && Math.abs(q.p[1] - y) < r && !/Arm|Hand/.test(q.bone)) z = Math.max(z, q.p[2]);
  return z === -Infinity ? 0.1 : z;
}

// ── Solids ──────────────────────────────────────────────────────────────────

const part = (name, color, look = {}) => ({ name, color, metallic: 0, roughness: 0.6, alpha: 1, ...look, positions: [], normals: [], indices: [] });
const METAL = { metallic: 0.9, roughness: 0.3 };

function vert(g, p, n) { g.positions.push(...p); g.normals.push(...n); return g.positions.length / 3 - 1; }
/** A triangle, turned so its front (counterclockwise, as in glTF) is the side its normals point to. */
function tri(g, a, b, c) {
  const P = (i) => g.positions.slice(3 * i, 3 * i + 3), N = (i) => g.normals.slice(3 * i, 3 * i + 3);
  const f = cross(sub(P(b), P(a)), sub(P(c), P(a)));
  if (dot(f, add(add(N(a), N(b)), N(c))) < 0) g.indices.push(a, c, b);
  else g.indices.push(a, b, c);
}
const quad = (g, a, b, c, d) => { tri(g, a, b, c); tri(g, a, c, d); };

/** A round cord or wire along points. */
function tube(g, pts, radius, { closed = false, sides = 8 } = {}) {
  const n = pts.length, rows = [];
  let prev = null;
  for (let i = 0; i < n; i++) {
    const a = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    const t = norm(sub(b, a));
    let u = prev ? sub(prev, mul(t, dot(prev, t))) : cross(t, Math.abs(t[1]) < 0.9 ? UP : [1, 0, 0]);
    u = norm(u); prev = u;
    const w = cross(t, u);
    const row = [];
    for (let k = 0; k < sides; k++) {
      const ang = (k / sides) * 2 * Math.PI, d = add(mul(u, Math.cos(ang)), mul(w, Math.sin(ang)));
      row.push(vert(g, add(pts[i], mul(d, radius)), d));
    }
    rows.push(row);
  }
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = rows[i], b = rows[(i + 1) % n];
    for (let k = 0; k < sides; k++) quad(g, a[k], a[(k + 1) % sides], b[(k + 1) % sides], b[k]);
  }
}

/** A flat strap: each step is { p (inner face), n (outward), w (across, unit) }. */
function strap(g, steps, width, thick, closed = true) {
  const corners = steps.map(({ p, n, w }) => {
    const a = add(p, mul(w, width / 2)), b = sub(p, mul(w, width / 2));
    return { n, w, c: [a, b, add(b, mul(n, thick)), add(a, mul(n, thick))] };
  });
  const faces = [[0, 1, (s) => mul(s.n, -1)], [1, 2, (s) => mul(s.w, -1)], [2, 3, (s) => s.n], [3, 0, (s) => s.w]];
  for (const [i, j, out] of faces) {
    const rows = corners.map((s) => [vert(g, s.c[i], out(s)), vert(g, s.c[j], out(s))]);
    for (let k = 0; k < (closed ? rows.length : rows.length - 1); k++) {
      const a = rows[k], b = rows[(k + 1) % rows.length];
      quad(g, a[0], a[1], b[1], b[0]);
    }
  }
}

/** A box at c with half sizes along three unit axes. */
function box(g, c, [ax, ay, az], [sx, sy, sz]) {
  const axes = [mul(ax, sx / 2), mul(ay, sy / 2), mul(az, sz / 2)];
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
    const out = mul(norm(axes[i]), s), o = add(c, mul(axes[i], s)), a = axes[(i + 1) % 3], b = axes[(i + 2) % 3];
    const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => vert(g, add(o, add(mul(a, x), mul(b, y))), out));
    quad(g, ...q);
  }
}

/** A ball, or with sy < 1 a squashed one. */
function ball(g, c, r, { sy = 1, rows = 6, sides = 10 } = {}) {
  const grid = [];
  for (let i = 0; i <= rows; i++) {
    const lat = (i / rows) * Math.PI - Math.PI / 2, row = [];
    for (let k = 0; k < sides; k++) {
      const lon = (k / sides) * 2 * Math.PI;
      const d = [Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)];
      row.push(vert(g, add(c, [d[0] * r, d[1] * r * sy, d[2] * r]), d));
    }
    grid.push(row);
  }
  for (let i = 0; i < rows; i++) for (let k = 0; k < sides; k++)
    quad(g, grid[i][k], grid[i][(k + 1) % sides], grid[i + 1][(k + 1) % sides], grid[i + 1][k]);
}

/** A flat round piece facing n. */
function disc(g, c, n, r, thick, sides = 16) {
  const a = norm(n), u = norm(cross(a, Math.abs(a[1]) < 0.9 ? UP : [1, 0, 0])), w = cross(a, u);
  const rim = (k, h) => add(add(c, mul(a, h)), add(mul(u, r * Math.cos((k / sides) * 2 * Math.PI)), mul(w, r * Math.sin((k / sides) * 2 * Math.PI))));
  const out = (k) => sub(rim(k, 0), c);
  for (const [h, face] of [[thick / 2, a], [-thick / 2, mul(a, -1)]]) {
    const mid0 = vert(g, add(c, mul(a, h)), face), ids = [...Array(sides).keys()].map((k) => vert(g, rim(k, h), face));
    for (let k = 0; k < sides; k++) tri(g, mid0, ids[k], ids[(k + 1) % sides]);
  }
  const side = [...Array(sides).keys()].map((k) => [vert(g, rim(k, thick / 2), norm(out(k))), vert(g, rim(k, -thick / 2), norm(out(k)))]);
  for (let k = 0; k < sides; k++) quad(g, side[k][0], side[k][1], side[(k + 1) % sides][1], side[(k + 1) % sides][0]);
}

const loop = (n, f) => [...Array(n).keys()].map((i) => f((i / n) * 2 * Math.PI, i));
const path = (pts, per = 6) => {
  // Catmull-Rom through the points.
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, d] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
    for (let k = 0; k < per; k++) {
      const t = k / per;
      out.push(b.map((_, j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)));
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
};

// ── Where things go ─────────────────────────────────────────────────────────

const HEAD = ["Head"];
const NECK = ["Neck", "Chest", "Spine", "Head"];
const TORSO = ["Hips", "Spine", "Chest", "Thigh_L", "Thigh_R"];
const LEGS = ["Hips", "Thigh_L", "Thigh_R", "Shin_L", "Shin_R", "Foot_L", "Foot_R"];

// The chin is about 7% of body height below the eyes; the neck is measured down from it.
function neckRing(m, below, points = m.skin) {
  const y = m.eyeL[1] - 0.069 * m.H - below;
  return ring(points, [0, y, 0.01], UP, ["Neck", "Chest", "Head"], { slab: 0.012, reach: 0.085 });
}
const waistY = (m) => 0.595 * m.H; // at the navel
function waistRing(m, y = waistY(m), points = m.outer) {
  return ring(points, [0, y, 0.02], UP, TORSO, { slab: 0.02, reach: 0.3 });
}
const band = (r, n, out = 0.002, lift = () => 0) => loop(n, (a) => ({ p: add(r.at(a, out), mul(r.axis, lift(a))), n: r.dir(a), w: r.axis }));

function wrist(m, side) {
  const w = m.joint(`LowerArm_${side}`, `Hand_${side}`), e = m.joint(`UpperArm_${side}`, `LowerArm_${side}`);
  const axis = norm(sub(e, w)); // up the arm
  const c = (back) => add(w, mul(axis, back));
  return (back) => ring(m.skin, c(back), axis, [`LowerArm_${side}`, `Hand_${side}`], { slab: 0.01, reach: 0.06, bins: 24 });
}

/** The ear on a side: where an earring hangs (the lobe) and the top the glasses rest on. */
function ear(m, s) {
  const y = m.eyeL[1];
  const near = m.skin.filter((q) => q.bone === "Head" && q.p[0] * s > 0 && q.p[1] > y - 0.05 && q.p[1] < y + 0.01 && q.p[2] < m.eyeL[2] - 0.055);
  const out = Math.max(...near.map((q) => q.p[0] * s));
  const tips = near.filter((q) => q.p[0] * s > out - 0.012);
  const low = Math.min(...tips.map((q) => q.p[1]));
  const lobe = tips.filter((q) => q.p[1] < low + 0.008);
  const avg = (list) => mul(list.reduce((a, q) => add(a, q.p), [0, 0, 0]), 1 / list.length);
  return { lobe: avg(lobe), out, z: avg(tips)[2] };
}

function headRing(m, y, out) {
  const r = ring(m.skin, [0, y, 0.02], UP, HEAD, { slab: 0.008, reach: 0.16 });
  return { r, pts: loop(40, (a) => r.at(a, out)) };
}

// ── The pieces ──────────────────────────────────────────────────────────────
// Each returns [{ part, rigid: boneName } | { part, bones: [...] }].

function glasses(m, color, { w, h, square }) {
  const frame = part("frame", color, { roughness: 0.35 });
  const lens = part("lens", "#cfe4ee", { alpha: 0.16, roughness: 0.05 });
  const z = Math.max(m.eyeL[2], front(m.skin, 0, m.eyeL[1], 0.012) - 0.008) + 0.012;
  const x = Math.max(Math.abs(m.eyeL[0]), w / 2 + 0.009);
  const y = m.eyeL[1] - 0.002;
  for (const s of [1, -1]) {
    const rim = loop(32, (a) => {
      const cx = Math.cos(a), cy = Math.sin(a);
      const q = square ? 0.35 : 1; // a superellipse: square frames have flat sides
      return [s * x + Math.sign(cx) * Math.abs(cx) ** q * (w / 2), y + Math.sign(cy) * Math.abs(cy) ** q * (h / 2), z];
    });
    tube(frame, rim, 0.0015, { closed: true, sides: 6 });
    const hub = vert(lens, [s * x, y, z], [0, 0, 1]), ids = rim.map((p) => vert(lens, p, [0, 0, 1]));
    for (let i = 0; i < ids.length; i++) tri(lens, hub, ids[i], ids[(i + 1) % ids.length]);
    const e = ear(m, s), hingeX = x + w / 2;
    const side = Math.max(e.out - 0.008, hingeX);
    tube(frame, path([
      [s * hingeX, y + 0.008, z], [s * (side + 0.003), y + 0.008, z - 0.022], [s * (e.out - 0.006), y + 0.004, e.z + 0.012],
      [s * (e.out - 0.008), y - 0.006, e.z - 0.008], [s * (e.out - 0.012), y - 0.022, e.z - 0.018],
    ]), 0.0016, { sides: 6 });
  }
  tube(frame, path([[x - w / 2, y + 0.006, z], [0, y + 0.011, z + 0.003], [-(x - w / 2), y + 0.006, z]]), 0.0014, { sides: 6 });
  return [{ part: frame, rigid: "Head" }, { part: lens, rigid: "Head" }];
}

function goggles(m, color) {
  const band0 = part("strap", color, { roughness: 0.8 }), lens = part("lens", "#9fd0e8", { alpha: 0.45, roughness: 0.05 });
  const y = m.eyeL[1] + 0.052; // pushed up on the forehead
  const z = front(m.skin, 0.035, y, 0.012) + 0.014;
  for (const s of [1, -1]) {
    tube(band0, loop(24, (a) => [s * 0.036 + Math.cos(a) * 0.028, y + Math.sin(a) * 0.022, z - 0.004]), 0.0055, { closed: true });
    disc(lens, [s * 0.036, y, z - 0.002], [0, 0.1, 1], 0.026, 0.004);
  }
  tube(band0, [[0.01, y, z], [-0.01, y, z]], 0.004);
  const { r } = headRing(m, y, 0);
  strap(band0, loop(40, (a) => ({ p: r.at(a, 0.012), n: r.dir(a), w: UP })), 0.018, 0.003);
  return [{ part: band0, rigid: "Head" }, { part: lens, rigid: "Head" }];
}

function hairclips(m, color) {
  const g = part("clip", color, { roughness: 0.3 });
  const y = m.eyeL[1] + 0.05;
  const { r } = headRing(m, y, 0);
  for (const [ang, lift] of [[0.55, 0], [0.5, -0.022]]) {
    const n = r.dir(ang), along = norm(cross(UP, n));
    box(g, add(r.at(ang, 0.014), [0, lift, 0]), [along, UP, n], [0.045, 0.009, 0.005]);
  }
  return [{ part: g, rigid: "Head" }];
}

function patrolcap(m, color) {
  const g = part("cap", color, { roughness: 0.85 });
  const y0 = m.eyeL[1] + 0.052, top = m.H + 0.014;
  const { r } = headRing(m, y0, 0);
  const rows = 8, sides = 40, grid = [];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows, shrink = Math.cos(t * Math.PI / 2 * 0.97) ** 0.55, y = y0 + (top - y0) * Math.sin(t * Math.PI / 2);
    grid.push(loop(sides, (a) => {
      const p = add(r.c, mul(r.dir(a), (r.radius(a) + 0.017) * shrink));
      return vert(g, [p[0], y, p[2]], norm(add(mul(r.dir(a), shrink), [0, t, 0])));
    }));
  }
  for (let i = 0; i < rows; i++) for (let k = 0; k < sides; k++) quad(g, grid[i][k], grid[i][(k + 1) % sides], grid[i + 1][(k + 1) % sides], grid[i + 1][k]);
  const crown = vert(g, [r.c[0], top, r.c[2]], UP);
  for (let k = 0; k < sides; k++) tri(g, crown, grid[rows][k], grid[rows][(k + 1) % sides]);
  // The brim: 7 cm out over the eyes, dipped a little.
  const brim = loop(21, (_, i) => Math.PI / 2 + (i / 20 - 0.5) * 1.9).slice(0, 21);
  const steps = brim.map((a) => {
    const reach = 0.065 * Math.cos((a - Math.PI / 2) / 0.95 * Math.PI / 2) ** 0.5 || 0;
    const inner = r.at(a, 0.01), outer = add(inner, [r.dir(a)[0] * reach * 0.4, -reach * 0.2, reach]);
    return [inner, outer];
  });
  for (const dy of [0, -0.004]) {
    const ids = steps.map(([a, b]) => [vert(g, add(a, [0, dy, 0]), [0, dy ? -1 : 1, 0]), vert(g, add(b, [0, dy, 0]), [0, dy ? -1 : 1, 0])]);
    for (let i = 0; i < ids.length - 1; i++) quad(g, ids[i][0], ids[i][1], ids[i + 1][1], ids[i + 1][0]);
  }
  return [{ part: g, rigid: "Head" }];
}

function earrings(m, color, kind) {
  const g = part(kind, color, kind === "plug" ? { roughness: 0.35 } : METAL);
  for (const s of [1, -1]) {
    const p = add(ear(m, s).lobe, [s * 0.002, 0.003, 0]);
    if (kind === "stud") ball(g, add(p, [s * 0.002, 0, 0]), 0.0035);
    else if (kind === "plug") disc(g, p, [s, 0, 0], 0.0065, 0.009);
    else tube(g, loop(28, (a) => [p[0] + s * 0.001, p[1] - 0.016 + Math.cos(a) * 0.016, p[2] + Math.sin(a) * 0.016]), 0.0013, { closed: true, sides: 6 });
  }
  return [{ part: g, rigid: "Head" }];
}

function choker(m, color) {
  const g = part("band", color, { roughness: 0.45 }), metal = part("ring", "#c8ccd2", METAL);
  const r = neckRing(m, 0.028);
  strap(g, band(r, 40, 0.001), 0.016, 0.003);
  const p = r.at(Math.PI / 2, 0.005);
  tube(metal, loop(16, (a) => add(p, [Math.cos(a) * 0.007, -0.012 + Math.sin(a) * 0.007, 0])), 0.0012, { closed: true, sides: 6 });
  return [{ part: g, bones: NECK }, { part: metal, bones: NECK }];
}

/** A cord round the neck coming down to a point on the chest: the two sides' points, neck to breastbone. */
function hang(m, drop, out = 0.004) {
  const r = neckRing(m, 0.052, m.outer);
  const y0 = r.c[1], low = [0, y0 - drop, 0];
  low[2] = front(m.outer, 0, low[1]) + out;
  const side = (s) => {
    const a = Math.PI / 2 - s * 1.15; // round the side of the neck, then down the chest
    const start = r.at(a, out);
    const pts = [start];
    for (const t of [0.3, 0.55, 0.8]) {
      const x = start[0] * (1 - t * t), y = start[1] + (low[1] - start[1]) * t;
      pts.push([x, y, Math.max(front(m.outer, x, y, 0.012) + out, start[2] * (1 - t))]);
    }
    pts.push(low);
    return path(pts, 8);
  };
  const back = [...Array(17).keys()].map((i) => r.at(Math.PI / 2 - 1.15 - (i / 16) * (2 * Math.PI - 2.3), out));
  return { r, low, left: side(1), right: side(-1), back };
}

function pendant(m, color) {
  const g = part("chain", color, METAL);
  const h = hang(m, 0.11, 0.003);
  for (const p of [h.left, h.right, h.back]) tube(g, p, 0.0009, { sides: 5 });
  disc(g, add(h.low, [0, -0.011, 0.001]), [0, 0, 1], 0.011, 0.004);
  return [{ part: g, bones: NECK }];
}

function lanyard(m, color) {
  const g = part("cord", color, { roughness: 0.8 }), card = part("card", "#eef0f2", { roughness: 0.35 }), ink = part("photo", "#5b7fa6");
  const h = hang(m, 0.27, 0.006);
  for (const p of [h.left, h.right, h.back]) tube(g, p, 0.0035, { sides: 6 });
  const c = [0, h.low[1] - 0.047, 0];
  c[2] = Math.max(h.low[2], front(m.outer, 0, c[1]) + 0.006);
  box(card, c, [[1, 0, 0], UP, [0, 0, 1]], [0.054, 0.086, 0.002]); // an ID card
  box(ink, add(c, [0, 0.012, 0.0015]), [[1, 0, 0], UP, [0, 0, 1]], [0.028, 0.035, 0.001]);
  return [{ part: g, bones: NECK }, { part: card, bones: ["Chest", "Spine"] }, { part: ink, bones: ["Chest", "Spine"] }];
}

function whistle(m, color) {
  const cord = part("cord", "#1b1c20"), g = part("whistle", color, METAL);
  const h = hang(m, 0.2, 0.005);
  for (const p of [h.left, h.right, h.back]) tube(cord, p, 0.0018, { sides: 5 });
  const p = add(h.low, [0, -0.012, 0.004]);
  tube(g, [add(p, [-0.012, 0, 0]), add(p, [0.012, 0, 0])], 0.008, { sides: 10 });
  disc(g, add(p, [-0.012, 0, 0]), [1, 0, 0], 0.008, 0.001);
  box(g, add(p, [0.022, 0.004, 0]), [[1, 0, 0], UP, [0, 0, 1]], [0.022, 0.008, 0.012]);
  return [{ part: cord, bones: NECK }, { part: g, bones: ["Chest", "Spine"] }];
}

function stethoscope(m, color) {
  const tubing = part("tubing", color, { roughness: 0.4 }), metal = part("metal", "#c8ccd2", METAL);
  // Worn round the neck: two ends down the chest, the chest piece on one and the earpieces on the other.
  const r = neckRing(m, 0.055, m.outer);
  const back = [...Array(17).keys()].map((i) => r.at(Math.PI / 2 - 1.2 - (i / 16) * (2 * Math.PI - 2.4), 0.008));
  tube(tubing, back, 0.0055);
  const end = (s, drop) => {
    const start = r.at(Math.PI / 2 - s * 1.2, 0.008);
    const x = s * 0.055, y = start[1] - drop;
    const pts = [start, [x, start[1] - drop * 0.3, front(m.outer, x, start[1] - drop * 0.3) + 0.009], [x, y, front(m.outer, x, y) + 0.009]];
    tube(tubing, path(pts, 10), 0.0055);
    return pts[2];
  };
  const chest = end(1, 0.3);
  disc(metal, add(chest, [0, -0.02, 0.004]), [0, 0, 1], 0.022, 0.014);
  const ears = end(-1, 0.17);
  for (const s of [1, -1]) {
    const tip = add(ears, [s * 0.016, -0.075, 0.004]);
    tube(metal, path([ears, add(ears, [s * 0.014, -0.028, 0.002]), tip]), 0.003, { sides: 6 });
    ball(tubing, tip, 0.006);
  }
  return [{ part: tubing, bones: NECK }, { part: metal, bones: ["Chest", "Spine"] }];
}

function scarf(m, color) {
  const g = part("wool", color, { roughness: 0.95 });
  const r = neckRing(m, 0.04, m.outer);
  for (const [lift, out, rad] of [[-0.012, 0.014, 0.019], [0.014, 0.01, 0.016]]) tube(g, loop(40, (a) => add(r.at(a, out), [0, lift + 0.006 * Math.sin(a * 3), 0])), rad, { closed: true });
  const steps = [];
  const top = r.at(Math.PI / 2 - 0.4, 0.022);
  for (let i = 0; i <= 14; i++) {
    const t = i / 14, x = top[0] + 0.015 * t, y = top[1] - 0.29 * t;
    steps.push({ p: [x, y, Math.max(front(m.outer, x, y) + 0.008, i ? 0 : top[2])], n: [0, 0, 1], w: [1, 0, 0] });
  }
  strap(g, steps, 0.085, 0.009, false);
  return [{ part: g, bones: NECK }];
}

function bracelets(m, color, sides, list) {
  const out = [];
  for (const s of sides) {
    const w = wrist(m, s);
    for (const [back, rad, c, look] of list(color)) {
      const g = part(`ring_${s}_${out.length}`, c, look);
      const r = w(back);
      tube(g, loop(28, (a) => r.at(a, rad * 0.9)), rad, { closed: true, sides: 6 });
      out.push({ part: g, bones: [`LowerArm_${s}`, `Hand_${s}`] });
    }
  }
  return out;
}

function watch(m, color) {
  const g = part("strap", color, { roughness: 0.55 }), metal = part("case", "#b9bec6", METAL), face = part("face", "#10151c", { roughness: 0.1 });
  const r = wrist(m, "L")(0.022);
  strap(g, band(r, 28, 0.0008), 0.02, 0.0028);
  // The face on the back of the wrist: outward from the body and a little forward.
  let best = 0, score = -Infinity;
  for (let i = 0; i < 48; i++) { const a = (i / 48) * 2 * Math.PI, d = r.dir(a), s = d[0] - 0.4 * d[2]; if (s > score) { score = s; best = a; } }
  const n = r.dir(best);
  disc(metal, r.at(best, 0.006), n, 0.019, 0.008);
  disc(face, r.at(best, 0.0105), n, 0.0155, 0.001);
  const bones = ["LowerArm_L", "Hand_L"];
  return [{ part: g, bones }, { part: metal, bones }, { part: face, bones }];
}

function belt(m, color, { width, thick, pouches = false }) {
  const g = part("leather", color, { roughness: 0.5 }), metal = part("buckle", "#b9a46a", METAL);
  const r = waistRing(m);
  strap(g, band(r, 64, 0.003), width, thick);
  const f = r.at(Math.PI / 2, 0.003 + thick), x = [1, 0, 0], z = [0, 0, 1];
  box(metal, add(f, [0, 0, 0.002]), [x, UP, z], [width * 1.5, width * 1.15, 0.006]);
  box(g, add(f, [0, 0, 0.006]), [x, UP, z], [width * 0.8, width * 0.6, 0.003]);
  if (pouches) {
    for (const [ang, w, h, d] of [[0.15, 0.075, 0.12, 0.045], [-0.9, 0.09, 0.1, 0.05], [Math.PI - 0.15, 0.07, 0.11, 0.04], [Math.PI + 0.9, 0.1, 0.11, 0.055]]) {
      const n = r.dir(ang);
      box(g, add(r.at(ang, thick + d / 2), [0, -0.02, 0]), [norm(cross(UP, n)), UP, n], [w, h, d]);
    }
  }
  return [{ part: g, bones: TORSO.slice(0, 3) }, { part: metal, bones: TORSO.slice(0, 3) }];
}

function chainbelt(m, color) {
  const g = part("links", color, METAL);
  const r = waistRing(m, waistY(m) - 0.03);
  // Slung lower at one hip.
  const at = (a) => add(r.at(a, 0.006), [0, -0.035 * Math.max(0, Math.cos(a - 0.5)) ** 2, 0]);
  const n = 96;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * Math.PI, p = at(a), t = norm(sub(at(a + 0.01), at(a - 0.01))), o = r.dir(a);
    const across = i % 2 ? o : norm(cross(o, t));
    tube(g, loop(10, (b) => add(p, add(mul(t, Math.cos(b) * 0.0065), mul(across, Math.sin(b) * 0.0045)))), 0.0013, { closed: true, sides: 4 });
  }
  const tail = at(0.9);
  tube(g, [tail, add(tail, [0.004, -0.09, 0.004])], 0.003, { sides: 6 });
  return [{ part: g, bones: TORSO }];
}

function fannypack(m, color) {
  const g = part("nylon", color, { roughness: 0.7 }), zip = part("zip", "#17181a");
  const r = waistRing(m);
  strap(g, band(r, 64, 0.003), 0.028, 0.004);
  const f = r.at(Math.PI / 2, 0.004);
  // A rounded pouch: 24 x 13 x 8 cm.
  const rows = 10, sides = 24, grid = [];
  for (let i = 0; i <= rows; i++) {
    const lat = (i / rows) * Math.PI - Math.PI / 2;
    grid.push(loop(sides, (lon) => {
      const soft = (v) => Math.sign(v) * Math.abs(v) ** 0.6;
      const d = [soft(Math.cos(lat) * Math.cos(lon)), soft(Math.sin(lat)), soft(Math.cos(lat) * Math.sin(lon))];
      return vert(g, add(f, [d[0] * 0.12, d[1] * 0.065 - 0.015, 0.038 + d[2] * 0.04]), norm([d[0] / 3, d[1] / 1.6, d[2]]));
    }));
  }
  for (let i = 0; i < rows; i++) for (let k = 0; k < sides; k++) quad(g, grid[i][k], grid[i][(k + 1) % sides], grid[i + 1][(k + 1) % sides], grid[i + 1][k]);
  tube(zip, path([add(f, [-0.09, 0.012, 0.072]), add(f, [0, 0.014, 0.081]), add(f, [0.09, 0.012, 0.072])]), 0.0025, { sides: 6 });
  return [{ part: g, bones: TORSO.slice(0, 3) }, { part: zip, bones: TORSO.slice(0, 3) }];
}

function navelring(m, color) {
  const g = part("ring", color, METAL);
  const y = waistY(m), z = front(m.skin, 0, y, 0.01) + 0.002;
  tube(g, loop(14, (a) => [0, y + 0.004 + Math.sin(a) * 0.006, z + Math.cos(a) * 0.004]), 0.0009, { closed: true, sides: 5 });
  ball(g, [0, y - 0.004, z + 0.002], 0.003);
  return [{ part: g, bones: TORSO.slice(0, 3) }];
}

// ── Legwear: the body's own shown leg skin, a millimeter out, so clothes over it cover it as they cover skin. ──

function sleeve(m, name, color, look, from, to, { out = 0.0012, unwrap = false } = {}) {
  const g = part(name, color, look);
  const legs = new Set(LEGS), y0 = from * m.H, y1 = to * m.H;
  const J = [], W = [], uvs = [];
  // A triangle cut at a height, so the hem is a straight line and not the mesh's sawtooth.
  const cut = (poly, y, keep) => poly.flatMap((a, i) => {
    const b = poly[(i + 1) % poly.length], ain = keep * (a.p[1] - y) >= 0, bin = keep * (b.p[1] - y) >= 0;
    if (ain === bin) return ain ? [a] : [];
    const t = (y - a.p[1]) / (b.p[1] - a.p[1]);
    const near = t < 0.5 ? a : b;
    const c = { p: mid(a.p, b.p, t), n: norm(mid(a.n, b.n, t)), j: near.j, w: near.w };
    return ain ? [a, c] : [c];
  });
  // The skin, and the underwear over it (worn under legwear), a hair further out.
  [m.body, ...m.under].forEach((s, layer) => {
    const { positions: P, normals: N, indices, joints, weights } = s;
    const lift = out + layer * 0.0008;
    const at = (v) => ({ p: [P[3 * v], P[3 * v + 1], P[3 * v + 2]], n: [N[3 * v], N[3 * v + 1], N[3 * v + 2]],
      j: [0, 1, 2, 3].map((k) => joints[4 * v + k]), w: [0, 1, 2, 3].map((k) => weights[4 * v + k]) });
    const onLeg = (v) => {
      let best = 0;
      for (let k = 1; k < 4; k++) if (weights[4 * v + k] > weights[4 * v + best]) best = k;
      return legs.has(m.bones[joints[4 * v + best]]);
    };
    for (let t = 0; t < indices.length; t += 3) {
      const tv = [indices[t], indices[t + 1], indices[t + 2]];
      if (!tv.every(onLeg)) continue;
      const ys = tv.map((v) => P[3 * v + 1]);
      if (Math.max(...ys) < y0 || Math.min(...ys) > y1) continue;
      const poly = cut(cut(tv.map(at), y0, 1), y1, -1);
      if (poly.length < 3) continue;
      // Around each leg and up it, in net cells, one triangle at a time so none spans the seam.
      const cx = poly.reduce((a, q) => a + q.p[0], 0) > 0 ? 0.09 : -0.09;
      const a = poly.map((q) => Math.atan2(q.p[2], q.p[0] - cx));
      for (let i = 1; i < a.length; i++) { if (a[i] - a[0] > Math.PI) a[i] -= 2 * Math.PI; if (a[0] - a[i] > Math.PI) a[i] += 2 * Math.PI; }
      const ids = poly.map((q, i) => {
        J.push(...q.j); W.push(...q.w);
        if (unwrap) uvs.push(a[i] * 0.07 / 0.022, q.p[1] / 0.022);
        return vert(g, add(q.p, mul(q.n, lift)), q.n);
      });
      for (let i = 1; i < ids.length - 1; i++) g.indices.push(ids[0], ids[i], ids[i + 1]);
    }
  });
  if (unwrap) g.uvs = uvs;
  g.joints = J; g.weights = W;
  return g;
}

const SHEER = { alpha: 0.86, roughness: 0.55 };
function legwear(m, id, color) {
  if (id === "legwear_tights") return [{ part: sleeve(m, "nylon", color, SHEER, 0, 0.6) }];
  if (id === "legwear_bikeshorts") return [{ part: sleeve(m, "lycra", color, { roughness: 0.45 }, 0.35, 0.6, { out: 0.002 }) }];
  if (id === "legwear_fishnets") return [{ part: sleeve(m, "net", color, { net: true }, 0, 0.6, { unwrap: true }) }];
  const tops = [{ part: sleeve(m, "stocking", color, SHEER, 0, 0.405) }, { part: sleeve(m, "welt", color, { roughness: 0.6 }, 0.385, 0.41, { out: 0.0022 }) }];
  if (id === "legwear_thighhighs") return tops;
  // Garter: a belt at the hips with two straps down each thigh to the stocking tops.
  const g = part("elastic", color, { roughness: 0.6 });
  const hips = waistRing(m, 0.56 * m.H, m.skin);
  strap(g, band(hips, 56, 0.002), 0.035, 0.002);
  const thigh = (s) => (y) => ring(m.skin, [s * 0.09, y, 0.01], UP, [s > 0 ? "Thigh_L" : "Thigh_R", "Hips"], { slab: 0.012, reach: 0.11 });
  for (const s of [1, -1]) for (const ang of [Math.PI / 2, s > 0 ? -0.35 : Math.PI + 0.35]) {
    const steps = [];
    for (let i = 0; i <= 8; i++) {
      const r = thigh(s)((0.545 - (i / 8) * 0.14) * m.H);
      if (r) steps.push({ p: r.at(ang, 0.0035), n: r.dir(ang), w: norm(cross(UP, r.dir(ang))) });
    }
    strap(g, steps, 0.012, 0.0015, false);
  }
  return [...tops, { part: g, bones: LEGS }];
}

const PIECES = {
  acc_rectglasses: (m, c) => glasses(m, c, { w: 0.05, h: 0.03, square: true }),
  acc_roundglasses: (m, c) => glasses(m, c, { w: 0.046, h: 0.044, square: false }),
  acc_goggles: goggles, acc_hairclips: hairclips, acc_patrolcap: patrolcap,
  acc_studs: (m, c) => earrings(m, c, "stud"), acc_hoops: (m, c) => earrings(m, c, "hoop"), acc_plugs: (m, c) => earrings(m, c, "plug"),
  acc_gothchoker: choker, acc_pendant: pendant, acc_lanyard: lanyard, acc_whistle: whistle, acc_stethoscope: stethoscope, acc_scarf: scarf,
  acc_bracelets: (m, c) => bracelets(m, c, ["R"], (main) => [[0.014, 0.0028, main], [0.024, 0.0028, "#3f7f8c"], [0.033, 0.0022, "#c9a24a"]]),
  acc_silverbracelet: (m, c) => bracelets(m, c, ["R"], (main) => [[0.018, 0.0032, main, METAL]]),
  acc_glowbands: (m, c) => bracelets(m, c, ["L", "R"], (main) => [[0.02, 0.0032, main, { glow: true }], [0.03, 0.0032, "#5ad8ff", { glow: true }]]),
  acc_watch: watch,
  acc_leatherbelt: (m, c) => belt(m, c, { width: 0.038, thick: 0.005 }),
  acc_dutybelt: (m, c) => belt(m, c, { width: 0.052, thick: 0.007, pouches: true }),
  acc_chainbelt: chainbelt, acc_fannypack: fannypack, acc_navelring: navelring,
};

/** One accessory on a measured body: [{ name, color, metallic, roughness, alpha, positions, normals, indices, joints, weights, uvs? }]. */
export function buildAccessory(id, m, color = ACCESSORIES[id]) {
  if (!hasAccessory3d(id)) return [];
  const made = id.startsWith("legwear_") ? legwear(m, id, color) : PIECES[id](m, color);
  return made.map(({ part: g, rigid, bones }) => {
    if (g.joints) return g;
    const n = g.positions.length / 3;
    g.joints = new Array(4 * n).fill(0);
    g.weights = new Array(4 * n).fill(0);
    for (let v = 0; v < n; v++) {
      const near = rigid ? [[m.slot[rigid], 0, 0, 0], [1, 0, 0, 0]] : weightsNear(m, g.positions.slice(3 * v, 3 * v + 3), bones);
      for (let k = 0; k < 4; k++) { g.joints[4 * v + k] = near[0][k]; g.weights[4 * v + k] = near[1][k]; }
    }
    return g;
  }).filter((g) => g.indices.length);
}
