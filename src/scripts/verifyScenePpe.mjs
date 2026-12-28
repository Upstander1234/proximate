// verifyScenePpe.mjs: gloves, the dark, and the needle that was already on the floor.
//
// What this is for. The overdose call has had `sharps: true` on the syringe in life/apartmentSearch
// .js's clue table since the table was written, and nothing read it except to put a line in the
// record once the crew had already found the thing. render/interiorLight.js has had `lux(id)` and a
// comment offering it "for anything that wants to reason about the dark" just as long, with no
// taker. call/scenePpe.js joins the two: the hazard exists before it is found, and what stops it is
// the light, not the glove.
//
// Everything measured here is plain numbers, so it runs under node. Four of these are written to
// fail and say so, and they are the ones that matter: the same unlucky draw in a lit room does not
// stick, a glove does not change whether it sticks, the switch hunt is quicker where you can see,
// and the search really does tell the call that a hand went into the tile by his hip.
import { createScenePpe, stickChance, STICK_DARK, SEE_IT_LUX, GLOVE_INOCULUM, SWITCH_HUNT_S, GLOVE_UP_S,
  splashChance, SPLASH_CHANCE, SPLASH_CLOSE_M, SPLASH_M, WASH_S, RINSE_S, RADIO_S, SINKS, tellsOfExposure }
  from "../sim3d/call/scenePpe.js";
import { lampForRoom, TARGET_LUX } from "../sim3d/render/interiorLight.js";
import { createApartmentSearch, SEARCH_S } from "../sim3d/life/apartmentSearch.js";
import { walkUpPlan } from "../sim3d/world/walkUpPlan.js";

let pass = 0, fail = 0;
const check = (what, ok, note = "") => {
  if (ok) { pass++; console.log(`PASS ${what}`, note); }
  else { fail++; console.log(`FAIL ${what}`, note); }
};
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;

// ---- the curve ------------------------------------------------------------------------------
check("pitch dark is the full chance", near(stickChance(0), STICK_DARK), `${stickChance(0)}`);
check("a room you can see it in is at the floor, not zero",
  near(stickChance(SEE_IT_LUX), STICK_DARK * 0.05) && stickChance(SEE_IT_LUX) > 0,
  `${stickChance(SEE_IT_LUX).toFixed(4)}`);
check("a lot of light does not go below that floor", near(stickChance(5000), STICK_DARK * 0.05));
{
  let mono = true;
  for (let lx = 0; lx < 200; lx += 5) if (stickChance(lx + 5) > stickChance(lx) + 1e-12) mono = false;
  check("more light is never worse", mono);
}
// Half way to seeing it should be about half the chance, which is what makes the lamp worth hunting.
check("half lit is about half the risk", near(stickChance(SEE_IT_LUX / 2), STICK_DARK * 0.5, 1e-9),
  `${stickChance(SEE_IT_LUX / 2).toFixed(4)}`);

// ---- a hand into a place ----------------------------------------------------------------------
// One rng, pinned just under the dark chance, so every arm below gets the identical unlucky draw
// and only the light and the gloves differ. That is the point of the next three.
const draw = STICK_DARK - 0.01;
const makePpe = (lux, opts = {}) => {
  const notes = [], recs = [];
  const ppe = createScenePpe({
    lux: () => lux, rng: () => draw,
    note: (t) => notes.push(t), record: (kind, d) => recs.push({ kind, ...d }), ...opts,
  });
  return { ppe, notes, recs };
};

{
  const { ppe } = makePpe(0);
  check("a place with no needle in it never sticks", ppe.handsInto({ slot: "fridge" }).stuck === false);
}
{
  // Dark bathroom, bare hands. FAILS on the old code: nothing read `sharps` before the clue text,
  // so there was no stick to have.
  const { ppe, notes, recs } = makePpe(0);
  const r = ppe.handsInto({ slot: "bathroomFloor", sharps: true, room: "bathroom" });
  check("bare hand into the dark, the needle finds it", r.stuck === true, `p=${r.chance.toFixed(3)}`);
  check("the stick is on the record as a hazard", recs.some((q) => q.kind === "hazard" && q.what === "needlestick"));
  check("the record says the gloves were off", recs.some((q) => q.kind === "hazard" && q.gloved === false));
  check("the crew are told", notes.some((t) => /needle/i.test(t)));
  check("and it is kept for the debrief", ppe.sticks().length === 1 && ppe.sticks()[0].slot === "bathroomFloor");
  check("bare means the whole dose", ppe.sticks()[0].inoculum === 1);
  // Carried from PR 58: once that place has drawn blood, nobody reaches blind into it again.
  const again = ppe.handsInto({ slot: "bathroomFloor", sharps: true, room: "bathroom" });
  check("a place that has already drawn blood cannot draw it twice",
    again.stuck === false && again.known === true && ppe.sticks().length === 1);
  check("but the next place along still can",
    ppe.handsInto({ slot: "underBed", sharps: true, room: "bedroom" }).stuck === true);
}
{
  // THE LIGHT IS THE LEVER. Same draw, same needle, bathroom light on. FAILS if the chance stops
  // reading the room's lux, which is the whole mechanism.
  const { ppe, notes } = makePpe(TARGET_LUX.bathroom);
  const r = ppe.handsInto({ slot: "bathroomFloor", sharps: true, room: "bathroom" });
  check("the same unlucky draw in a lit bathroom does not stick", r.stuck === false,
    `p=${r.chance.toFixed(4)} at ${r.lux} lx`);
  check("and the crew are told they saw it", notes.some((t) => /see the needle/i.test(t)));
  check("nothing goes on the debrief", ppe.sticks().length === 0);
}
{
  // GLOVES ARE NOT THE LEVER. Same draw, same dark room, gloves on. It still goes through; what
  // changes is what went in with it. FAILS if gloves are wired to the chance instead.
  const { ppe, notes, recs } = makePpe(0);
  ppe.donPpe();
  ppe.update(GLOVE_UP_S);
  check("gloves go on", ppe.gloved === true && ppe.eyeProtection === true);
  const r = ppe.handsInto({ slot: "bathroomFloor", sharps: true, room: "bathroom" });
  check("a glove does not stop the needle", r.stuck === true);
  check("the chance is the same with them on as without",
    near(r.chance, stickChance(0)), `${r.chance.toFixed(3)}`);
  check("what gets through a glove is most of it, not half: a hollow needle carries its own lumen",
    r.inoculum === GLOVE_INOCULUM && GLOVE_INOCULUM > 0.5, `${GLOVE_INOCULUM}`);
  check("the record says it went through a glove", recs.some((q) => q.kind === "hazard" && q.gloved === true));
  check("and the crew are told it went through", notes.some((t) => /through the glove/i.test(t)));
}

// ---- the time it takes -------------------------------------------------------------------------
{
  const { ppe, recs } = makePpe(0);
  check("nothing is on to start with", ppe.gloved === false && ppe.busy === null);
  check("pulling them on is allowed", ppe.donPpe().ok === true);
  check("and the ring can say what the hands are doing", ppe.busy === "gloves");
  ppe.update(GLOVE_UP_S - 0.1);
  check("they are not on a moment early", ppe.gloved === false);
  ppe.update(0.2);
  check("they are on at the end of it", ppe.gloved === true && ppe.busy === null);
  check("and it is a procedure on the record", recs.some((q) => q.kind === "procedure" && q.id === "ppe"));
  check("twice is refused", ppe.donPpe().ok === false);
}
{
  // THE HUNT IS QUICKER WHERE YOU CAN SEE. FAILS if findSwitch ignores the room's own light.
  const dark = makePpe(0).ppe, lit = makePpe(TARGET_LUX.living).ppe;
  let onD = false, onL = false;
  dark.findSwitch("bathroom", () => { onD = true; });
  lit.findSwitch("living", () => { onL = true; });
  dark.update(SWITCH_HUNT_S / 2);
  lit.update(SWITCH_HUNT_S / 2);
  check("in the dark you are still feeling for it", onD === false && dark.busy === "switch");
  check("in a room you can see, you have it", onL === true && lit.busy === null);
  dark.update(SWITCH_HUNT_S / 2);
  check("and in the dark you find it in the end", onD === true);
}
{
  const { ppe } = makePpe(0);
  ppe.donPpe();
  check("one thing at a time", ppe.findSwitch("bathroom", () => {}).ok === false);
}

// ---- which switch a room has ---------------------------------------------------------------
check("the bathroom has its own", lampForRoom("bathroom", 1) === "bathroom");
check("the hall switch is the entry fixture", lampForRoom("hall", 0) === "entry");
check("a landing is the stair light for that storey", lampForRoom("landing", 2) === "stair2");
check("the nook has no switch of its own", lampForRoom("nook", 1) === null);
check("and neither does a neighbor's flat", lampForRoom("neighbor", 1) === null);

// ---- the search really does say so ------------------------------------------------------------
// FAILS on the old code: createApartmentSearch took no onHandsInto, so the hazard could not be
// known about until the clue text had already named it.
{
  const plan = walkUpPlan(5.5, 7, 3);
  const seen = [];
  const apt = createApartmentSearch({ plan, staging: { room: "bathroom", posture: "supine" },
    onHandsInto: (what) => seen.push(what) });
  apt.search("bathroomFloor");
  apt.update(SEARCH_S + 0.1);
  check("the search tells the call a hand went in", seen.length === 1 && seen[0].slot === "bathroomFloor");
  check("and that there is a needle in there", seen[0].sharps === true);
  check("and which room, so the light can be read", seen[0].room === "bathroom");
  check("the clue is still found as before", apt.found().some((f) => /syringe/i.test(f.text ?? "")));
}
{
  // Somewhere with nothing sharp in it says so, or every search would read as a hazard. The coffee
  // table and not the mirror cabinet, because the cabinet is `openable` and a shut one refuses the
  // search before a hand goes anywhere near it.
  const plan = walkUpPlan(5.5, 7, 3);
  const seen = [];
  const apt = createApartmentSearch({ plan, onHandsInto: (what) => seen.push(what) });
  check("the table opens to a search", apt.search("coffeeTable").ok === true);
  apt.update(SEARCH_S + 0.1);
  check("a coffee table is not a sharps bin", seen.length === 1 && seen[0].sharps === false, seen[0]?.slot);
  check("and it still reports its own room", seen[0]?.room === "living");
}

// ---- what kind of sharp ------------------------------------------------------------------------
{
  const { ppe, notes, recs } = makePpe(0);
  ppe.handsInto({ slot: "crate", sharps: true, sharp: "lancet", room: "living" });
  ppe.handsInto({ slot: "kitchenBin", sharps: true, sharp: "glass", room: "kitchen" });
  const [l, g] = ppe.exposures();
  check("a used lancet is a needlestick and says it is a lancet", l.what === "needlestick" && /lancet/.test(notes[0]), notes[0]);
  check("household glass is a cut, not a needlestick", g.what === "cut" && recs.some((r) => r.what === "cut") && /glass/.test(notes[1]), notes[1]);
  const dim = makePpe(SEE_IT_LUX * 2, { rng: () => 0 });
  dim.ppe.handsInto({ slot: "crate", sharps: true, room: "living" });
  check("a stick in a lit room is not recorded as in the dark", !/in the dark/.test(dim.recs[0].text), dim.recs[0].text);
}

// ---- a splash to the face ----------------------------------------------------------------------
check("standing over somebody on a floor is out of range", splashChance(1.5) === 0 && splashChance(SPLASH_M) === 0);
check("kneeling at the face is the full chance", near(splashChance(SPLASH_CLOSE_M), SPLASH_CHANCE) && near(splashChance(0), SPLASH_CHANCE));
{
  const { ppe, notes, recs } = makePpe(0);
  ppe.vomitNear(1, 0.4);
  check("vomiting before the crew were watching splashes nobody", ppe.exposures().length === 0);
  ppe.vomitNear(1, 0.4);
  check("nor does the same episode, frame after frame", ppe.exposures().length === 0);
  ppe.vomitNear(2, 2);
  check("nor one from across the room", ppe.exposures().length === 0);
  ppe.vomitNear(3, 0.4);
  check("close to the face with bare eyes it is an exposure", ppe.exposures().length === 1 && ppe.exposures()[0].what === "splash", notes.at(-1));
  check("on the record as a hazard", recs.some((r) => r.kind === "hazard" && r.what === "splash"));
  check("and it is not counted as a needlestick", ppe.sticks().length === 0);
}
{
  // Same draw, same distance, eye protection on. FAILS if nothing reads eyeProtection.
  const { ppe, notes, recs } = makePpe(0);
  ppe.donPpe(); ppe.update(GLOVE_UP_S);
  ppe.vomitNear(0, 0.4);
  const r = ppe.vomitNear(1, 0.4);
  check("with eye protection on the same splash is not an exposure", r.splashed && !r.exposed && ppe.exposures().length === 0, notes.at(-1));
  check("and leaves no hazard on the record", !recs.some((q) => q.kind === "hazard"));
}

// ---- afterward ---------------------------------------------------------------------------------
{
  let t = 100, here = true;
  const { ppe, notes, recs } = makePpe(0, { now: () => t });
  const labels = () => JSON.stringify(ppe.tapEntries("vanity").map((e) => [e.label, e.disabled()]));
  const before = labels();
  check("a tap offers the same thing before and after, so it is not a prompt", SINKS.has("vanity") && SINKS.has("counter"));
  check("a sofa has no tap", ppe.tapEntries("couch").length === 0);
  ppe.donPpe(); ppe.update(GLOVE_UP_S);
  ppe.handsInto({ slot: "bathroomFloor", sharps: true, room: "bathroom" });
  check("a stick starts out unwashed and unreported", ppe.exposures()[0].washedAt === null && ppe.exposures()[0].reportedAt === null);
  check("and changes nothing at the tap", labels() === before, before);
  const n = notes.length;
  for (let i = 0; i < 600; i++) ppe.update(1);
  check("nothing washes it, reports it or mentions it on its own", notes.length === n && ppe.exposures()[0].washedAt === null);
  const wash = (id) => ppe.tapEntries("vanity", () => here).find((e) => e.id === id).run();
  wash("tap_wash"); ppe.update(WASH_S - 1); here = false; ppe.update(2);
  check("walking off from the tap leaves it unwashed", ppe.exposures()[0].washedAt === null && ppe.busy === null && ppe.gloved);
  here = true; t = 160;
  wash("tap_rinse"); ppe.update(RINSE_S + 1);
  check("rinsing your eyes does not wash a finger", ppe.exposures()[0].washedAt === null);
  wash("tap_wash"); ppe.update(WASH_S + 1);
  check("washing does, and the gloves come off for it", ppe.exposures()[0].washedAt === 160 && ppe.gloved === false);
  check("washing is not reporting", ppe.exposures()[0].reportedAt === null);
  t = 200;
  ppe.radioSupervisor(); ppe.update(RADIO_S + 1);
  check("the supervisor hears about it on the radio", ppe.exposures()[0].reportedAt === 200 && recs.some((r) => r.kind === "reported"), notes.at(-1));
  ppe.radioSupervisor(); ppe.update(RADIO_S + 1);
  check("calling again reports nothing twice", recs.filter((r) => r.kind === "reported").length === 1, notes.at(-1));
}
{
  const { ppe } = makePpe(0);
  ppe.handsInto({ slot: "mattress", sharps: true, room: "bedroom" });
  check("a handoff about the patient's needle is not a report", ppe.said("24 year old male, overdose, needle on the floor beside him.") === false
    && ppe.exposures()[0].reportedAt === null);
  check("telling the hospital you were stuck is", ppe.said("Also I got stuck by a needle in the bedding.") === true && ppe.exposures()[0].reportedAt !== null);
}
for (const [say, want] of [["I had a needlestick on scene", true], ["he vomited in my eyes", true], ["I cut my hand on glass", true],
  ["one crew exposure", true], ["no needlestick injuries", false], ["we cut his shirt off", false], ["found with a needle in his arm", false],
  ["he was stuck in the bathroom", false], ["", false]]) check(`"${say}" ${want ? "tells them" : "does not"}`, tellsOfExposure(say) === want);

console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
