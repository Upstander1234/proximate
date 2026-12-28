// _glbBounds.mjs: measure a .glb's real bounding box without a renderer, so a check can hold a
// model against the figures the game's own modules assume. Only the JSON chunk is needed: every
// POSITION accessor carries its own min and max, and the node hierarchy carries the transforms
// above it. The eight corners of each accessor's box are pushed through that chain, which is
// exact for the axis-aligned boxes these models are built from.
//
// Shared by verifyWalkUpProps.mjs (the furniture fit) and verifyStairChair.mjs (the chair's own
// dimensions), which is why it is here and not copied into both.
import { readFileSync } from "node:fs";

function glbJson(url) {
  const buf = readFileSync(url);
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error("not a glb");
  let off = 12, json = null;
  while (off < buf.length) {
    const len = buf.readUInt32LE(off), type = buf.readUInt32LE(off + 4);
    if (type === 0x4e4f534a) json = JSON.parse(buf.slice(off + 8, off + 8 + len).toString("utf8"));
    off += 8 + len + ((4 - (len % 4)) % 4);
  }
  if (!json) throw new Error("no json chunk");
  return json;
}
const mul = (a, b) => {   // column-major 4x4, as glTF stores them
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
    o[c * 4 + r] = s;
  }
  return o;
};
function trs(n) {
  if (n.matrix) return n.matrix.slice();
  const [tx, ty, tz] = n.translation ?? [0, 0, 0];
  const [qx, qy, qz, qw] = n.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = n.scale ?? [1, 1, 1];
  const x2 = qx + qx, y2 = qy + qy, z2 = qz + qz;
  const xx = qx * x2, xy = qx * y2, xz = qx * z2, yy = qy * y2, yz = qy * z2, zz = qz * z2;
  const wx = qw * x2, wy = qw * y2, wz = qw * z2;
  return [
    (1 - (yy + zz)) * sx, (xy + wz) * sx, (xz - wy) * sx, 0,
    (xy - wz) * sy, (1 - (xx + zz)) * sy, (yz + wx) * sy, 0,
    (xz + wy) * sz, (yz - wx) * sz, (1 - (xx + yy)) * sz, 0,
    tx, ty, tz, 1,
  ];
}
const at = (m, p) => [
  m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
  m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
  m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
];
export function boundsOf(path) {
  const g = glbJson(path);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  const walk = (i, parent) => {
    const n = g.nodes[i], m = mul(parent, trs(n));
    if (n.mesh != null) for (const prim of g.meshes[n.mesh].primitives) {
      const a = g.accessors[prim.attributes.POSITION];
      if (!a?.min) continue;
      for (let k = 0; k < 8; k++) {
        const w = at(m, [k & 1 ? a.max[0] : a.min[0], k & 2 ? a.max[1] : a.min[1], k & 4 ? a.max[2] : a.min[2]]);
        for (let d = 0; d < 3; d++) { if (w[d] < lo[d]) lo[d] = w[d]; if (w[d] > hi[d]) hi[d] = w[d]; }
      }
    }
    for (const c of n.children ?? []) walk(c, m);
  };
  for (const s of g.scenes[g.scene ?? 0].nodes) walk(s, [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
  return { ext: [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]], lo, hi };
}
export const extentOf = (path) => boundsOf(path).ext;

/**
 * Every named node's own world bounding box, for a model whose nodes are what the game drives.
 * A node with no mesh of its own is left out; the name is the one the exporter wrote.
 */
export function nodeBounds(path) {
  const g = glbJson(path);
  const out = new Map();
  const walk = (i, parent) => {
    const n = g.nodes[i], m = mul(parent, trs(n));
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    if (n.mesh != null) for (const prim of g.meshes[n.mesh].primitives) {
      const a = g.accessors[prim.attributes.POSITION];
      if (!a?.min) continue;
      for (let k = 0; k < 8; k++) {
        const w = at(m, [k & 1 ? a.max[0] : a.min[0], k & 2 ? a.max[1] : a.min[1], k & 4 ? a.max[2] : a.min[2]]);
        for (let d = 0; d < 3; d++) { if (w[d] < lo[d]) lo[d] = w[d]; if (w[d] > hi[d]) hi[d] = w[d]; }
      }
      out.set(n.name, { lo, hi, ext: [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]],
        origin: [m[12], m[13], m[14]] });
    }
    for (const c of n.children ?? []) walk(c, m);
  };
  for (const s of g.scenes[g.scene ?? 0].nodes) walk(s, [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
  return out;
}

/**
 * Every triangle of a model, in the model's own world space, as [a, b, c] points. Reads the binary
 * chunk, so it is only for a check that needs the surface itself and not just the box around it.
 */
export function trianglesOf(path) {
  const buf = readFileSync(path), g = glbJson(path);
  const binAt = 20 + buf.readUInt32LE(12) + 8;   // header, JSON chunk, then the BIN chunk's own header
  const read = (i) => {
    const a = g.accessors[i], v = g.bufferViews[a.bufferView];
    const n = a.type === "VEC3" ? 3 : 1;
    const [size, get] = { 5121: [1, "readUInt8"], 5123: [2, "readUInt16LE"], 5125: [4, "readUInt32LE"], 5126: [4, "readFloatLE"] }[a.componentType];
    const stride = v.byteStride ?? size * n, start = binAt + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return Array.from({ length: a.count }, (_, k) => Array.from({ length: n }, (_, c) => buf[get](start + k * stride + c * size)));
  };
  const out = [];
  const walk = (i, parent) => {
    const n = g.nodes[i], m = mul(parent, trs(n));
    if (n.mesh != null) for (const prim of g.meshes[n.mesh].primitives) {
      const pos = read(prim.attributes.POSITION).map((p) => at(m, p));
      const idx = prim.indices != null ? read(prim.indices).map((x) => x[0]) : pos.map((_, k) => k);
      for (let k = 0; k + 2 < idx.length; k += 3) out.push([pos[idx[k]], pos[idx[k + 1]], pos[idx[k + 2]]]);
    }
    for (const c of n.children ?? []) walk(c, m);
  };
  for (const s of g.scenes[g.scene ?? 0].nodes) walk(s, [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
  return out;
}
