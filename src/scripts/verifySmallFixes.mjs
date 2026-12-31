// verifySmallFixes.mjs: small first-call fixes that can be checked in Node.
//   W018 speed readout never "-0 mph" (src/sim3d/call/hudText.js)
//   W019 home addresses use a natural home type, not "(large home)" (src/sim3d/world/maps/cityMap.js)
//   W007 partner drive is offered only with a patient (src/sim3d/call/partnerDrive.js)
//   plus the call3d wiring patch and workflow shipped for the runner.
//   node src/scripts/verifySmallFixes.mjs
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { MPH } from "../world/units.js";
import { mphValue, speedMphText } from "../sim3d/call/hudText.js";
import { partnerDriveOffered } from "../sim3d/call/partnerDrive.js";
import { buildCityMap } from "../sim3d/world/maps/cityMap.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const src = (rel) => readFileSync(join(ROOT, rel), "utf8");

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const eq = (n, got, want) => check(n, got === want, `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

// W018: speed readout is never negative zero.
eq("stopped shows 0 mph", speedMphText(0), "0 mph");
eq("a tiny negative speed shows 0 mph, not -0 mph", speedMphText(-0.2), "0 mph");
eq("another tiny negative speed still shows 0 mph", speedMphText(-0.05), "0 mph");
eq("the rounded value is never negative zero", Object.is(mphValue(-0.1), -0), false);
eq("one mile per hour reads 1 mph", speedMphText(MPH), "1 mph");
eq("reversing at one mile per hour reads -1 mph", speedMphText(-MPH), "-1 mph");
check("no speed text contains a negative zero", [0, -0.1, -0.2, -0.4, 0.4, MPH].every((s) => !speedMphText(s).startsWith("-0")));

// W019: no address in the city says "(large home)".
const map = buildCityMap({ seed: 1 });
const homes = map.buildings.filter((b) => b.type === "house");
check("the city still has houses", homes.length > 0, String(homes.length));
check("no address says (large home)", !map.buildings.some((b) => /large home/i.test(b.name ?? "")),
  map.buildings.find((b) => /large home/i.test(b.name ?? ""))?.name ?? "");
check("no house use is the placeholder large home", !homes.some((b) => b.use === "large home"));
check("house descriptions are natural home types", homes.every((b) => !b.use || ["shack", "bungalow", "single family home", "two-story home"].includes(b.use)),
  [...new Set(homes.map((b) => b.use).filter(Boolean))].join(", "));
check("the city still has two-story homes", homes.some((b) => b.use === "two-story home"));

// W007: partner drive is offered only with a patient in the rig or loaded on the cot.
check("not offered at the station before a call", !partnerDriveOffered({ transportPhase: "scene" }));
check("not offered on scene before a patient is on the cot", !partnerDriveOffered({ transportPhase: "scene", cotHasPatient: false, patientAboard: false }));
check("not offered while the patient is still on the ground", !partnerDriveOffered({ transportPhase: "scene", cotHasPatient: true, cotSite: "ground" }));
check("offered when the patient is loaded on the cot in the mount", partnerDriveOffered({ transportPhase: "scene", cotHasPatient: true, cotSite: "mount" }));
check("offered while the patient is aboard and loading", partnerDriveOffered({ transportPhase: "loading", patientAboard: true }));
check("offered while transporting with the patient aboard", partnerDriveOffered({ transportPhase: "transporting", patientAboard: true }));
check("offered while diverted with the patient aboard", partnerDriveOffered({ transportPhase: "diverted", patientAboard: true }));
check("not offered at the hospital once the patient is off the cot", !partnerDriveOffered({ transportPhase: "handoff", patientAboard: false }));
check("not offered after the call is cleared", !partnerDriveOffered({ transportPhase: "cleared", patientAboard: true }));
check("offered to take the wheel back once the partner drives", partnerDriveOffered({ partnerDriving: true, transportPhase: "transporting", patientAboard: true }));

// The two readouts in the code use the checked helper.
const slice = src("src/sim3d/call/sliceCall.js");
check("the slice MDT speed readout uses speedMphText", /speedMphText\(Math\.hypot\(amb\.vx, amb\.vy\)\)/.test(slice));
check("the slice MDT has no raw toFixed(0) mph readout", !/toFixed\(0\)\}\s*mph/.test(slice));

// The call3d patch and its workflow are shipped.
const patchFile = join(ROOT, "handoff-small-fixes-1/hook-edits-call3d.patch");
const flowFile = join(ROOT, ".github/workflows/apply-small-fixes-1-wiring.yml");
check("a small call3d patch and its workflow are shipped", existsSync(patchFile) && existsSync(flowFile));
if (existsSync(patchFile)) {
  const p = readFileSync(patchFile, "utf8");
  check("the patch imports the speed and partner drive helpers", /import \{ speedMphText \} from "\.\.\/call\/hudText\.js"/.test(p)
    && /import \{ partnerDriveOffered \} from "\.\.\/call\/partnerDrive\.js"/.test(p));
  check("the patch gates the partner action on partnerDriveOffered", /if \(transport && partnerDriveOffered\(\{/.test(p)
    && /cotHasPatient: !!cot\?\.state\.patient/.test(p) && /transport\.state\.patientAboard/.test(p));
  check("the patch uses speedMphText for the HUD speed and drops the raw MPH use", p.includes("+        ? `${speedMphText(veh.forwardSpeed())}")
    && p.includes("-import { GRAVITY, MPH }") && p.includes("+import { GRAVITY }"));
}
if (existsSync(flowFile)) {
  const f = readFileSync(flowFile, "utf8");
  check("the workflow applies the patch on fix/small-fixes-1 and commits it", /handoff-small-fixes-1\/hook-edits-call3d\.patch/.test(f)
    && /ref: fix\/small-fixes-1/.test(f) && /git apply/.test(f) && /git push/.test(f));
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
