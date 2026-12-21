// Shared helpers for new content-pack tests: seeded rng, base state, generic structural checks.
import { LOCATIONS } from "../campaign/life.js";

export function rngOf(seed = 1) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export const base = (o = {}) => ({
  level: "layperson", fatigue: 10, money: 500, reputation: 0, morale: 50, fitness: 10, knowledge: 10, confidence: 10, ambition: 10,
  life: { day: 10, hour: 9, location: "home", satiety: 70, mood: 60, stamina: 40, burnout: 0, jobs: [], log: [], rentLate: 0, certs: [], flags: {}, ...(o.life || {}) },
  ...Object.fromEntries(Object.entries(o).filter(([k]) => k !== "life")),
});

export function harness(name) {
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log("PASS", m); } else { fail++; console.log("FAIL", m); } };
  const done = () => { console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };
  return { ok, done, name };
}

const dash = /[–—]/;
const strings = (v, out = []) => { if (typeof v === "string") out.push(v); else if (v && typeof v === "object") for (const x of Object.values(v)) strings(x, out); return out; };

// Generic structural checks every pack must satisfy.
export function structural(ok, pack) {
  const known = new Set([...Object.keys(LOCATIONS), ...Object.keys(pack.locations || {})]);
  const missing = [];
  for (const a of pack.activities || []) for (const p of a.at || []) if (!known.has(p)) missing.push(`${a.id}@${p}`);
  ok(missing.length === 0, `${pack.id}: every activity place exists ${missing.join(",")}`);
  ok(Object.keys(pack.locations || {}).every((k) => pack.geo?.[k]), `${pack.id}: every location has geo`);
  const ids = (pack.activities || []).map((a) => a.id);
  ok(new Set(ids).size === ids.length, `${pack.id}: unique activity ids`);
  ok(!strings({ l: pack.locations, a: (pack.activities || []).map((a) => [a.name, a.desc]) }).some((s) => dash.test(s)), `${pack.id}: no em or en dashes in player text`);
  // Hooks: pure and tolerant of a missing pack key.
  for (const [h, fn] of Object.entries(pack.hooks || {})) {
    const g = base(); const before = structuredClone(g);
    let out; let threw = null;
    try { out = h === "callDone" ? fn(g, { scen: "baseline", source: "shift", correct: true, died: false }, rngOf(3)) : h === "shiftDone" ? fn(g, "x", rngOf(3)) : fn(g, rngOf(3)); } catch (e) { threw = e; }
    ok(!threw, `${pack.id}.${h}: tolerates missing state ${threw?.message || ""}`);
    ok(JSON.stringify(g) === JSON.stringify(before), `${pack.id}.${h}: input not mutated`);
    ok(out && out !== g || out === undefined || out === g, `${pack.id}.${h}: returns a state`);
  }
  ok(Array.isArray(pack.status?.(base()) ?? []), `${pack.id}: status tolerates missing state`);
}

// Run every activity once on a rich state: must not throw, must not mutate input.
export function runAll(ok, pack, g0) {
  for (const a of pack.activities || []) {
    const g = structuredClone(g0); const before = JSON.stringify(g);
    let threw = null;
    try { if (a.run && !a.block?.(g)) a.run(g, rngOf(5)); } catch (e) { threw = e; }
    ok(!threw && JSON.stringify(g) === before, `${pack.id}.${a.id}: runs pure ${threw?.message || ""}`);
  }
}
