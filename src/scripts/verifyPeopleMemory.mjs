// verifyPeopleMemory.mjs: what a caller remembers of the player from one call to the next
// (sim3d/people/memory.js with call/family.js). node src/scripts/verifyPeopleMemory.mjs
import { createIncident } from "../incident/incident.js";
import { peopleOf } from "../incident/domains/people.js";
import { createPeopleMemory, rememberIncident, linkCaller, attitude, MEMORY_KEY } from "../sim3d/people/memory.js";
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

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
