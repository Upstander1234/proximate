// verifySettings3d.mjs: the 3D settings store and rows, and the ambient sound's
// logic (against a stand-in audio context; nothing here checks how it sounds).
import { createSettings, settingsRows, SETTINGS_KEY, SPEC, sirenGain, chaseLerp, scaleText, fovOf, applyViewSettings } from "../sim3d/ui/settings.js";
import { tutorialText } from "../sim3d/ui/tutorial.js";
import { KEY_LIST } from "../sim3d/ui/keyList.js";
import { createAmbient, engineRpm, firingHz, trafficLevel } from "../sim3d/audio/ambient.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const memory = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

const storage = memory();
const a = createSettings({ storage, prefersReducedMotion: false });
check("defaults", a.get().masterVolume === 0.8 && a.get().reducedMotion === false);
let seen = 0;
const off = a.subscribe(() => seen++);
a.set("mouseSensitivity", 1.5); a.set("textSize", 99);
check("values clamp", a.get().textSize === SPEC.textSize.max);
check("bad values refused", !a.set("masterVolume", NaN) && !a.set("reducedMotion", "yes") && !a.set("nope", 1) && a.get().masterVolume === 0.8);
check("subscribers told", seen === 3, `calls ${seen}`);
off(); a.set("masterVolume", 0.5);
check("unsubscribe", seen === 3);
check("persisted", createSettings({ storage, prefersReducedMotion: false }).get().mouseSensitivity === 1.5);
check("system reduced motion is the default", createSettings({ storage: memory(), prefersReducedMotion: true }).get().reducedMotion === true);
const c = createSettings({ storage: memory({ [SETTINGS_KEY]: '{"reducedMotion":false,"masterVolume":"loud"}' }), prefersReducedMotion: true });
check("saved choice beats system, junk ignored", c.get().reducedMotion === false && c.get().masterVolume === 0.8);
check("corrupt storage", createSettings({ storage: memory({ [SETTINGS_KEY]: "{" }) }).get().textSize === 1);
const blocked = createSettings({ storage: { getItem() { throw new Error("x"); }, setItem() { throw new Error("x"); } } });
check("blocked storage still works", blocked.set("textSize", 1.2) && blocked.get().textSize === 1.2);
a.reset();
check("reset", a.get().mouseSensitivity === 1);
check("derived", sirenGain({ masterVolume: 0.5, sirenVolume: 0.5 }) === 0.25 && chaseLerp({ reducedMotion: true }) === 1 && chaseLerp({ reducedMotion: false }) < 1);
const el = { style: {} }; scaleText(el, { textSize: 1.3 }); scaleText(null, { textSize: 1 });
check("text scale", el.style.zoom === "1.3");

const doc = { createElement: (tag) => ({ tag, style: {}, dataset: {}, children: [], append(...c2) { this.children.push(...c2); } }) };
const controls = (list) => list.filter((r) => r.className === "px-row");
const rows = controls(settingsRows(a, doc, false));
check("one row per setting a keyboard can use", rows.length === Object.values(SPEC).filter((s) => !s.touch && !s.speech).length);
check("touch rows only on touch", controls(settingsRows(a, doc, true)).length === Object.values(SPEC).filter((s) => !s.keys && !s.speech).length);
globalThis.window = { SpeechRecognition: class {} };
check("speech rows where the browser can listen", controls(settingsRows(a, doc, false)).length === rows.length + Object.values(SPEC).filter((s) => s.speech).length);
delete globalThis.window;
check("field of view widens from each camera's own base", fovOf(1.05, { fieldOfView: 60 }) === 1.05 && fovOf(1.0, { fieldOfView: 75 }) > 1.25);
const cam = { fov: 0 }, scene = { imageProcessingConfiguration: { exposure: 1 } };
applyViewSettings({ ...a.get(), brightness: 1.4, fieldOfView: 60 }, scene, [[cam, 1.0]]);
check("picture settings reach the camera and exposure", cam.fov === 1.0 && scene.imageProcessingConfiguration.exposure === 1.4);
const inputs = Object.fromEntries(rows.map((r) => [r.children[1].dataset.setting, r.children]));
inputs.masterVolume[1].value = "0.3"; inputs.masterVolume[1].oninput();
check("slider writes and shows", a.get().masterVolume === 0.3 && inputs.masterVolume[2].textContent === "30%");
inputs.reducedMotion[1].checked = true; inputs.reducedMotion[1].onchange();
check("toggle writes", a.get().reducedMotion === true);
check("no em dashes in labels", Object.values(SPEC).every((s) => !s.label.includes("\u2014")));

// The first-call tutorial: off by default, one line per place the player can be, and it names no treatment.
check("tutorial is off by default", createSettings({ storage: memory() }).get().firstCallTutorial === false);
const at = (o) => tutorialText({ call: "onScene", transport: "scene", onFoot: true, cot: "mount", ...o });
const lines = [at({ call: "available", onFoot: false }), at({ call: "enroute", onFoot: false }), at({ onFoot: false }), at({}), at({ hasBag: true }),
  at({ reached: true }), at({ cot: "ground" }), at({ cot: "ground", cotHasPatient: true }), at({ transport: "loading" }),
  at({ transport: "transporting", onFoot: false }), at({ transport: "atHospital", onFoot: false }), at({ transport: "atHospital" })];
check("tutorial has a line for each stage", lines.every(Boolean) && new Set(lines).size === lines.length);
check("tutorial stops at the report", at({ transport: "handoff" }) === null && at({ transport: "cleared" }) === null);
check("no em dashes in the tutorial or key list", [...lines, JSON.stringify(KEY_LIST)].every((t) => !t.includes("\u2014")));

check("engine idles, revs with speed and throttle", engineRpm(0) === 700 && engineRpm(4) > 700 && engineRpm(0, 1) > engineRpm(0) && firingHz(750) === 50);
check("engine speed stays bounded", [0, 6, 12, 20, 35, 80].every((v) => engineRpm(v, 1) >= 700 && engineRpm(v, 1) <= 3200));
check("traffic: near louder than far, none is silent", trafficLevel([{ x: 5, y: 0, v: 10 }], { x: 0, z: 0 }) > trafficLevel([{ x: 40, y: 0, v: 10 }], { x: 0, z: 0 }) && trafficLevel([{ x: 90, y: 0 }], { x: 0, z: 0 }) === 0);

let bursts = 0;
const param = () => ({ value: 0, setTargetAtTime() {}, setValueAtTime() {}, exponentialRampToValueAtTime() {} });
const node = () => ({ gain: param(), frequency: param(), connect() {}, disconnect() {}, start() {}, stop() { } });
const ctx = { currentTime: 0, sampleRate: 100, destination: {}, createGain: node, createOscillator: node, createBiquadFilter: node,
  createBuffer: () => ({ getChannelData: () => new Float32Array(100) }),
  createBufferSource: () => ({ ...node(), stop(at) { if (at !== undefined) bursts++; } }) };
const amb = createAmbient(ctx);
const walk = (speed, seconds, onFoot = true) => {
  let x = 0; bursts = 0; amb.update({ onFoot: false });
  for (let i = 0; i <= seconds * 60; i++) { ctx.currentTime += 1 / 60; amb.update({ onFoot, at: { x, z: 0 } }); x += speed / 60; }
  return bursts;
};
const walking = walk(1.4, 10), hurrying = walk(2.5, 10);
check("footsteps follow distance", walking >= 17 && walking <= 19 && hurrying >= 25 && hurrying <= 27, `${walking}, ${hurrying}`);
check("no footsteps standing or seated", walk(0, 3) === 0 && walk(1.4, 3, false) === 0);
bursts = 0; amb.update({ onFoot: true, at: { x: 0, z: 0 } }); amb.update({ onFoot: true, at: { x: 50, z: 0 } });
check("a teleport is not a step", bursts === 0);
bursts = 0; amb.update({ doors: { driver: false } });
check("first sight of a door is silent", bursts === 0);
amb.update({ doors: { driver: true } }); const opened = bursts; amb.update({ doors: { driver: true } });
check("a change sounds once", opened > 0 && bursts === opened);
amb.setPaused(true); bursts = 0; amb.update({ doors: { driver: false } }); amb.step();
check("paused is silent", bursts === 0);
amb.dispose();

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
