// verifyPlayerOutfit.mjs: the player outfits in their own files (tools/blender/outfit_files.py,
// src/sim3d/people/playerOutfit.js) and what Zero-To-Hero dresses the 3D body in (src/sim3d/life/lifeLook.js).
// Reads the .glb files themselves (no browser): every outfit file for both bodies, skinned to the player's rig
// with the body's shape keys; the player models' hide2 cover mask; the id lists; the wardrobe and uniform rules.
//   node src/scripts/verifyPlayerOutfit.mjs
import fs from "node:fs";
import { MORE_OUTFITS, MORE_INDEX, BASE_OUTFITS, SAME_AS, CARRIED, HIDES_HAIR, coversMore, coverBits, hasOutfit3d, boneRemap } from "../sim3d/people/outfitIds.js";
import { outfitFromWardrobe, uniformFor, lifeLook, withLook3d, UNIFORM_3D } from "../sim3d/life/lifeLook.js";
import { JOBS } from "../campaign/life.js";
import { splitUpper } from "../sim3d/people/undershirt.js";

const root = new URL("../../", import.meta.url);
let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) pass++; else { fail++; console.log("FAIL", msg); } };

// A .glb's JSON and binary chunks, and an accessor read as plain numbers.
function glb(path) {
  const b = fs.readFileSync(path);
  const jsonLen = b.readUInt32LE(12);
  const json = JSON.parse(b.subarray(20, 20 + jsonLen).toString("utf8"));
  const bin = b.subarray(20 + jsonLen + 8);
  const read = (i) => {
    const a = json.accessors[i], v = json.bufferViews[a.bufferView];
    const n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    const T = { 5126: Float32Array, 5123: Uint16Array, 5121: Uint8Array, 5125: Uint32Array }[a.componentType];
    const off = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const stride = v.byteStride ? v.byteStride / T.BYTES_PER_ELEMENT : n;
    const all = new T(bin.buffer, bin.byteOffset + off, (a.count - 1) * stride + n);
    const out = [];
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out.push(all[k * stride + c]);
    return out;
  };
  return { json, read, size: b.length };
}
const LIMIT = 25 * 1024 * 1024; // Cloudflare's limit for one file

// 1. The id list is outfits_more.json's order (the bit order of hide2).
const spec = JSON.parse(fs.readFileSync(new URL("tools/blender/outfits_more.json", root)));
const specIds = Object.keys(spec).filter((k) => !k.startsWith("_"));
ok(JSON.stringify(specIds) === JSON.stringify(MORE_OUTFITS.map(([id]) => id)), "MORE_OUTFITS is outfits_more.json's order");
ok(specIds.length - CARRIED.size <= 48, "hide2 holds 48 outfits");
for (const id of specIds) ok((spec[id].cover === "file") === CARRIED.has(id), `${id}: CARRIED_OUTFITS matches the spec's "cover"`);
for (const id of specIds) ok(!!spec[id].hidesHair === HIDES_HAIR.has(id), `${id}: HIDES_HAIR matches the spec's "hidesHair"`);
ok(coverBits(Buffer.from([0b10000001, 0b10]).toString("base64"))(7) === 1 && coverBits(Buffer.from([1, 2]).toString("base64"))(8) === 0, "a carried mask reads bit by bit");
for (const [id, label] of MORE_OUTFITS) {
  if (!SAME_AS[id]) ok(spec[id].label === label, `${id}: label matches the spec`);
  ok(!/\u2014/.test(label), `${id}: no em dash in the label`);
  ok(!BASE_OUTFITS.includes(id), `${id}: not also built into the player model`);
}
for (const [id, same] of Object.entries(SAME_AS)) ok(MORE_INDEX.has(id) && MORE_INDEX.has(same), `${id} stands for ${same}`);

// 2. The mask bits.
ok(coversMore(1 << 5, 0, 5) === 1 && coversMore(1 << 5, 0, 4) === 0, "bit j of u for j < 24");
ok(coversMore(0, 1 << 3, 27) === 1 && coversMore(0, 1 << 3, 26) === 0, "bit j - 24 of v for j >= 24");
ok(coversMore((1 << 24) - 1, 0, 23) === 1, "u holds 24 exact bits");
// Skin weights follow bones by name, whatever order each file lists them in.
const remap = boneRemap([{ name: "Hips", index: 0 }, { name: "Head", index: 1 }, { name: "Hand_L", index: 2 }],
  [{ name: "Head", index: 4 }, { name: "Hips", index: 0 }, { name: "Hand_L", index: 9 }]);
ok(JSON.stringify(remap) === "[0,4,9]", "bones are matched by name");
ok(boneRemap([{ name: "Tail", index: 0 }], [{ name: "Hips", index: 0 }])[0] === -1, "an unknown bone is marked");

// 3. Every outfit file, both bodies.
for (const sex of ["f", "m"]) {
  const player = glb(new URL(`public/models/player_${sex}.glb`, root));
  const playerSkin = player.json.skins[0].joints.map((j) => player.json.nodes[j].name);
  const bodyNode = player.json.nodes.find((n) => n.name === "body");
  const bodyMesh = player.json.meshes[bodyNode.mesh];
  const keys = bodyMesh.extras?.targetNames ?? [];
  ok(player.size < LIMIT, `player_${sex}.glb under 25 MiB (${(player.size / 1048576).toFixed(1)} MiB)`);
  for (const [id] of MORE_OUTFITS) {
    const path = new URL(`public/models/player_${sex}_outfit_${id}.glb`, root);
    if (!fs.existsSync(path)) { ok(false, `player_${sex}_outfit_${id}.glb exists`); continue; }
    const f = glb(path);
    ok(f.size < 4 * 1024 * 1024, `${sex} ${id}: small (${(f.size / 1048576).toFixed(1)} MiB)`);
    const parts = spec[id].parts.length + spec[id].parts.filter((p) => p.hood).length;
    const meshes = f.json.nodes.filter((n) => n.mesh != null);
    ok(meshes.length === parts, `${sex} ${id}: ${parts} garments (${meshes.length})`);
    ok(meshes.every((n) => /^G_[a-z0-9]+_(\d+|hood)$/.test(n.name) && n.name.startsWith(`G_${id}_`)), `${sex} ${id}: garments named G_${id}_<i>`);
    ok(meshes.every((n) => n.skin != null), `${sex} ${id}: every garment is skinned`);
    const skin = f.json.skins[0].joints.map((j) => f.json.nodes[j].name);
    ok(skin.every((n) => playerSkin.includes(n)), `${sex} ${id}: its bones are the player's`);
    for (const n of meshes) {
      const m = f.json.meshes[n.mesh];
      const pr = m.primitives[0];
      ok(pr.attributes.JOINTS_0 != null && pr.attributes.WEIGHTS_0 != null && pr.attributes.TEXCOORD_0 != null, `${sex} ${n.name}: weights and UVs`);
      ok(JSON.stringify(m.extras?.targetNames ?? []) === JSON.stringify(keys) && (pr.targets?.length ?? 0) === keys.length, `${sex} ${n.name}: the body's shape keys`);
      const mat = f.json.materials[pr.material];
      ok(mat?.name?.startsWith(`G_${id}_`) && mat.pbrMetallicRoughness?.baseColorTexture != null, `${sex} ${n.name}: a painted material of its outfit`);
      // Weights sum to one, so the garment bends with the skin.
      const w = f.read(pr.attributes.WEIGHTS_0);
      let bad = 0;
      for (let k = 0; k < w.length; k += 4) if (Math.abs(w[k] + w[k + 1] + w[k + 2] + w[k + 3] - 1) > 0.02) bad++;
      ok(bad === 0, `${sex} ${n.name}: weights sum to 1 (${bad} off)`);
    }
  }

  // 4. The player model keeps what it had and gains hide2 (TEXCOORD_2) on the body and the base layer.
  for (const name of ["body", "base_0", "base_1"]) {
    const node = player.json.nodes.find((n) => n.name === name);
    if (!node) { ok(name !== "body", `player_${sex}: ${name}`); continue; }
    const pr = player.json.meshes[node.mesh].primitives[0];
    ok(pr.attributes.TEXCOORD_1 != null, `player_${sex} ${name}: the old cover mask (uv2)`);
    ok(pr.attributes.TEXCOORD_2 != null, `player_${sex} ${name}: hide2 (uv3)`);
  }
  for (const id of BASE_OUTFITS) ok(player.json.nodes.some((n) => n.name?.startsWith(`G_${id}_`)), `player_${sex}: built-in ${id} still there`);
  const bodyPr = bodyMesh.primitives[0];
  if (bodyPr.attributes.TEXCOORD_2 == null) continue;
  const hide = player.read(bodyPr.attributes.TEXCOORD_2), pos = player.read(bodyPr.attributes.POSITION);
  const count = (j) => { let c = 0; for (let k = 0; k < hide.length; k += 2) c += coversMore(hide[k], hide[k + 1], j); return c; };
  const n = hide.length / 2;
  for (const [id] of MORE_OUTFITS) if (!CARRIED.has(id)) { const c = count(MORE_INDEX.get(id)); ok(c > 0 && c < n, `player_${sex}: ${id} covers some skin (${c} of ${n})`); }
  // A carried mask is one bit per vertex in the player model's order, so a re-exported player model makes it
  // stale: the skin it hides must lie within the garments' height, and none of the head.
  const span = (a) => { let lo = Infinity, hi = -Infinity; for (let k = 1; k < a.length; k += 3) { lo = Math.min(lo, a[k]); hi = Math.max(hi, a[k]); } return [lo, hi]; };
  for (const id of CARRIED) {
    const f = glb(new URL(`public/models/player_${sex}_outfit_${id}.glb`, root));
    const cover = f.json.nodes.map((q) => q.extras?.cover).find(Boolean);
    ok(!!cover, `${sex} ${id}: carries its cover mask`);
    if (!cover) continue;
    const garments = f.json.nodes.filter((q) => q.mesh != null).map((q) => span(f.read(f.json.meshes[q.mesh].primitives[0].attributes.POSITION)));
    const lo = Math.min(...garments.map((g) => g[0])), hi = Math.max(...garments.map((g) => g[1]));
    for (const name of ["body", "base_0", "base_1"]) {
      const node = player.json.nodes.find((q) => q.name === name);
      const at = player.read(player.json.meshes[node.mesh].primitives[0].attributes.POSITION);
      ok(Buffer.from(cover[name] ?? "", "base64").length === Math.ceil(at.length / 24), `${sex} ${id}: one bit per vertex of ${name}`);
      const on = coverBits(cover[name] ?? "");
      let c = 0, out = 0;
      for (let k = 0; k < at.length / 3; k++) if (on(k)) { c++; if (at[3 * k + 1] < lo - 0.04 || at[3 * k + 1] > hi + 0.04) out++; }
      if (name === "body") ok(c > 0 && c < at.length / 3, `${sex} ${id}: covers some skin (${c})`);
      ok(out === 0, `${sex} ${id}: hides only ${name} skin its garments reach (${out} outside)`);
    }
  }
  // Swimwear stays in the hide2 mask but drops the whole base layer through a mask in its own file.
  const swim = glb(new URL(`public/models/player_${sex}_outfit_bikini.glb`, root)).json.nodes.map((q) => q.extras?.cover).find(Boolean);
  for (const name of ["base_0", "base_1"]) {
    const node = player.json.nodes.find((q) => q.name === name);
    const verts = player.read(player.json.meshes[node.mesh].primitives[0].attributes.POSITION).length / 3;
    const on = swim && coverBits(swim[name]);
    ok(!!on && Array.from({ length: verts }, (_, k) => on(k)).every(Boolean), `player_${sex}: no ${name} under the bikini`);
  }
  ok(count(MORE_INDEX.get("bikini")) < count(MORE_INDEX.get("turnoutq")) / 3, `player_${sex}: a bikini covers far less than turnout gear`);
  ok(count(MORE_INDEX.get("tornshorts")) < count(MORE_INDEX.get("blazer")), `player_${sex}: shorts and a tee cover less than a blazer and slacks`);
  // The face is never covered (y is up in glTF; the head is the top eighth).
  let top = -Infinity; for (let k = 1; k < pos.length; k += 3) top = Math.max(top, pos[k]);
  let face = 0;
  for (let k = 0; k < n; k++) if (pos[3 * k + 1] > top - 0.15 && (Math.round(hide[2 * k]) || Math.round(hide[2 * k + 1]))) face++;
  ok(face === 0, `player_${sex}: no outfit hides the head (${face})`);
}

// 4b. The camisole (base_0) never shows through a closed neckline: it stood proud of the T-shirt beside the
// bust as two dark patches. Under an open one, some of it stays (tools/blender/underlayer.py).
const builtIn = JSON.parse(fs.readFileSync(new URL("tools/blender/outfits.json", root)));
for (const sex of ["f", "m"]) {
  const player = glb(new URL(`public/models/player_${sex}.glb`, root));
  const node = player.json.nodes.find((n) => n.name === "base_0");
  const uv = player.read(player.json.meshes[node.mesh].primitives[0].attributes.TEXCOORD_1);
  BASE_OUTFITS.forEach((id, k) => {
    const neck = builtIn[id].parts.find((part) => part.kind === "top").neck ?? "crew";
    let shown = 0;
    for (let i = 0; i < uv.length; i += 2) if (!((Math.round(uv[i]) >> k) & 1)) shown++;
    if (neck === "crew" || neck === "boat") ok(shown === 0, `player_${sex}: ${id} hides the whole camisole (${shown} points left)`);
    else ok(shown > 0, `player_${sex}: ${id} keeps the camisole at its open neck`);
  });
}

// 5. What Zero-To-Hero wears.
ok(outfitFromWardrobe({ top: { id: "breton:top" }, bottom: { id: "breton:bottom" } }) === "breton", "a built-in outfit from the wardrobe");
ok(outfitFromWardrobe({ outer: { id: "blazer:outer" }, top: { id: "blazer__inner:top" } }) === "blazer", "the outer layer names the outfit");
ok(outfitFromWardrobe({ dress: { id: "cheongsam:dress" } }) === "cheongsam", "a dress");
ok(outfitFromWardrobe({ underwear: { id: "underwear:underwear" } }) === null, "underwear alone is no outfit");
ok(outfitFromWardrobe({ top: { id: "underwear__acc_scarf:acc_neck" } }) === null, "a drawing-only piece falls back");
ok(outfitFromWardrobe({ top: { id: "leather:top" }, bottom: { id: "leather:bottom" } }) === "leather", "the leather jacket");
ok(outfitFromWardrobe({ outer: { id: "doctor:outer" }, top: { id: "doctor__inner:top" } }) === "doctor", "the doctor's coat from the wardrobe");
ok(outfitFromWardrobe(undefined) === null, "no wardrobe");
const jobUniforms = new Set(Object.values(JOBS).map((j) => j.uniform).filter(Boolean));
for (const [k, v] of Object.entries(UNIFORM_3D)) ok(jobUniforms.has(k) && hasOutfit3d(v), `uniform ${k} -> ${v}`);
for (const [id, job] of Object.entries(JOBS)) {
  const u = uniformFor(id);
  if (job.uniform) ok(u != null && hasOutfit3d(u), `job ${id} (${job.uniform}) has 3D work clothes`);
  else ok(u == null || id === "lifeguard", `job ${id} wears your own`);
}
ok(uniformFor("lifeguard") === "lifeguard", "the pool job wears the lifeguard outfit");
const base = { body: "f", hair: "braid", outfit: "tshirtjeans", shapes: {}, height: 1 };
const g0 = { life: { onShift: null }, avatar: { wardrobe: { dress: { id: "greenwrap:dress" } }, look3d: { ...base, body: "m", outfit: "hoodie" } } };
ok(lifeLook(g0, base).outfit === "greenwrap" && lifeLook(g0, base).body === "m", "off duty: the save's body in the worn wardrobe");
const job = Object.entries(JOBS).find(([, j]) => j.uniform === "edTech")[0];
ok(lifeLook({ ...g0, life: { onShift: { jobId: job } } }, base).outfit === "scrubs", "on an ED tech shift: scrubs");
ok(lifeLook({ life: {}, avatar: { look3d: { ...base, outfit: "yukata" } } }, base).outfit === "yukata", "no wardrobe: the character's own outfit");
ok(lifeLook({}, base).outfit === "tshirtjeans", "no save look: the browser default");
const g1 = withLook3d({ money: 5 }, { ...base }, () => ({ wardrobe: {} }));
ok(g1.avatar.look3d.hair === "braid" && g1.avatar.wardrobe && g1.money === 5, "a 3D character is kept on the save's avatar");
const g2 = withLook3d(g0, { ...base, hair: "bob" });
ok(g2.avatar.wardrobe === g0.avatar.wardrobe && g2.avatar.look3d.hair === "bob" && g0.avatar.look3d.hair === "braid", "setting the look keeps the 2D avatar and does not change the old state");

// 6. First person draws the skin in a uniform's open neck as an undershirt (people/undershirt.js).
for (const sex of ["f", "m"]) {
  const player = glb(new URL(`public/models/player_${sex}.glb`, root));
  const pr = player.json.meshes[player.json.nodes.find((n) => n.name === "body").mesh].primitives[0];
  const at = player.read(pr.attributes.POSITION), bone = player.read(pr.attributes.JOINTS_0), w = player.read(pr.attributes.WEIGHTS_0);
  const names = player.json.skins[0].joints.map((j) => player.json.nodes[j].name);
  const full = player.read(pr.indices);
  const weight = (v, re) => { let sum = 0; for (let i = 4 * v; i < 4 * v + 4; i++) if (w[i] > 0 && re.test(names[bone[i]])) sum += w[i]; return sum; };
  const worn = (hidden) => { const out = []; for (let t = 0; t < full.length; t += 3) if (!(hidden(full[t]) && hidden(full[t + 1]) && hidden(full[t + 2]))) out.push(full[t], full[t + 1], full[t + 2]); return out; };
  const uv2 = player.read(pr.attributes.TEXCOORD_1), k = BASE_OUTFITS.indexOf("emsuniform");
  const uniform = worn((v) => (Math.round(uv2[2 * v]) >> k) & 1);
  const split = splitUpper(full, uniform, (v) => at[3 * v + 1], weight);
  ok(split && split.top.length > 0 && split.rest.length + split.top.length === uniform.length, `${sex}: the EMS uniform's open neck is drawn as an undershirt`);
  ok(split?.top.every((v) => weight(v, /^(Hand|LowerArm|Thigh|Shin|Foot)/) < 0.5), `${sex}: hands, forearms and legs stay skin`);
  ok(splitUpper(full, full, (v) => at[3 * v + 1], weight) === null, `${sex}: a bare chest keeps its skin`);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
