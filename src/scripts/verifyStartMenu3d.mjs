// The 3D start menu's logic: which saves Story Mode lists, and which save a story opens.
// Pure Node, no Babylon. Run: node src/scripts/verifyStartMenu3d.mjs
import { storySlots, isLifeState, DISCLAIMER_KEY } from "../sim3d/menu/frontDoor.js";
import { openStory } from "../sim3d/menu/storySlot.js";
import { newLifeGame, isLifeSave } from "../sim3d/life/lifeWorld.js";
import { PATHS } from "../campaign/life.js";

let pass = 0, fail = 0;
const ok = (c, name) => { if (c) pass++; else { fail++; console.log("FAIL", name); } };

// ── Which saves Story Mode lists ──────────────────────────────────────────
const life2d = newLifeGame({ path: "community" });
const life3d = { ...newLifeGame({ path: "workforce" }), life: { ...newLifeGame({ path: "workforce" }).life, day: 4 } };
const early = { learningMode: "zth", phase: "campaignLetter" };           // a 2D story still in the opening chapters
const sandbox = { gmode: "sandbox", phase: "station" };                   // a Medical Education save
const saves = { a: life2d, b: life3d, c: early, d: sandbox, e: null };
const metas = [
  { id: "a", name: "Old life", updatedAt: 300, gmode: "career" },
  { id: "b", name: "New life", updatedAt: 100, gmode: "career", renderMode: "3d" },
  { id: "c", name: "Prologue", updatedAt: 200, gmode: "career" },
  { id: "d", name: "Shift", updatedAt: 400, gmode: "sandbox" },
  { id: "e", name: "Broken", updatedAt: 50 },
];
const slots = storySlots(metas, (id) => saves[id]);
ok(slots.lives.map((s) => s.id).join() === "b,a", `3D lives first, then 2D lives newest first (${slots.lives.map((s) => s.id)})`);
ok(slots.lives[0].mode === "3d" && slots.lives[1].mode === "2d", "each slot says which game it was last played in");
ok(slots.lives[0].day === 4 && slots.lives[0].path === "workforce", "a slot shows its day and path");
ok(slots.early === 1, `a story still in the 2D opening chapters is counted, not listed (${slots.early})`);
ok(!slots.lives.some((s) => s.id === "d" || s.id === "e"), "Medical Education saves and unreadable saves are not stories");
ok(storySlots([], () => null).lives.length === 0, "no saves, no slots");

// The menu's test matches the life mode's own.
for (const g of [life2d, life3d, early, sandbox, null, { life: { location: "nowhere" } }]) {
  ok(isLifeState(g) === isLifeSave(g), `menu and life mode agree on ${JSON.stringify(g?.life?.location ?? g?.phase ?? null)}`);
}

// ── Which save a story opens ──────────────────────────────────────────────
let n = 0;
const newId = () => `new${++n}`;
const load = (id) => saves[id];
const cont = openStory({ saveId: "b" }, load, newId);
ok(cont.id === "b" && cont.g === life3d && !cont.fresh, "Continue opens that slot's own save");
const bad = openStory({ saveId: "c" }, load, newId);
ok(bad.fresh && bad.id === "new1" && isLifeSave(bad.g), "a slot that is not a life yet starts a fresh life in a new slot, never over it");
for (const path of Object.keys(PATHS)) {
  const s = openStory({ path, difficulty: "hard" }, load, newId);
  ok(s.fresh && s.g.lifePath === path && isLifeSave(s.g), `a new story starts on the ${path} path`);
  ok(s.g.life.difficulty?.id === "hard" && s.g.life.difficulty?.picked, `the ${path} story keeps the chosen difficulty`);
}
const plain = openStory({ path: "university" }, load, newId);
ok(!plain.g.life.difficulty?.picked, "no difficulty chosen leaves it to the life mode's default");

ok(DISCLAIMER_KEY === "proximate_disclaimer_seen", "the notice shares the 2D game's key, so it is accepted once per browser");

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
