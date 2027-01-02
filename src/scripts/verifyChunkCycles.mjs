// verifyChunkCycles.mjs: guard against circular static imports between the
// production chunks Vite/Rolldown emits in dist/assets.
//
// What went wrong: automatic chunking split a few Babylon modules (including
// RawCubeTexture) into the lazily loaded 3D chunks, while the @babylonjs/core
// barrel chunk still re-exported them. The barrel chunk imported the 3D chunk
// and the 3D chunk imported the barrel chunk for CubeTexture. The 3D chunk ran
// first, while CubeTexture was still undefined, and
// `class RawCubeTexture extends CubeTexture` threw
// "Class extends value undefined is not a constructor or null" when the 3D
// station opened. vite.config.js now keeps all @babylonjs modules in one
// "babylon" chunk so the barrel never points back into the 3D chunks.
//
// A later regression made the entry chunk (index-*.js) statically import the
// whole "babylon" chunk: Vite's __vitePreload helper is used by both index and
// Babylon's own lazy audio imports, and the splitting group's default
// includeDependenciesRecursively pulled that helper into the Babylon chunk.
// Every page load then parsed and allocated all of Babylon at startup, and iOS
// Safari killed the tab. vite.config.js now keeps the helper out of the group
// and main.jsx no longer imports a Babylon module for the meshopt configuration
// (it moved to src/sim3d/meshopt.js, which only lazy 3D entry points import).
//
// This check reads the built chunks when dist/ exists, builds their static
// import graph (import ... from and side-effect import, not dynamic import)
// and fails if the graph has a cycle. It also fails if the entry chunk's static
// import closure contains the babylon chunk. When dist/ is not built yet, it
// skips, the same way verifyCallStartTdz skips its built-chunk part.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const ASSETS = path.join(ROOT, "dist", "assets");

let pass = 0, fail = 0;
const check = (name, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${info ? `  ${info}` : ""}`); };

export function staticImports(src) {
  const deps = new Set();
  const re = /(?:\bfrom\s*|\bimport\s*)["']\.\/([^"']+\.js)["']/g;
  let m;
  while ((m = re.exec(src))) deps.add(m[1]);
  return [...deps];
}

export function findChunkCycles(graph) {
  const color = new Map();
  const cycles = [];
  const seen = new Set();
  const visit = (u, pathNow) => {
    color.set(u, 1);
    for (const v of graph.get(u) ?? []) {
      if (color.get(v) === 1) {
        const cyc = pathNow.slice(pathNow.indexOf(v)).concat(v);
        const key = [...new Set(cyc)].sort().join("|");
        if (!seen.has(key)) { seen.add(key); cycles.push(cyc); }
      } else if (!color.has(v)) {
        visit(v, pathNow.concat(v));
      }
    }
    color.set(u, 2);
  };
  for (const u of graph.keys()) if (!color.has(u)) visit(u, [u]);
  return cycles;
}

if (fs.existsSync(ASSETS)) {
  const files = fs.readdirSync(ASSETS).filter((f) => f.endsWith(".js")).sort();
  const graph = new Map();
  for (const f of files) {
    const src = fs.readFileSync(path.join(ASSETS, f), "utf8");
    graph.set(f, staticImports(src).filter((d) => files.includes(d)));
  }
  const cycles = findChunkCycles(graph);
  check("built chunks have no circular static imports", cycles.length === 0,
    cycles.length ? cycles.slice(0, 5).map((c) => c.join(" -> ")).join("; ") : `${files.length} chunks`);
  const html = path.join(ROOT, "dist", "index.html");
  const entry = fs.existsSync(html)
    ? (fs.readFileSync(html, "utf8").match(/<script[^>]+src="\.\/assets\/([^"]+\.js)"/) ?? [])[1]
    : null;
  if (entry && graph.has(entry)) {
    const reach = new Set([entry]);
    const stack = [entry];
    while (stack.length) {
      for (const d of graph.get(stack.pop()) ?? []) {
        if (!reach.has(d)) { reach.add(d); stack.push(d); }
      }
    }
    const eager = [...reach].filter((f) => /^babylon-.*\.js$/.test(f));
    check("entry chunk does not statically import the babylon chunk", eager.length === 0,
      eager.length ? `${entry} -> ${eager.join(", ")}` : `${reach.size} chunks from ${entry}`);
  } else {
    check("entry chunk does not statically import the babylon chunk", false, "dist/index.html entry chunk not found");
  }
} else {
  console.log("SKIP built chunks have no circular static imports  dist/assets is not built");
  console.log("SKIP entry chunk does not statically import the babylon chunk  dist/assets is not built");
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
