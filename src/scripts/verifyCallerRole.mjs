// verifyCallerRole.mjs: who called 911 beyond their label (sim3d/call/callerRole.js, family.js,
// patientRuntime.js). A nurse or off-duty medic starts calmer, gives a counted account of what
// they watched, and offers to help (once more if nobody answers, never after being told to stand
// back). A layperson behaves exactly as before. Run: node src/scripts/verifyCallerRole.mjs
import { drawCallerRole, callerRoleForCall, roleTraits, ROLE_PREVALENCE, ROLE_IDS, ROLE_TRAITS } from "../sim3d/call/callerRole.js";
import { createFamily, STAND_BACK_M } from "../sim3d/call/family.js";
import { createPatientRuntime } from "../sim3d/call/patientRuntime.js";
import { mulberry32 } from "../mapGraph.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const PR = { subj: "he", obj: "him", poss: "his" };
const NORMAL = { breathing: "normal", rate: "normal", cyanosis: "none", awake: true, out: false, cons: "awake", vomits: 0 };
const STOPPED = { breathing: "none", rate: "none", cyanosis: "severe", awake: false, out: true, cons: "unresponsive", vomits: 1 };
const SLOW_BLUE = { breathing: "shallow", rate: "slow", rr: 6, cyanosis: "severe", awake: false, out: true, cons: "unresponsive", vomits: 0 };
const OUT_CALM = { breathing: "normal", rate: "normal", rr: 16, cyanosis: "none", awake: false, out: true, cons: "unresponsive", vomits: 0 };

// ---- The draw. ----
{
  const a = drawCallerRole(mulberry32(11)), b = drawCallerRole(mulberry32(11));
  check("same seed, same caller", a === b);
  const rng = mulberry32(5), count = Object.fromEntries(ROLE_IDS.map((k) => [k, 0]));
  for (let i = 0; i < 20000; i++) count[drawCallerRole(rng)]++;
  check("prevalence table sums to 1", Math.abs(ROLE_PREVALENCE.reduce((s, [, p]) => s + p, 0) - 1) < 1e-9);
  check("laypeople are the majority", count.layperson / 20000 > 0.75 && count.layperson / 20000 < 0.85, `${(count.layperson / 20000).toFixed(3)}`);
  check("a nurse and a medic turn up", count.nurse > 500 && count.medic > 250 && count.firstAid > 2000, JSON.stringify(count));
  check("the draw follows the table", ROLE_PREVALENCE.every(([k, p]) => Math.abs(count[k] / 20000 - p) < 0.012));
  check("unknown roles read as laypeople", roleTraits("astronaut") === ROLE_TRAITS.layperson && drawCallerRole(() => 1) === "layperson");
  check("every offer line is plain text with no em dash", ROLE_IDS.every((k) => [ROLE_TRAITS[k].offer, ROLE_TRAITS[k].insist].every((s) => s == null || !s.includes("\u2014"))));
  // Per-call draw: same scenario and history, same role; roles vary across scenarios and are all valid.
  check("a scenario's caller role is the same every time", callerRoleForCall("od", 0) === callerRoleForCall("od", 0) && ROLE_IDS.includes(callerRoleForCall("od", 0)));
  const seen = new Set();
  for (let i = 0; i < 200; i++) seen.add(callerRoleForCall(`scen${i}`, 0));
  check("across scenarios every role turns up, laypeople most", ROLE_IDS.every((k) => seen.has(k)), [...seen].join());
}

// ---- Layperson: nothing changed. ----
{
  const lay = createFamily({ label: "friend", pr: PR });
  check("layperson starts at the old 0.55 panic", lay.state.panic === 0.55 && lay.role === "layperson");
  lay.update(NORMAL, 12, { canHear: false });
  lay.update(SLOW_BLUE, 40, { canHear: false });
  const said = lay.recap();
  check("layperson's recap keeps its old wording", said === `"His breathing got really slow. He passed out. His lips went gray."`, String(said));
  let offered = false;
  for (let t = 41; t <= 120; t++) {
    lay.update(SLOW_BLUE, t, { canHear: true });
    if (lay.state.offeredHelp) offered = true;
  }
  check("a layperson never offers to help", !offered);
}

// ---- Nurse and off-duty medic: calmer, counted account, offer to help. ----
for (const role of ["nurse", "medic"]) {
  const traits = roleTraits(role);
  const f = createFamily({ label: "friend", pr: PR, role });
  check(`${role}: starts calmer than a layperson`, f.state.panic < 0.55 && f.state.panic === traits.startPanic);
  check(`${role}: carries its role and title`, f.role === role && f.roleTitle === traits.title);
  f.update(NORMAL, 12, { canHear: false });
  f.update(SLOW_BLUE, 45, { canHear: false });
  const said = f.recap();
  check(`${role}: tells the rate they counted, not "really slow"`, /breathing about 6 times a minute/i.test(said) && /He passed out\./.test(said) && /lips are blue/.test(said) && !/really slow/.test(said), String(said));
  check(`${role}: a patient who stops breathing is still reported as stopped`, (() => {
    const g = createFamily({ label: "friend", pr: PR, role });
    g.update(NORMAL, 12, { canHear: false });
    g.update(STOPPED, 50, { canHear: false });
    return /^"He stopped breathing\. He passed out\. He threw up\. His lips are blue\."$/.test(g.recap());
  })());
  // The offer: no offer out of earshot, none before they have told what they watched, then one line.
  let say = null;
  f.update(SLOW_BLUE, 60, { canHear: false });
  check(`${role}: no offer while the crew are out of earshot`, !f.state.offeredHelp);
  let offeredAt = null, saidLine = null, repeatedAt = null, repeatedLine = null;
  for (let t = 60; t <= 140; t++) {
    const r = f.update(SLOW_BLUE, t, { canHear: true });
    if (r.say && f.state.offeredHelp && !offeredAt) { offeredAt = t; saidLine = r.say; }
    if (r.say && f.state.insistedHelp && !repeatedAt) { repeatedAt = t; repeatedLine = r.say; }
  }
  check(`${role}: offers to help once the crew are with them`, offeredAt != null && saidLine === `"${traits.offer}"`, String(saidLine));
  check(`${role}: asks once more about 30 s later when nobody answers`, repeatedAt != null && repeatedAt - offeredAt >= 30 && repeatedAt - offeredAt <= 40 && repeatedLine === `"${traits.insist}"`, `${repeatedAt - offeredAt} s`);
  check(`${role}: stops asking after that`, (() => { let more = 0; for (let t = 141; t <= 300; t++) { const r = f.update(SLOW_BLUE, t, { canHear: true }); if (r.say && /nurse|EMT|help|let me/i.test(r.say) && !/okay/i.test(r.say)) more++; } return more === 0; })());
}

// Being told to stand back ends the offer; a calm patient calms an expert faster than a layperson.
{
  // A patient who is out but not blue or struggling, with the crew working, keeps the nurse calm
  // enough (panic under ASK_AGAIN_PANIC) that no unanswered question clears the stand-back order.
  const f = createFamily({ label: "friend", pr: PR, role: "nurse" });
  f.update(NORMAL, 12, { canHear: false });
  f.update(OUT_CALM, 45, { canHear: false });
  const rec = f.recap();
  check("the nurse still reports what changed", /passed out/i.test(rec ?? ""), String(rec));
  const working = { canHear: true, crewWorking: true };
  let offered = false;
  for (let t = 60; t <= 80; t++) { f.update(OUT_CALM, t, working); if (f.state.offeredHelp) offered = true; }
  check("the nurse offers before being told to stand back", offered);
  check("the nurse is calm while the crew work", f.panic < 0.55, f.panic.toFixed(2));
  f.standBack();
  let again = false;
  for (let t = 81; t <= 200; t++) { const r = f.update(OUT_CALM, t, working); if (r.say && /nurse|let me/i.test(r.say)) again = true; }
  check("told to stand back, the nurse does not ask again", !again && f.state.toldToStandBack, `again ${again} told ${f.state.toldToStandBack}`);

  const lay = createFamily({ label: "friend", pr: PR }), nur = createFamily({ label: "friend", pr: PR, role: "nurse" });
  for (let t = 0; t <= 20; t++) { lay.update(SLOW_BLUE, t, { crewWorking: true }); nur.update(SLOW_BLUE, t, { crewWorking: true }); }
  check("watching the crew work calms a nurse more than a layperson", nur.panic < lay.panic - 0.05, `${nur.panic.toFixed(2)} vs ${lay.panic.toFixed(2)}`);
  check("both still calm when the patient is awake", (() => {
    const a = createFamily({ pr: PR }), b = createFamily({ pr: PR, role: "medic" });
    for (let t = 0; t <= 20; t++) { a.update(NORMAL, t); b.update(NORMAL, t); }
    return Math.abs(a.panic - 0.15) < 0.02 && Math.abs(b.panic - 0.15) < 0.02;
  })());
}

// ---- The runtime carries the role through and the scene hears the offer. ----
{
  const rt = createPatientRuntime("od", { callerRole: "nurse" });
  check("runtime hands the role to the caller", rt.family.role === "nurse");
  for (let i = 0; i < 300; i++) rt.update(0.1);
  rt.arrive();
  let heardOffer = null;
  for (let i = 0; i < 300 && !heardOffer; i++) {
    rt.update(0.1);
    for (const c of rt.takeChanges()) if (c.kind === "bystanderSays" && /nurse/.test(c.say)) heardOffer = c.say;
  }
  check("the scene hears the nurse offer to help after the recap", !!heardOffer && /^FRIEND: "I'm a nurse\./.test(heardOffer), String(heardOffer));
  const plain = createPatientRuntime("od");
  check("without a passed role the runtime draws the caller from the scenario", plain.family.role === callerRoleForCall("od", 0) && plain.family.state.panic === roleTraits(plain.family.role).startPanic);
  const again = createPatientRuntime("od", { callerPast: { met: 1 } });
  check("the role for a call with history is drawn from scenario and history", again.family.role === callerRoleForCall("od", 1) && ROLE_IDS.includes(again.family.role));
  const calmNurse = createFamily({ label: "friend", pr: PR, role: "nurse" });
  check("a calm patient still lets a nurse stand at the usual distance", calmNurse.update(NORMAL, 5).wantDistance === STAND_BACK_M);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
