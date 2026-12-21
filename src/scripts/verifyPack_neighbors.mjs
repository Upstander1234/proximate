import pack, { gossip, neighborsOf, STRIKES_PER_RUNG, FAVORS } from "../campaign/content/neighbors.js";
import { rngOf, base, harness, structural, runAll } from "./_packKit.mjs";
const { ok, done } = harness("neighbors");
const act = (id) => pack.activities.find((a) => a.id === id);

structural(ok, pack);
runAll(ok, pack, base({ life: { neighbors: { goodwill: 90, petition: true, strikes: 2 } } }));

// 1/2. Introduction and welcome: fire once, blocked after.
let g = base();
ok(act("nbIntroduce").block(g) === null, "introduce available at first");
const g1 = act("nbIntroduce").run(g, rngOf(1));
ok(neighborsOf(g1).goodwill > neighborsOf(g).goodwill && act("nbIntroduce").block(g1) !== null, "introduce raises goodwill then blocks");
const g2 = act("nbWelcome").run(g1, rngOf(1));
ok(neighborsOf(g2).goodwill > neighborsOf(g1).goodwill && act("nbWelcome").block(g2) !== null, "welcome gesture raises goodwill then blocks");

// 3. Thin walls: loud night adds a strike, quiet one does not; ladder escalates; apology walks it back.
const loud = act("nbPartyHost").run(base(), () => 0.1); // rng<0.6 -> complaint
ok(neighborsOf(loud).strikes === 1 && neighborsOf(loud).ownNoise === 2, "loud party draws a complaint");
const calm = act("nbPartyHost").run(base(), () => 0.9);
ok(neighborsOf(calm).strikes === 0, "lucky party draws none");
const nextDay = pack.hooks.day(loud, rngOf(2));
ok(neighborsOf(nextDay).strikes === 2 && neighborsOf(nextDay).ownNoise === 0, "own noise adds a strike at midnight and resets");
const sleepless = pack.hooks.day(base(), () => 0.9); // spike roll fails: baseline loudest resident is 2
ok(sleepless.fatigue > base().fatigue, "neighbor noise costs sleep (fatigue)");
let esc = base({ life: { neighbors: { strikes: STRIKES_PER_RUNG * 3 - 1, ownNoise: 2 } } });
esc = pack.hooks.day(esc, rngOf(4));
ok(neighborsOf(esc).rung === "formalNotice", "strikes climb the ladder to a formal notice");
const late = pack.hooks.day(base({ life: { rentLate: 1 } }), () => 0.9);
ok(neighborsOf(late).strikes === 1 && neighborsOf(pack.hooks.day(base(), () => 0.9)).strikes === 0, "late rent adds a strike, on time does not");
ok(act("nbQuiet").block(base()) !== null && act("nbQuiet").block(esc) === null, "apology available only with complaints");
ok(neighborsOf(act("nbQuiet").run(esc, rngOf(1))).strikes === neighborsOf(esc).strikes - 2, "apology removes strikes");

// 4. Petition event appears and is consumed.
ok(act("nbPetition").block(base()) !== null, "no petition, no signing");
const pet = base({ life: { neighbors: { petition: true } } });
ok(act("nbPetition").block(pet) === null && neighborsOf(act("nbPetition").run(pet, rngOf(1))).petition === false, "petition signs once");

// 5. Favors gated by goodwill; spend goodwill.
for (const k of Object.keys(FAVORS)) {
  const lo = base({ life: { neighbors: { goodwill: FAVORS[k].min - 1 } } }), hi = base({ life: { neighbors: { goodwill: FAVORS[k].min } } });
  ok(act(`favor_${k}`).block(lo) !== null && act(`favor_${k}`).block(hi) === null, `favor ${k} gated at ${FAVORS[k].min}`);
}
const loanG = act("favor_loan").run(base({ life: { neighbors: { goodwill: 80 } } }), rngOf(1));
ok(loanG.money === 500 + FAVORS.loan.cash && neighborsOf(loanG).goodwill === 78, "loan pays and spends goodwill");

// 6. Gossip: delayed, tone decides sign, applied once.
let gg = gossip(base({ life: { day: 10 } }), "Skipped rent", "bad");
const early = pack.hooks.day({ ...gg, life: { ...gg.life, day: 11 } }, () => 0.9);
ok(neighborsOf(early).goodwill === 50, "gossip does not spread on day 1");
const spread = pack.hooks.day({ ...gg, life: { ...gg.life, day: 12 } }, () => 0.9);
ok(neighborsOf(spread).goodwill < 50 && neighborsOf(spread).gossip[0].spread === true, "bad gossip lowers goodwill after delay");
const again = pack.hooks.day({ ...spread, life: { ...spread.life, day: 13 } }, () => 0.9);
ok(neighborsOf(again).goodwill === neighborsOf(spread).goodwill, "gossip applies once");
const gd = gossip(base(), "Helped out", "good");
const good = pack.hooks.day({ ...gd, life: { ...gd.life, day: 12 } }, () => 0.9);
ok(neighborsOf(good).goodwill > 50, "good gossip raises goodwill");

// Status chips.
ok(pack.status(base({ life: { neighbors: { goodwill: 20, rung: "note" } } })).length === 2, "status shows goodwill and complaint rung");
done();
