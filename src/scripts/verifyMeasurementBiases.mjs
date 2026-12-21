// verifyMeasurementBiases.mjs: src/call/measurement/biases.js. Each bias must have the sign and size its
// cited source gives, and be silent when the cause is absent.
import { MMHG_PER_CM, hydrostaticOffsetMmHg, cuffFits, cuffSizeBiasMmHg, oximeterOffset, oximeterReading, OXIMETER_ARMS } from "../call/measurement/biases.js";
let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

check("a blood column reads 0.77 mmHg per cm", Math.abs(MMHG_PER_CM - 0.773) < 0.005, MMHG_PER_CM.toFixed(3));
check("a cuff 30 cm below the heart reads about 23 mmHg high", Math.abs(hydrostaticOffsetMmHg(30) - 23.2) < 0.3, hydrostaticOffsetMmHg(30).toFixed(1));
check("a cuff above the heart reads low", hydrostaticOffsetMmHg(-10) < 0);
check("a cuff at heart level has no offset", hydrostaticOffsetMmHg(0) === 0);
check("the adult cuff fits a 30 cm arm, the small one does not", cuffFits(30, "adult") && !cuffFits(30, "small"));
check("the large cuff fits a 40 cm arm, the adult one does not", cuffFits(40, "large") && !cuffFits(40, "adult"));
check("an adequate cuff adds nothing", cuffSizeBiasMmHg(30, "adult") === 0 && cuffSizeBiasMmHg(40, "large") === 0);
check("an undersized cuff reads high", cuffSizeBiasMmHg(40, "adult") > 0 && cuffSizeBiasMmHg(40, "small") > cuffSizeBiasMmHg(40, "adult"));
let s = 7; const rng = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
const xs = Array.from({ length: 20000 }, () => oximeterOffset(rng));
const mean = xs.reduce((a, b) => a + b, 0) / xs.length, sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length);
check("the oximeter's error is centered and about Arms wide", Math.abs(mean) < 0.1 && sd > 1.4 && sd < OXIMETER_ARMS + 0.1, `mean ${mean.toFixed(2)}, sd ${sd.toFixed(2)}`);
check("and never beyond two Arms", xs.every((x) => Math.abs(x) <= 2 * OXIMETER_ARMS + 1e-9));
check("a reading is a whole percent between 0 and 100", oximeterReading(99.4, 2) === 100 && oximeterReading(1, -4) === 0 && Number.isInteger(oximeterReading(93.2, 1.1)));
console.log(`${pass} passed, ${fail} failed`);
