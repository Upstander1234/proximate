// verifyPeopleMemory.mjs: what a caller remembers of the player from one call to the next
// (sim3d/people/memory.js with call/family.js), and what passers-by do (people/reactions.js). node src/scripts/verifyPeopleMemory.mjs
import { createIncident } from "../incident/incident.js";
import { peopleOf } from "../incident/domains/people.js";
import { createPeopleMemory, rememberIncident, linkCaller, nearMissed, attitude, MEMORY_KEY, TOWN } from "../sim3d/people/memory.js";
import { reactTo, TEMPERS } from "../sim3d/people/reactions.js";
import { createCrowd } from "../sim3d/people/crowd.js";
import { createFamily, GREETINGS, ANSWER_WAIT_S } from "../sim3d/call/family.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const box = new Map();
const storage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v), removeItem: (k) => box.delete(k) };
const signs = { breathing: "shallow", rate: "slow", rr: 6, cyanosis: "mild", awake: false, out: true, vomits: 0, cons: "unresponsive" };
const CASUALTY = "od@b1", ID = `caller:${CASUALTY}`;

/** One call. talk(family) is what the crew say once they are with the caller. */
function call(talk, { deliver = true, seconds = 90 } = {}) {
  const incident = createIncident(), memory = createPeopleMemory({ storage });
  rememberIncident(incident, memory);
  const past = memory.about(ID);
  const family = createFamily({ fears: ["dying", "legal"], past });
  const sync = linkCaller(incident, { family, casualty: CASUALTY });
  const start = { panic: family.state.panic, fears: { ...family.state.fears }, reassured: family.reassured };
  const said = [];
  let recap = null, ignored = null;
  for (let t = 0; t <= seconds; t += 0.5) {
    const f = family.update(signs, t, { canHear: t >= 15 });
    if (t >= 15) recap ??= family.recap();
    if (f.say) said.push({ t, say: f.say });
    talk?.(family, t);
    if (family.state.ignored && ignored == null) ignored = t;
    sync(t, t >= 15);
  }
  if (deliver) {
    incident.post("casualty.found", { id: CASUALTY }, seconds);
    incident.post("casualty.delivered", { id: CASUALTY }, seconds);
  }
  sync(seconds, true);
  return { incident, past, start, recap, said, family, ignoredAt: ignored, after: memory.about(ID) };
}

// A first call, handled well.
const first = call((f, t) => {
  if (f.state.pending) f.answer(); // every question they ask gets a reply
  if (t === 20) { f.reassure(["dying"]); f.reassure(["legal"]); }
});
check("a stranger has no past", first.past.attitude === "stranger" && first.past.met === 0);
check("a stranger starts as callers always have", first.start.panic === 0.55 && first.start.reassured === 0);
check("no greeting for a stranger", !Object.values(GREETINGS).some((g) => first.recap?.includes(g)), first.recap);
check("the incident knows who was met", peopleOf(first.incident, { role: "caller" }).map((p) => p.id).join() === ID);
check("met once", first.after.met === 1, JSON.stringify(first.after));
check("reassurance and getting their person to hospital build trust", first.after.trust >= 0.75 && first.after.frustration === 0);
check("they are now friendly", first.after.attitude === "friendly");

// Saying it all again in the same call, or replaying the facts, counts once.
const again = call(null);
check("they greet the crew they trust", again.recap?.includes(GREETINGS.friendly), again.recap);
check("trust answers the fear of the police, not the fear of losing them", again.start.fears.legal === 1 && again.start.fears.dying > 0 && again.start.fears.dying < 1);
check("a trusting caller starts calmer on the whole", again.start.reassured > 0.5 && again.start.reassured < 1);
check("a fear answered by trust is not counted as said on this call", !peopleOf(again.incident)[0].deeds.reassured);
check("memory is kept in storage", JSON.parse(box.get(MEMORY_KEY)).people[ID].met === 2);

// Seconds from their first question to counting it as ignored.
function ignoredAt(c) { return c.ignoredAt - c.said.find((l) => l.t >= 20).t; }
// A caller left unanswered.
box.clear();
const cold = call(null, { deliver: false, seconds: 130 });
check("an unanswered question is remembered", cold.after.frustration >= 0.3 && cold.after.attitude === "frustrated", JSON.stringify(cold.after));
const back = call(null, { deliver: false, seconds: 130 });
check("they say so next time", back.recap?.includes(GREETINGS.frustrated), back.recap);
check("they start more wound up", back.start.panic > cold.start.panic);
check("and give up waiting sooner", ignoredAt(back) < ignoredAt(cold), `${ignoredAt(back)} s against ${ignoredAt(cold)} s of ${ANSWER_WAIT_S}`);

// Storage that fails leaves everyone a stranger, and nothing throws.
const broken = createPeopleMemory({ storage: { getItem: () => "{not json", setItem: () => { throw new Error("full"); }, removeItem: () => {} } });
broken.meet("x"); broken.did("x", "nearMiss"); broken.did("x", "nonsense");
check("broken storage is survived", broken.about("x").met === 1 && broken.about("x").attitude === "wary");
const none = createPeopleMemory({ storage: null });
check("no storage at all is a stranger", none.about("y").attitude === "stranger" && attitude(null) === "stranger");

// Old people are forgotten first.
box.clear();
const many = createPeopleMemory({ storage });
for (let i = 0; i < 230; i++) many.meet(`p${i}`);
check("memory is capped", Object.keys(JSON.parse(box.get(MEMORY_KEY)).people).length === 200 && many.about("p0").met === 0 && many.about("p229").met === 1);

// Passers-by (sim3d/people/reactions.js), one at a time.
const walker = (x = 0, z = 0) => ({ x, z });
const truck = (x, speed, siren = false) => ({ x, z: 0, speed, siren });
const react = (w, i, what) => reactTo(w, i, { truck: null, emergency: null, ...what }, 0.1);
const idx = (t) => TEMPERS.indexOf(t);
check("nothing going on, everybody walks", TEMPERS.every((_, i) => react(walker(), i, {}).stance === "walk"));
const scene = { x: 10, z: 0 };
check("a watcher stops and looks", react(walker(), idx("watcher"), { emergency: scene }).stance === "watch");
check("a filmer films", react(walker(), idx("filmer"), { emergency: scene }).stance === "film");
check("a minder carries on", react(walker(), idx("minder"), { emergency: scene }).stance === "walk");
check("a wary one walks away", react(walker(), idx("wary"), { emergency: scene }).from === scene);
check("too close, nobody stops", react(walker(6, 0), idx("watcher"), { emergency: scene }).stance === "walk");
check("too far to notice", react(walker(60, 0), idx("watcher"), { emergency: scene }).stance === "walk");
check("a town that distrusts the crew does not gather", react(walker(), idx("watcher"), { emergency: scene, wary: true }).from === scene);
const near = walker();
check("normal driving in the near lane startles nobody", !react(walker(), 0, { truck: truck(3.5, 13) }).nearMiss);
check("creeping past close is no near miss", !react(walker(), 0, { truck: truck(2, 3) }).nearMiss);
const miss = react(near, 0, { truck: truck(2, 13) });
check("a fast truck close by is one, and they shout", miss.nearMiss && miss.stance === "startled" && !!miss.shout);
check("counted once while they are shaken", !react(near, 0, { truck: truck(2, 13) }).nearMiss);
check("with the siren going they do not shout", react(walker(), 0, { truck: truck(2, 13, true) }).shout === null);
for (let i = 0; i < 40; i++) react(near, 0, {});
check("they calm down", react(near, 0, {}).stance === "walk");
check("but flinch when it comes by again", react(near, 0, { truck: truck(10, 8) }).stance === "startled");
check("somebody it never startled does not", react(walker(), 0, { truck: truck(10, 8) }).stance === "walk");

// The town remembers it, and a delivery eases it.
box.clear();
{
  const incident = createIncident(), memory = createPeopleMemory({ storage });
  rememberIncident(incident, memory);
  nearMissed(incident, 1, 5); nearMissed(incident, 1, 6);
  check("a near miss is remembered by the town, once", memory.about(TOWN).fear === 0.4 && memory.about(TOWN).attitude === "wary", JSON.stringify(memory.about(TOWN)));
  incident.post("casualty.found", { id: CASUALTY }, 7);
  incident.post("casualty.delivered", { id: CASUALTY }, 8);
  check("getting somebody to hospital eases it", memory.about(TOWN).fear < 0.3);
}

// The crowd moves them: a stopped walker stays put and faces the thing.
{
  const roads = [{ a: { x: 0, y: -200 }, b: { x: 0, y: 200 }, width: 7, e: { type: "local" } }];
  let k = 0;
  const crowd = createCrowd({ roads, rng: () => ((k = (k * 9301 + 49297) % 233280) / 233280), count: 4, focus: { x: 0, z: 0 } });
  const w = crowd.walkers.find((q) => q.road), i = crowd.walkers.indexOf(w), at = { x: w.x, z: w.z }, target = { x: w.x + 10, z: w.z };
  crowd.step(1, { x: 0, z: 0 }, null, (q) => (q === w ? { stance: "watch", face: target } : null));
  check("a watcher stands still and turns to it", w.x === at.x && w.z === at.z && Math.abs(w.yaw - Math.PI / 2) < 0.01, `${i} ${w.yaw}`);
  const before = Math.abs(w.z - target.z);
  crowd.step(1, { x: 0, z: 0 }, null, (q) => (q === w ? { stance: "walk", from: { x: w.x, z: w.z - 5 } } : null));
  check("walking away goes the other way, faster", w.z - at.z > w.v * 1.4 && before === 0, `${w.z - at.z}`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
