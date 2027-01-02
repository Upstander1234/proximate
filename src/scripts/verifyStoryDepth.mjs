// Story depth: a moral compass moved by choices, secrets that leak and change
// later scenes, callbacks to early choices, and several measures per relationship.
import { readFileSync } from "node:fs";
import { compassOf, moveCompass, compassView, holdSecret, leakSecret, heldSecrets, leakedSecrets, guardedLeak, callbacksFor, callbackLine, relationshipMeasures, adjustTrust, adjustRespect, SECRETS, CALLBACKS } from "../campaign/storyDepth.js";
import { resolveEvent, eventById } from "../campaign/storyEvents.js";
import { createRelationship } from "../relationships.js";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"} ${m}`); };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const g0 = (extra = {}) => ({ knowledge: 10, confidence: 10, money: 200, relationships: {}, life: {
  day: 1, hour: 9, location: "home", flags: {}, seen: {}, log: [], secrets: [],
  ...extra,
} });

// Compass.
let g = g0();
ok(compassOf(g).care === 0 && compassOf(g).honesty === 0 && compassOf(g).duty === 0, "compass starts neutral");
g = moveCompass(g, { care: 3, honesty: -2, duty: 1 });
ok(compassOf(g).care === 3 && compassOf(g).honesty === -2, "choices move the compass axes");
ok(compassView(g).axes.length === 3 && /Care: Mixed/.test(compassView(g).line), "the compass view labels the axes");
const high = moveCompass(g, { care: 20, honesty: -20, duty: 20 });
ok(compassOf(high).care === 10 && compassOf(high).honesty === -10 && compassOf(high).duty === 10, "the compass clamps to its range");

// Relationship measures.
const rel = createRelationship({ name: "A", role: "Partner", gender: "female", startFriendship: 10 });
ok(rel.trust === 50 && rel.respect === 50, "relationships carry trust and respect as well as friendship and romance");
const m = relationshipMeasures(adjustRespect(adjustTrust(rel, 8), -3));
ok(m.trust === 58 && m.respect === 47 && m.friendship === 10, "trust and respect move independently");
ok(adjustTrust(rel, 200).trust === 100 && adjustRespect(rel, -200).respect === 0, "trust and respect clamp to 0 to 100");

// Secrets can leak and then change a later scene.
let held = holdSecret(g0(), "quietFix", 1);
ok(heldSecrets(held).length === 1 && heldSecrets(held)[0].id === "quietFix", "a choice can hold a secret");
const leaked = guardedLeak({ ...held, life: { ...held.life, day: 4 } }, { compass: { care: -1 } }, 4);
ok(leaked.leaked.length === 1 && leaked.state.life.flags.secretLeaked_quietFix === true, "a due secret leaks and sets a durable flag");
ok(eventById("depth_quiet_fix_leak").when(leaked.state), "a later scene is gated on the leak flag");
const afterLeak = resolveEvent(leaked.state, "depth_quiet_fix_leak", 0);
ok(afterLeak.life.flags.depthOwnedLeak === true && compassOf(afterLeak).honesty > compassOf(leaked.state).honesty, "the leak changes the later scene and its choices move the compass");
ok(leakedSecrets(leaked.state).length === 1 && heldSecrets(leaked.state).length === 0, "a leaked secret leaves the held set");

// Small early choices come back later.
ok(callbacksFor({ life: { flags: { calledAtDiner: true } } }).some((c) => c.id === "calledAtDiner"), "the diner call is a registered callback");
ok(/911/.test(callbackLine({ life: { flags: { calledAtDiner: true } } }, "calledAtDiner")), "the diner callback remembers what the player did");
ok(CALLBACKS.frozeAtDiner.when({ life: { flags: { frozeAtDiner: true } } }) && !CALLBACKS.frozeAtDiner.when({ life: { flags: {} } }), "the callback only fires for the choice the player made");
ok(eventById("depth_callback_called").when({ life: { day: 2, seen: { diner_collapse: 1 }, flags: { calledAtDiner: true } } }), "the callback scene is playable");
ok(eventById("depth_callback_froze").when({ life: { day: 2, seen: { diner_collapse: 1 }, flags: { frozeAtDiner: true } } }), "the other diner choice has its own callback scene");

// The authored depth events wire compass, secret and relationship effects.
const kit = eventById("depth_kit_choice");
ok(kit && kit.choices.length === 3, "the early kit choice has three distinct approaches");
const honest = resolveEvent(g0({ seen: { diner_collapse: 1 } }), "depth_kit_choice", 0);
ok(honest.life.flags.depthHonestLog === true && compassOf(honest).honesty === 2 && compassOf(honest).duty === 2, "the honest choice moves the compass and sets a durable flag");
const quiet = resolveEvent(g0({ seen: { diner_collapse: 1 } }), "depth_kit_choice", 1);
ok(heldSecrets(quiet).some((s) => s.id === "quietFix") && quiet.life.flags.depthQuietFix === true, "the quiet choice holds a secret");
const partner = resolveEvent(g0({ seen: { diner_collapse: 1 } }), "depth_kit_choice", 2);
ok(partner.relationships.marcus?.trust > 50 && partner.relationships.marcus?.respect > 50, "a choice can raise trust and respect on a relationship");
ok(honest.life.log.some((e) => /Compass:/.test(e.text)), "compass movement is written to the player log");

// Source wiring.
const index = read("../campaign/events/index.js");
const events = read("../campaign/storyEvents.js");
const panel = read("../campaign/PeoplePanel.jsx");
ok(/from "\.\/depth\.js"/.test(index) && /\.\.\.DEPTH/.test(index), "the depth events are merged into the story event pool");
ok(/moveCompass/.test(events) && /holdSecret/.test(events) && /guardedLeak/.test(events) && /adjustTrust/.test(events) && /adjustRespect/.test(events), "story resolution applies compass, secrets and relationship measures");
ok(/compassView/.test(panel) && /Trust/.test(panel) && /Respect/.test(panel), "the People view shows the compass and multiple relationship measures");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
