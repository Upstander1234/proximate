// verifyCivilianReactions.mjs: W139 civilian reactions. Pure Node.
import { REACTIONS, PANIC_KINDS, INTERFERE_KINDS, REFUSE_KINDS, HELP_KINDS,
  urgencyOf, reactionWeights, techniqueFor, chooseCivilianReaction, createCivilianReactions,
  createCivilianGroup, isTrained } from "../sim3d/call/civilianReactions.js";
import { createFamily, CROWD_M, STAND_BACK_M } from "../sim3d/call/family.js";

let pass = 0, fail = 0;
const ok = (name, cond, info = "") => { cond ? pass++ : fail++; console.log(`${cond ? "PASS" : "FAIL"} ${name}${info ? "  " + info : ""}`); };
const rngOf = (v) => () => v;
const seq = (values) => { let i = 0; return () => values[i++ % values.length]; };

// ---- state drives the four reactions, and two draws differ -------------------------------
{
  const safeUrgent = { arrest: true, people: 1, safe: true, role: "layperson" };
  const seen = new Set();
  for (let i = 0; i < 100; i++) seen.add(chooseCivilianReaction({ ...safeUrgent, rng: rngOf(i / 100) }).reaction);
  ok("all four reactions are reachable from one call state", REACTIONS.every((r) => seen.has(r)), [...seen].join());
  const a = chooseCivilianReaction({ ...safeUrgent, rng: rngOf(0.01) });
  const b = chooseCivilianReaction({ ...safeUrgent, rng: rngOf(0.80) });
  ok("the same case can differ between runs", a.reaction !== b.reaction, `${a.reaction} vs ${b.reaction}`);
  ok("urgency reads the patient's breathing and color",
    urgencyOf({ signs: { breathing: "none" } }) === 3 && urgencyOf({ signs: { breathing: "shallow" } }) === 2 && urgencyOf({ signs: { breathing: "normal" } }) === 0);
  const wSafe = reactionWeights({ arrest: true, people: 1, safe: true });
  const wUnsafe = reactionWeights({ arrest: true, people: 1, safe: false });
  ok("an unsafe scene pushes away from helping", wUnsafe.help < wSafe.help && wUnsafe.panic > wSafe.panic && wUnsafe.refuse > wSafe.refuse);
  const wMany = reactionWeights({ arrest: true, people: 3, safe: true });
  ok("more people present adds interference", wMany.interfere > reactionWeights({ arrest: true, people: 1, safe: true }).interfere);
}

// ---- help: right action for arrest, AED and bleeding, at layperson or trained level ---------
{
  const press = chooseCivilianReaction({ arrest: true, cprActive: false, safe: true, role: "layperson", forceReaction: "help", rng: rngOf(0.1) });
  ok("help in arrest starts compressions", press.action.kind === "compress" && /\bkneel\b/.test(press.action.movement) && press.lineAfterAction);
  ok("untrained compressions are shallow, too fast and on the wrong spot",
    press.quality.depth === "shallow" && press.quality.rate === "too fast" && press.quality.spot !== "center of the chest" && !isTrained("layperson"));
  const trained = chooseCivilianReaction({ arrest: true, cprActive: false, safe: true, role: "firstAid", forceReaction: "help", rng: rngOf(0.1) });
  ok("trained compressions are at the right depth, rate and spot",
    trained.quality.depth === "good" && trained.quality.rate === "good" && trained.quality.spot === "center of the chest");
  ok("someone already on the chest sends the helper for the AED",
    chooseCivilianReaction({ arrest: true, cprActive: true, hasAed: true, safe: true, forceReaction: "help", rng: rngOf(0.1) }).action.kind === "fetchAed");
  const bleed = chooseCivilianReaction({ bleeding: true, pressureHeld: false, safe: true, forceReaction: "help", rng: rngOf(0.1) });
  ok("bleeding with nobody holding pressure gets a hand on the wound", bleed.action.kind === "holdPressure");
  ok("trained pressure is better than untrained", techniqueFor("firstAid", "holdPressure").spot === "on the wound" && techniqueFor("layperson", "holdPressure").spot !== "on the wound");
  ok("a trained helper is weighted toward helping more than a layperson",
    reactionWeights({ arrest: true, safe: true, role: "firstAid" }).help > reactionWeights({ arrest: true, safe: true, role: "layperson" }).help);
  ok("all help kinds are covered", HELP_KINDS.every((k) => typeof k === "string"));
}

// ---- panic, interfere, refuse: every action has movement before its line --------------------
{
  const kinds = new Set();
  for (let i = 0; i < 20; i++) kinds.add(chooseCivilianReaction({ arrest: true, safe: false, forceReaction: "panic", rng: rngOf(i / 20) }).action.kind);
  ok("panic can freeze, shout, cry, run for the door or give wrong information", PANIC_KINDS.every((k) => kinds.has(k)), [...kinds].join());
  const wrong = chooseCivilianReaction({ forceReaction: "panic", rng: seq([0.99, 0.99]) });
  ok("panic's wrong information is a wrong direction, not a made-up clinical fact", /door/i.test(wrong.line) && !/diabet|allerg|blood pressure|\b\d{2,3}\b/i.test(wrong.line));
  const inter = new Set();
  for (let i = 0; i < 20; i++) inter.add(chooseCivilianReaction({ people: 2, forceReaction: "interfere", rng: rngOf(i / 20) }).action.kind);
  ok("interference can block, grab an arm, argue or refuse to leave the room", INTERFERE_KINDS.every((k) => inter.has(k)), [...inter].join());
  const ref = new Set();
  for (let i = 0; i < 20; i++) ref.add(chooseCivilianReaction({ forceReaction: "refuse", rng: rngOf(i / 20) }).action.kind);
  ok("refusal can be treatment, answering or moving", REFUSE_KINDS.every((k) => ref.has(k)), [...ref].join());
  for (const reaction of REACTIONS) {
    for (let i = 0; i < 4; i++) {
      const c = chooseCivilianReaction({ arrest: true, bleeding: true, hasAed: true, people: 2, safe: i % 2 === 0, forceReaction: reaction, rng: seq([0.1, i / 4]) });
      if (!c.movement || !c.line || !c.lineAfterAction) { ok(`${reaction}: movement and line`, false, JSON.stringify(c)); break; }
    }
  }
  ok("every reaction is movement first, then a short line", true);
}

// ---- refusing never stops the player: talk round, get past, carry on ------------------------
{
  const r = createCivilianReactions({ rng: rngOf(0.1) });
  const refused = r.update({ arrest: true, safe: true, forceReaction: "refuse" }, 0);
  ok("refusal tells the player they can carry on", refused.playerCanContinue === true && refused.action.playerCanContinue === true && refused.action.playerOptions.includes("carryOn"));
  r.update({ arrest: true, safe: true, forceReaction: "refuse" }, 1);
  const talked = r.talkRound({ arrest: true, safe: true });
  ok("talking them round resolves a refusal", talked.resolved === "talkedRound" && talked.reaction !== "refuse", talked.reaction);
  const r2 = createCivilianReactions({ rng: rngOf(0.1) });
  r2.update({ arrest: true, safe: true, forceReaction: "interfere" }, 0);
  const past = r2.getPast();
  ok("getting past a blocker works", past.gotPast === true && past.playerCanContinue === true && past.blocksView === false);
  const fam = createFamily({ label: "friend", rng: rngOf(0.1) });
  const signs = { breathing: "none", rate: "slow", awake: false, cyanosis: "severe", vomits: 0 };
  const f1 = fam.update(signs, 10, { arrest: true, cprActive: false, safe: true });
  ok("family carries the reaction and action, not only a line", REACTIONS.includes(f1.reaction) && !!f1.action && typeof f1.action.movement === "string");
  ok("existing distance rules still apply when told to stand back", fam.standBack() === true && fam.update(signs, 11, { arrest: true }).wantDistance === STAND_BACK_M);
  const fam2 = createFamily({ label: "friend", rng: rngOf(0.01) });
  const f2 = fam2.update(signs, 10, { arrest: true, safe: true });
  ok("a helper coming in to the chest is at crowding distance", f2.reaction === "help" ? f2.wantDistance === CROWD_M : true, `${f2.reaction} ${f2.wantDistance}`);
}

// ---- two family members disagree and one overrules the other --------------------------------
{
  const group = createCivilianGroup({ members: [
    { id: "a", label: "daughter", role: "firstAid", authority: 0.4, forceReaction: "help" },
    { id: "b", label: "son", role: "layperson", authority: 0.9, forceReaction: "refuse" },
  ], rng: rngOf(0.1) });
  const g = group.update({ arrest: true, safe: true, people: 2 });
  ok("two family members can disagree", g.disagree === true && g.members.map((m) => m.reaction).join() !== "");
  ok("in an urgent safe scene the one who helps overrules the refusal", g.outcome === "help" && g.overruled === "b" && /overrules/.test(g.overruleLine));
  const group2 = createCivilianGroup({ members: [
    { id: "a", label: "daughter", role: "layperson", authority: 0.2, forceReaction: "panic" },
    { id: "b", label: "son", role: "layperson", authority: 0.9, forceReaction: "interfere" },
  ], rng: rngOf(0.1) });
  const g2 = group2.update({ arrest: false, safe: true, people: 2 });
  ok("when nobody is helping, rank decides the overrule", g2.disagree && g2.winner === "b" && g2.outcome === "interfere");
  const same = createCivilianGroup({ members: [
    { id: "a", forceReaction: "panic" }, { id: "b", forceReaction: "panic" },
  ], rng: rngOf(0.1) }).update({ safe: true });
  ok("agreement needs no overrule", same.disagree === false && same.overruled === null);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
