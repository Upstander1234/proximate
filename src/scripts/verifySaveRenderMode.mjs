// verifySaveRenderMode.mjs: saves.js carries a renderMode, old saves load unchanged (proposal 6.5).
const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const { writeSave, loadSave, listSaves, renderModeOf, setSaveRenderMode, RENDER_MODES } = await import("../saves.js");
let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

// An old save: written before the field existed, straight into storage in the old shape.
store.set("proximate.saves.index.v1", JSON.stringify([{ id: "old1", name: "Old", createdAt: 1, updatedAt: 2 }]));
store.set("proximate.save.old1.v1", JSON.stringify({ phase: "saves", xp: 40, allowed: { __set: ["a", "b"] } }));
const old = loadSave("old1");
check("an old save loads exactly as it was written", old.xp === 40 && old.allowed instanceof Set && old.allowed.size === 2);
check("and reads as a 2D save", renderModeOf(listSaves().find((s) => s.id === "old1")) === "2d");
check("a save with no meta at all reads as 2D", renderModeOf(undefined) === "2d" && renderModeOf({}) === "2d");
check("an unknown value reads as 2D, never as a mode that does not exist", renderModeOf({ renderMode: "vr" }) === "2d");

writeSave("new1", { phase: "saves", xp: 1 }, { name: "New" });
check("a new save is 2D until it says otherwise", renderModeOf(listSaves().find((s) => s.id === "new1")) === "2d");
check("it can be set to 3D", setSaveRenderMode("new1", "3d") && renderModeOf(listSaves().find((s) => s.id === "new1")) === "3d");
writeSave("new1", { phase: "saves", xp: 2 });   // an autosave must not lose the mode
check("an autosave keeps the render mode", renderModeOf(listSaves().find((s) => s.id === "new1")) === "3d");
check("setting a mode changes no game state", loadSave("new1").xp === 2 && !("renderMode" in loadSave("new1")));
check("an unknown mode is refused and changes nothing", setSaveRenderMode("new1", "vr") === false && renderModeOf(listSaves().find((s) => s.id === "new1")) === "3d");
check("so is a save that does not exist", setSaveRenderMode("nope", "3d") === false);
check("both modes are listed", RENDER_MODES.join() === "2d,3d");
console.log(`${pass} passed, ${fail} failed`);
