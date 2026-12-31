// verifyPrivacySheet.mjs: holding up a sheet for privacy in a public place (W298).
// Run: node src/scripts/verifyPrivacySheet.mjs
import { readFileSync } from "node:fs";
import {
  createPrivacySheet, sheetPlacement, publicPlace, SHEET_WIDTH, SHEET_HEIGHT, SHEET_REACH,
} from "../sim3d/call/privacySheet.js";
import { bagForAction, missingBagFor, bagName } from "../call/loadCarry.js";

let pass = 0, fail = 0;
const check = (name, cond, detail = "") => {
  if (cond) pass++;
  else { fail++; console.log("FAIL", name, detail); }
};
const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");

// A private flat has no sheet; a place call does.
check("a private call is not a public place", publicPlace(null) === false && publicPlace(undefined) === false);
const flat = createPrivacySheet({ place: null });
check("the sheet is not available in the flat", flat.available === false && flat.raise() === false && flat.up === false && flat.placement() === null);
const place = { id: "cafe" };
let at = { x: 2, y: 0, z: 1 };
const beside = { x: 6, y: 0, z: 1 };
const sheet = createPrivacySheet({
  place,
  patient: () => at,
  bystander: () => beside,
  facing: () => ({ x: 1, z: 0 }),
});
check("a place call offers the sheet, folded at first", sheet.available === true && sheet.up === false && sheet.screens() === false);
check("raising the sheet puts it up and screens the patient", sheet.raise() === true && sheet.up === true && sheet.screens() === true);
check("raising an already-up sheet does nothing", sheet.raise() === false);

// The screen stands between the patient and the bystander, close to the patient.
const p = sheet.placement();
check("the screen has the sheet's size", p && p.width === SHEET_WIDTH && p.height === SHEET_HEIGHT, JSON.stringify(p));
check("the screen is a short step from the patient toward the bystander",
  p && Math.abs(p.x - (2 + SHEET_REACH)) < 1e-9 && Math.abs(p.z - 1) < 1e-9 && Math.abs(p.y) < 1e-9, JSON.stringify(p));
const span = Math.hypot(beside.x - at.x, beside.z - at.z);
const dPt = Math.hypot(p.x - at.x, p.z - at.z), dB = Math.hypot(beside.x - p.x, beside.z - p.z);
check("the screen lies on the line between them and nearer the patient",
  Math.abs(dPt + dB - span) < 1e-9 && dPt < dB && dPt > 0.2, `${dPt} + ${dB} != ${span}`);
check("the screen's face is turned along that line", Math.abs(p.yaw - Math.PI / 2) < 1e-9, String(p.yaw));

// It follows the patient when they move, staying between them and the bystander.
at = { x: 2, y: 0, z: 5 };
const moved = sheet.placement();
const movedSpan = Math.hypot(beside.x - at.x, beside.z - at.z);
const movedPt = Math.hypot(moved.x - at.x, moved.z - at.z), movedB = Math.hypot(beside.x - moved.x, beside.z - moved.z);
check("moving the patient moves the screen and keeps it between them and the bystander",
  moved && Math.abs(movedPt - SHEET_REACH) < 1e-9 && Math.abs(movedPt + movedB - movedSpan) < 1e-9 && movedPt < movedB, JSON.stringify(moved));

// With nobody beside them, the sheet goes in front of where the patient faces.
const lone = sheetPlacement({ patient: { x: 0, y: 0, z: 0 }, facing: { x: 0, z: -1 } });
check("with no bystander the sheet stands in front of the patient",
  lone && Math.abs(lone.x) < 1e-9 && Math.abs(lone.z + SHEET_REACH) < 1e-9 && Math.abs(lone.yaw - Math.PI) < 1e-9, JSON.stringify(lone));
const same = sheetPlacement({ patient: { x: 3, y: 0, z: 3 }, bystander: { x: 3, y: 0, z: 3 } });
check("a bystander on the same spot still gives a valid, finite placement",
  same && Number.isFinite(same.x) && Number.isFinite(same.z) && Number.isFinite(same.yaw));
check("no patient gives no placement", sheetPlacement({}) === null);

// Putting it away folds it and stops screening.
check("putting the sheet away folds it and stops screening", sheet.putAway() === true && sheet.up === false && sheet.screens() === false && sheet.placement() === null);
check("putting an already-folded sheet away does nothing", sheet.putAway() === false);

// The sheet comes from the trauma bag.
check("the sheet is in the trauma bag", bagForAction("sheet") === "trauma" && bagName("trauma") === "Trauma bag");
check("the bag gate allows the sheet with the trauma bag and refuses it without",
  missingBagFor("sheet", ["trauma"]) === null && missingBagFor("sheet", []) === "trauma");

// Wiring: the call creates the sheet only for a place call, draws it, and offers raise and put away.
const call = read("../sim3d/game/call3d.js");
check("the call creates the sheet for place calls and draws a plane for it",
  call.includes("createPrivacySheet") && call.includes("privacy_sheet") && call.includes("privacy.placement()"));
check("the self ring offers holding the sheet up and putting it away",
  call.includes("Hold up the privacy sheet") && call.includes("Put the privacy sheet away")
  && call.includes("missingBagFor(\"sheet\", bagsHere())") && call.includes("privacy.raise()") && call.includes("privacy.putAway()"));
check("the call follows the sheet each frame and hides the mesh when it is folded",
  call.includes("privacyView?.setEnabled(!!p)") && call.includes("if (privacy.up)") && call.includes("privacy.placement()"));

if (fail) { console.log(`verifyPrivacySheet: ${pass} passed, ${fail} failed`); process.exit(1); }
console.log(`verifyPrivacySheet: ${pass} passed, 0 failed`);
