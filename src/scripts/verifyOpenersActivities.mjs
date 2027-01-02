// W101: the opening arrest, Beatrice's pressure and the First Aid check are
// hands-on, not a multiple-choice bypass, and long activities run in real time
// instead of finishing on one click.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { newLife, ACTIVITIES } from "../campaign/life.js";
import { isLongActivity, startActivitySession, tickActivitySession, cancelActivitySession, sessionProgress, sessionSeconds, LONG_ACTIVITY_HOURS } from "../campaign/activitySession.js";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const read = (p) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), "utf8");

const g = (extra = {}) => ({ level: "none", money: 500, fatigue: 0, knowledge: 10, confidence: 10, fitness: 10,
  relationships: {}, life: { ...newLife("workforce"), hour: 10, ...extra } });

// Long activities take real time; one-hour activities stay instant.
ok(LONG_ACTIVITY_HOURS === 1, "the long-activity cutoff is one hour");
const longAct = { id: "testLong", name: "Long job", hours: 3 };
const oneHour = { id: "eatOut", name: "Eat out", hours: 1 };
ok(isLongActivity(longAct) === true, "a three-hour activity is long");
ok(isLongActivity(oneHour) === false, "a one-hour activity is not long");
ok(isLongActivity({ id: "sleep", name: "Sleep", hours: 8, sleep: true }) === false, "sleep is not a work session");
ok(sessionSeconds(2) >= 3 && sessionSeconds(8) > sessionSeconds(2) && sessionSeconds(100) <= 30, "session length grows with hours and stays bounded");

const s = g({ location: "library", hour: 10, day: 2, fatigue: 0, satiety: 80 });
const realLong = ACTIVITIES.find((a) => a.id === "study");
ok(realLong && isLongActivity(realLong), "a real long activity is available");
const started = startActivitySession(s, realLong);
ok(started !== s && started.life.activitySession?.id === "study", "starting a long activity creates a session");
ok(started.life.hour === s.life.hour && started.life.activitySession.t === 0, "the clock waits while the session runs");
const need = started.life.activitySession.need;
ok(need === sessionSeconds(realLong.hours), "the session uses the activity's real-time length");
ok(tickActivitySession(started, need * 0.4, false) === started, "releasing the work button holds progress");
const part = tickActivitySession(started, need * 0.4, true);
ok(part !== started && sessionProgress(part) === 0.4 && part.life.hour === s.life.hour, "working advances progress without applying the activity yet");
const cancelled = cancelActivitySession(part);
ok(cancelled.life.activitySession === null && cancelled.life.hour === s.life.hour, "stepping away cancels the session without applying it");
const done = tickActivitySession(part, need, true);
ok(done.life.activitySession === null, "finishing the session clears it");
ok(done.life.hour > s.life.hour, "finishing the session lets the activity move the clock");
ok(done !== part && (done.life.log || []).length > (s.life.log || []).length, "finishing runs the activity's own doActivity effects and log");

// Source: openers force their hands-on step and offer no skip path; long activities use the session.
const hub = read("../campaign/LifeHub.jsx");
ok(/forcedChoice/.test(hub) && /diner_collapse/.test(hub) && /home_bea_bp/.test(hub), "the openers force their hands-on step");
ok(/forcedChoice < 0 && atEnd/.test(hub), "the openers hide the bypass choice menu");
ok(!/>Skip</.test(hub), "LifeHub no longer offers a Skip that resolves an opener");
ok(/onAbort=\{\(\) => setScene\(\{ \.\.\.scene, playing: false \}\)\}/.test(hub), "aborting CPR holds the player on the step");
ok(/else setScene\(\{ \.\.\.scene, playing: false \}\)/.test(hub), "cancelling the pressure holds the player on the step");
ok(/startActivitySession/.test(hub) && /tickActivitySession/.test(hub) && /Hold to work/.test(hub), "LifeHub runs long activities as real-time work sessions");
const hud = read("../sim3d/life/lifeHud.js");
ok(/createActivityPanel/.test(hud) && /Hold to work/.test(hud), "the 3D city has the activity session panel");
ok(!/resolves as Skip/.test(hud) && /hands-on step/.test(hud), "the 3D story panel sends hands-on choices to the story screen instead of skipping");
const world = read("../sim3d/life/lifeWorld.js");
ok(/isLongActivity/.test(world) && /startActivitySession/.test(world), "place entries start a session for long activities");
const life3d = read("../sim3d/game/life3d.js");
ok(/tickActivitySession/.test(life3d) && /createActivityPanel/.test(life3d), "the 3D city ticks the long-activity session");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
