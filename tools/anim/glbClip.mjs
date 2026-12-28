// glbClip.mjs: reads a skinned glTF/GLB and evaluates one animation clip into world joint
// transforms, with no dependencies. Used by bakeClip.mjs to retarget CC0 clips (Quaternius
// Universal Animation Library, KayKit) onto this game's rig. Offline tool: nothing here ships.
import { readFileSync } from "node:fs";

export function readGlb(path) {
  const b = readFileSync(path);
  const jl = b.readUInt32LE(12), json = JSON.parse(b.subarray(20, 20 + jl).toString("utf8"));
  const bin = b.subarray(20 + jl + 8);
  const COMP = { 5120: [Int8Array, 1], 5121: [Uint8Array, 1], 5122: [Int16Array, 2], 5123: [Uint16Array, 2], 5125: [Uint32Array, 4], 5126: [Float32Array, 4] };
  const NUM = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  const acc = (i) => {
    const a = json.accessors[i], v = json.bufferViews[a.bufferView], [T, sz] = COMP[a.componentType], n = NUM[a.type];
    const off = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), stride = v.byteStride ?? n * sz, out = new Float32Array(a.count * n);
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) {
      const o = off + k * stride + c * sz;
      out[k * n + c] = T === Float32Array ? bin.readFloatLE(o) : T === Uint16Array ? bin.readUInt16LE(o) : T === Uint8Array ? bin.readUInt8(o) : T === Int16Array ? bin.readInt16LE(o) : bin.readUInt32LE(o);
    }
    return { data: out, n, count: a.count };
  };
  return { json, acc };
}

// ---- small matrix math (column-major 4x4) ----
const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
function fromTRS(t, q, s) {
  const [x, y, z, w] = q, [sx, sy, sz] = s;
  return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, t[0], t[1], t[2], 1];
}
function slerp(a, b, t) {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; const s = d < 0 ? -1 : 1; d *= s;
  if (d > 0.9995) { const o = a.map((v, i) => v + (s * b[i] - v) * t); const l = Math.hypot(...o); return o.map((v) => v / l); }
  const th = Math.acos(d), sn = Math.sin(th), wa = Math.sin((1 - t) * th) / sn, wb = Math.sin(t * th) / sn * s;
  return a.map((v, i) => v * wa + b[i] * wb);
}
const lerp3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** Sample a channel track at time t. */
function sample(times, vals, n, t, isQuat) {
  const N = times.length;
  if (t <= times[0]) return Array.from(vals.slice(0, n));
  if (t >= times[N - 1]) return Array.from(vals.slice((N - 1) * n, N * n));
  let i = 0; while (times[i + 1] < t) i++;
  const u = (t - times[i]) / (times[i + 1] - times[i]), a = Array.from(vals.slice(i * n, i * n + n)), b = Array.from(vals.slice((i + 1) * n, (i + 1) * n + n));
  return isQuat ? slerp(a, b, u) : lerp3(a, b, u);
}

/** World position of every node at each sampled frame: { names, duration, frames: [{ name: [x,y,z] }] }. */
export function clipWorld(path, clipName, fps = 30) {
  const { json, acc } = readGlb(path), N = json.nodes;
  const anim = json.animations.find((a) => a.name === clipName);
  if (!anim) throw new Error(`no clip ${clipName}; have ${json.animations.map((a) => a.name).join(", ")}`);
  const tracks = {};
  let duration = 0;
  for (const ch of anim.channels) {
    const s = anim.samplers[ch.sampler], times = acc(s.input).data, out = acc(s.output);
    duration = Math.max(duration, times[times.length - 1]);
    (tracks[ch.target.node] ??= {})[ch.target.path] = { times, vals: out.data, n: out.n };
  }
  const parent = new Array(N.length).fill(-1);
  N.forEach((n, i) => (n.children ?? []).forEach((c) => (parent[c] = i)));
  const order = []; const seen = new Set();
  const visit = (i) => { if (seen.has(i)) return; if (parent[i] >= 0) visit(parent[i]); seen.add(i); order.push(i); };
  N.forEach((_, i) => visit(i));
  const frames = [], count = Math.max(1, Math.round(duration * fps));
  for (let f = 0; f < count; f++) {
    const t = (f / count) * duration, W = new Array(N.length), out = {}, rot = {};
    for (const i of order) {
      const n = N[i], tr = tracks[i] ?? {};
      const T = tr.translation ? sample(tr.translation.times, tr.translation.vals, 3, t, false) : (n.translation ?? [0, 0, 0]);
      const Q = tr.rotation ? sample(tr.rotation.times, tr.rotation.vals, 4, t, true) : (n.rotation ?? [0, 0, 0, 1]);
      const S = tr.scale ? sample(tr.scale.times, tr.scale.vals, 3, t, false) : (n.scale ?? [1, 1, 1]);
      const L = fromTRS(T, Q, S);
      W[i] = parent[i] >= 0 ? mul(W[parent[i]], L) : L;
      out[n.name] = [W[i][12], W[i][13], W[i][14]];
      rot[n.name] = [W[i][0], W[i][1], W[i][2], W[i][4], W[i][5], W[i][6], W[i][8], W[i][9], W[i][10]];
    }
    frames.push({ p: out, r: rot });
  }
  return { duration, frames, names: json.animations.map((a) => a.name) };
}
