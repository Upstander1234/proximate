// The visible move between story places: short approach at walking or driving speed.
// Pure Node. Run: node src/scripts/verifyTravelTransition.mjs
import { readFileSync } from "node:fs";
import { TRAVEL_SPEED_MPS, travelKind, travelLabel, travelPlan, travelPose } from "../sim3d/life/travel3d.js";

let pass = 0, fail = 0;
const ok = (c, name) => { if (c) pass++; else { fail++; console.log("FAIL", name); } };

const car = travelPlan({ mode: "car", door: { x: 10, z: 20 }, outward: { x: 1, z: 0 }, seconds: 3 });
ok(car.speed === 10 && car.seconds === 3 && Math.abs(car.distance - 30) < 1e-9, "car plan drives at driving speed for its time");
ok(Math.abs(car.startX - 40) < 1e-9 && Math.abs(car.startZ - 20) < 1e-9, "car starts out along the outward street direction");
ok(Math.abs(car.endX - 10) < 1e-9 && Math.abs(car.endZ - 20) < 1e-9, "car ends at the door");
ok(Math.abs(car.yaw - Math.atan2(-30, 0)) < 1e-9, "car faces the door");

const walk = travelPlan({ mode: "walk", door: { x: 5, z: 5 }, outward: { x: 0, z: 1 } });
ok(walk.speed === TRAVEL_SPEED_MPS.walk && walk.seconds <= 6, "walk plan uses walking speed and a short time");
ok(travelKind("bus") === "drive" && travelKind("car") === "drive" && travelKind("bike") === "bike" && travelKind("walk") === "walk", "modes map to walk, bike or drive");
ok(/Walking/.test(travelLabel("walk")) && /Driving/.test(travelLabel("car")) && /bus/.test(travelLabel("bus")), "labels say how you move");
ok(!/\u2014/.test(travelLabel("walk") + travelLabel("car") + travelLabel("bus") + travelLabel("bike")), "no em dash in travel labels");

ok(Math.abs(travelPose(car, 0).x - 40) < 1e-9 && travelPose(car, 0).u === 0 && !travelPose(car, 0).done, "pose starts at the far end");
const half = travelPose(car, 1.5);
ok(Math.abs(half.x - 25) < 1e-9 && Math.abs(half.u - 0.5) < 1e-9 && !half.done, "pose is halfway at half the time");
const end = travelPose(car, 3);
ok(end.done && Math.abs(end.x - 10) < 1e-9 && Math.abs(end.z - 20) < 1e-9, "pose finishes at the door");
ok(travelPose(car, 99).done && travelPose(car, -2).u === 0, "pose clamps outside its time");

const life = readFileSync(new URL("../sim3d/game/life3d.js", import.meta.url), "utf8");
const view = readFileSync(new URL("../sim3d/life/travelView.js", import.meta.url), "utf8");
ok(/travelPlan/.test(life) && /updateTravel/.test(life) && /startTravel\(id, from, mode\)/.test(life), "life3d starts a visible travel on a trip");
ok(/finishTravel/.test(life) && /travelView\.hide\(\)/.test(life), "travel ends and hides the caption");
ok(/if \(travel && !e\.repeat/.test(life), "a key skips the travel transition");
ok(/startTravel\(g\.life\.location, before, "walk"\)/.test(life), "a story screen place change also walks in");
ok(/if \(travel\) \{ updateTravel/.test(life), "the render loop drives the travel move");
ok(!/\u2014/.test(view.replace(/\/\/[^\n]*/g, "")), "no em dash in the travel caption text");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
