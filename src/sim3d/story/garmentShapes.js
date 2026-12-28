// garmentShapes.js: clothes on hangers as geometry, for the clothes screens (clothesStage.js) and the shop
// rooms' own rails (tools/blender/hang_garments.mjs). Pure: no Babylon.
// Meters, at the hanger: the rail runs along x at y = 0, the garment hangs below it facing +z.
// Real adult sizes: a 42 cm hanger, shoulders 40 cm, a tee 60 cm long from the shoulder, sleeves 60 cm,
// a dress 90 cm, trousers 85 cm from a clip hanger. Triangles wind counter-clockwise seen from outside.

const shade = (hex, f) => "#" + [1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * f)).toString(16).padStart(2, "0")).join("");

/** What a wardrobe piece looks like on a hanger, read from its id. */
export function cutOf({ slot, id = "" }) {
  const name = id.split(":")[0];
  if (slot === "bottom") return /skirt|denimmini/.test(name) ? "skirt" : /shorts|volleyball|^lifeguard$/.test(name) ? "shorts" : /baggyshirt|workout|leggings/.test(name) ? "leggings" : "trousers";
  if (slot === "dress") return /flightsuit|dungarees|turnout/.test(name) ? "onepiece" : "dress";
  if (slot === "outer") return "jacket";
  if (/sleeveless|tank|bardot|shouldertop|volleyball|halter/.test(name)) return "sleeveless";
  if (/tshirtjeans|tee|loose|scrubs|nurse|deepv|breton|emscrop|doctorq|patrolq/.test(name)) return "tee";
  return "shirt";
}

// Geometry, gathered by color so each garment is a few meshes.
function builder(plain) {
  const parts = new Map();
  const part = (color, kind) => {
    const key = `${kind}_${color}`;
    if (!parts.has(key)) parts.set(key, { color, kind, positions: [], indices: [] });
    return parts.get(key);
  };
  const tris = (color, kind, verts, faces) => {
    const p = part(color, kind), base = p.positions.length / 3;
    for (const v of verts) p.positions.push(...v);
    for (const f of faces) p.indices.push(base + f[0], base + f[1], base + f[2]);
  };
  return { tris, plain, done: () => [...parts.values()] };
}

const pow = (v, e) => Math.sign(v) * Math.abs(v) ** e;
// A cross-section point: a flattened oval, rippled front and back alike so the cloth hangs in folds.
function ringPoint(r, c, s) {
  const px = pow(c, 0.6) * r.hw, ripple = (r.fold ?? 0) * Math.sin((px / r.hw) * Math.PI * (r.waves ?? 2.5));
  const slope = (r.drop ?? 0) * Math.max(0, Math.abs(px) - 0.06) / Math.max(0.01, r.hw - 0.06);
  return [(r.x ?? 0) + px, r.y - slope, (r.z ?? 0) + pow(s, 0.8) * r.hd + ripple];
}

// A closed tube through cross-sections listed top to bottom.
function loft(b, color, rows, n) {
  const rings = rows.map((r) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return ringPoint(r, Math.cos(a), Math.sin(a)); }));
  const faces = [];
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < n; i++) {
    const a = j * n + i, c = j * n + ((i + 1) % n);
    faces.push([a, c, c + n], [a, c + n, a + n]);
  }
  b.tris(color, "cloth", rings.flat(), faces);
  for (const [ring, up] of [[rings[0], true], [rings.at(-1), false]]) {
    const mid = [0, 1, 2].map((k) => ring.reduce((sum, v) => sum + v[k], 0) / n);
    b.tris(color, "cloth", [mid, ...ring], ring.map((_, i) => { const a = 1 + i, c = 1 + ((i + 1) % n); return up ? [0, c, a] : [0, a, c]; }));
  }
}

// How far forward the front of a loft is at (x, y), so seams and buttons can lie on it.
function frontZ(rows, x, y) {
  let j = 0;
  while (j + 2 < rows.length && y < rows[j + 1].y) j++;
  const p = rows[j], q = rows[j + 1], t = Math.min(1, Math.max(0, (p.y - y) / (p.y - q.y)));
  const at = (k, d = 0) => (p[k] ?? d) + ((q[k] ?? d) - (p[k] ?? d)) * t;
  const hw = at("hw"), c = pow(Math.max(-1, Math.min(1, (x - at("x")) / hw)), 1 / 0.6);
  return at("z") + pow(Math.sqrt(1 - c * c), 0.8) * at("hd") + at("fold") * Math.sin(((x - at("x")) / hw) * Math.PI * (q.waves ?? p.waves ?? 2.5));
}

// A flat patch lying on the front of a loft: rows of [left x, right x, y], top to bottom.
function patch(b, color, rows, lines, lift = 0.004, kind = "cloth") {
  if (b.plain) return; // seams and buttons do not show across a room
  const verts = [], faces = [];
  for (const [l, r, y] of lines) for (const x of [l, (l + r) / 2, r]) verts.push([x, y, frontZ(rows, x, y) + lift]);
  for (let j = 0; j + 1 < lines.length; j++) for (let i = 0; i < 2; i++) {
    const a = j * 3 + i, d = a + 3;
    faces.push([a, d, d + 1], [a, d + 1, a + 1]);
  }
  b.tris(color, kind, verts, faces);
}
const strip = (b, color, rows, x, width, top, bottom, lift, steps = 5) =>
  patch(b, color, rows, Array.from({ length: steps + 1 }, (_, i) => [x - width / 2, x + width / 2, top + ((bottom - top) * i) / steps]), lift);
const button = (b, color, rows, x, y, r = 0.007) => patch(b, color, rows, [[x - r / 2, x + r / 2, y + r], [x - r, x + r, y], [x - r / 2, x + r / 2, y - r]], 0.007);

// A square bar between two points (hanger arms and hooks).
function bar(b, color, kind, p, q, r) {
  const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
  const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); };
  const w = unit(d), u = unit(cross(w, Math.abs(w[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0])), v = cross(w, u);
  const end = (o) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, j]) => o.map((c, k) => c + u[k] * i * r + v[k] * j * r));
  const faces = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7]];
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; faces.push([i, j, j + 4], [i, j + 4, i + 4]); }
  b.tris(color, kind, [...end(p), ...end(q)], faces);
}

const WOOD = "#B78B5A", STEEL = "#C7CBD0";
function hook(b, railZ) {
  if (b.plain) { bar(b, STEEL, "metal", [0, -0.066, 0], [0, 0.015, railZ], 0.004); return; }
  const path = [[0, -0.078, 0], [0, -0.032, 0], [0, 0, railZ + 0.022], [0, 0.017, railZ + 0.015], [0, 0.023, railZ], [0, 0.017, railZ - 0.015], [0, 0, railZ - 0.022], [0, -0.012, railZ - 0.016]];
  for (let i = 0; i + 1 < path.length; i++) bar(b, STEEL, "metal", path[i], path[i + 1], 0.0035);
}
function shoulderHanger(b) {
  for (const s of [-1, 1]) {
    bar(b, WOOD, "wood", [0, -0.078, 0], [s * 0.1, -0.09, 0], 0.008);
    bar(b, WOOD, "wood", [s * 0.1, -0.09, 0], [s * 0.19, -0.125, 0], 0.008);
  }
}
function clipHanger(b) {
  bar(b, WOOD, "wood", [-0.18, -0.085, 0], [0.18, -0.085, 0], 0.008);
  for (const s of [-1, 1]) bar(b, STEEL, "metal", [s * 0.12, -0.08, 0.008], [s * 0.12, -0.125, 0.03], 0.012);
}

// The body of anything that hangs from the shoulders, down to `hem`.
function bodice(hem, { waist = 0.165, hemW = 0.19, hd = 0.032, fold = 0.009 } = {}) {
  return [
    { y: -0.066, hw: 0.19, hd: 0.014, drop: 0.055 },
    { y: -0.1, hw: 0.203, hd: hd - 0.004, drop: 0.048 },
    { y: -0.17, hw: 0.19, hd, drop: 0.02 },
    { y: -0.29, hw: 0.178, hd },
    { y: -0.45, hw: waist, hd: hd - 0.005, fold: fold * 0.6 },
    { y: (-0.45 + hem) / 2, hw: (waist + hemW) / 2, hd: hd - 0.003, fold: fold * 0.8 },
    { y: hem, hw: hemW, hd: hd - 0.004, fold },
  ];
}

// Sleeves hang from the shoulder ends, down the sides.
function sleeves(b, color, length, n, puff = 1) {
  const cuffW = length > 0.4 ? 0.027 : 0.038;
  for (const s of [-1, 1]) {
    const end = -0.12 - length;
    const rows = [
      { y: -0.112, x: s * 0.17, hw: 0.028, hd: 0.016 },
      { y: -0.17, x: s * 0.197, hw: 0.043 * puff, hd: 0.028 * puff },
      { y: (-0.17 + end) / 2, x: s * 0.213, hw: 0.038 * puff, hd: 0.024 * puff, z: 0.006, fold: 0.004, waves: 1.5 },
      { y: end, x: s * 0.215, hw: cuffW, hd: 0.017, z: 0.008 },
    ];
    loft(b, color, rows, n);
    strip(b, shade(color, 0.72), rows, s * 0.215, cuffW * 1.6, end + 0.028, end + 0.006, 0.004, 1);
  }
}

// An open neck: the shadow inside, and a collar or rib round it.
function neckline(b, rows, color, inside, { width = 0.062, depth = 0.05, collar = 0.013 } = {}) {
  const top = rows[0].y - 0.004, at = (w, d, t) => [w * Math.sqrt(1 - t * t), top - d * t];
  const lines = [0, 0.4, 0.7, 0.9, 1].map((t) => { const [w, y] = at(width, depth, t); return [-w, w, y]; });
  patch(b, inside, rows, lines, 0.005);
  for (const s of [-1, 1]) {
    const edge = [0, 0.4, 0.7, 0.9, 1].map((t) => {
      const [w, y] = at(width, depth, t), [wo, yo] = at(width + collar, depth + collar, t);
      return s < 0 ? [-wo, -w, (y + yo) / 2] : [w, wo, (y + yo) / 2];
    });
    patch(b, color, rows, edge, 0.007);
  }
}

function top(b, p, cut, n, hem) {
  const color = p.color, rows = bodice(hem);
  loft(b, color, rows, n);
  if (cut === "tee") sleeves(b, shade(color, 0.93), 0.19, n);
  else if (cut === "shirt") sleeves(b, shade(color, 0.93), 0.56, n);
  neckline(b, rows, shade(color, 0.74), shade(color, 0.38), cut === "sleeveless" ? { width: 0.075, depth: 0.085 } : {});
  if (cut === "shirt") {
    strip(b, shade(color, 0.82), rows, 0, 0.022, -0.125, hem + 0.012, 0.006);
    for (let y = -0.17; y > hem + 0.05; y -= 0.095) button(b, shade(color, 0.45), rows, 0, y);
    for (const s of [-1, 1]) patch(b, shade(color, 1.1), rows, [[s * 0.012 - 0.001, s * 0.012 + 0.001, -0.114], [Math.min(s * 0.012, s * 0.085), Math.max(s * 0.012, s * 0.085), -0.142], [s * 0.062 - 0.001, s * 0.062 + 0.001, -0.165]], 0.01);
  }
  strip(b, shade(color, 0.8), rows, 0, 0.27, hem + 0.022, hem + 0.008, 0.005, 1);
}

function jacket(b, p, under, n, hem) {
  const color = p.color, rows = bodice(hem, { waist: 0.185, hemW: 0.2, hd: 0.046, fold: 0.006 });
  loft(b, color, rows, n);
  sleeves(b, shade(color, 0.9), 0.57, n, 1.12);
  const inside = under ?? shade(color, 0.42);
  patch(b, inside, rows, [[-0.065, 0.065, -0.075], [-0.047, 0.047, -0.16], [-0.025, 0.025, -0.27], [-0.004, 0.004, -0.37]], 0.006);
  for (const s of [-1, 1]) {
    const x = (a, c) => [Math.min(s * a, s * c), Math.max(s * a, s * c)];
    patch(b, shade(color, 1.22), rows, [[...x(0.062, 0.078), -0.074], [...x(0.048, 0.112), -0.15], [...x(0.036, 0.07), -0.2], [...x(0.005, 0.009), -0.37]], 0.01);
    patch(b, shade(color, 0.7), rows, [[...x(0.06, 0.15), hem + 0.17], [...x(0.06, 0.15), hem + 0.156]], 0.006);
  }
  strip(b, shade(color, 0.55), rows, 0, 0.008, -0.37, hem + 0.004, 0.006);
  for (let y = -0.41; y > hem + 0.06; y -= 0.09) button(b, shade(color, 0.3), rows, 0.022, y, 0.009);
}

// Two legs from a waistband at `waist` to `hem`, on their own or below the hips.
function legs(b, color, waist, hem, n, leggings, z = 0) {
  const k = leggings ? 0.78 : 1, crotch = waist - 0.22;
  const hips = [
    { y: waist, hw: 0.15 * k, hd: 0.024 },
    { y: waist - 0.11, hw: 0.172 * k, hd: 0.028 },
    { y: crotch, hw: 0.17 * k, hd: 0.026 },
  ];
  for (const r of hips) r.z = z;
  loft(b, color, hips, n);
  for (const s of [-1, 1]) {
    const leg = [
      { y: crotch + 0.04, x: s * 0.084 * k, hw: 0.084 * k, hd: 0.025 },
      { y: (crotch + hem) / 2, x: s * 0.09 * k, hw: 0.068 * k, hd: 0.02, fold: 0.005, waves: 1 },
      { y: hem, x: s * 0.095 * k, hw: (leggings ? 0.045 : 0.06), hd: 0.015, fold: 0.004, waves: 1 },
    ];
    for (const r of leg) r.z = z;
    loft(b, color, leg, n);
    strip(b, shade(color, 0.78), leg, s * 0.095 * k, leggings ? 0.06 : 0.09, hem + 0.03, hem + 0.008, 0.004, 1);
  }
  patch(b, shade(color, 0.72), hips, [[-0.148 * k, 0.148 * k, waist - 0.004], [-0.152 * k, 0.152 * k, waist - 0.036]], 0.005);
  if (!leggings) {
    strip(b, shade(color, 0.68), hips, 0.006, 0.007, waist - 0.036, crotch + 0.03, 0.005);
    button(b, STEEL, hips, 0, waist - 0.02);
  }
}

function skirt(b, color, waist, hem, n, pencil, z = 0) {
  const rows = pencil
    ? [{ y: waist, hw: 0.14, hd: 0.022 }, { y: waist - 0.14, hw: 0.175, hd: 0.028 }, { y: hem, hw: 0.155, hd: 0.024 }]
    : [{ y: waist, hw: 0.14, hd: 0.022 }, { y: waist - 0.1, hw: 0.17, hd: 0.028, fold: 0.008 }, { y: (waist + hem) / 2 - 0.04, hw: 0.2, hd: 0.03, fold: 0.016 }, { y: hem, hw: 0.232, hd: 0.032, fold: 0.024 }];
  for (const r of rows) r.z = z;
  loft(b, color, rows, n);
  patch(b, shade(color, 0.72), rows, [[-0.138, 0.138, waist - 0.004], [-0.145, 0.145, waist - 0.035]], 0.006);
}

function dress(b, p, n, hem) {
  const color = p.color;
  const rows = [...bodice(-0.45, { waist: 0.138 }).slice(0, 5),
    { y: -0.56, hw: 0.168, hd: 0.03, fold: 0.008 },
    { y: -0.74, hw: 0.198, hd: 0.031, fold: 0.016 },
    { y: hem, hw: 0.226, hd: 0.032, fold: 0.025 }];
  loft(b, color, rows, n);
  if (!/halter/.test(p.id ?? "")) sleeves(b, shade(color, 0.93), /aodai|yukata|raincoat|doctor/.test(p.id ?? "") ? 0.55 : 0.14, n);
  neckline(b, rows, shade(color, 0.74), shade(color, 0.38), { width: 0.068, depth: 0.075 });
  patch(b, shade(color, 0.7), rows, [[-0.136, 0.136, -0.432], [-0.14, 0.14, -0.47]], 0.006);
}

/**
 * One hanger's worth of clothes. pieces: [{ slot, color, id }] (color "#rrggbb"). n: points round a
 * cross-section. railZ: where the rail is behind or at the hanger. plain: a background rail's version,
 * with no hanger, seams or buttons.
 * Returns [{ color, kind: "cloth"|"wood"|"metal", positions, indices }].
 */
export function garmentParts(pieces, { n = 24, railZ = -0.04, plain = false } = {}) {
  const b = builder(plain), small = Math.max(6, Math.round(n / 2));
  const by = (slot) => pieces.find((p) => p.slot === slot);
  const one = by("dress"), shirt = by("top"), outer = by("outer"), lower = by("bottom");
  const upper = outer || shirt;
  hook(b, railZ);
  if (!plain) {
    if (lower && !upper && !one) clipHanger(b);
    else shoulderHanger(b);
  }
  if (one) {
    if (cutOf(one) === "onepiece") {
      top(b, one, "tee", n, -0.56);
      legs(b, one.color, -0.5, -0.96, small, false);
    } else dress(b, one, n, -0.96);
  }
  if (lower && !one) {
    // Under something else the waist is set back and hidden behind it, and the rest shows below its hem.
    const cut = cutOf(lower), under = !!upper, back = under ? -0.03 : 0;
    if (cut === "skirt") skirt(b, lower.color, under ? -0.56 : -0.11, under ? -0.93 : -0.6, n, /pencil/.test(lower.id ?? ""), back);
    else {
      const waist = under ? -0.52 : -0.11;
      legs(b, lower.color, waist, cut === "shorts" ? waist - (under ? 0.32 : 0.42) : -0.96, under ? small : n, cut === "leggings", back);
    }
  }
  const cropped = /crop/.test(shirt?.id ?? "");
  if (outer) jacket(b, outer, shirt?.color, n, -0.74);
  else if (shirt && !one) top(b, shirt, cutOf(shirt), n, cropped ? -0.52 : -0.66);
  // Anything else (an accessory or legwear) hangs folded over its own hook.
  if (!one && !upper && !lower && pieces[0]) {
    loft(b, pieces[0].color, [{ y: -0.1, hw: 0.07, hd: 0.012 }, { y: -0.3, hw: 0.078, hd: 0.016, fold: 0.006 }, { y: -0.46, hw: 0.082, hd: 0.01, fold: 0.01 }], small);
  }
  return b.done();
}
