// verifyStudentRide.mjs: riding along as a student, watching and carrying bags before patient contact.
//   node src/scripts/verifyStudentRide.mjs
import { readFileSync } from "node:fs";
import { STUDENT_TOUCH_REASON, studentState, studentAllowed, studentRefusal, studentBagPatch,
  studentCallPatch, studentClearPatch, studentResetPatch, gateStudentActions, studentStatus } from "../sim3d/call/studentRole.js";

let pass = 0, fail = 0;
const check = (name, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${info ? "  " + info : ""}`); };
const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

const crew = studentState({});
check("crew can touch a patient without asking", studentAllowed(crew) && studentRefusal(crew) === null);
check("a new student is riding with no bags, no calls and no clearance",
  studentState({ student: true }).riding && studentState({ student: true }).bags === 0 && !studentState({ student: true }).cleared);
const fresh = studentState({ student: true });
check("a student may not touch a patient before clearance", !studentAllowed(fresh) && studentRefusal(fresh) === STUDENT_TOUCH_REASON);
check("the refusal gives the clear reason", /partner/i.test(STUDENT_TOUCH_REASON) && /bags/i.test(STUDENT_TOUCH_REASON)
  && /watch a call/i.test(STUDENT_TOUCH_REASON) && /touch a patient/i.test(STUDENT_TOUCH_REASON));

const withBag = studentState({ student: true, ...studentBagPatch(fresh) });
check("carrying a bag counts toward clearance, but a bag alone is not enough", withBag.bags === 1 && !studentAllowed(withBag));
const withCall = studentState({ student: true, ...studentCallPatch(fresh) });
check("watching a call counts too, but a call alone is not enough", withCall.calls === 1 && !studentAllowed(withCall));
const both = studentState({ student: true, ...studentBagPatch(fresh), ...studentCallPatch(fresh) });
check("carrying the bags and watching one call clears the student", studentAllowed(both) && studentRefusal(both) === null);
const cleared = studentState({ student: true, ...studentClearPatch() });
check("the partner saying yes clears the student straight away", cleared.cleared && studentAllowed(cleared) && studentRefusal(cleared) === null);
check("a crew member gains nothing from the student counters", studentBagPatch(crew) === null && studentCallPatch(crew) === null);
const reset = studentResetPatch(true);
check("signing on again resets the student progress",
  reset.student === true && reset.studentBags === undefined && reset.studentCalls === undefined && reset.studentCleared === undefined);

const tree = [{ id: "look", label: "Look" }, { id: "meds", label: "Medications", children: () => [{ id: "aspirin" }] }];
const blocked = gateStudentActions(tree, STUDENT_TOUCH_REASON);
check("patient-touch actions are disabled with the reason and cannot open",
  blocked.every((a) => a.disabled && a.reason === STUDENT_TOUCH_REASON && a.children === undefined));
check("the student status names the progress", /Bags carried: 0/.test(studentStatus(fresh)) && /Cleared/.test(studentStatus(cleared)));

const signOn = src("sim3d/shift/stationSignOn.js");
check("the lockers let the player sign on as a student", /signon_role_student/.test(signOn) && /Ride along as a student/.test(signOn));
check("the shift setup keeps the student role and progress",
  /studentBags/.test(src("sim3d/shift/shiftSetup.js")) && /studentCalls/.test(src("sim3d/shift/shiftSetup.js"))
  && /studentCleared/.test(src("sim3d/shift/shiftSetup.js")));
const call = src("sim3d/game/call3d.js");
check("the bag carry and the call end move the student counters",
  /studentBagPatch\(student\)/.test(call) && /studentCallPatch\(student\)/.test(call));
check("the patient ring and voice commands refuse patient contact",
  /function guardPatientActions\(gated\)/.test(call) && /return guardActions\(gated, guardTreatmentRefusal\);/.test(call)
  && /return gateStudentActions\(guardActions\(gated, guardTreatmentRefusal\), block\)/.test(call)
  && /const studentWhy = studentRefusal\(studentNow\(\)\)/.test(call));
check("the partner can clear the student from the patient ring", /partner_clear/.test(call) && /function clearStudent/.test(call));
check("the review records the clearance", /case "studentClear"/.test(src("sim3d/call/review.js")));
check("the student rules import no physiology and read no vitals",
  !/from\s+["'][^"']*(physio|physiology)/i.test(src("sim3d/call/studentRole.js"))
  && !/vitals|threshold/i.test(src("sim3d/call/studentRole.js")));

console.log(`${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
