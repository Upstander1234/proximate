// checkImportCycles.mjs: walk the real static import graph from the 3D call entry
// (src/sim3d/game/call3d.js) and report every import cycle.
//
// A cycle that only passes functions and objects made at call time is harmless.
// A cycle where one module reads a binding of another module at top level while
// the modules are still evaluating throws "Cannot access 'X' before initialization"
// (a temporal dead zone error) in the production bundle. The check lists every
// cycle and fails only on a cycle that reads a cycled import at top level.
//
// Usage: node src/scripts/checkImportCycles.mjs [entry]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/[^\n]*/g, "$1");
}

/** Static import and re-export requests in one source file (relative only). */
export function importsOf(src) {
  const s = stripComments(src);
  const out = [];
  const re = /(?:^|[;\n])\s*(?:import|export)\s+(?:[^;"']*?\s+from\s+)?["']([^"']+)["']/g;
  let m;
  while ((m = re.exec(s))) {
    if (m[1].startsWith(".") && !out.includes(m[1])) out.push(m[1]);
  }
  return out;
}

/** Source split into `{specifier, imported}` for each import from a relative path. */
function importNames(src) {
  const s = stripComments(src);
  const out = [];
  const re = /import\s+([\s\S]*?)\s+from\s+["'](\.[^"']+)["']|import\s+["'](\.[^"']+)["']/g;
  let m;
  while ((m = re.exec(s))) {
    const spec = m[2] ?? m[3];
    const clause = m[1] ?? "";
    const names = [];
    const braces = clause.match(/\{([\s\S]*?)\}/);
    if (braces) {
      for (const part of braces[1].split(",")) {
        const n = part.trim().split(/\s+as\s+/).pop().trim();
        if (/^[A-Za-z_$][\w$]*$/.test(n)) names.push(n);
      }
    }
    const def = clause.replace(/\{[\s\S]*?\}/, "").split(",")[0].trim();
    if (/^[A-Za-z_$][\w$]*$/.test(def)) names.push(def);
    out.push({ spec, names });
  }
  return out;
}

function resolveFile(from, spec) {
  const base = path.resolve(path.dirname(from), spec);
  for (const c of [base, `${base}.js`, `${base}.jsx`, `${base}/index.js`, `${base}/index.jsx`]) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  }
  return null;
}

/** Build the graph reachable from `entry`. Returns Map<file, file[]>. */
export function buildGraph(entry) {
  const graph = new Map();
  const seen = new Set();
  const stack = [entry];
  while (stack.length) {
    const file = stack.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    const deps = [];
    let src = "";
    try { src = fs.readFileSync(file, "utf8"); } catch { /* missing file */ }
    for (const spec of importsOf(src)) {
      const target = resolveFile(file, spec);
      if (!target) continue;
      if (!deps.includes(target)) deps.push(target);
      if (!seen.has(target)) stack.push(target);
    }
    graph.set(file, deps);
  }
  return graph;
}

/** Every elementary cycle in the graph, each starting at its smallest node. */
export function findCycles(graph) {
  const nodes = [...graph.keys()].sort();
  const cycles = [];
  const seenKey = new Set();
  for (const start of nodes) {
    const pathStack = [start];
    const onPath = new Set([start]);
    const walk = (at) => {
      for (const next of graph.get(at) ?? []) {
        if (next === start) {
          const key = [...pathStack].join(">");
          if (!seenKey.has(key)) { seenKey.add(key); cycles.push([...pathStack]); }
        } else if (next > start && !onPath.has(next) && pathStack.length < 64) {
          pathStack.push(next); onPath.add(next);
          walk(next);
          pathStack.pop(); onPath.delete(next);
        }
      }
    };
    walk(start);
  }
  return cycles;
}

/** Identifiers read at module top level (outside any brace), without strings or comments. */
export function topLevelUses(src) {
  let s = stripComments(src);
  s = s.replace(/`(?:\\.|[^`\\])*`|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, ' "" ');
  const names = new Set();
  let depth = 0;
  let buf = "";
  const flush = () => {
    if (depth === 0) {
      for (const m of buf.matchAll(/\b[A-Za-z_$][\w$]*\b/g)) names.add(m[0]);
      // keyword-like words that never name a binding are filtered by the caller
    }
    buf = "";
  };
  for (const ch of s) {
    if (ch === "{" || ch === "(" || ch === "[") { flush(); depth++; }
    else if (ch === "}" || ch === ")" || ch === "]") { flush(); depth = Math.max(0, depth - 1); }
    else if (ch === ";" || ch === "\n") { flush(); }
    else buf += ch;
  }
  flush();
  return names;
}

/** Cycles where a member reads an import from another member at top level. */
export function riskyCycles(graph, cycles) {
  const risky = [];
  for (const cyc of cycles) {
    let bad = false;
    for (const file of cyc) {
      let src = "";
      try { src = fs.readFileSync(file, "utf8"); } catch { continue; }
      const uses = topLevelUses(src);
      const deps = importNames(src);
      for (const d of deps) {
        const target = resolveFile(file, d.spec);
        if (!target || !cyc.includes(target) || target === file) continue;
        // The import line itself is stripped out with the strings; any use of the
        // name in top-level code is a read during evaluation.
        for (const n of d.names) if (uses.has(n)) bad = true;
      }
    }
    if (bad) risky.push(cyc);
  }
  return risky;
}

const rel = (f) => path.relative(ROOT, f);
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const entry = path.resolve(ROOT, process.argv[2] ?? "src/sim3d/game/call3d.js");
  const graph = buildGraph(entry);
  const cycles = findCycles(graph);
  const risky = riskyCycles(graph, cycles);
  console.log(`Import graph from ${rel(entry)}: ${graph.size} modules, ${cycles.length} cycles, ${risky.length} risky`);
  for (const cyc of cycles) {
    const mark = risky.includes(cyc) ? "RISKY" : "harmless";
    console.log(`  ${mark}: ${cyc.map(rel).join(" -> ")} -> ${rel(cyc[0])}`);
  }
  if (risky.length) {
    console.log("A risky cycle reads a cycled import at module top level: move the shared name to a leaf module or read it lazily.");
    process.exit(1);
  }
}
