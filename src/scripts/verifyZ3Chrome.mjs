// Screen chrome checks: monotonic AI download percent, one fixed status strip
// for the AI pills, and the visual-novel min height. Plain node.
import { readFileSync } from "node:fs";
import { monotonicPct, LOADING_STATUSES, VN_MIN_HEIGHT } from "../components/aiStatus.js";

let failed = 0;
function check(name, ok, got) {
  console.log(`${ok ? "PASS" : "FAIL"}: ${name}${ok ? "" : ` (got ${got})`}`);
  if (!ok) failed++;
}
function eq(name, got, want) { check(name, got === want, got); }

eq("first reading", monotonicPct(null, "downloading", 0.87), 87);
for (const status of LOADING_STATUSES) {
  eq(`87 then 0.0 in ${status} stays 87`, monotonicPct(87, status, 0), 87);
}
eq("87 then 0.9 rises to 90", monotonicPct(87, "downloading", 0.9), 90);
for (const status of ["ready", "failed", "unavailable", "idle"]) {
  eq(`${status} ends the load`, monotonicPct(87, status, 0.5), null);
}
eq("next load starts fresh", monotonicPct(monotonicPct(87, "ready"), "downloading", 0.1), 10);
eq("undefined progress keeps prev", monotonicPct(87, "downloading", undefined), 87);
eq("NaN progress keeps prev", monotonicPct(87, "downloading", NaN), 87);
eq("unknown prev and progress stays unknown", monotonicPct(null, "loading", undefined), null);
eq("above range clamps to 100", monotonicPct(null, "downloading", 1.5), 100);
eq("below range clamps to 0", monotonicPct(null, "downloading", -0.5), 0);

const read = (name) => readFileSync(new URL(`../components/${name}`, import.meta.url), "utf8");
const FIXED = /position\s*:\s*["']fixed["']/;
check("Shell.jsx positions the strip", FIXED.test(read("Shell.jsx")), "no fixed position");
for (const name of ["AiDownloadIndicator.jsx", "AiReadyNotice.jsx"]) {
  check(`${name} is not fixed on its own`, !FIXED.test(read(name)), "fixed position");
}
check("VNShell.jsx uses VN_MIN_HEIGHT", read("VNShell.jsx").includes("minHeight: VN_MIN_HEIGHT") && VN_MIN_HEIGHT.includes("100dvh"), VN_MIN_HEIGHT);

if (failed) { console.log(`${failed} check(s) failed`); process.exit(1); }
console.log("All checks passed");
