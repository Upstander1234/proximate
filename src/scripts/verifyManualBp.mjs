// verifyManualBp.mjs: the hands-on manual blood pressure rule (src/call/manualBp.js). Node only.
import { createManualBp, MAX_MMHG } from "../call/manualBp.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const v = { sbp: 120, dbp: 80, hr: 60 };

/** Pump to `top`, release slowly, mark the first and last audible pressures as a listener would. */
function measure(cuff, vit, top = 180) {
  const bp = createManualBp(cuff);
  while (bp.pressure < top) bp.pump(0.05);
  let heard = false, last = null, first = null;
  while (bp.pressure > 0) {
    bp.release(0.1);
    if (bp.audible(vit)) { if (!heard) { first = bp.pressure; bp.mark(); heard = true; } last = bp.pressure; }
  }
  return { bp, first, last };
}

const a = measure("adult", v);
check("adult cuff hears from about systolic to about diastolic", Math.abs(a.first - 120) < 1 && Math.abs(a.last - 80) < 1, `${a.first?.toFixed(1)} to ${a.last?.toFixed(1)}`);
const s = measure("small", v);
check("a small adult cuff on a 32 cm arm reads high", s.first > a.first + 1 && s.last > a.last + 1, `${s.first?.toFixed(1)}/${s.last?.toFixed(1)}`);
const under = measure("adult", v, 100);
check("under-inflating hears sound from the start, below the true systolic", under.first < 100.1 && under.first > 99, `${under.first?.toFixed(1)}`);
check("no pulse, no sounds", measure("adult", { sbp: 0, dbp: 0, hr: 0 }).first === null);
const bp = createManualBp("adult");
check("no reading until both are marked", bp.reading() === null && (bp.mark(), bp.reading() === null) && (bp.mark(), bp.reading() === "0/0"));
for (let i = 0; i < 1000; i++) bp.pump(0.1);
check("the cuff stops at the top of the dial", bp.pressure === MAX_MMHG);
bp.release(1); const slow = MAX_MMHG - bp.pressure; bp.release(1, true); const wide = MAX_MMHG - slow - bp.pressure;
check("the valve releases slowly, or dumps when wide open", slow === 3 && wide === 60, `${slow} ${wide}`);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
