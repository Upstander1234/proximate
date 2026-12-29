// verifyMedicalMenu.mjs: the medical menu (src/sim3d/ui/medicalMenu.js) over the held
// interaction ring (src/sim3d/ui/interact.js), both sides of each rule: what each group holds and
// what it does not, an action the table has never heard of still reachable, a gate left in the
// patient's own terms rather than turned into a greyed pill, a reopen that comes at once after an
// instantaneous action and not until the hands are free after one that hands the player into a
// session, a flat provider (a door, the console, the cot) listing exactly what it listed before,
// and nothing in the menu taking a step of its own.
//
// The patient's actions here are the REAL ones: src/sim3d/call/sceneUi.js is imported and driven
// against a stand-in runtime, so the ids, labels and gates are the ones the game ships. The
// non-patient providers live inside game/call3d.js, which cannot be imported outside a browser,
// so they are exercised as the same node shapes call3d hands over, not as themselves; the real
// rings are clicked through by tools/browser/verifyMonitor3d.mjs.
import { BODY_AREAS, AREA_ACTIONS, groupActions, groupOf, createMedicalMenu, REOPEN_MS } from "../sim3d/ui/medicalMenu.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

// ---- a stand-in for the few DOM calls the ring and the scene UI make ----------
const listeners = {};
const el = (tag) => {
  const e = {
    tag, style: { cssText: "" }, dataset: {}, children: [], textContent: "", type: "", innerHTML: "",
    clientWidth: 1600, clientHeight: 900, on: {}, parent: null,
    append(...c) { for (const x of c) { x.parent = e; e.children.push(x); } },
    remove() { const p = e.parent; if (p) p.children.splice(p.children.indexOf(e), 1); e.parent = null; },
    addEventListener(type, fn) { (e.on[type] ??= []).push(fn); },
    querySelector() { return { setAttribute() {} }; },
  };
  return e;
};
globalThis.document = { body: el("body"), createElement: el, pointerLockElement: null, exitPointerLock() {} };
globalThis.addEventListener = (type, fn) => { (listeners[type] ??= []).push(fn); };
const fire = (type, ev = {}) => { for (const fn of listeners[type] ?? []) fn({ preventDefault() {}, ...ev }); };

const { createInteraction } = await import("../sim3d/ui/interact.js");
// The ring draws the entry the mouse is on in its own color. Reading that back is
// the only way to tell a highlight that is really on screen from one that is only
// still in a variable, which is what the redraw check below is about. The pills are
// styled by a class (ui/look.js), so the one the mouse is on is marked by the data
// attribute draw() sets on the real element, not by a color in its inline style.
const litPill = (host) => {
  const wrap = host.children.at(-1);
  const on = (wrap?.children ?? []).filter((c) => c.dataset?.interact && c.dataset.on === "1");
  return on.length === 1 ? on[0].textContent.replace(/ {2}>$/, "") : on.length ? "many" : null;
};
const { createSceneUi } = await import("../sim3d/call/sceneUi.js");

// ---- the real patient actions ------------------------------------------------
// An awake man breathing normally: the mask gate refuses him, which is one of the things
// grouping must not quietly change.
const awake = { _cons: "awake", cons: "awake", rr: 16, hr: 80, spo2: 97, sbp: 130, dbp: 80, temp: 37 };
const given = [];
function sceneUiFor(vitals = awake) {
  const runtime = {
    scenario: { pr: { poss: "his", obj: "him" }, Subj: "He" },
    get vitals() { return vitals; }, state: {},
    rouse: () => "He does not move.", pupils: () => "Equal and reactive.",
    give: (id) => given.push(id), stopBvm() {}, bvm() {},
    adjunctIn() {}, adjunctOut() {}, adjunctAttempt: () => ({ events: [], expelled: false, vomited: false }),
  };
  const log = [];
  return { ui: createSceneUi({ runtime, log, now: () => 0, events: [] }), log };
}
const { ui: scene, log: feed } = sceneUiFor();
const actions = scene.actions();
const ids = actions.map((a) => a.id);
check("the scene UI's own actions are what is grouped", ids.length >= 12 && ids.includes("bvm") && ids.includes("narcan"), ids.join(","));

// ---- the body parts ------------------------------------------------------------
const grouped = groupActions(actions);
const kidsOf = (id) => {
  const g = grouped.find((n) => n.id === id);
  return g && g.children ? g.children({}).map((k) => k.id) : null;
};
const AREA_IDS = new Set(BODY_AREAS.map((a) => a.id));
check("the ring is shorter than the flat list it replaces", grouped.length < actions.length, `${grouped.length} against ${actions.length}`);
for (const slot of BODY_AREAS) {
  const want = (AREA_ACTIONS[slot.area] ?? []).filter((x) => ids.includes(x));
  if (!want.length) continue;
  const got = (kidsOf(slot.id) ?? []).filter((x) => ids.includes(x));
  check(`${slot.label} holds its own actions, in order`, JSON.stringify(got) === JSON.stringify(want), (kidsOf(slot.id) ?? []).join(","));
}
check("nothing is on two body parts at once", (() => {
  const all = Object.values(AREA_ACTIONS).flat();
  return new Set(all).size === all.length;
})());
check("every action the scene UI offers is reachable", (() => {
  const found = new Set();
  for (const n of grouped) { if (AREA_IDS.has(n.id)) for (const k of n.children({})) found.add(k.id); else found.add(n.id); }
  // The survey is split into its regions, each a sweep_ entry under its own part.
  return ids.every((i) => i === "sweep" || found.has(i)) && [...found].some((i) => /^sweep_/.test(i));
})(), ids.join(","));
check("gloves and moving them sit in the row, not on a body part",
  grouped.some((n) => n.id === "gloves" && !n.children) && grouped.some((n) => n.id === "roll") && groupOf("gloves") === null);
check("a part's id cannot be mistaken for an action id, so a reopen finds it", BODY_AREAS.every((s) => !ids.includes(s.id)));
check("every part's label is plain and short, with no em dash",
  BODY_AREAS.every((s) => s.label.length <= 26 && !/[\u2013\u2014]/.test(s.label) && /^[A-Z][a-z]/.test(s.label)));
check("no label anywhere in the menu carries an em dash", (() => {
  const bad = [];
  const walk = (list) => { for (const n of list) { const l = typeof n.label === "function" ? n.label({}) : n.label; if (/[\u2013\u2014]/.test(String(l))) bad.push(n.id); if (n.children) walk(n.children({})); } };
  walk(grouped);
  return bad.length === 0;
})());

// The kits' own branches are split onto the part each entry names.
const kit = [
  { id: "iv", label: "IV line", children: () => ["armR", "armL", "legR", "legL"].map((l) => ({ id: `iv_${l}`, label: l, children: () => [{ id: `iv_${l}_18`, label: "18 g", run() {} }] })) },
  { id: "io", label: "IO needle", children: () => [{ id: "io_sternum", label: "Breastbone", run() {} }, { id: "io_tibiaL", label: "Left shin", run() {} }] },
  { id: "med_trauma", label: "Bleeding and trauma", children: () => [{ id: "trauma_tq_legR", label: "Tourniquet", run() {} },
    { id: "trauma_seal", label: "Chest seal", run() {} }, { id: "trauma_collar", label: "Collar", run() {} }, { id: "trauma_splint_ankleR", label: "Splint", run() {} }] },
];
const split = groupActions([...actions, ...kit]);
const on = (id) => split.find((n) => n.id === id)?.children({}).map((k) => k.id) ?? [];
check("each limb gets its own IV line", ["armR", "armL", "legR", "legL"].every((l) => on(`area_${l}`).includes(`iv_${l}`)) && !on("area_chest").some((i) => /^iv_/.test(i)));
check("each IO site goes on its own part", on("area_chest").includes("io_sternum") && on("area_legL").includes("io_tibiaL") && !on("area_legR").includes("io_tibiaL"));
check("trauma care is first on the part with the wound", on("area_legR")[0] === "trauma_tq_legR" && on("area_legR").includes("trauma_splint_ankleR")
  && on("area_chest")[0] === "trauma_seal" && on("area_neck")[0] === "trauma_collar", `${on("area_legR")} | ${on("area_chest")} | ${on("area_neck")}`);
check("and none of it is left in the row", !split.some((n) => ["iv", "io", "med_trauma"].includes(n.id)));
const noBag = groupActions([{ id: "iv", label: "IV line", disabled: true, reason: "That is in the drug box." }]);
check("a branch greyed out whole keeps its place and reason on each limb",
  noBag.length === 4 && noBag.every((a) => a.children({})[0].disabled && a.children({})[0].reason === "That is in the drug box."));

// The other side: a part with nothing on it gets no dot, and an action this table has never
// heard of is still in the row rather than lost.
const thin = groupActions(actions.filter((a) => !["cuff", "steth", "sweep"].includes(a.id)));
check("a part with nothing done there is not offered", !thin.some((n) => n.id === "area_armL") && grouped.some((n) => n.id === "area_armL"));
const extra = groupActions([...actions, { id: "tourniquet", label: "Put a tourniquet on the arm", run() {} }]);
check("an action the table never heard of still reaches the ring",
  extra.some((n) => n.id === "tourniquet" && !n.children));

// ---- gates stay in the patient's own terms ------------------------------------
const bvmNode = kidsOf("area_airway") && grouped.find((n) => n.id === "area_airway").children({}).find((k) => k.id === "bvm");
check("a mask this patient would fight is still offered, not withheld or greyed out",
  !!bvmNode && !bvmNode.disabled);
const before = feed.length;
bvmNode.run({});
check("running it fails in the patient's own terms and puts nothing on him",
  feed.length === before + 1 && /pushes the mask away/.test(feed.at(-1).text) && scene.bagging === false, feed.at(-1).text);
// A patient who is actually unresponsive takes it: the gate is the patient, not the menu.
const deep = sceneUiFor({ _cons: "unconscious", cons: "unconscious", rr: 4, hr: 40, spo2: 70 });
const deepBvm = groupActions(deep.ui.actions()).find((n) => n.id === "area_airway").children({}).find((k) => k.id === "bvm");
deepBvm.run({});
check("the same entry on an unresponsive patient goes ahead", deep.ui.bagging === true);
// call3d greys an action out when the kit is not to hand; that has to survive grouping.
const stowed = groupActions(actions.map((a) => (a.id === "rouse" ? a : { ...a, children: undefined, disabled: true, reason: "That is in the kit bag." })));
const stowedKids = stowed.find((n) => n.id === "area_airway").children({});
check("a reason put on an action by the ring's own provider survives grouping",
  stowedKids.every((k) => k.disabled === true && k.reason === "That is in the kit bag."));
check("a part is never itself disabled, so its reasons can still be read",
  stowed.filter((n) => AREA_IDS.has(n.id)).every((n) => !n.disabled));

// ---- the menu adds nothing to read but the labels ------------------------------
check("a part with no screen to be on carries nothing but an id, a label and its children",
  grouped.filter((n) => n.children && AREA_IDS.has(n.id)).every((n) => JSON.stringify(Object.keys(n).sort()) === '["children","id","label"]'));
check("no entry carries a target, a score, a hint or a tick", (() => {
  const bad = [];
  const walk = (list) => { for (const n of list) {
    for (const k of Object.keys(n)) if (/target|score|hint|tick|progress|correct|objective|goal/i.test(k)) bad.push(`${n.id}.${k}`);
    const l = String(typeof n.label === "function" ? n.label({}) : n.label);
    if (/[\u2713\u2714\u2717\u2718]|\bscore\b|\btarget\b|\bcorrect\b/i.test(l)) bad.push(n.id);
    if (AREA_IDS.has(n.id)) walk(n.children({}));
  } };
  walk(grouped);
  return bad.length === 0;
})());
const plainKeys = (a) => JSON.stringify(Object.keys(a).sort());
check("grouping an action changes no key of it but what running it leads to", (() => {
  const med2 = createMedicalMenu({ menu: null, open: () => false, raf: null });
  return actions.filter((a) => a.id !== "sweep").every((a) => {
    const g = med2.group([a]).find((n) => !AREA_IDS.has(n.id)) ?? med2.group([a]).map((n) => n.children({})[0])[0];
    return plainKeys(g) === plainKeys(a);
  });
})());

// ---- the menu takes no step of its own ----------------------------------------
let ran = 0, sawCtx = null;
const spy = [{ id: "rouse", label: "Tap shoulders and shout", run: (c) => { ran++; sawCtx = c; } },
  { id: "adjunct", label: "Airway adjunct", children: () => [{ id: "opa_4", label: "Oral airway, size 4", run: () => ran++ }] }];
const spyGrouped = groupActions(spy, (n) => n);
const walkAll = (list) => { for (const n of list) { if (n.children) walkAll(n.children({})); } };
walkAll(spyGrouped);
check("building and drawing the whole menu runs nothing", ran === 0 && sawCtx === null);

// ---- the ring, with the menu over it ------------------------------------------
const sessions = { live: false };
const ring = createInteraction({ host: globalThis.document.body });
let opens = 0, lastOpts = null;
const med = createMedicalMenu({
  menu: ring, busy: () => sessions.live, now: () => clock, raf: null,
  open: (opts) => { opens++; lastOpts = opts; return openPatient(opts); },
});
let clock = 0;
let crosshairOnPatient = true;
// What call3d's patient provider does: the scene UI's actions, grouped, plus the entries
// that are not the patient's own.
ring.addProvider((ctx) => {
  if (!crosshairOnPatient) return [{ id: "wall", label: "A wall" }];
  return [{ id: "talk_patient", label: "Talk to the patient", run() {} },
    ...med.group(ctx.actions ?? actions),
    { id: "partner", label: "Ask your partner", children: () => [{ id: "p_vitals", label: "Get me a set of vitals", run() {} }] }];
});
function openPatient(opts) { return ring.open({ onFoot: true, distance: 1 }, "The patient", opts); }

openPatient();
const menuLabels = groupActions(actions).map((n) => (typeof n.label === "function" ? n.label({}) : n.label));
check("the patient ring opens on the body parts and the row, in the menu's own order",
  ring.labels().join("|") === ["Talk to the patient", ...menuLabels, "Ask your partner"].join("|"),
  ring.labels().join(", "));
check("a group opens as soon as the mouse reaches it, without a click",
  ring.hover("Mouth and airway") && ring.labels().includes("Suction the airway"), ring.labels().join(", "));
check("sizes inside a group inside the ring are still one slide away",
  ring.hover("Airway adjunct") && ring.labels().some((l) => /Oral airway, size/.test(l)), ring.labels().join(", "));
check("sliding back up the chain closes what was deeper but leaves the group",
  ring.hover("Suction the airway") && !ring.labels().some((l) => /Oral airway/.test(l)) && ring.labels().includes("Airway adjunct"));
// A group's children are a function, so every redraw hands back fresh nodes. The
// pill the mouse is on, and the chain of open branches, have to survive that.
ring.hover("Mouth and airway"); ring.hover("Airway adjunct"); ring.hover("Oral airway, size 4");
check("the entry the mouse is on is drawn as the one it is on", litPill(globalThis.document.body) === "Oral airway, size 4", String(litPill(globalThis.document.body)));
fire("resize");
check("a redraw keeps the mouse on the pill it was on, on screen and not just in a variable",
  ring.highlighted === "Oral airway, size 4" && litPill(globalThis.document.body) === "Oral airway, size 4", String(litPill(globalThis.document.body)));
check("and keeps the chain of open branches open", ring.labels().filter((l) => /Oral airway, size/.test(l)).length === 3, ring.labels().join(", "));
ring.close();

// An instantaneous action: the menu comes back, at once and in its own group.
clock = 1000;
openPatient();
ring.hover("Head");                // the mouse reaches the part, which opens it
ring.hover("Penlight");            // then the action inside it
ring.release();                      // the key came up over it: this is how an action is taken
check("letting the key go over an action closes the ring and takes it", !ring.isOpen && feed.some((e) => /Equal and reactive/.test(e.text)));
check("the menu is owed back, in the group the action was in", med.owed === "area_head", String(med.owed));
check("it does not come back before the beat is up", med.tick(clock + REOPEN_MS - 1) === false && !ring.isOpen);
check("it comes back at once after it", med.tick(clock + REOPEN_MS) === true && ring.isOpen);
check("it comes back where it was, on the entry just taken",
  lastOpts.at.join(">") === "area_head>pupils" && ring.highlighted === "Penlight: pupils"
  && litPill(globalThis.document.body) === "Penlight: pupils", `${ring.highlighted} ${ring.labels().join(", ")}`);
check("it comes back pinned, so the next key-up commits nothing",
  !ring.isHeld && ring.release() === false && ring.isOpen);
// The key on the reopened ring: one tap puts it away, and holding it takes the next entry.
check("a tap of the key puts the reopened ring away without doing anything",
  ring.grab() && ring.isHeld && ring.release() === false && !ring.isOpen && med.owed === null);
med.group(actions);
openPatient({ held: false, at: ["area_head", "pupils"] });
ring.grab(); ring.hover("Tap shoulders");
check("holding the key and sliding onto an entry takes it", ring.release() === true && !ring.isOpen && med.owed === "area_head");
med.cancel();
openPatient({ held: false, at: ["area_airway", "adjunct", "gone"] });
check("an entry that is no longer there leaves the mark on its branch",
  ring.highlighted === "Airway adjunct" && ring.labels().some((l) => /Oral airway, size/.test(l)), ring.labels().join(", "));
ring.close(); med.cancel();

// An action that hands the player into a first-person session: nothing comes back until
// the session lets go of the hands.
clock = 2000;
openPatient();
ring.hover("Mouth and airway"); ring.hover("Naloxone");
ring.release();
sessions.live = true;                // the naloxone device is in the player's hands now
check("a session-handing action asks for the menu back too", med.owed === "area_airway");
check("but it does not come back while the hands are busy",
  med.tick(clock + REOPEN_MS) === false && med.tick(clock + 60000) === false && !ring.isOpen);
sessions.live = false;               // Escape, or the right button: the device goes down
check("it comes back the moment the session ends", med.tick(clock + 60000) === true && ring.isOpen && lastOpts.at[0] === "area_airway");
ring.close(); med.cancel();

// The player's own hold wins over a pending reopen.
clock = 3000;
openPatient(); ring.hover("Put on gloves"); ring.release();
check("gloves went on", feed.some((e) => /nitrile gloves/.test(e.text)));
check("an action on the ring itself asks for the ring back with no group", med.owed === "");
openPatient();                       // the player got there first
check("their own hold drops the pending reopen", med.tick(clock + REOPEN_MS) === false && med.owed === null);
ring.close();

// The crosshair moved off the patient while the hands were busy.
clock = 4000;
openPatient(); ring.hover("Head"); ring.hover("Tap shoulders"); ring.release();
crosshairOnPatient = false;
check("a ring that comes back on something else does not stay up",
  med.tick(clock + REOPEN_MS) === false && !ring.isOpen);
crosshairOnPatient = true;
med.cancel();

// ---- dots ----------------------------------------------------------------------
{
  const host = globalThis.document.createElement("div");
  const dots = createInteraction({ host });
  const spots = { head: [300, 300], airway: [330, 310], torso: [520, 320], armL: [560, 420], armR: [560, 220] };
  const anchored = createMedicalMenu({ menu: dots, open: () => false, raf: null });
  let taken = 0;
  dots.addProvider(() => [...anchored.group(actions, (area) => (spots[area] ? { x: spots[area][0], y: spots[area][1] } : null)),
    { id: "talk_patient", label: "Talk to the patient", run: () => { taken++; } }]);
  dots.open({}, "The patient");
  const drawn = () => host.children.at(-1).children.filter((c) => c.dataset?.interact);
  const dotsNow = () => drawn().filter((c) => c.className === "px-dot");
  const at = (c) => [parseFloat(c.style.left), parseFloat(c.style.top)];
  check("each body part with somewhere to be is a dot, and the rest are pills",
    dotsNow().length >= 5 && drawn().some((c) => c.dataset.interact === "talk_patient" && c.className === "px-pill"),
    drawn().map((c) => `${c.dataset.interact}:${c.className}`).join(" "));
  const head = dotsNow().find((c) => c.dataset.interact === "area_head"), mouth = dotsNow().find((c) => c.dataset.interact === "area_airway");
  check("a dot sits on its part", Math.abs(at(dotsNow().find((c) => c.dataset.interact === "area_chest"))[0] - 520) < 1);
  check("two close parts are pushed clear of each other",
    Math.abs(at(head)[0] - at(mouth)[0]) >= 29 || Math.abs(at(head)[1] - at(mouth)[1]) >= 29, `${at(head)} ${at(mouth)}`);
  check("nothing is open until a dot is reached", !dots.labels().includes("Penlight: pupils"));
  dots.hover("Head");
  check("reaching a dot opens what is done there", dots.labels().includes("Penlight: pupils") && !dots.labels().includes("Suction the airway"), dots.labels().join(", "));
  dots.hover("Chest");
  check("reaching another swaps to that part", !dots.labels().includes("Penlight: pupils") && dots.labels().some((l) => /Listen to/.test(l)), dots.labels().join(", "));
  dots.close();
  // A controller steps head first.
  dots.open({}, "The patient"); dots.step(1);
  check("a controller starts at the head", dots.highlighted === "Head", String(dots.highlighted));
  dots.confirm();
  check("and goes into its actions", dots.highlighted === "Tap shoulders and shout", String(dots.highlighted));
  dots.back();
  check("and back out to the dot", dots.highlighted === "Head");
  dots.dispose(); anchored.dispose();
  check("nothing was run by looking", taken === 0);
}

// ---- a flat provider is untouched ---------------------------------------------
// The shape call3d hands over for the console, a door, the kit and the cot: root leaves, one
// branch of children, and an entry that keeps its place with its own reason.
const flat = createInteraction({ host: globalThis.document.body });
let horn = 0;
flat.addProvider(() => [
  { id: "lights", label: "Warning lights on", run() {} },
  { id: "siren", label: "Siren: off", children: () => [{ id: "siren_WAIL", label: "Wail", run() {} }, { id: "siren_OFF", label: "Off", disabled: true, reason: "The siren is already off.", run() {} }] },
  { id: "horn", label: "Sound the air horn", run: () => horn++ },
  { id: "alloff", label: "Lights and siren off", disabled: true, reason: "Nothing is on." },
]);
flat.open({ onFoot: false }, "Light and siren head");
check("a flat provider still lists exactly what it listed", flat.labels().join("|") === "Warning lights on|Siren: off|Sound the air horn|Lights and siren off", flat.labels().join(", "));
check("its branch still opens on hover and its children still show",
  flat.hover("Siren") && flat.labels().includes("Wail") && flat.labels().includes("Off"));
check("hovering a child leaf leaves its siblings up", flat.hover("Wail") && flat.labels().includes("Off"));
check("letting go over a branch pins the ring instead of committing", (() => { flat.hover("Siren"); const took = flat.release(); return took === false && flat.isOpen; })());
check("a disabled entry keeps its place and cannot be taken", (() => { flat.hover("Lights and siren off"); const took = flat.release(); return took === false && flat.labels().includes("Lights and siren off"); })());
check("an ordinary entry is taken on key-up, once", (() => { flat.hover("Sound the air horn"); const took = flat.release(); return took === true && horn === 1 && !flat.isOpen; })());
flat.open({ onFoot: false }, "Light and siren head");
fire("keydown", { key: "Escape" });
check("Escape closes the ring", !flat.isOpen);
// The same through the real keys (../sim3d/player/keyGuard.js).
const { bindRingKeys } = await import("../sim3d/player/keyGuard.js");
const keys = {};
const win = { addEventListener: (type, fn) => { (keys[type] ??= []).push(fn); } };
const key = (type, code) => { for (const fn of keys[type] ?? []) fn({ code, preventDefault() {} }); };
const pinned = () => flat.open({ onFoot: false }, "Light and siren head", { held: false });
bindRingKeys({ menu: flat, open: () => flat.open({ onFoot: false }, "Light and siren head"), win });
pinned(); key("keydown", "KeyQ"); key("keyup", "KeyQ");
check("one tap of Q closes a pinned ring", !flat.isOpen);
pinned(); key("keydown", "KeyQ"); flat.hover("Sound the air horn"); key("keyup", "KeyQ");
check("holding Q on a pinned ring takes the entry the mouse is moved to", !flat.isOpen && horn === 2);
key("keydown", "KeyQ"); key("keyup", "KeyQ");
check("a tap with nothing under the mouse still pins a ring that was closed", flat.isOpen);
flat.dispose();
ring.dispose();

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
