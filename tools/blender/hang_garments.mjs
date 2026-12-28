// Swaps the flat boxes on a story shop's clothes rails for modeled garments on hooks, using the same shapes
// as the clothes screens (src/sim3d/story/garmentShapes.js). story_thrift.py and story_mall.py run it after
// exporting; it can also be run by hand on their .glb:  node tools/blender/hang_garments.mjs <file.glb>
// Each garment joins the box's own cloth material, so the room draws no more meshes than before.
import { readFileSync, writeFileSync } from "node:fs";
import { garmentParts } from "../../src/sim3d/story/garmentShapes.js";

const file = process.argv[2];
const glb = readFileSync(file);
const jsonLength = glb.readUInt32LE(12);
const gltf = JSON.parse(glb.subarray(20, 20 + jsonLength).toString());
const bin = glb.subarray(28 + jsonLength);

const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const TYPES = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
function read(i) {
  const a = gltf.accessors[i], v = gltf.bufferViews[a.bufferView], T = TYPES[a.componentType], w = WIDTH[a.type];
  if (v.byteStride && v.byteStride !== w * T.BYTES_PER_ELEMENT) throw new Error("interleaved buffers are not handled");
  const at = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
  return Array.from(new T(bin.buffer.slice(at, at + a.count * w * T.BYTES_PER_ELEMENT)));
}

// The connected pieces of a mesh: triangles that share a corner position.
function pieces(positions, indices) {
  const ids = new Map(), parent = [];
  const find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  const node = (v) => {
    const key = [0, 1, 2].map((k) => positions[v * 3 + k].toFixed(4)).join();
    if (!ids.has(key)) { ids.set(key, parent.length); parent.push(parent.length); }
    return ids.get(key);
  };
  const tris = [];
  for (let t = 0; t < indices.length; t += 3) {
    const corners = indices.slice(t, t + 3), [a, b, c] = corners.map(node);
    parent[find(b)] = find(a); parent[find(c)] = find(a);
    tris.push({ corners, a });
  }
  const groups = new Map();
  for (const t of tris) { const k = find(t.a); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t.corners); }
  return [...groups.values()];
}

// A rail garment box: thin one way, shirt or coat wide the other, 0.7 to 1.15 m long.
function garmentBox(positions, tris) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const v of tris.flat()) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], positions[v * 3 + k]); max[k] = Math.max(max[k], positions[v * 3 + k]); }
  const [w, h, d] = max.map((m, k) => m - min[k]), thin = Math.min(w, d), wide = Math.max(w, d);
  const is = (t, u) => Math.abs(thin - t) < 0.005 && Math.abs(wide - u) < 0.005;
  if (h < 0.7 || h > 1.15 || !(is(0.05, 0.4) || is(0.08, 0.6))) return null;
  return { x: (min[0] + max[0]) / 2, z: (min[2] + max[2]) / 2, top: max[1], long: h > 0.9, thinX: w < d, mall: wide > 0.5 };
}

const cloth = new Map(), found = [];   // primitive -> its new geometry; the boxes taken out
let hardware = null;
for (const mesh of gltf.meshes) for (const prim of mesh.primitives) {
  const name = gltf.materials[prim.material]?.name ?? "";
  if (name === "S_metal" || (name === "S_frame" && !hardware)) hardware = prim;
  if (!/^S_c\d$/.test(name)) continue;
  const positions = read(prim.attributes.POSITION), indices = read(prim.indices);
  const keep = [];
  for (const tris of pieces(positions, indices)) {
    const box = garmentBox(positions, tris);
    if (box) found.push({ ...box, prim }); else keep.push(...tris.flat());
  }
  const out = { positions: [], normals: [], uvs: [], indices: [] };
  const remap = new Map(), normals = read(prim.attributes.NORMAL), uvs = read(prim.attributes.TEXCOORD_0);
  for (const v of keep) {
    if (!remap.has(v)) {
      remap.set(v, out.positions.length / 3);
      out.positions.push(...positions.slice(v * 3, v * 3 + 3)); out.normals.push(...normals.slice(v * 3, v * 3 + 3)); out.uvs.push(uvs[v * 2], uvs[v * 2 + 1]);
    }
    out.indices.push(remap.get(v));
  }
  cloth.set(prim, out);
}
if (!found.length) { console.log(`[hang_garments] no rail boxes in ${file}; left as it was`); process.exit(0); }

const metal = { positions: [], normals: [], uvs: [], indices: [] };
function add(to, part, x, y, z, yaw) {
  const c = Math.cos(yaw), s = Math.sin(yaw), base = to.positions.length / 3;
  const at = [], normal = [];
  for (let i = 0; i < part.positions.length; i += 3) {
    const [px, py, pz] = part.positions.slice(i, i + 3);
    at.push([x + px * c + pz * s, y + py, z - px * s + pz * c]); normal.push([0, 0, 0]);
  }
  for (let t = 0; t < part.indices.length; t += 3) {
    const [i, j, k] = part.indices.slice(t, t + 3);
    const u = at[j].map((v, a) => v - at[i][a]), w = at[k].map((v, a) => v - at[i][a]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    for (const v of [i, j, k]) for (let a = 0; a < 3; a++) normal[v][a] += n[a];
    to.indices.push(base + i, base + j, base + k);
  }
  at.forEach((p, i) => { const l = Math.hypot(...normal[i]) || 1; to.positions.push(...p); to.normals.push(...normal[i].map((v) => v / l)); to.uvs.push(0, 0); });
}
function hang(box, i, x, z, yaw) {
  const [slot, id] = box.long
    ? [["dress", "polkadress"], ["bottom", "tshirtjeans"]][i % 2]
    : [["top", "sweater"], ["top", "tshirtjeans"], ["outer", "blazer"], ["top", "workshirt"]][i % 4];
  // The garment's top sits 5 cm under the rail's underside, where the box's top was; the rail center is 6.6 cm above it.
  for (const part of garmentParts([{ slot, color: "#808080", id: `${id}:${slot}` }], { n: 10, railZ: 0, plain: true })) {
    add(part.kind === "cloth" ? cloth.get(box.prim) : metal, part, x, box.top + 0.066, z, yaw);
  }
}
// A thrift rail seen end on (running along x, at the back of the shop) shows its clothes face out, well spaced.
const faceOut = found.filter((b) => b.thinX && !b.mall).sort((a, b) => a.x - b.x);
const rest = found.filter((b) => !faceOut.includes(b));
if (faceOut.length) {
  const from = faceOut[0].x + 0.2, to = faceOut.at(-1).x - 0.2, n = Math.floor((to - from) / 0.46) + 1;
  for (let i = 0; i < n; i++) {
    const box = faceOut[Math.floor((i * (faceOut.length - 1)) / Math.max(1, n - 1))];
    hang({ ...box, long: false }, i, from + (i * (to - from)) / Math.max(1, n - 1), box.z, Math.PI); // the glTF's back wall is -z
  }
}
rest.forEach((box, i) => {
  if (!box.mall && i % 4 === 3) return; // a little air on a packed rail
  const wobble = ((i * 37) % 11 - 5) / 5; // -1..1, the same every run
  // A mall rail runs into the shop, its clothes facing the concourse; a thrift side rail's face down the room.
  hang(box, i, box.x, box.z, box.mall ? -Math.PI / 2 + wobble * 0.35 : wobble * 0.22);
});

// Put the new geometry in and repack the buffer.
const chunks = gltf.bufferViews.map((v) => bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength));
// Always a new accessor: the exporter shares one between parts that look alike.
function accessor(type, data, T, componentType) {
  const a = { type }, array = new T(data), w = WIDTH[type];
  chunks.push(Buffer.from(array.buffer));
  gltf.bufferViews.push({ buffer: 0, byteLength: array.byteLength, target: a.type === "SCALAR" ? 34963 : 34962 });
  Object.assign(a, { bufferView: gltf.bufferViews.length - 1, byteOffset: 0, componentType, count: array.length / w });
  if (a.type === "VEC3") {
    a.min = [0, 1, 2].map((k) => data.reduce((m, v, j) => (j % 3 === k ? Math.min(m, Math.fround(v)) : m), Infinity));
    a.max = [0, 1, 2].map((k) => data.reduce((m, v, j) => (j % 3 === k ? Math.max(m, Math.fround(v)) : m), -Infinity));
  }
  return gltf.accessors.push(a) - 1;
}
function replace(prim, g) {
  const big = g.positions.length / 3 > 65535;
  prim.attributes = {
    ...prim.attributes,
    POSITION: accessor("VEC3", g.positions, Float32Array, 5126),
    NORMAL: accessor("VEC3", g.normals, Float32Array, 5126),
    TEXCOORD_0: accessor("VEC2", g.uvs, Float32Array, 5126),
  };
  prim.indices = accessor("SCALAR", g.indices, big ? Uint32Array : Uint16Array, big ? 5125 : 5123);
}
for (const [prim, g] of cloth) replace(prim, g);
if (hardware) {
  const all = { positions: read(hardware.attributes.POSITION), normals: read(hardware.attributes.NORMAL), uvs: read(hardware.attributes.TEXCOORD_0), indices: read(hardware.indices) };
  const base = all.positions.length / 3;
  for (const i of metal.indices) all.indices.push(base + i);
  for (const k of ["positions", "normals", "uvs"]) for (const v of metal[k]) all[k].push(v);
  replace(hardware, all);
}
const prims = gltf.meshes.flatMap((m) => m.primitives);
if (gltf.animations || gltf.skins) throw new Error("a room model should not be animated");
const live = [...new Set(prims.flatMap((p) => [p.indices, ...Object.values(p.attributes)]))].sort((a, b) => a - b);
for (const p of prims) {
  p.indices = live.indexOf(p.indices);
  for (const k of Object.keys(p.attributes)) p.attributes[k] = live.indexOf(p.attributes[k]);
}
gltf.accessors = live.map((i) => gltf.accessors[i]);
const used = [...new Set([...gltf.accessors.map((a) => a.bufferView), ...(gltf.images ?? []).map((i) => i.bufferView)])].filter((v) => v !== undefined).sort((a, b) => a - b);
let offset = 0;
const body = [];
const views = used.map((v) => {
  const view = { ...gltf.bufferViews[v], byteOffset: offset }, pad = (4 - (chunks[v].length % 4)) % 4;
  body.push(chunks[v], Buffer.alloc(pad));
  offset += chunks[v].length + pad;
  return view;
});
for (const a of gltf.accessors) a.bufferView = used.indexOf(a.bufferView);
for (const i of gltf.images ?? []) if (i.bufferView !== undefined) i.bufferView = used.indexOf(i.bufferView);
gltf.bufferViews = views;
gltf.buffers = [{ byteLength: offset }];
let json = Buffer.from(JSON.stringify(gltf));
json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
const head = (...n) => Buffer.from(Uint32Array.from(n).buffer);
writeFileSync(file, Buffer.concat([head(0x46546c67, 2, 28 + json.length + offset), head(json.length, 0x4e4f534a), json, head(offset, 0x004e4942), ...body]));
console.log(`[hang_garments] ${found.length} rail boxes replaced, ${metal.indices.length / 3} hook triangles, bytes=${28 + json.length + offset}`);
