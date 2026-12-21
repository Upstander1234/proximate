// The response screen offers no button that skips the drive; the tick still ends the drive on its own.
import { readFileSync } from "node:fs";
const src = readFileSync(new URL("../App.jsx", import.meta.url), "utf8");
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL " + m); } };
ok(!src.includes("Skip to arrival"), "no skip-to-arrival control");
ok(/n\.t>=drive\?\{\.\.\.n,phase:"approach"\}/.test(src), "drive still ends by itself");
console.log(fails ? `${fails} failed` : "2 passed, 0 failed");
process.exit(fails ? 1 : 0);
