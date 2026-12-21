import pack, { arcsOf, EVICTION_WEEKS, NOTICE_AT } from "../campaign/content/arcs.js";
import { rngOf, base, harness, structural, runAll } from "./_packKit.mjs";
const { ok, done } = harness("arcs");
const act = (id) => pack.activities.find((a) => a.id === id);
const withArcs = (patch, extra = {}) => base({ ...extra, life: { arcs: patch, ...(extra.life || {}) } });

structural(ok, pack);
for (const patch of [{ mentor: "open" }, { scholarship: "offer" }, { scholarship: "taken", obligation: 2 }, { stranger: "claim" }, { stranger: "verified" }, { eviction: "open", arrears: 600, weeksLeft: 4 }, { pledge: "invite" }, { pledge: "member", notoriety: 2 }])
  runAll(ok, pack, withArcs(patch));

// Every arc activity is blocked while its arc is dormant (silent when it should not fire).
for (const a of pack.activities.filter((x) => x.id.match(/^arc(Mentor|Sch|Str|Ev|Pledge)/)))
  ok(a.block(base()) !== null, `${a.id} hidden while dormant`);

// Triggers fire when conditions hold and stay silent otherwise.
const hit = () => 0.001, miss = () => 0.99;
ok(arcsOf(pack.hooks.day(base({ life: { day: 40 } }), hit)).mentor === "open" && arcsOf(pack.hooks.day(base({ life: { day: 40 } }), miss)).mentor === "dormant", "mentor arc triggers on a lucky day only");
ok(arcsOf(pack.hooks.day(base({ life: { day: 5 } }), hit)).mentor === "dormant", "mentor arc waits until its earliest day");
const late = pack.hooks.day(base({ life: { rentLate: 1 } }), miss);
ok(arcsOf(late).eviction === "open" && arcsOf(late).arrears === 150 && arcsOf(late).weeksLeft === EVICTION_WEEKS, "late rent opens the eviction arc");
ok(arcsOf(pack.hooks.day(base(), miss)).eviction === "dormant", "no late rent, no eviction arc");

// 1. Mentor: three branches change reputation in different directions and close the arc.
const m = withArcs({ mentor: "open" });
const exposed = act("arcMentorExpose").run(m, rngOf(1)), defended = act("arcMentorDefend").run(m, rngOf(1));
ok(exposed.reputation > m.reputation && defended.reputation < m.reputation && arcsOf(exposed).mentor === "resolved" && arcsOf(exposed).integrity > arcsOf(defended).integrity, "expose raises reputation and integrity, defend costs reputation");
ok(act("arcMentorInherit").run(m, () => 0.1).reputation > m.reputation && act("arcMentorInherit").run(m, () => 0.9).reputation < m.reputation, "inheriting can go either way");
ok(act("arcMentorExpose").block(exposed) !== null, "resolved arc closes its choices");

// 2. Scholarship: take pays and creates an obligation that nags weekly until repaid.
const s = withArcs({ scholarship: "offer" });
const took = act("arcSchTake").run(s, rngOf(1));
ok(took.money === 4500 && arcsOf(took).obligation === 2, "taking the scholarship pays and creates an obligation");
ok(pack.hooks.week(took, miss).morale < took.morale && pack.hooks.week(s, miss).morale === s.morale, "obligation nags morale weekly, an untaken offer does not");
const repaid = act("arcSchRepay").run(act("arcSchRepay").run(took, rngOf(1)), rngOf(1));
ok(arcsOf(repaid).obligation === 0 && arcsOf(repaid).scholarship === "resolved", "doing the favor twice clears the obligation");
ok(act("arcSchBargain").run(s, () => 0.1).money === 3000 && act("arcSchBargain").run(s, () => 0.9).money === 500, "bargaining works half the time");
ok(arcsOf(act("arcSchRefuse").run(s, rngOf(1))).integrity === 1, "refusing raises integrity");

// 3. Stranger: investigation reveals truth; settling a true claim costs $300; ignoring has social cost after delay.
const trueClaim = withArcs({ stranger: "claim", strangerTrue: true }), falseClaim = withArcs({ stranger: "claim", strangerTrue: false });
ok(arcsOf(act("arcStrInvestigate").run(trueClaim, rngOf(1))).stranger === "verified" && arcsOf(act("arcStrInvestigate").run(falseClaim, rngOf(1))).stranger === "resolved", "investigation tells true from false");
ok(act("arcStrInvestigate").block(base({ money: 10, life: { arcs: { stranger: "claim" } } })) !== null, "investigation needs the fee");
ok(act("arcStrSettle").run(withArcs({ stranger: "verified" }), rngOf(1)).money === 200, "settling a true claim costs $300");
let ign = act("arcStrIgnore").run(trueClaim, rngOf(1));
for (let i = 0; i < 2; i++) ign = pack.hooks.week(ign, miss);
ok(ign.reputation === 0 && arcsOf(ign).stranger === "ignored", "two weeks of ignoring: nothing yet");
ign = pack.hooks.week(ign, miss);
ok(ign.reputation === -3 && arcsOf(ign).stranger === "resolved", "third week: others find out");

// 4. Eviction: countdown, side jobs, family once, payday trap, payoff ends it, expiry evicts.
const ev = withArcs({ eviction: "open", arrears: 600, weeksLeft: 2 });
ok(arcsOf(pack.hooks.week(ev, miss)).weeksLeft === 1, "eviction clock ticks weekly");
const gone = pack.hooks.week(pack.hooks.week(ev, miss), miss);
ok(arcsOf(gone).eviction === "resolved" && gone.life.mood < ev.life.mood, "clock expiry evicts and hurts mood");
const fam = act("arcEvFamily").run(ev, rngOf(1));
ok(fam.money === 700 && act("arcEvFamily").block(fam) !== null, "family helps once only");
const pd = act("arcEvPayday").run(ev, rngOf(1));
ok(pd.money === 900 && pd.debt === 520 && arcsOf(pd).integrity === -1, "payday advance gives cash and a bigger debt");
const rich = base({ money: 700, life: { arcs: { eviction: "open", arrears: 600, weeksLeft: 4 } } });
const paid = act("arcEvPay").run(rich, rngOf(1));
ok(arcsOf(paid).eviction === "resolved" && arcsOf(paid).arrears === 0, "paying the arrears off ends the arc");
const partial = act("arcEvPay").run(base({ money: 250, life: { arcs: { eviction: "open", arrears: 600, weeksLeft: 4 } } }), rngOf(1));
ok(arcsOf(partial).arrears === 350 && arcsOf(partial).eviction === "open", "partial payment lowers arrears and keeps the arc open");

// 5. Enterprise: revenue scales with level and partner; exhaustion builds; rest relieves; partner can skim.
const started = act("arcEntStart").run(base(), rngOf(1));
ok(arcsOf(started).ent.open && started.money === 200 && act("arcEntStart").block(started) !== null, "starting costs money and only once");
const wk1 = pack.hooks.week(started, miss), grown = act("arcEntGrow").run(started, rngOf(1));
ok(wk1.money === started.money + 60 && pack.hooks.week(grown, miss).money - grown.money === 120, "revenue scales with level");
const partnered = act("arcEntPartner").run(started, rngOf(1));
ok(pack.hooks.week(partnered, miss).money - partnered.money === 90, "partner adds 50 percent revenue");
ok(pack.hooks.week(partnered, () => 0.01).money < pack.hooks.week(partnered, miss).money, "a partner may skim");
let worn = started; for (let i = 0; i < 6; i++) worn = pack.hooks.week(worn, miss);
ok(worn.life.burnout > 0 && started.life.burnout === 0 && arcsOf(worn).ent.exhaustion === 6, "success exhausts: burnout after six weeks");
ok(act("arcEntRest").block(started) !== null && act("arcEntRest").block(worn) === null && arcsOf(act("arcEntRest").run(worn, rngOf(1))).ent.exhaustion === 4, "rest only helps when worn down");
ok(act("arcEntGrow").block(act("arcEntGrow").run(act("arcEntGrow").run(started, rngOf(1)), rngOf(1))) !== null, "capacity caps at level 3");

// 6. Pledge: keep raises notoriety, which risks reputation; report resets it; break costs integrity.
const inv = withArcs({ pledge: "invite" });
const mem = act("arcPledgeJoin").run(inv, rngOf(1));
ok(arcsOf(mem).pledge === "member" && arcsOf(act("arcPledgeDecline").run(inv, rngOf(1))).pledge === "resolved", "join or decline");
const kept = act("arcPledgeKeep").run(mem, rngOf(1));
ok(arcsOf(kept).notoriety === 2 && pack.hooks.week(kept, () => 0.05).reputation < 0 && pack.hooks.week(kept, miss).reputation === 0, "notoriety risks reputation hits");
const rep = act("arcPledgeReport").run(kept, rngOf(1));
ok(arcsOf(rep).notoriety === 0 && rep.reputation > 0 && arcsOf(rep).pledge === "resolved", "reporting resets notoriety and helps reputation");
ok(arcsOf(act("arcPledgeBreak").run(mem, rngOf(1))).integrity === -1, "quietly dropping out costs integrity");

// Integrity read: sustained shortcuts cost reputation weekly; clean integrity does not.
const shady = withArcs({ integrity: NOTICE_AT });
ok(pack.hooks.week(shady, miss).reputation === -1 && pack.hooks.week(withArcs({ integrity: 0 }), miss).reputation === 0, "low integrity costs reputation");
ok(pack.status(shady).length === 1 && pack.status(base()).length === 0, "status shows what matters only");
done();
