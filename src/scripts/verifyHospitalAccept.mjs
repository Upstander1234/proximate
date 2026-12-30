// verifyHospitalAccept.mjs: who needs what, and which hospital refuses the wrong destination
// (src/hospital/accept.js with the profiles and status board).
//   node src/scripts/verifyHospitalAccept.mjs
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { createHospitalBoard } from "../hospital/status.js";
import {
  needFromCall, checkAcceptance, acceptingDestinations, boardAlternatives, describeNeed,
  MAJOR_BURN_PERCENT,
} from "../hospital/accept.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const noDash = (s) => !String(s ?? "").includes("\u2014");

const map = gameMap();
const board = createHospitalBoard(map, { startHour: 14 });
const P = (id) => board.profileOf(id);
const AT = (id, h) => board.statusOf(id, (h - 14) * 3600);

/** A plain open status with only the fields a check reads, for fabricated situations. */
const mkStatus = (over = {}) => ({
  diversion: { level: "open", reasons: [], services: {}, ...(over.diversion ?? {}) },
  services: { ...(over.services ?? {}) },
  door: { kind: "open", waitS: 0, ...(over.door ?? {}) },
  ed: { beds: 10, free: 5, resusFree: 1, nurseFree: 2, boarding: 0, ...(over.ed ?? {}) },
  offloadS: 180, ...(over.offloadS != null ? { offloadS: over.offloadS } : {}),
});
const OPEN = mkStatus();

// 1. What the patient needs, from the call type, the age and what was reported.
{
  const stroke = needFromCall({ type: "stroke", age: 70 });
  check("a stroke needs a stroke-designated hospital", stroke.service === "stroke" && stroke.tier === "ready" && stroke.required
    && stroke.needs.some((n) => n.service === "stroke" && n.required));
  const lvo = needFromCall({ type: "stroke", tags: ["thrombectomy"], age: 70 });
  check("a thrombectomy candidate needs a thrombectomy-capable center", lvo.tier === "thrombectomy");
  const trauma = needFromCall({ type: "mvc", age: 30 });
  check("a collision needs a trauma center", trauma.service === "trauma" && trauma.required);
  const fall = needFromCall({ type: "fall", age: 80 });
  check("a plain fall needs no specialty", fall.needs.length === 0 && !fall.required);
  const kid = needFromCall({ type: "breathing", age: 3 });
  check("a child needs a hospital that takes children", kid.child && kid.needs.some((n) => n.service === "pediatric" && n.required));
  const adult = needFromCall({ type: "breathing", age: 40 });
  check("an adult does not", !adult.child && adult.needs.length === 0);
  const newborn = needFromCall({ type: "breathing", age: 0, tags: ["newborn"] });
  check("a sick newborn needs a NICU", newborn.newborn && newborn.needs.some((n) => n.service === "neonatal" && n.tier === "nicu" && n.required));
  const burn = needFromCall({ type: "burn", tags: ["burn", "major burn"], age: 44 });
  check("a major burn needs a burn center", burn.service === "burn" && burn.required);
  const small = needFromCall({ tags: ["burn"], reported: { burnPercent: MAJOR_BURN_PERCENT - 1 } });
  check("a small burn can be seen anywhere", small.needs.find((n) => n.service === "burn")?.required === false && !small.required, JSON.stringify(small.needs));
  const big = needFromCall({ tags: ["burn"], reported: { burnPercent: MAJOR_BURN_PERCENT + 5 } });
  check("a burn over the threshold needs a burn center by number too", big.required && big.service === "burn");
  const arrest = needFromCall({ type: "cardiacArrest", age: 60 });
  check("cardiac arrest is a life threat and prefers a cath lab", arrest.lifeThreat && arrest.preferred.includes("cardiac") && !arrest.required);
  const psych = needFromCall({ type: "behavioral", age: 25 });
  check("a behavioral call prefers psychiatry but never requires it", psych.psychiatric && psych.preferred.includes("psychiatric") && !psych.needs.some((n) => n.service === "psychiatric" && n.required));
  const stemi = needFromCall({ tags: ["stemi", "chest pain"], age: 55 });
  check("a reported STEMI needs a cath lab", stemi.needs.some((n) => n.service === "stemi" && n.required));
  const labor = needFromCall({ tags: ["labor"], age: 28 });
  check("labor prefers an obstetric unit", labor.preferred.includes("obstetric") && !labor.required);
  check("a need reads as a phrase for a screen", describeNeed(burn) === "Burn center" && /prefers/.test(describeNeed(psych)) && describeNeed(fall) === "no specialty need");
}

// 2. Refusing the wrong destination, for the right reason.
{
  const burn = needFromCall({ tags: ["burn", "major burn"], age: 40 });
  const atWest = checkAcceptance(P("west-community"), OPEN, burn);
  check("a major burn is refused at a hospital that is not a burn center", !atWest.accept && atWest.code === "no-capability" && /not a burn center/.test(atWest.reason) && noDash(atWest.reason), atWest.reason);
  const atNsu = checkAcceptance(P("nsu-medical"), OPEN, burn);
  check("and accepted at the burn center", atNsu.accept && atNsu.code === "accepted-specialty", JSON.stringify(atNsu));

  const kid = needFromCall({ type: "breathing", age: 4 });
  const kidWest = checkAcceptance(P("west-community"), OPEN, kid);
  check("a child is refused at an adult-only hospital", !kidWest.accept && kidWest.code === "no-capability" && /pediatric/.test(kidWest.reason), kidWest.reason);
  const kidKids = checkAcceptance(P("childrens"), OPEN, kid);
  const kidCity = checkAcceptance(P("city-trauma"), OPEN, kid);
  check("a child is taken at the children's hospital and the pediatric-capable trauma center", kidKids.accept && kidCity.accept);
  const adultKids = checkAcceptance(P("childrens"), OPEN, needFromCall({ type: "fall", age: 40 }));
  check("a children's hospital refuses adults", !adultKids.accept && adultKids.code === "adults-not-seen" && /does not take adults/.test(adultKids.reason), adultKids.reason);

  const newborn = needFromCall({ tags: ["newborn"], age: 0 });
  const nbWest = checkAcceptance(P("west-community"), OPEN, newborn);
  const nbNsu = checkAcceptance(P("nsu-medical"), OPEN, newborn);
  const nbCity = checkAcceptance(P("city-trauma"), OPEN, newborn);
  check("a sick newborn is refused where there is no NICU", !nbWest.accept && nbWest.code === "no-capability" && /neonatal intensive care unit/.test(nbWest.reason), nbWest.reason);
  check("and taken at a Level III or IV NICU", nbNsu.accept && nbCity.accept);
  const level2 = checkAcceptance({ ...P("nsu-medical"), name: "Small NICU Hospital", services: { ...P("nsu-medical").services, neonatal: 2 } }, OPEN, newborn);
  check("a Level II unit does not meet a Level III need", !level2.accept && /only a Level 2/.test(level2.reason), level2.reason);

  const trauma = needFromCall({ type: "trauma", age: 30 });
  const trCanyon = checkAcceptance(P("canyon-valley"), OPEN, trauma);
  check("a trauma patient is refused at a hospital with no trauma designation", !trCanyon.accept && trCanyon.code === "no-capability" && /no trauma center designation/.test(trCanyon.reason), trCanyon.reason);
  const trWest = checkAcceptance(P("west-community"), OPEN, trauma);
  check("a Level III trauma center takes a trauma patient", trWest.accept);

  const stroke = needFromCall({ type: "stroke", age: 70 });
  check("a stroke is taken at a daytime stroke-ready hospital", checkAcceptance(P("canyon-valley"), AT("canyon-valley", 12), stroke).accept);
  const closed = checkAcceptance(P("canyon-valley"), AT("canyon-valley", 23), stroke);
  check("and refused there when the stroke service is closed for the night", !closed.accept && closed.code === "closed-hours" && /not available at Canyon Valley Hospital right now/.test(closed.reason), closed.reason);
  const noStroke = checkAcceptance({ ...P("west-community"), name: "No Stroke Hospital", stroke: null }, OPEN, stroke);
  check("a hospital with no stroke designation refuses a stroke", !noStroke.accept && /not a stroke center/.test(noStroke.reason), noStroke.reason);
  const lvo = needFromCall({ type: "stroke", tags: ["thrombectomy"], age: 70 });
  const lvoWest = checkAcceptance(P("west-community"), OPEN, lvo);
  const lvoPal = checkAcceptance(P("palisades-medical"), OPEN, lvo);
  const lvoCity = checkAcceptance(P("city-trauma"), OPEN, lvo);
  check("a thrombectomy candidate needs a thrombectomy-capable or comprehensive center", !lvoWest.accept && /not a thrombectomy-capable/.test(lvoWest.reason) && lvoPal.accept && lvoCity.accept);
  const ctDown = checkAcceptance(P("palisades-medical"), mkStatus({ services: { stroke: { ok: false, code: "outage", reason: "the CT scanner is down for service" } } }), stroke);
  check("a stroke is refused where the CT is down", !ctDown.accept && ctDown.code === "specialty-diverted" && /CT scanner is down/.test(ctDown.reason), ctDown.reason);
  const traumaOut = checkAcceptance(P("harbor-hospital"), mkStatus({ services: { trauma: { ok: false, code: "outage", reason: "the trauma team is in the operating room" } } }), trauma);
  check("a trauma is refused where the trauma team is tied up", !traumaOut.accept && traumaOut.code === "specialty-diverted" && /trauma team is in the operating room/.test(traumaOut.reason), traumaOut.reason);
}

// 3. Psychiatric receiving: the general ED always takes the patient; a psychiatric hospital does not take medical needs.
{
  const behavioral = needFromCall({ type: "behavioral", age: 30 });
  const psychOk = checkAcceptance(P("behavioral-health"), mkStatus({ services: { psychiatric: { ok: true, code: "open", reason: null } } }), behavioral);
  check("a psychiatric hospital takes a behavioral patient when a bed is free", psychOk.accept && psychOk.code === "accepted");
  const psychFull = checkAcceptance(P("behavioral-health"), mkStatus({ services: { psychiatric: { ok: false, code: "outage", reason: "no psychiatric bed is free" } } }), behavioral);
  check("and refuses when no psychiatric bed is free", !psychFull.accept && psychFull.code === "specialty-diverted" && /no psychiatric bed is free/.test(psychFull.reason), psychFull.reason);
  const medical = checkAcceptance(P("behavioral-health"), OPEN, needFromCall({ type: "chestPain", age: 55, tags: ["chest pain"] }));
  check("a psychiatric hospital refuses a patient with a medical need", !medical.accept && medical.code === "medical-clearance" && /medical clearance/.test(medical.reason), medical.reason);
  const unstable = checkAcceptance(P("behavioral-health"), OPEN, needFromCall({ type: "overdose", age: 25, tags: ["arrest"] }));
  check("and refuses a life threat outright", !unstable.accept && unstable.code === "medical-clearance");
  const general = checkAcceptance(P("west-community"), OPEN, behavioral);
  check("a general ED takes a behavioral patient for medical clearance", general.accept);
  const atFull = board.statusOf("behavioral-health", 18 * 3600);
  check("the live board pairs full psych beds with a refusal", atFull.services.psychiatric.ok ? checkAcceptance(P("behavioral-health"), atFull, behavioral).accept : checkAcceptance(P("behavioral-health"), atFull, behavioral).code === "specialty-diverted");
}

// 4. A life threat is never refused: stabilize, then transfer.
{
  const arrest = needFromCall({ type: "cardiacArrest", age: 60 });
  const canyon = checkAcceptance(P("canyon-valley"), AT("canyon-valley", 23), arrest);
  check("a cardiac arrest is taken at the smallest hospital at night", canyon.accept && canyon.code === "life-threat-stabilize", JSON.stringify(canyon));
  const traumaArrest = needFromCall({ type: "trauma", age: 35, tags: ["critical"] });
  const out = checkAcceptance(P("eastgate-community"), mkStatus({ services: { trauma: { ok: false, code: "outage", reason: "the trauma team is in the operating room" } } }), traumaArrest);
  check("with the specialty out, the advisory is stabilize and transfer", out.accept && out.code === "life-threat-stabilize" && /Stabilize and transfer/.test(out.advisory) && noDash(out.advisory), out.advisory);
  const burnArrest = needFromCall({ tags: ["burn", "major burn", "arrest"], age: 40 });
  const west = checkAcceptance(P("west-community"), OPEN, burnArrest);
  check("even a burn arrest is taken where there is no burn center, with the transfer noted", west.accept && /not a burn center/.test(west.advisory), west.advisory);
  const diverting = checkAcceptance(P("west-community"), mkStatus({ diversion: { level: "divert", reasons: ["no emergency bed is free"] } }), arrest);
  check("nor does whole-department diversion turn away a life threat", diverting.accept && diverting.code !== "diverted");
}

// 5. Saturation and diversion: warnings for everyone, refusal only for stable patients at a diverting ED.
{
  const stable = needFromCall({ type: "fall", age: 70 });
  const diverting = mkStatus({ diversion: { level: "divert", reasons: ["no emergency bed is free", "no emergency bed is free"] } });
  const refused = checkAcceptance(P("west-community"), diverting, stable);
  check("a stable patient is refused at an ED on diversion", !refused.accept && refused.code === "diverted" && /on diversion/.test(refused.reason) && noDash(refused.reason), refused.reason);
  const saturated = mkStatus({ diversion: { level: "saturation", reasons: ["2 nurses short for the beds in use"] }, offloadS: 1500 });
  const warned = checkAcceptance(P("west-community"), saturated, stable);
  check("a saturated ED still takes the patient and warns about the wait", warned.accept && /high volume/.test(warned.advisory) && /25 minutes/.test(warned.advisory), warned.advisory);
  const trauma = needFromCall({ type: "trauma", age: 30 });
  const spec = checkAcceptance(P("west-community"), mkStatus({ diversion: { level: "divert", reasons: ["no emergency bed is free"] }, services: { trauma: { ok: true, code: "open", reason: null } } }), trauma);
  check("diversion does not turn away a patient whose specialty the ED still has", spec.accept && spec.code === "accepted-specialty", JSON.stringify(spec));
  const door = checkAcceptance(P("west-community"), mkStatus({ door: { kind: "intercom", waitS: 90 } }), stable);
  check("an ambulance door on the intercom is noted on acceptance", door.accept && /intercom/.test(door.advisory), door.advisory);
  check("every refusal carries a sentence and no em dash", [refused, refused, checkAcceptance(P("west-community"), OPEN, needFromCall({ tags: ["burn", "major burn"], age: 30 }))].every((c) => !c.accept && c.reason && noDash(c.reason)));
}

// 6. Where else to go: only accepting hospitals are offered.
{
  const burn = needFromCall({ tags: ["burn", "major burn"], age: 40 });
  const alts = boardAlternatives(board, burn, "city-trauma", 0);
  check("a refused major burn is sent to the burn center and nowhere else", alts.length === 1 && alts[0].id === "nsu-medical", alts.map((a) => a.name).join(", "));
  const kid = needFromCall({ type: "breathing", age: 4 });
  const kidAlts = boardAlternatives(board, kid, "west-community", 0).map((a) => a.id).sort();
  check("a refused child is offered the three hospitals that take children", kidAlts.length === 3 && ["city-trauma", "childrens", "nsu-medical"].every((id) => kidAlts.includes(id)), kidAlts.join(", "));
  const list = acceptingDestinations(board.ids().map((id) => ({ profile: P(id), status: AT(id, 14) })), burn);
  check("the destination list carries the refusal reason for each hospital", list.length === 10 && list.find((h) => h.id === "west-community").accept === false
    && !!list.find((h) => h.id === "west-community").reason && list.filter((h) => h.accept).every((h) => h.id === "nsu-medical"));
  const stable = needFromCall({ type: "fall", age: 70 });
  const city = boardAlternatives(board, stable, "west-community", 0);
  check("alternatives never include the hospital that refused, and a safety-net hospital is always among them", city.every((a) => a.id !== "west-community") && city.some((a) => a.id === "city-trauma") && city.length <= 4);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
