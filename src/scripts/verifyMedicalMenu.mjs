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
import { MEDICAL_MENU, groupActions, groupOf, createMedicalMenu, REOPEN_MS } from "../sim3d/ui/medicalMenu.js";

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

// ---- the groups --------------------------------------------------------------
const grouped = groupActions(actions);
const root = grouped.map((n) => (typeof n.label === "function" ? n.label({}) : n.label));
const kidsOf = (id) => {
  const g = grouped.find((n) => n.id === id);
  return g && g.children ? g.children({}).map((k) => k.id) : null;
};
check("the ring is shorter than the flat list it replaces", grouped.length < actions.length, `${grouped.length} against ${actions.length}`);
for (const slot of MEDICAL_MENU) {
  if (slot.loose) continue;
  const inGroup = slot.ids.filter((x) => ids.includes(x));
  check(`${slot.label} holds exactly its own actions, in order`,
    JSON.stringify(kidsOf(slot.id)) === JSON.stringify(inGroup), (kidsOf(slot.id) ?? []).join(","));
}
check("nothing is in two groups at once", (() => {
  const seen = new Set();
  for (const s of MEDICAL_MENU) for (const i of (s.ids ?? [s.loose])) { if (seen.has(i)) return false; seen.add(i); }
  return true;
})());
const GROUP_IDS = new Set(MEDICAL_MENU.filter((s2) => !s2.loose).map((s2) => s2.id));
check("every action the scene UI offers is reachable, once", (() => {
  const found = [];
  // Only the groups are walked into: an action that brings its own children (a cuff
  // size, head tilt or jaw thrust, an adjunct size) is itself what is reached.
  const walk = (list) => { for (const n of list) { if (GROUP_IDS.has(n.id)) walk(n.children({})); else found.push(n.id); } };
  walk(grouped);
  return ids.every((i) => found.filter((f) => f === i).length === 1) && found.length === ids.length;
})());
check("gloves sit on the ring itself, not inside a group", grouped.some((n) => n.id === "gloves" && !n.children) && groupOf("gloves") === null);
check("a group id cannot be mistaken for an action id, so a reopen finds it",
  MEDICAL_MENU.every((s) => s.loose || !ids.includes(s.id)));
check("every group label is plain and short, with no em dash",
  MEDICAL_MENU.every((s) => s.loose || (s.label.length <= 26 && !/[\u2013\u2014]/.test(s.label) && /^[A-Z][a-z]/.test(s.label))));
check("no label anywhere in the menu carries an em dash", (() => {
  const bad = [];
  const walk = (list) => { for (const n of list) { const l = typeof n.label === "function" ? n.label({}) : n.label; if (/[\u2013\u2014]/.test(String(l))) bad.push(n.id); if (n.children) walk(n.children({})); } };
  walk(grouped);
  return bad.length === 0;
})());

// The other side: a group with nothing in the kit is not offered at all, and an action
// this table has never heard of is still on the ring rather than lost.
const thin = groupActions(actions.filter((a) => a.id !== "narcan"));
check("a group with nothing in it is not offered", !thin.some((n) => n.id === "med_meds") && grouped.some((n) => n.id === "med_meds"));
const extra = groupActions([...actions, { id: "tourniquet", label: "Put a tourniquet on the arm", run() {} }]);
check("an action the table never heard of still reaches the ring",
  extra.some((n) => n.id === "tourniquet" && !n.children));

// ---- gates stay in the patient's own terms ------------------------------------
const bvmNode = kidsOf("med_breathing") && grouped.find((n) => n.id === "med_breathing").children({}).find((k) => k.id === "bvm");
check("a mask this patient would fight is still offered, not withheld or greyed out",
  !!bvmNode && !bvmNode.disabled);
const before = feed.length;
bvmNode.run({});
check("running it fails in the patient's own terms and puts nothing on him",
  feed.length === before + 1 && /pushes the mask away/.test(feed.at(-1).text) && scene.bagging === false, feed.at(-1).text);
// A patient who is actually unresponsive takes it: the gate is the patient, not the menu.
const deep = sceneUiFor({ _cons: "unconscious", cons: "unconscious", rr: 4, hr: 40, spo2: 70 });
const deepBvm = groupActions(deep.ui.actions()).find((n) => n.id === "med_breathing").children({}).find((k) => k.id === "bvm");
deepBvm.run({});
check("the same entry on an unresponsive patient goes ahead", deep.ui.bagging === true);
// call3d greys an action out when the kit is not to hand; that has to survive grouping.
const stowed = groupActions(actions.map((a) => (a.id === "rouse" ? a : { ...a, children: undefined, disabled: true, reason: "That is in the kit bag." })));
const stowedKids = stowed.find((n) => n.id === "med_breathing").children({});
check("a reason put on an action by the ring's own provider survives grouping",
  stowedKids.every((k) => k.disabled === true && k.reason === "That is in the kit bag."));
check("a group is never itself disabled, so its reasons can still be read",
  stowed.filter((n) => n.children).every((n) => !n.disabled));

// ---- the menu adds nothing to read but the labels ------------------------------
check("a group carries nothing but an id, a label and its children",
  grouped.filter((n) => n.children && GROUP_IDS.has(n.id)).every((n) => JSON.stringify(Object.keys(n).sort()) === '["children","id","label"]'));
check("no entry carries a target, a score, a hint or a tick", (() => {
  const bad = [];
  const walk = (list) => { for (const n of list) {
    for (const k of Object.keys(n)) if (/target|score|hint|tick|progress|correct|objective|goal/i.test(k)) bad.push(`${n.id}.${k}`);
    const l = String(typeof n.label === "function" ? n.label({}) : n.label);
    if (/[\u2713\u2714\u2717\u2718]|\bscore\b|\btarget\b|\bcorrect\b/i.test(l)) bad.push(n.id);
    if (GROUP_IDS.has(n.id)) walk(n.children({}));
  } };
  walk(grouped);
  return bad.length === 0;
})());
const plainKeys = (a) => JSON.stringify(Object.keys(a).sort());
check("grouping an action changes no key of it but what running it leads to", (() => {
  const med2 = createMedicalMenu({ menu: null, open: () => false, raf: null });
  return actions.every((a) => {
    const g = med2.group([a]).find((n) => !GROUP_IDS.has(n.id)) ?? med2.group([a]).map((n) => n.children({})[0])[0];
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
// Built from MEDICAL_MENU in its own order, loose entries and groups alike: a
// loose entry shows its action's own label and sits where the menu puts it, not
// first. (This used to hardcode gloves as the one loose entry and put it ahead of
// every group, which went stale the moment the head-to-toe survey became the
// second loose entry and landed between circulation and the drugs.)
const menuLabels = MEDICAL_MENU.map((slot) => {
  if (slot.loose) {
    const a = actions.find((x) => x.id === slot.loose);
    return a ? (typeof a.label === "function" ? a.label({}) : a.label) : null;
  }
  return slot.ids.some((x) => ids.includes(x)) ? slot.label : null;
}).filter(Boolean);
check("the patient ring opens on the menu's own entries, in the menu's own order",
  ring.labels().join("|") === ["Talk to the patient", ...menuLabels, "Ask your partner"].join("|"),
  ring.labels().join(", "));
check("a group opens as soon as the mouse reaches it, without a click",
  ring.hover("Airway") && ring.labels().includes("Suction the airway"), ring.labels().join(", "));
check("sizes inside a group inside the ring are still one slide away",
  ring.hover("Airway adjunct") && ring.labels().some((l) => /Oral airway, size/.test(l)), ring.labels().join(", "));
check("sliding back up the chain closes what was deeper but leaves the group",
  ring.hover("Suction the airway") && !ring.labels().some((l) => /Oral airway/.test(l)) && ring.labels().includes("Airway adjunct"));
// A group's children are a function, so every redraw hands back fresh nodes. The
// pill the mouse is on, and the chain of open branches, have to survive that.
ring.hover("Airway"); ring.hover("Airway adjunct"); ring.hover("Oral airway, size 4");
check("the entry the mouse is on is drawn as the one it is on", litPill(globalThis.document.body) === "Oral airway, size 4", String(litPill(globalThis.document.body)));
fire("resize");
check("a redraw keeps the mouse on the pill it was on, on screen and not just in a variable",
  ring.highlighted === "Oral airway, size 4" && litPill(globalThis.document.body) === "Oral airway, size 4", String(litPill(globalThis.document.body)));
check("and keeps the chain of open branches open", ring.labels().filter((l) => /Oral airway, size/.test(l)).length === 3, ring.labels().join(", "));
ring.close();

// An instantaneous action: the menu comes back, at once and in its own group.
clock = 1000;
openPatient();
ring.hover("Responsiveness");      // the mouse reaches the group, which opens it
ring.hover("Penlight");            // then the action inside it
ring.release();                      // the key came up over it: this is how an action is taken
check("letting the key go over an action closes the ring and takes it", !ring.isOpen && feed.some((e) => /Equal and reactive/.test(e.text)));
check("the menu is owed back, in the group the action was in", med.owed === "med_exam", String(med.owed));
check("it does not come back before the beat is up", med.tick(clock + REOPEN_MS - 1) === false && !ring.isOpen);
check("it comes back at once after it", med.tick(clock + REOPEN_MS) === true && ring.isOpen);
check("it comes back where it was, on the entry just taken",
  lastOpts.at.join(">") === "med_exam>pupils" && ring.highlighted === "Penlight: pupils"
  && litPill(globalThis.document.body) === "Penlight: pupils", `${ring.highlighted} ${ring.labels().join(", ")}`);
check("it comes back pinned, so the next key-up commits nothing",
  !ring.isHeld && ring.release() === false && ring.isOpen);
// The key on the reopened ring: one tap puts it away, and holding it takes the next entry.
check("a tap of the key puts the reopened ring away without doing anything",
  ring.grab() && ring.isHeld && ring.release() === false && !ring.isOpen && med.owed === null);
med.group(actions);
openPatient({ held: false, at: ["med_exam", "pupils"] });
ring.grab(); ring.hover("Tap shoulders");
check("holding the key and sliding onto an entry takes it", ring.release() === true && !ring.isOpen && med.owed === "med_exam");
med.cancel();
openPatient({ held: false, at: ["med_airway", "adjunct", "gone"] });
check("an entry that is no longer there leaves the mark on its branch",
  ring.highlighted === "Airway adjunct" && ring.labels().some((l) => /Oral airway, size/.test(l)), ring.labels().join(", "));
ring.close(); med.cancel();

// An action that hands the player into a first-person session: nothing comes back until
// the session lets go of the hands.
clock = 2000;
openPatient();
ring.hover("Medications"); ring.hover("Naloxone");
ring.release();
sessions.live = true;                // the naloxone device is in the player's hands now
check("a session-handing action asks for the menu back too", med.owed === "med_meds");
check("but it does not come back while the hands are busy",
  med.tick(clock + REOPEN_MS) === false && med.tick(clock + 60000) === false && !ring.isOpen);
sessions.live = false;               // Escape, or the right button: the device goes down
check("it comes back the moment the session ends", med.tick(clock + 60000) === true && ring.isOpen && lastOpts.at[0] === "med_meds");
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
openPatient(); ring.hover("Responsiveness"); ring.hover("Tap shoulders"); ring.release();
crosshairOnPatient = false;
check("a ring that comes back on something else does not stay up",
  med.tick(clock + REOPEN_MS) === false && !ring.isOpen);
crosshairOnPatient = true;
med.cancel();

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
