// verifyAccessories.mjs: the 3D accessories and legwear (src/sim3d/people/accessoryShapes.js) built on the
// player models themselves, and the wardrobe rules that choose them (life/lifeLook.js). No browser.
//   node src/scripts/verifyAccessories.mjs
import fs from "node:fs";
import { ACCESSORIES, measureBody, buildAccessory } from "../sim3d/people/accessoryShapes.js";
import { accessoriesFromWardrobe, lifeLook } from "../sim3d/life/lifeLook.js";

const root = new URL("../../", import.meta.url);
let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) pass++; else { fail++; console.log("FAIL", msg); } };

// Every id the 2D shop sells or a uniform issues in the accessory and legwear slots has a 3D model.
const index = JSON.parse(fs.readFileSync(new URL("public/avatars/wardrobe/index.json", root)));
const ids2d = index.items.filter((i) => /^underwear__(acc|legwear)_/.test(i.id)).map((i) => i.id.slice("underwear__".length).split(":")[0]);
for (const id of ids2d) ok(Object.hasOwn(ACCESSORIES, id), `${id} has a 3D model`);

const worn = { acc_face: { id: "underwear__acc_rectglasses:acc_face" }, legwear: { id: "underwear__legwear_tights:legwear", main: "#402030" }, acc_neck: { id: "parka:acc_neck" } };
ok(JSON.stringify(accessoriesFromWardrobe(worn)) === JSON.stringify([{ id: "legwear_tights", color: "#402030" }, { id: "acc_rectglasses" }]),
  "the wardrobe's pieces, with their colors; an outfit's own art is left to the outfit");
ok(accessoriesFromWardrobe(worn, { onShift: true }).map((a) => a.id).join() === "acc_rectglasses", "on shift the glasses stay and the tights do not");
ok(lifeLook({ avatar: { wardrobe: worn } }, { outfit: "tshirtjeans" }).accessories.length === 2, "lifeLook carries them");

function body(sex) {
  const b = fs.readFileSync(new URL(`public/models/player_${sex}.glb`, root));
  const len = b.readUInt32LE(12), json = JSON.parse(b.subarray(20, 20 + len).toString("utf8")), bin = b.subarray(20 + len + 8);
  const read = (i) => {
    const a = json.accessors[i], v = json.bufferViews[a.bufferView];
    const n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], T = { 5126: Float32Array, 5123: Uint16Array, 5121: Uint8Array, 5125: Uint32Array }[a.componentType];
    const stride = v.byteStride ? v.byteStride / T.BYTES_PER_ELEMENT : n, off = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const all = new T(bin.buffer.slice(off, off + ((a.count - 1) * stride + n) * T.BYTES_PER_ELEMENT));
    const div = a.normalized ? (a.componentType === 5121 ? 255 : 65535) : 1;
    const out = [];
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out.push(all[k * stride + c] / div);
    return out;
  };
  const prim = (name) => json.meshes[json.nodes.find((n) => n.name === name).mesh].primitives[0];
  const data = (name) => {
    const p = prim(name).attributes;
    return { positions: read(p.POSITION), normals: read(p.NORMAL), joints: read(p.JOINTS_0), weights: read(p.WEIGHTS_0), indices: read(prim(name).indices) };
  };
  const bones = json.skins[0].joints.map((j) => json.nodes[j].name);
  return measureBody({ body: data("body"), bones, eyes: data("eyes").positions, garments: [data("base_0"), data("base_1")], under: [data("base_0"), data("base_1")] });
}

for (const sex of ["f", "m"]) {
  const m = body(sex);
  ok(m.H > 1.5 && m.H < 2, `${sex}: a person's height (${m.H.toFixed(2)} m)`);
  // Legwear ends in a straight hem.
  const hem = Math.max(...buildAccessory("legwear_thighhighs", m)[0].positions.filter((_, i) => i % 3 === 1));
  ok(Math.abs(hem - 0.405 * m.H) < 0.003, `${sex}: the stocking tops are level (${hem.toFixed(3)} m)`);
  for (const id of Object.keys(ACCESSORIES)) {
    const parts = buildAccessory(id, m);
    ok(parts.length > 0, `${sex} ${id}: something is built`);
    let finite = true, skinned = true;
    const lo = [9, 9, 9], hi = [-9, -9, -9];
    for (const p of parts) {
      const n = p.positions.length / 3;
      finite &&= p.positions.every(Number.isFinite) && p.normals.every(Number.isFinite) && p.indices.every((i) => i >= 0 && i < n);
      for (let v = 0; v < n; v++) {
        const w = p.weights.slice(4 * v, 4 * v + 4).reduce((a, b) => a + b, 0);
        skinned &&= Math.abs(w - 1) < 0.02 && p.joints.slice(4 * v, 4 * v + 4).every((j) => j >= 0 && j < 17);
        for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], p.positions[3 * v + c]); hi[c] = Math.max(hi[c], p.positions[3 * v + c]); }
      }
    }
    ok(finite, `${sex} ${id}: numbers and indices are sound`);
    ok(skinned, `${sex} ${id}: every vertex is skinned to the rig`);
    const size = hi.map((x, c) => x - lo[c]);
    const inside = (y0, y1) => lo[1] >= y0 * m.H - 0.02 && hi[1] <= y1 * m.H + 0.03;
    const at = /glasses|goggles|hairclips|patrolcap/.test(id) ? inside(0.9, 1) : /studs|hoops|plugs/.test(id) ? inside(0.87, 0.95)
      : /choker/.test(id) ? inside(0.8, 0.88) : /belt|fanny|navel/.test(id) ? inside(0.48, 0.66) : /legwear/.test(id) ? inside(0, 0.62) : true;
    ok(at, `${sex} ${id}: worn where it belongs (${lo[1].toFixed(2)} to ${hi[1].toFixed(2)} m)`);
    if (/glasses/.test(id)) ok(size[0] > 0.12 && size[0] < 0.19, `${sex} ${id}: ${(size[0] * 100).toFixed(1)} cm across`);
    if (id === "acc_hoops") ok(size[1] > 0.025 && size[1] < 0.045, `${sex} hoops: ${(size[1] * 100).toFixed(1)} cm`);
    if (id === "acc_leatherbelt") ok(size[0] > 0.24 && size[0] < 0.46 && size[1] < 0.07, `${sex} belt: ${(size[0] * 100).toFixed(0)} cm wide, ${(size[1] * 100).toFixed(1)} cm deep`);
    if (id === "acc_watch") ok(Math.max(...size) < 0.12, `${sex} watch: stays on the wrist (${(Math.max(...size) * 100).toFixed(1)} cm)`);
  }
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
