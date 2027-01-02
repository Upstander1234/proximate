// verifyPetScene.mjs: pets underfoot at a call (W293): derived from scene and history data,
// movement and reactions, the family put-away action, and the call and review wiring. Pure.
import { readFileSync } from "node:fs";
import { petForCall, createPet, PET_INFO, PET_ACTION_SLOW, PET_WALK_PACE } from "../sim3d/call/petScene.js";

let pass = 0, fail = 0;
const ok = (cond, what, detail = "") => { if (cond) pass++; else { fail++; console.log("FAIL", what, detail); } };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const noDash = (s) => !String(s).includes("\u2014");

// ---- derivation from existing scene and history data -------------------------------------------
{
  const dog = petForCall({ staging: { dogLoose: true, bystander: { label: "friend" } }, key: "od" });
  ok(dog?.kind === "dog", "dogLoose brings the patient's dog");
  ok(petForCall({ staging: { dependent: "pet" }, key: "od" })?.kind === "dog", "a dependent pet brings a dog");
  ok(petForCall({ staging: { bystander: { label: "x" } }, variety: { place: { id: "street" } }, key: "od" }) === null, "a street call has no pet");
  ok(petForCall({ staging: { bystander: { label: "x" } }, variety: { place: { id: "outdoors" } }, key: "od" }) === null, "an outdoor call has no pet");
  const bird = petForCall({ staging: { bystander: { label: "friend", does: ["looks after a pet"] } }, variety: { place: { id: "apartment" } }, key: "bird" });
  ok(bird && ["dog", "cat", "bird"].includes(bird.kind), "a household call with a pet carer has a pet");
  let sawBird = false, sawCat = false;
  for (let i = 0; i < 40; i++) {
    const p = petForCall({ staging: { bystander: { label: "friend", does: ["looks after a pet"] } }, variety: { place: { id: "apartment" } }, key: `k${i}` });
    if (p?.kind === "bird") sawBird = true;
    if (p?.kind === "cat") sawCat = true;
  }
  ok(sawBird && sawCat, "household calls can draw a cat and a caged bird");
  ok(PET_INFO.dog && PET_INFO.cat && PET_INFO.bird, "dog, cat and bird are the three pet kinds");
}

// ---- movement, reactions, family put-away --------------------------------------------------------
{
  const notes = [], records = [];
  let t = 0;
  const pet = createPet({ pet: petForCall({ staging: { dogLoose: true } }), familyPresent: true, now: () => t,
    note: (x) => notes.push(x), record: (k, x) => records.push({ kind: k, ...x }) });
  pet.place(0, 0);
  const patient = { x: 2, z: 0 };
  // Wander near the patient.
  for (let i = 0; i < 30; i++) { t += 0.25; pet.update(0.25, { patient, player: null }); }
  const dPatient = Math.hypot(pet.state.at.x - patient.x, pet.state.at.z - patient.z);
  ok(dPatient < 3, "the pet wanders near the patient", dPatient);
  // The player comes close: the dog backs off and barks.
  pet.place(1.8, 0);
  const evs = pet.update(0.2, { patient, player: { x: 2, z: 0 } });
  ok(pet.state.phase === "alert" && pet.state.barks === 1 && evs.some((e) => e.event === "bark"), "the dog backs off and barks when the player is close");
  ok(records.some((r) => r.event === "bark") && notes.some((n) => /barks/.test(n)), "the bark is noted and on the call record");
  ok(pet.askFamily().ok && pet.state.moved && !pet.canAskFamily(), "the family can put the pet in another room");
  ok(records.some((r) => r.event === "moved" && r.moved === true) && notes.some((n) => /another room/.test(n)), "putting the pet away is on the record");
  ok(!pet.askFamily().ok, "putting the pet away twice is refused");
  ok(pet.actionSlow({ x: pet.state.at.x, z: pet.state.at.z }) === 1, "a pet put away does not delay an action");
}
{
  // A cat bolts under the furniture and stays hidden.
  const records = [];
  let t = 0;
  const pet = createPet({ pet: PET_INFO.cat, familyPresent: false, now: () => t, record: (k, x) => records.push({ kind: k, ...x }) });
  pet.place(1.5, 0);
  const ev = pet.update(0.1, { patient: { x: 2, z: 0 }, player: { x: 1.5, z: 0 }, furniture: [{ x: 5, z: 4 }] });
  ok(pet.state.phase === "bolt" && pet.state.bolts === 1 && ev.some((e) => e.event === "bolt"), "the cat bolts when the player comes close");
  for (let i = 0; i < 80; i++) { t += 0.1; pet.update(0.1, { patient: { x: 2, z: 0 }, player: { x: 1.5, z: 0 }, furniture: [{ x: 5, z: 4 }] }); }
  ok(pet.state.phase === "hidden" || Math.hypot(pet.state.at.x - 5, pet.state.at.z - 4) < 0.5, "the cat reaches the furniture and hides");
  ok(records.some((r) => r.event === "bolt"), "the bolt is on the call record");
  ok(!pet.askFamily().ok && pet.state.moved === false, "with nobody there the cat cannot be put away");
}
{
  // A caged bird flutters when the player is close.
  const records = [];
  let t = 0;
  const pet = createPet({ pet: PET_INFO.bird, now: () => t, record: (k, x) => records.push({ kind: k, ...x }) });
  pet.place(1, 0);
  pet.update(0.2, { patient: { x: 2, z: 0 }, player: { x: 1.2, z: 0 } });
  ok(pet.state.flutters === 1 && pet.state.phase === "flutter" && records.some((r) => r.event === "flutter"), "the caged bird flutters when the player is close");
  ok(pet.actionSlow({ x: 1, z: 0 }) === 1, "a caged bird never delays an act");
}
{
  // Underfoot: blocks the path and slows a hands-on act.
  let t = 0;
  const pet = createPet({ pet: PET_INFO.dog, familyPresent: true, now: () => t });
  pet.place(0.2, 0.1);
  const p = { x: 0, z: 0 };
  pet.update(0.1, { patient: { x: 2, z: 0 }, player: p });
  ok(pet.blocksPath(p) && pet.underfoot(p), "a pet underfoot blocks the path");
  ok(pet.actionSlow(p) === PET_ACTION_SLOW && PET_ACTION_SLOW > 1, "a pet underfoot slows a hands-on act");
  ok(PET_WALK_PACE < 1, "a pet underfoot slows the walk");
  ok(pet.summary().blocked >= 1 && pet.summary().delayed >= 1, "the block and delay are in the pet summary");
}

// ---- no patient harm, wiring and review ---------------------------------------------------------
{
  const petSrc = read("../sim3d/call/petScene.js");
  ok(!/vitals|physio|condition|\.spo2|\.sbp|\.hr\b|\.rr\b/.test(petSrc.replace(/\/\/.*$/gm, "")), "the pet module never touches vitals or conditions");
  ok(noDash(petSrc), "the pet module has no em dash in its text");
  const callSrc = read("../sim3d/game/call3d.js");
  ok(callSrc.includes("petForCall(") && callSrc.includes("createPet(") && callSrc.includes("createPetView("), "the call derives and draws the pet");
  ok(callSrc.includes("pet.actionSlow(foot.position)") && callSrc.includes("pet.blocksPath(foot.position)"), "the pet slows a hands-on act and blocks the path");
  ok(callSrc.includes("pet.askFamily()") && callSrc.includes("Ask the family to put the"), "the ring offers asking the family to put the pet away");
  ok(/pet: pet \? pet\.summary\(\) : null/.test(callSrc), "the call result carries the pet and whether it was moved");
  const reviewSrc = read("../sim3d/call/review.js");
  ok(/case "pet":/.test(reviewSrc), "the call review prints the pet record");
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
