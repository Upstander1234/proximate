// Character-creation regressions from the 2026-12-14 Zero-To-Hero click-test.
import { REFLECTION_PROMPTS, shuffled } from "../campaign/core.js";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const orders = new Set();
for (const p of REFLECTION_PROMPTS) {
  const a = shuffled(p.options, `s1:${p.id}`);
  ok(JSON.stringify(a) === JSON.stringify(shuffled(p.options, `s1:${p.id}`)), `${p.id}: order is stable`);
  ok(a.length === p.options.length && p.options.every((o) => a.includes(o)), `${p.id}: same answers`);
  orders.add(a.map((o) => o.primary).join());
  ok(!/—/.test(JSON.stringify(p)), `${p.id}: no em dashes`);
}
ok(orders.size > 1, "stat order differs between questions");
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
