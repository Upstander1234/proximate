// exportCity.mjs: build the 3D city in Node (Babylon's NullEngine, no browser or GPU) round one
// point and write what is loaded there as plain mesh data for tools/cityRender/renderCity.py to
// render in Blender. For before/after pictures of world changes where no browser can run.
//
//   node tools/cityRender/exportCity.mjs --at=x,z [--dist=220] [--out=/tmp/city.bin]
//
// Output: <out>.json (one entry per merged mesh: name, material key, base color, vertex and index
// ranges) and <out> (Float32 positions, normals, uvs, vertex colors (RGBA, white where a mesh has
// none), then Uint32 indices, back to back).
import fs from "node:fs";
import { NullEngine, Scene, Vector3, Logger } from "@babylonjs/core";
import { gameMap } from "../../src/sim3d/world/maps/gameMap.js";
import { buildWorld } from "../../src/sim3d/world/buildWorld.js";
import { CAR_SIZE } from "../../src/sim3d/world/streetRules.js";

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, "").split("="); return [k, v ?? true]; }));
const [X, Z] = (args.at ?? "0,0").split(",").map(Number), DIST = Number(args.dist ?? 220), OUT = args.out ?? "/tmp/city.bin";
Logger.LogLevels = Logger.ErrorLogLevel;
// Signs draw text on a canvas; Node has none, so give them a blank one (the picture shows the panel only).
globalThis.OffscreenCanvas ??= class { constructor(w, h) { this.width = w; this.height = h; }
  getContext() { return new Proxy({ measureText: () => ({ width: 0 }) }, { get: (t, k) => (k in t ? t[k] : () => {}), set: () => true }); } };

const engine = new NullEngine();
const scene = new Scene(engine);
const map = gameMap(args.map ?? "city");
const t0 = performance.now();
const world = buildWorld(scene, map, { colliders: false, lightDir: new Vector3(-0.4, -1, 0.3), preload: 0, parked: true });
world.chunks.load(X, Z, DIST);
world.detail?.load(X, Z, Number(args.detail ?? 150)); // facade detail, where the world has it
world.street?.load(X, Z, Number(args.detail ?? 150)); // lamps, trees, parked cars
world.interiors.streamTo(X, Z, { radius: Number(args.insides ?? 0), drop: 1e9, insides: !!args.insides });
world.setVisible?.(X, Z, DIST);
const ms = performance.now() - t0;

const parts = [], buffers = [];
let vtx = 0, idx = 0, tris = 0;
for (const m of scene.meshes) {
  if (!m.isEnabled() || !m.isVisible || !m.getTotalVertices()) continue;
  const pos = m.getVerticesData("position"), nor = m.getVerticesData("normal"), ind = m.getIndices();
  if (!pos || !ind) continue;
  m.computeWorldMatrix(true);
  const w = m.getWorldMatrix().m, n = pos.length / 3;
  const P = new Float32Array(pos.length), N = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2];
    P[i] = w[0] * x + w[4] * y + w[8] * z + w[12]; P[i + 1] = w[1] * x + w[5] * y + w[9] * z + w[13]; P[i + 2] = w[2] * x + w[6] * y + w[10] * z + w[14];
    const a = nor?.[i] ?? 0, b = nor?.[i + 1] ?? 1, c = nor?.[i + 2] ?? 0;
    N[i] = w[0] * a + w[4] * b + w[8] * c; N[i + 1] = w[1] * a + w[5] * b + w[9] * c; N[i + 2] = w[2] * a + w[6] * b + w[10] * c;
  }
  const uv = m.getVerticesData("uv"), col = m.getVerticesData("color");
  const U = uv ? new Float32Array(uv) : new Float32Array(n * 2);
  const C = col ? new Float32Array(col) : new Float32Array(n * 4).fill(1);
  const mat = m.material, base = mat?.metadata?.base ?? mat?.albedoColor;
  parts.push({ name: m.name, material: mat?.name ?? "none", color: base ? [base.r, base.g, base.b] : [0.8, 0.8, 0.8],
    alpha: mat?.alpha ?? 1, roughness: mat?.roughness ?? 0.8, metallic: mat?.metallic ?? 0,
    tex: mat?.albedoTexture ? { albedo: mat.albedoTexture.url, normal: mat.bumpTexture?.url, rough: mat.metallicTexture?.url,
      scale: mat.albedoTexture.uScale, tint: !(base && mat.albedoColor.r === 1 && mat.albedoColor.g === 1 && mat.albedoColor.b === 1) } : null, emissive: !!(mat?.emissiveColor && (mat.emissiveColor.r + mat.emissiveColor.g + mat.emissiveColor.b) > 0),
    vstart: vtx, vcount: n, istart: idx, icount: ind.length });
  buffers.push([P, N, U, C, Uint32Array.from(ind)]);
  vtx += n; idx += ind.length; tris += ind.length / 3;
}
const P = new Float32Array(vtx * 3), N = new Float32Array(vtx * 3), U = new Float32Array(vtx * 2), C = new Float32Array(vtx * 4), I = new Uint32Array(idx);
let v = 0, k = 0;
for (const [p, nn, u, c, ii] of buffers) { P.set(p, v * 3); N.set(nn, v * 3); U.set(u, v * 2); C.set(c, v * 4); I.set(ii, k); v += p.length / 3; k += ii.length; }
fs.writeFileSync(OUT, Buffer.concat([Buffer.from(P.buffer), Buffer.from(N.buffer), Buffer.from(U.buffer), Buffer.from(C.buffer), Buffer.from(I.buffer)]));
// Parked cars are thin instances of model files; the renderer places the models itself.
const cars = (world.street?.cars() ?? []).map((c) => ({ ...c, ...CAR_SIZE[c.kind] }));
fs.writeFileSync(`${OUT}.json`, JSON.stringify({ at: [X, Z], dist: DIST, vertices: vtx, indices: idx, parts, cars }));
const mats = new Set(parts.map((p) => p.material));
console.log(JSON.stringify({ buildMs: Math.round(ms), meshes: parts.length, materials: mats.size, vertices: vtx, triangles: tris, chunks: world.chunks.live,
  parkedCars: cars.length, streetProps: world.street?.props ?? 0, detailCells: world.detail?.cells ?? 0, detailVertices: world.detail?.vertices ?? 0 }));
engine.dispose();
