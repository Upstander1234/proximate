// W110: eight reserved relationships with their own state and view, on-shift
// relationship moments the player can see and act on, and partner morale that
// moves with how the player treats the partner.
import { newLife, JOBS } from "../campaign/life.js";
import {
  RESERVED_RELATIONSHIPS, meetReserved, meetShiftRelationships, applyRelationshipMoment,
  partnerMoraleOf, adjustPartnerMorale, partnerMoraleLabel, peopleView,
  dueShiftMoment, resolveShiftMoment, setJobHoursLookup,
} from "../campaign/relationships3d.js";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };

setJobHoursLookup((id) => JOBS[id]?.hours);
const g = (extra = {}) => ({ level: "emt", money: 500, relationships: {}, life: { ...newLife("workforce"), ...extra } });

// Eight reserved roles, each with a distinct id, name, role and meet path.
ok(RESERVED_RELATIONSHIPS.length === 8, "eight reserved relationships are defined");
ok(new Set(RESERVED_RELATIONSHIPS.map((r) => r.id)).size === 8, "their ids are unique");
ok(RESERVED_RELATIONSHIPS.every((r) => r.name && r.role && r.meet), "each has a name, role and way to meet");
ok(["radio_crew", "fire_partner", "classmate_emr", "classmate_emt", "ift_partner", "event_coord", "instructor", "shitty_supervisor"]
  .every((id) => RESERVED_RELATIONSHIPS.some((r) => r.id === id)), "the eight known missing ids are covered");

// Meeting creates state and keeps it idempotent.
let s = g();
const met = meetReserved(s, "radio_crew", 4);
ok(met.relationships.radio_crew?.met === true, "meeting creates a relationship");
ok(met.relationships.radio_crew.friendship === 6 && met.relationships.radio_crew.morale === 60, "new relationship has starting friendship and morale");
ok(meetReserved(met, "radio_crew") === met, "meeting again does not reset state");
s = meetShiftRelationships(s, { jobId: "ift" });
ok(s.relationships.ift_partner?.met, "an IFT shift meets the IFT partner");
s = meetShiftRelationships(s, { jobId: "patrol" });
ok(s.relationships.radio_crew?.met, "a PATROL shift meets the radio operator");
s = meetShiftRelationships(s, { jobId: "ems911" });
ok(s.relationships.shitty_supervisor?.met, "a non-volunteer shift meets the supervisor");
s = meetShiftRelationships(s, { courseId: "emt" });
ok(s.relationships.classmate_emt?.met && s.relationships.instructor?.met, "EMT course meets the classmate and instructor");
s = meetShiftRelationships(s, { courseId: "emr" });
ok(s.relationships.classmate_emr?.met, "EMR course meets its classmate");
s = meetShiftRelationships(s, { jobId: "volunteerRescue" });
ok(s.relationships.fire_partner?.met, "rescue shift meets the fire partner");
s = meetShiftRelationships(s, { jobId: "eventMedic" });
ok(s.relationships.event_coord?.met, "event shift meets the coordinator");

// An on-shift moment appears after the start of a shift, can be acted on, and moves morale.
let sh = g({ day: 3, hour: JOBS.patrol.start, jobs: ["patrol"] });
sh = meetShiftRelationships(sh, { jobId: "patrol" });
const hours = JOBS.patrol.hours;
const end = sh.life.day * 24 + JOBS.patrol.start + hours;
sh = { ...sh, life: { ...sh.life, onShift: { jobId: "patrol", end, pages: [] } } };
const startAbs = sh.life.day * 24 + JOBS.patrol.start;
ok(dueShiftMoment({ ...sh, life: { ...sh.life, hour: startAbs - sh.life.day * 24 } }) === null, "no moment right at shift start");
sh = { ...sh, life: { ...sh.life, hour: JOBS.patrol.start + Math.min(1.5, hours * 0.25) + 0.05 } };
const m = dueShiftMoment(sh);
ok(m && m.choices.length >= 2 && m.lines.length >= 1, "a moment is due after the first part of the shift");
const moraleBefore = partnerMoraleOf(sh);
const badIndex = m.choices.length - 1;
const acted = resolveShiftMoment(sh, m.id, badIndex);
ok(acted !== sh && acted.life.onShift.momentDone === true, "acting on the moment marks it done");
ok(dueShiftMoment(acted) === null, "the moment does not return on the same shift");
ok(partnerMoraleOf(acted) !== moraleBefore, "the choice moves partner morale");
ok((acted.relationships.radio_crew.moments || []).length === 1 && acted.relationships.radio_crew.lastMoment, "the moment is recorded on the relationship");
ok((acted.life.log || []).some((e) => /On shift:/.test(e.text)), "the moment is logged for the player");

// Partner morale clamps and labels.
ok(partnerMoraleOf(g()) === 60, "partner morale starts steady");
ok(adjustPartnerMorale(g(), 100).life.partnerMorale === 100 && adjustPartnerMorale(g(), -500).life.partnerMorale === 0, "partner morale clamps to 0..100");
ok(partnerMoraleLabel(90) === "Good" && partnerMoraleLabel(60) === "Steady" && partnerMoraleLabel(30) === "Low" && partnerMoraleLabel(5) === "Strained", "partner morale labels cover the range");

// Own relationship state moves independently.
let two = applyRelationshipMoment(g(), "ift_partner", { friendship: 4, morale: 10, moment: "coffee", day: 2 });
ok(two.relationships.ift_partner.friendship === 10 && two.relationships.ift_partner.morale === 70, "relationship friendship and morale move on their own moment");
const view = peopleView(two);
ok(view.length === 8, "the People view lists the eight reserved roles even before they are met");
const row = view.find((r) => r.id === "ift_partner");
ok(row.met === true && row.friendship === 10 && row.morale === 70 && row.lastMoment === "coffee", "the People view shows met state and own values");
ok(view.find((r) => r.id === "instructor").met === false && view.find((r) => r.id === "instructor").meet, "unmet roles show how to meet them");
ok(view.every((r) => r.met ? r.morale >= 0 && r.tier : true), "met rows carry tier and morale");

// Source wiring: the People view, HUD, call params and shift moments are mounted.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const read = (p) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), "utf8");
const hub = read("../campaign/LifeHub.jsx");
ok(/PeoplePanel/.test(hub) && /panel === "people"/.test(hub), "LifeHub mounts the People view");
ok(/resolveShiftMoment/.test(hub) && /dueShiftMoment/.test(hub), "LifeHub shows and resolves on-shift moments");
ok(/partnerMoraleOf/.test(hub), "LifeHub shows partner morale");
const hud = read("../sim3d/life/lifeHud.js");
ok(/partnerMoraleOf/.test(hud) && /Partner morale/.test(hud), "the city HUD shows partner morale");
const life3d = read("../sim3d/game/life3d.js");
ok(/dueShiftMoment/.test(life3d) && /resolveShiftMoment/.test(life3d), "the 3D city plays on-shift moments");
ok(/partnerMorale/.test(read("../sim3d/StoryMode3d.jsx")) && /partnerMorale/.test(read("../sim3d/game/call3d.js")), "calls carry partner morale in and out");
ok(/partnerMorale/.test(read("../sim3d/game/call3d.js")) && /dataset\.partnerMorale/.test(read("../sim3d/game/call3d.js")), "the call HUD shows partner morale");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
