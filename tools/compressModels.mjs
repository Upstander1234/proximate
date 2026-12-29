// compressModels.mjs: a Vite build step that shrinks the models in the built game. The files in
// public/models stay as authored (Blender cannot open meshopt files, and the checks read them);
// only the copies in dist are compressed, so a new model needs nothing done to it.
//
// Geometry: EXT_meshopt_compression, without quantizing or reordering, so every attribute keeps its
// type, the node transforms stay as authored and vertices keep their order (the outfit, hair, burn
// and shears code reads and rewrites them). Floats are only rounded: positions, UVs and weights to
// 15 mantissa bits (0.3 mm at 10 m from a model's origin), normals and tangents to 11.
// Textures: WebP. A file that would not get smaller is left alone.
// PROXIMATE_RAW_MODELS=1 skips the step.
import { createHash } from "node:crypto";
import { copyFile, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import process from "node:process";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP } from "@gltf-transform/extensions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
import sharp from "sharp";

// Change this when the settings below change, so cached results are not reused.
const SETTINGS = "4";
const QUALITY = 90, NORMAL_MAP_QUALITY = 95;
// Of a float's 23 mantissa bits.
const DROPPED_BITS = 8, DROPPED_NORMAL_BITS = 12;

/** Rounds each float, so the low bits of every value are zero and pack to nothing. */
function roundFloats(accessor, dropped) {
  const array = accessor.getArray();
  if (!(array instanceof Float32Array)) return;
  const rounded = array.slice(), bits = new Uint32Array(rounded.buffer);
  const half = 1 << (dropped - 1), mask = ~((1 << dropped) - 1);
  for (let i = 0; i < bits.length; i++) bits[i] = (bits[i] + half) & mask;
  accessor.setArray(rounded);
}

export async function createCompressor() {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
  return async (input) => {
    // Models that share a texture file beside them (the city buildings) are small: left as they are.
    const header = JSON.parse(input.subarray(20, 20 + input.readUInt32LE(12)).toString());
    if (header.images?.some((i) => i.uri && !i.uri.startsWith("data:"))) return input;
    const doc = await io.readBinary(input);
    const normals = new Set(doc.getRoot().listMaterials().map((m) => m.getNormalTexture()));
    let webp = false;
    for (const texture of doc.getRoot().listTextures()) {
      if (!/^image\/(png|jpeg)$/.test(texture.getMimeType())) continue;
      const image = texture.getImage();
      // exact: keep the color under transparent pixels, which the outfit masks use.
      const out = await sharp(image).webp({ quality: normals.has(texture) ? NORMAL_MAP_QUALITY : QUALITY, exact: true }).toBuffer();
      if (out.length >= image.length) continue;
      texture.setImage(new Uint8Array(out)).setMimeType("image/webp");
      if (texture.getURI()) texture.setURI(texture.getURI().replace(/\.(png|jpe?g)$/i, ".webp"));
      webp = true;
    }
    if (webp) doc.createExtension(EXTTextureWebP).setRequired(true);
    for (const mesh of doc.getRoot().listMeshes()) {
      for (const primitive of mesh.listPrimitives()) {
        for (const data of [primitive, ...primitive.listTargets()]) {
          for (const semantic of data.listSemantics()) {
            roundFloats(data.getAttribute(semantic), semantic === "NORMAL" || semantic === "TANGENT" ? DROPPED_NORMAL_BITS : DROPPED_BITS);
          }
        }
      }
    }
    doc.createExtension(EXTMeshoptCompression).setRequired(true)
      .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
    const out = await io.writeBinary(doc);
    return out.length < input.length ? out : input;
  };
}

export function compressModels() {
  let root, outDir, failed = false;
  return {
    name: "compress-models",
    apply: "build",
    configResolved(config) { root = config.root; outDir = resolve(config.root, config.build.outDir); },
    buildEnd(error) { failed = !!error; },
    async closeBundle() {
      if (failed || process.env.PROXIMATE_RAW_MODELS === "1") return;
      const require = createRequire(import.meta.url);
      // The game loads this decoder itself rather than from Babylon's CDN.
      await copyFile(require.resolve("meshoptimizer/decoder").replace(/\.mjs$/, ".cjs"), join(outDir, "meshopt_decoder.js"));
      const dir = join(outDir, "models");
      const files = (await readdir(dir, { recursive: true })).filter((f) => f.endsWith(".glb"));
      const cache = join(root, "node_modules/.cache/compress-models");
      await mkdir(cache, { recursive: true });
      const compress = await createCompressor();
      let before = 0, after = 0, next = 0;
      const worker = async () => {
        while (next < files.length) {
          const path = join(dir, files[next++]);
          const input = await readFile(path);
          const hit = join(cache, createHash("sha1").update(SETTINGS).update(input).digest("hex"));
          let out = await readFile(hit).catch(() => null);
          if (!out) {
            out = await compress(input).catch((error) => { this.warn(`${path}: left uncompressed (${error.message})`); return null; });
            if (out) await writeFile(hit, out);
          }
          if (out) await writeFile(path, out);
          before += input.length;
          after += (out ?? input).length;
        }
      };
      await Promise.all(Array.from({ length: 4 }, worker));
      console.log(`compress-models: ${files.length} models, ${(before / 1e6).toFixed(0)} MB to ${(after / 1e6).toFixed(0)} MB`);
    },
  };
}
