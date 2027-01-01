// verifyCall3dSetupNoDeadZone.mjs: the 3D call start must not read a const/let/class before its
// declaration (a temporal dead zone error, "Cannot access 'X' before initialization").
//
// Part 1 scans call3d.js and every module reachable from it for a same-scope read before a later
// const/let/class declaration. It also runs the scanner on the old call3d clock ordering and the
// old walk-up door ordering so the check fails if that bug shape returns.
// Part 2 imports the call setup modules in a fresh Node process in reverse order (and forward
// order), so a circular import that reads a binding at module top level fails here.
// Run: node src/scripts/verifyCall3dSetupNoDeadZone.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import * as espree from "espree";
import { buildGraph } from "./checkImportCycles.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CALL3D = path.join(ROOT, "src/sim3d/game/call3d.js");

let pass = 0, fail = 0;
const ok = (c, name, extra = "") => { if (c) pass++; else { fail++; console.log(`FAIL ${name}${extra ? "  " + extra : ""}`); } };

/** Names bound by a destructuring pattern or identifier. */
function patternNames(p, out = []) {
  if (!p) return out;
  if (p.type === "Identifier") out.push(p.name);
  else if (p.type === "ObjectPattern") for (const q of p.properties) patternNames(q.value ?? q.argument, out);
  else if (p.type === "ArrayPattern") for (const q of p.elements) patternNames(q, out);
  else if (p.type === "AssignmentPattern") patternNames(p.left, out);
  else if (p.type === "RestElement") patternNames(p.argument, out);
  return out;
}

/**
 * Same-scope declaration-order TDZ scan. Returns `[{ line, name, declared, scope }]` for reads of a
 * const, let or class binding that appear before that binding's declaration in the same scope.
 * Nested function bodies and blocks are their own scopes; closures are checked when their own
 * scope declares the binding, not against an outer scope (those are lazy reads, called later).
 */
export function findSameScopeTdz(src) {
  let ast;
  try {
    ast = espree.parse(src, { ecmaVersion: "latest", sourceType: "module", ecmaFeatures: { jsx: true }, loc: true, range: true });
  } catch (e) {
    return [{ line: 0, name: "<parse>", declared: 0, scope: e.message }];
  }
  const scopes = [];
  const newScope = (kind) => { const s = { kind, decls: new Map(), refs: [] }; scopes.push(s); return s; };
  const recordDecl = (scope, name, node) => {
    if (!scope.decls.has(name)) scope.decls.set(name, { start: node.range[0], line: node.loc.start.line });
  };
  const recordRef = (scope, node) => scope.refs.push({ name: node.name, start: node.range[0], line: node.loc.start.line });

  function visit(n, scope) {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) { for (const c of n) visit(c, scope); return; }
    switch (n.type) {
      case "Program": { const s = newScope("module"); for (const c of n.body) visit(c, s); return; }
      case "ImportDeclaration": case "ExportAllDeclaration": case "BreakStatement": case "ContinueStatement":
      case "Literal": case "ThisExpression": case "Super": case "TemplateElement": case "MetaProperty": case "EmptyStatement":
        return;
      case "ExportNamedDeclaration": if (n.declaration) visit(n.declaration, scope); return;
      case "ExportDefaultDeclaration": visit(n.declaration, scope); return;
      case "VariableDeclaration": {
        if (n.kind === "const" || n.kind === "let") {
          for (const d of n.declarations) {
            for (const name of patternNames(d.id)) recordDecl(scope, name, d.id);
          }
        }
        for (const d of n.declarations) visit(d.init, scope);
        return;
      }
      case "ClassDeclaration": {
        if (n.id) recordDecl(scope, n.id.name, n.id);
        const s = newScope("class"); visit(n.body, s); return;
      }
      case "FunctionDeclaration": {
        const s = newScope("function");
        visit(n.body, s);
        return;
      }
      case "FunctionExpression": case "ArrowFunctionExpression": {
        const s = newScope("function"); visit(n.body, s); return;
      }
      case "BlockStatement": { const s = newScope("block"); for (const c of n.body) visit(c, s); return; }
      case "StaticBlock": { const s = newScope("block"); for (const c of n.body) visit(c, s); return; }
      case "ForStatement": {
        const s = newScope("for");
        visit(n.init, s); visit(n.test, s); visit(n.update, s); visit(n.body, s); return;
      }
      case "ForInStatement": case "ForOfStatement": {
        const s = newScope("for");
        if (n.left.type === "VariableDeclaration") visit(n.left, s);
        visit(n.right, s); visit(n.body, s); return;
      }
      case "CatchClause": {
        const s = newScope("catch");
        visit(n.body, s); return;
      }
      case "SwitchStatement": {
        visit(n.discriminant, scope);
        const s = newScope("switch");
        for (const c of n.cases) visit(c, s); return;
      }
      case "MemberExpression": {
        visit(n.object, scope);
        if (n.computed) visit(n.property, scope);
        return;
      }
      case "Property": {
        if (n.computed) visit(n.key, scope);
        visit(n.value, scope);
        return;
      }
      case "MethodDefinition": case "PropertyDefinition": {
        if (n.computed) visit(n.key, scope);
        visit(n.value, scope);
        return;
      }
      case "LabeledStatement": visit(n.body, scope); return;
      case "Identifier": recordRef(scope, n); return;
      default:
        for (const k of Object.keys(n)) {
          if (k === "type" || k === "start" || k === "end" || k === "loc" || k === "range") continue;
          visit(n[k], scope);
        }
    }
  }
  visit(ast, null);
  const out = [];
  for (const s of scopes) {
    for (const r of s.refs) {
      const d = s.decls.get(r.name);
      if (d && r.start < d.start) out.push({ line: r.line, name: r.name, declared: d.line, scope: s.kind });
    }
  }
  const seen = new Set();
  return out.filter((x) => { const k = `${x.line}:${x.name}:${x.declared}`; if (seen.has(k)) return false; seen.add(k); return true; });
}

// ---- the scanner catches the two old orderings, so a regression fails this check ---------------
const oldClock = `async function buildCall3d() {
  const look = weatherRisk({ now: clock.simTime });
  const clock = createSimClock();
}`;
const clockHits = findSameScopeTdz(oldClock);
ok(clockHits.some((h) => h.name === "clock" && h.line === 2 && h.declared === 3),
  "the scan flags the old call3d ordering that read clock before its declaration", JSON.stringify(clockHits));

const oldWalkUp = `function buildWalkUp() {
  for (const d of plan.doors) {
    wedgeMesh.position.set(mid.x, y, mid.y);
    const mid = toW(d.x, d.y);
  }
}`;
const walkHits = findSameScopeTdz(oldWalkUp);
ok(walkHits.some((h) => h.name === "mid" && h.line === 3 && h.declared === 4),
  "the scan flags the old walk-up door ordering that read mid before its declaration", JSON.stringify(walkHits));

// ---- every module reachable from call3d is clean ------------------------------------------------
const graph = buildGraph(CALL3D);
const files = [...graph.keys()].sort();
const bad = [];
for (const file of files) {
  const src = fs.readFileSync(file, "utf8");
  for (const h of findSameScopeTdz(src)) bad.push({ file: path.relative(ROOT, file), ...h });
}
ok(bad.length === 0, "no setup module reads a const/let/class before its declaration in the same scope",
  bad.slice(0, 8).map((b) => `${b.file}:${b.line} ${b.name} (declared ${b.declared})`).join("; "));

// ---- call3d setup itself and the walk-up module specifically -----------------------------------
const call3dHits = findSameScopeTdz(fs.readFileSync(CALL3D, "utf8"));
ok(call3dHits.length === 0, "call3d.js has no same-scope read before a later const/let/class",
  JSON.stringify(call3dHits.slice(0, 8)));
const walkUpSrc = fs.readFileSync(path.join(ROOT, "src/sim3d/world/walkUp.js"), "utf8");
const midDef = walkUpSrc.indexOf("const mid =");
const midUse = walkUpSrc.indexOf("wedgeMesh.position.set(mid.x");
ok(midDef > 0 && midUse > midDef, "the walk-up door midpoint is declared before the wedge mesh reads it");
ok(walkUpSrc.indexOf("const clock") === -1 || !/weather/i.test(walkUpSrc), "walk-up carries no call clock setup read");

// ---- fresh-process module load in reverse and forward order ------------------------------------
const SETUP_MODULES = [
  "src/sim3d/world/walkUp.js",
  "src/sim3d/world/buildWorld.js",
  "src/sim3d/people/pose.js",
  "src/sim3d/people/clipPose.js",
  "src/sim3d/call/sceneUi.js",
  "src/sim3d/call/patientRuntime.js",
  "src/sim3d/call/sliceCall.js",
  "src/sim3d/people/partnerMover.js",
  "src/sim3d/call/scenario3d.js",
  "src/sim3d/call/bystanderJobs.js",
  "src/sim3d/call/looseKit.js",
];
function freshImport(order) {
  const code = `const mods = ${JSON.stringify(order.map((m) => `./${m}`))};\nfor (const m of mods) await import(m);`;
  try {
    execFileSync(process.execPath, ["--input-type=module", "-e", code], { cwd: ROOT, encoding: "utf8", timeout: 60000 });
    return { ok: true };
  } catch (e) {
    return { ok: false, err: String(e.stderr || e.message).split("\n").filter(Boolean).slice(-4).join(" | ") };
  }
}
const reverse = freshImport([...SETUP_MODULES].reverse());
ok(reverse.ok, "fresh process imports call setup modules in reverse order without a before initialization error", reverse.err ?? "");
const forward = freshImport(SETUP_MODULES);
ok(forward.ok, "fresh process imports call setup modules in forward order without a before initialization error", forward.err ?? "");

console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
