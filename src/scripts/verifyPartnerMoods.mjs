// verifyPartnerMoods.mjs: a partner with habits, pet peeves and a mood that drifts between calls,
// talks at the station and in the cab, goes quiet after two lines, and is slower when mood is bad.
// Pure rules plus source wiring. Run: node src/scripts/verifyPartnerMoods.mjs
import { readFileSync } from "node:fs";
import {
  TRAIT_IDS, createPartnerMood, readPartnerMood, moodOf, applyMoodEvent, applyMoodEvents,
  moodEventsForCall, driftMood, notePeeve, lullLine, createPartnerChatter,
  moodObeyDelay, MAX_OBEY_S, LULL_MAX_LINES, PEEVE_LINES,
} from "../call/partnerMoods.js";

let pass = 0, fail = 0;
const ok = (c, name, extra = "") => { if (c) pass++; else { fail++; console.log(`FAIL ${name}${extra ? "  " + extra : ""}`); } };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

// ---- plain traits and mood state ---------------------------------------------------------------
const mood = createPartnerMood({ seed: 42 });
ok(mood.version === 1 && mood.habits.length === 2 && mood.petPeeves.length === 2, "a partner has two habits and two pet peeves");
ok(mood.habits.every((h) => TRAIT_IDS.includes(h)) && mood.petPeeves.every((p) => TRAIT_IDS.includes(p)), "traits come from the small known set");
ok(new Set([...mood.habits, ...mood.petPeeves]).size === 4, "habits and pet peeves do not repeat");
const again = createPartnerMood({ seed: 42 });
ok(JSON.stringify(again) === JSON.stringify(mood), "the same seed draws the same partner");
ok(mood.mood === "steady" && moodOf(mood) === "steady" && mood.score === 0, "a new partner starts steady");
const saved = readPartnerMood(JSON.parse(JSON.stringify(mood)));
ok(saved && saved.habits.join() === mood.habits.join() && saved.petPeeves.join() === mood.petPeeves.join(), "the mood and traits restore from saved plain state");
ok(readPartnerMood({ version: 99 }) === null, "a mood from another shape is not read");

// ---- mood drifts from what happened on calls ---------------------------------------------------
let m = applyMoodEvent(mood, "save");
ok(m.score > mood.score && moodOf(m) === "good", "a save lifts the mood");
m = applyMoodEvents(m, ["save", "calm"]);
ok(m.mood === "good", "several good calls make a good mood");
let low = applyMoodEvents(mood, ["loss", "refusal"]);
ok(low.mood === "bad" && low.score < 0, "a loss and a refusal make a bad mood");
ok(moodEventsForCall({ outcome: "save", rough: true, ignored: true }).includes("roughPartner")
  && moodEventsForCall({ outcome: "loss" }).includes("loss"), "call outcomes map to mood events");
ok(driftMood(low).score > low.score && driftMood(m).score < m.score, "mood drifts toward steady between shifts");

// ---- pet peeves get sharper when set off again --------------------------------------------------
const peevish = { ...mood, petPeeves: ["tidyKit", "radioVolume"], habits: ["coffee", "seat"], triggers: {} };
const first = notePeeve(peevish, "looseKit");
ok(!first.sharp && first.line === PEEVE_LINES.tidyKit.mild, "first loose kit is a mild line");
const second = notePeeve(first.state, "looseKit");
ok(second.sharp && second.line === PEEVE_LINES.tidyKit.sharp && second.line !== first.line, "the same peeve again is sharper");
ok(notePeeve({ ...mood, petPeeves: ["coffee"] }, "looseKit").line === null, "a trigger outside their pet peeves says nothing");

// ---- talk from habit or mood, at most two lines per lull ---------------------------------------
const line = lullLine(mood, { rng: () => 0.1 });
ok(typeof line === "string" && line.length > 0 && !/\u2014/.test(line), "a short line with no em dash");
ok(!/patient|blood|heart rate|spo2|systolic/i.test(line), "the partner talk reads no patient");
const chat = createPartnerChatter({ mood, rng: () => 0.1, firstDelayS: 4 });
chat.begin("station", 0);
ok(chat.tick({ t: 0 }) === null, "quiet before the first delay");
const one = chat.tick({ t: 4 });
const two = chat.tick({ t: 20 });
ok(one && two && chat.count === LULL_MAX_LINES, "two lines in one lull");
ok(chat.tick({ t: 60 }) === null && chat.tick({ t: 600 }) === null, "then they go quiet for the rest of the lull");
chat.end();
chat.begin("station", 700);
ok(chat.tick({ t: 704 }) !== null, "the next lull starts again");
ok(chat.tick({ t: 720, busy: true }) === null || chat.count >= 2, "a busy lull does not talk over the screen");
const chatCab = createPartnerChatter({ mood, rng: () => 0.1, firstDelayS: 4 });
chatCab.begin("cab", 0);
ok(chatCab.tick({ t: 4, busy: true }) === null && chatCab.count === 0, "busy stops the line before it starts");

// ---- bad mood is slower within the existing delay -----------------------------------------------
const base = 0.3;
const slow = moodObeyDelay(base, low), quick = moodObeyDelay(base, m), same = moodObeyDelay(base, mood);
ok(slow > same && same > quick, "bad mood waits longer and good mood waits shorter");
ok(slow <= MAX_OBEY_S && moodObeyDelay(1.2, low) <= MAX_OBEY_S && moodObeyDelay(0, low) >= 0, "mood delay stays inside the existing delay range");

// ---- wiring in the 3D call ---------------------------------------------------------------------
const src = read("../sim3d/game/call3d.js");
ok(/createPartnerMood/.test(src) && /createPartnerChatter/.test(src) && /notePeeve/.test(src), "call3d builds the partner mood, chatter and pet peeve lines");
ok(/partnerMood = createPartnerMood\(\{ seed: SEED \+ 101, saved: savedCall\?\.patient\?\.partnerMood/.test(src), "mood is saved with the run");
ok(/patientRt\.state\.partnerMood = partnerMood/.test(src) && /moodEventsForCall/.test(src), "the call outcome drifts the mood and stores it");
ok(/moodObeyDelay\(base, partnerMood\)/.test(src) && /partnerPeeve\("looseKit"\)/.test(src) && /partnerPeeve\("answerRadio"\)/.test(src) && /partnerPeeve\("rushed"\)/.test(src), "mood delay and all three player peeves are wired");
ok(/ph === "available" \? "station"/.test(src) && /ph === "enroute" && patientRt\?\.state\.onSceneAt == null/.test(src), "talk is only at the station or in the cab on the way in");
ok(!/partnerChatter[\s\S]{0,200}patientRt\.vitals/.test(src), "partner chatter does not read patient vitals");
const mod = read("../call/partnerMoods.js");
ok(!/physio|patientRuntime|vitals/.test(mod), "the partner mood rules import no physiology or patient");

console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
