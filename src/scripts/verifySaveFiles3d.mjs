// Save files from the 3D start menu: an exported save comes back whole, and nothing is replaced
// without asking. Pure Node. Run: node src/scripts/verifySaveFiles3d.mjs
import { exportSave, listSaves, loadSave, renderModeOf, setSaveRenderMode, writeSave, deleteSave } from "../saves.js";
import { importSaveFile, saveReplacedBy } from "../sim3d/menu/saveFiles.js";
import { newLifeGame } from "../sim3d/life/lifeWorld.js";

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); },
};
// The download: keep the file's text instead of saving it.
let file = null;
globalThis.Blob = class { constructor(parts) { this.text = parts.join(""); } };
URL.createObjectURL = (b) => { file = b.text; return "blob:save"; };
URL.revokeObjectURL = () => {};
globalThis.document = { body: { appendChild() {} }, createElement: () => ({ click() {}, remove() {} }) };
globalThis.setTimeout = () => 0;

let pass = 0, fail = 0;
const ok = (c, name) => { if (c) pass++; else { fail++; console.log("FAIL", name); } };

const g = { ...newLifeGame({ path: "community" }), learningMode: "zth", achievements: ["first_save"], scopeOff: new Set(["iv"]) };
writeSave("s1", g, { name: "My story", gmode: "career", level: 1 });
setSaveRenderMode("s1", "3d");
ok(exportSave("s1") === true && !!file, "a save exports to a file");
ok(saveReplacedBy(file)?.id === "s1", "the file is seen to match the save here");

const asked = [];
ok(importSaveFile(file, (q) => { asked.push(q); return false; }) === null && asked.length === 1, "it asks before replacing, and no means no");

deleteSave("s1");
ok(importSaveFile(file, () => { asked.push("again"); return false; }) === "Save imported." && asked.length === 1, "a save that is not here is imported without a question");
const back = loadSave("s1"), meta = listSaves().find((m) => m.id === "s1");
ok(back.achievements[0] === "first_save" && back.scopeOff instanceof Set && back.scopeOff.has("iv"), "the story comes back whole");
ok(meta.name === "My story" && renderModeOf(meta) === "3d" && meta.level === 1, "its name, level and 3D mark come back");

writeSave("s1", { ...g, money: 1 }, {});
ok(importSaveFile(file, () => true) === "Save imported." && loadSave("s1").money !== 1, "yes replaces it");

ok(/not a Proximate save/.test(importSaveFile("nonsense")) && /not a Proximate save/.test(importSaveFile('{"a":1}')), "other files are refused");
const shift = JSON.stringify({ kind: "proximate-save", version: 1, meta: { id: "s2", name: "Shift" }, state: { gmode: "sandbox" } });
ok(/not listed here/.test(importSaveFile(shift)), "a 2D practice save is kept, and the player is told why it is not listed");
globalThis.localStorage.setItem = () => { throw new Error("full"); };
ok(/out of space/.test(importSaveFile(file, () => true)), "a full browser is reported, not called imported");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
