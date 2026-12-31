// verifyCallStartTdz.mjs: regression check for the 3D call start crash
// "Cannot access 'X' before initialization" (a temporal dead zone error).
//
// What went wrong: buildCall3d in src/sim3d/game/call3d.js called logWeather()
// while setting up the call. logWeather read clock.simTime, and `const clock`
// was declared hundreds of lines later in the same function. The setup call
// reached the reading before the declaration ran, so the call failed to start.
//
// This check has four parts:
//   1. Import graph from the call entry: list every cycle, fail if a cycle reads
//      a cycled import at module top level (src/scripts/checkImportCycles.mjs).
//   2. Setup order inside buildCall3d: parse the file, follow the functions that
//      run while the call is built, and fail if any of them reads a const/let
//      declared later in buildCall3d. This reproduces the crash from the source.
//   3. The specific fix: the sim clock is created before the weather log runs.
//   4. When dist/ has a production build: load the built call3d chunk in a
//      Node harness with a stubbed DOM and fail if module evaluation throws.
//
// What part 4 does not cover: it cannot run startCall3d to the end, because the
// scene needs WebGL and real models. Part 2 covers the start-up order; part 4
// covers module evaluation in the minified bundle.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as espree from "espree";
import { buildGraph, findCycles, riskyCycles } from "./checkImportCycles.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CALL3D = path.join(ROOT, "src/sim3d/game/call3d.js");
let pass = 0, fail = 0;
const check = (name, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${info ? `  ${info}` : ""}`); };

// ---- 1. Import cycles -------------------------------------------------------
const graph = buildGraph(CALL3D);
const cycles = findCycles(graph);
const risky = riskyCycles(graph, cycles);
check("the call entry imports its modules without a risky cycle", risky.length === 0,
  cycles.length ? `cycles: ${cycles.map((c) => c.map((f) => path.relative(ROOT, f)).join(" -> ")).join("; ")}` : "no cycles");


// ---- 2. Setup order inside buildCall3d --------------------------------------
/** Names a node reads or calls, not looking inside nested functions (those run later). */
function directUses(node) {
  const ids = new Set(), calls = new Set(), declared = new Set();
  const skip = new Set(["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression", "ClassDeclaration", "ClassExpression"]);
  const pattern = (p) => {
    if (!p) return;
    if (p.type === "Identifier") declared.add(p.name);
    else if (p.type === "ObjectPattern") for (const q of p.properties) pattern(q.value ?? q.argument);
    else if (p.type === "ArrayPattern") for (const q of p.elements) pattern(q);
    else if (p.type === "AssignmentPattern") pattern(p.left);
    else if (p.type === "RestElement") pattern(p.argument);
  };
  const visit = (n, parent) => {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) { for (const c of n) visit(c, parent); return; }
    if (!n.type) return;
    if (skip.has(n.type)) {
      if (n.type === "FunctionDeclaration" && n.id) declared.add(n.id.name);
      if (n.id?.type === "Identifier") declared.add(n.id.name);
      for (const p of n.params ?? []) pattern(p);
      return;
    }
    if (n.type === "VariableDeclarator") pattern(n.id);
    if (n.type === "CatchClause") pattern(n.param);
    if (n.type === "CallExpression" && n.callee?.type === "Identifier") calls.add(n.callee.name);
    if (n.type === "Identifier") {
      const prop = parent?.type === "MemberExpression" && parent.property === n && !parent.computed;
      const keyName = (parent?.type === "Property" || parent?.type === "MethodDefinition") && parent.key === n && !parent.computed;
      const decl = parent?.type === "VariableDeclarator" && parent.id === n;
      if (!prop && !keyName && !decl) ids.add(n.name);
    }
    for (const k of Object.keys(n)) {
      if (k === "parent" || k === "loc" || k === "range") continue;
      visit(n[k], n);
    }
  };
  visit(node, null);
  for (const d of declared) ids.delete(d);
  return { ids, calls };
}

/** Risk list: `{ line, name, declared }` for setup code reading a later const/let in buildCall3d. */
export function findSetupTdz(src) {
  const ast = espree.parse(src, { ecmaVersion: "latest", sourceType: "module", ecmaFeatures: { jsx: true }, loc: true, range: true });
  const fn = ast.body.find((n) => n.type === "FunctionDeclaration" && n.id?.name === "buildCall3d");
  if (!fn) return [{ line: 0, name: "buildCall3d", declared: 0, risk: "missing buildCall3d" }];
  const body = fn.body.body;
  const consts = new Map();
  const localFns = new Map();
  for (const st of body) {
    if (st.type === "FunctionDeclaration" && st.id) localFns.set(st.id.name, st);
    if (st.type === "VariableDeclaration") {
      for (const d of st.declarations) {
        if (d.id.type !== "Identifier") continue;
        if (st.kind === "const" || st.kind === "let") consts.set(d.id.name, { pos: d.id.range[0], line: d.id.loc.start.line });
        if (d.init && (d.init.type === "ArrowFunctionExpression" || d.init.type === "FunctionExpression")) localFns.set(d.id.name, d.init);
      }
    }
  }
  const seenFn = new Set();
  function expand(name) {
    if (seenFn.has(name) || !localFns.has(name)) return { ids: new Set(), calls: new Set() };
    seenFn.add(name);
    const r = directUses(localFns.get(name).body);
    const ids = new Set(r.ids), calls = new Set(r.calls);
    for (const c of r.calls) {
      const sub = expand(c);
      for (const id of sub.ids) ids.add(id);
      for (const cc of sub.calls) calls.add(cc);
    }
    return { ids, calls };
  }
  const risks = [];
  for (const st of body) {
    if (st.type === "FunctionDeclaration") continue;
    // A const/let function definition is not a setup call; its initializer is skipped by directUses.
    const r = directUses(st);
    const ids = new Set(r.ids), calls = new Set(r.calls);
    for (const c of r.calls) {
      const sub = expand(c);
      for (const id of sub.ids) ids.add(id);
      for (const cc of sub.calls) calls.add(cc);
    }
    for (const id of ids) {
      const d = consts.get(id);
      if (d && d.pos > st.range[0]) risks.push({ line: st.loc.start.line, name: id, declared: d.line });
    }
  }
  // Deduplicate by line and name.
  const uniq = new Map(risks.map((r) => [`${r.line}:${r.name}`, r]));
  return [...uniq.values()];
}

const src = fs.readFileSync(CALL3D, "utf8");
const tdz = findSetupTdz(src);
check("no setup call in buildCall3d reads a const/let declared later", tdz.length === 0,
  tdz.slice(0, 4).map((r) => `line ${r.line} reads ${r.name} (declared line ${r.declared})`).join("; "));

// The analyzer must catch the original bug if the clock moves back down.
const moved = src.replace(/\n  const clock = createSimClock\([^\n]*\n/, "\n")
  .replace(/\n  let padAt = performance\.now\(\);/, "\n  const clock = createSimClock({ step: 1 / 60, maxCatchUp: 0.25 * TIME_SCALE });\n  let padAt = performance.now();");
const movedRisks = findSetupTdz(moved);
check("the analyzer catches the clock read before its declaration if the fix is reverted",
  movedRisks.some((r) => r.name === "clock"), movedRisks.map((r) => `line ${r.line}:${r.name}`).join(","));

// ---- 3. The specific fix ----------------------------------------------------
const clockDecl = src.indexOf("const clock = createSimClock(");
const weatherCall = src.search(/^\s*logWeather\(\);/m);
check("the sim clock is declared before logWeather runs", clockDecl > 0 && weatherCall > clockDecl,
  `clock at ${clockDecl}, logWeather() at ${weatherCall}`);

// ---- 4. Built production chunk loads in a DOM-less harness ------------------
const distDir = path.join(ROOT, "dist/assets");
const callChunk = fs.existsSync(distDir) ? fs.readdirSync(distDir).find((f) => /^call3d-.*\.js$/.test(f)) : null;
if (!callChunk) {
  console.log("SKIP built-chunk check: no dist/assets/call3d-*.js (run npx vite build first)");
} else {
  const stub = (n = "s") => new Proxy(function () {}, {
    get(t, p) { return p === "then" ? undefined : p === Symbol.toPrimitive ? () => 0 : p === "nodeType" ? 1 : p === "length" ? 0 : p === "style" || p === "dataset" ? {} : stub(); },
    set: () => true, construct: () => stub(),
  });
  class X { open() {} setRequestHeader() {} addEventListener() {} abort() {} send() { this.status = 404; this.readyState = 4; this.onerror?.(new Error("no network")); } }
  class A { constructor() { this.currentTime = 0; } createOscillator() { return stub(); } createGain() { return stub(); } resume() { return Promise.resolve(); } close() { return Promise.resolve(); } }
  const doc = { createElement: () => stub(), createElementNS: () => stub(), body: stub(), documentElement: stub(), head: stub(), addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [], getElementById: () => stub(), getElementsByTagName: () => [], getElementsByClassName: () => [], createTextNode: () => stub(), createComment: () => stub(), importNode: (x) => x, cookie: "" };
  const store = { getItem: () => null, setItem() {}, removeItem() {} };
  const g = { document: doc, navigator: { userAgent: "node", maxTouchPoints: 0, platform: "node", language: "en" }, location: { href: "http://x/", search: "", hash: "", pathname: "/" }, localStorage: store, sessionStorage: store, fetch: () => Promise.resolve(new Response(new ArrayBuffer(0), { status: 404 })), XMLHttpRequest: X, AudioContext: A, webkitAudioContext: A, matchMedia: () => ({ matches: false, addEventListener() {} }), requestAnimationFrame: (f) => setTimeout(f, 0), cancelAnimationFrame() {}, devicePixelRatio: 1, innerWidth: 1280, innerHeight: 800, getComputedStyle: () => stub(), history: {}, screen: { width: 1280, height: 800 }, Image: class {}, Worker: class {}, OffscreenCanvas: class { getContext() { return stub(); } }, HTMLElement: class {}, HTMLCanvasElement: class {}, Event: class {}, CustomEvent: class {}, KeyboardEvent: class {}, DOMParser: class {}, MutationObserver: class { observe() {} disconnect() {} }, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true };
  g.window = g; g.self = g;
  const had = {};
  for (const [k, v] of Object.entries(g)) { had[k] = Object.getOwnPropertyDescriptor(globalThis, k); Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true }); }
  let err = null;
  const log = console.log;
  console.log = () => {};
  try { await import(pathToFileURL(path.join(distDir, callChunk)).href); }
  catch (e) { err = e; }
  console.log = log;
  for (const [k, d] of Object.entries(had)) {
    if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k];
  }
  check("the built call3d chunk evaluates without a temporal dead zone error", !err,
    err ? `${err.name}: ${err.message}` : path.relative(ROOT, path.join(distDir, callChunk)));
}

// ---- 5. Handoff patch and workflow ------------------------------------------
const patchPath = path.join(ROOT, "handoff-call-start-fix/hook-edits-call3d.patch");
const wfPath = path.join(ROOT, ".github/workflows/apply-call-start-fix.yml");
if (fs.existsSync(patchPath)) {
  const p = fs.readFileSync(patchPath, "utf8");
  check("the handoff patch moves the sim clock above the weather log",
    /\+\s*const clock = createSimClock\(/.test(p) && /-\s*const clock = createSimClock\(/.test(p));
}
if (fs.existsSync(wfPath)) {
  const w = fs.readFileSync(wfPath, "utf8");
  check("the workflow applies the call3d patch to fix/call-start-tdz",
    /handoff-call-start-fix\/hook-edits-call3d\.patch/.test(w) && /ref: fix\/call-start-tdz/.test(w));
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
