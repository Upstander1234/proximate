// The 3D start menu's logic: which saves Story Mode lists, and which save a story opens.
// Pure Node, no Babylon. Run: node src/scripts/verifyStartMenu3d.mjs
import { storySlots, isLifeState, DISCLAIMER_KEY } from "../sim3d/menu/frontDoor.js";
import { openStory, asStory } from "../sim3d/menu/storySlot.js";
import { readFileSync } from "node:fs";
import { newLifeGame, isLifeSave } from "../sim3d/life/lifeWorld.js";
import { PATHS } from "../campaign/life.js";
import { PARTNERS, partnerById, partnerNotes, savedPartnerId } from "../call/partnerRoster.js";
import { partnerStats } from "../call/partnerTraits.js";
import { mulberry32 } from "../mapGraph.js";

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
ok(cont.id === "b" && !cont.fresh && cont.g.life === life3d.life && cont.g.lifePath === "workforce", "Continue opens that slot's own life");
const bad = openStory({ saveId: "c" }, load, newId);
ok(!bad.fresh && bad.id === "c" && !bad.g.life, "a story still in its opening chapters resumes in its own slot");
const opening = openStory({ opening: true }, load, newId);
ok(opening.fresh && opening.g.phase === "lifePathPick" && opening.g.learningMode === "zth" && !opening.g.life, "a new story from the beginning starts at the opening chapters");
for (const path of Object.keys(PATHS)) {
  const s = openStory({ path, difficulty: "hard" }, load, newId);
  ok(s.fresh && s.g.lifePath === path && isLifeSave(s.g), `a new story starts on the ${path} path`);
  ok(s.g.life.difficulty?.id === "hard" && s.g.life.difficulty?.picked, `the ${path} story keeps the chosen difficulty`);
}
const plain = openStory({ path: "university" }, load, newId);
ok(!plain.g.life.difficulty?.picked, "no difficulty chosen leaves it to the life mode's default");

// ── One save, both games ─────────────────────────────────────────────────
// A story started in 3D carries the identity the 2D game lists and resumes stories by.
const fresh = openStory({ path: "community" }, load, () => "s42");
ok(fresh.g.learningMode === "zth" && fresh.g.gmode === "career" && fresh.g.saveId === "s42" && fresh.g.saveName === "Zero-To-Hero",
  "a new 3D story is a Zero-To-Hero save the 2D game lists (learningMode, gmode, saveId)");
ok(fresh.g.phase === "life" && fresh.g.ch1Done === 1 && fresh.g.arrivalPromptSeen === true && isLifeSave(fresh.g),
  "it starts in the open week, past the opening chapters, as the 2D game's own life does");
ok(fresh.g.level === "layperson" && fresh.g.myVeh?.kind === "patrol" && fresh.g.department === "Campus PD", "with the 2D story's PATROL start");
ok(Array.isArray(fresh.g.candidatePool) && fresh.g.candidatePool.length > 0 && typeof fresh.g.hospitalStaff === "object" && !!fresh.g.hospitalStaff, "and the crews the 2D game draws partners from");
// A life saved by the 3D dev page before this had none of it: it is filled in, nothing it has is lost.
const old = { ...newLifeGame({ path: "university" }), level: "emt", money: 812 };
ok(!old.learningMode && !old.saveId, "a dev-page life lacks the story identity");
ok(cont.adopted === true && cont.g.learningMode === "zth" && cont.g.saveId === "b", "Continue fills it in and says so, so the slot is rewritten");
const fixed = asStory(old, "s7");
ok(fixed.level === "emt" && fixed.money === 812 && fixed.life === old.life, "a level earned and money saved are kept");
ok(fixed.learningMode === "zth" && fixed.saveId === "s7" && fixed.myVeh?.kind === "patrol", "the missing identity is added");
ok(asStory(fixed, "other") === fixed, "a save that already has it is left as it is");
const metaOf = (g) => ({ ok: g?.learningMode === "zth" });
ok(metaOf(fresh.g).ok && metaOf(fixed).ok, "both pass the 2D Story Mode's own filter (learningMode zth)");

// The 2D game hands a story to 3D, and marks a save it played as last played in 2D.
const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const app = read("../App.jsx"), root = read("../RootApp.jsx"), title = read("../campaign/StoryTitle.jsx");
ok(/import \{ zthStart[^}]*\} from "\.\/campaign\/zthStart\.js"/.test(app) && !app.includes("function zthStart("), "the 2D game uses the shared zthStart");
ok((app.match(/renderMode:"2d"/g) || []).length === 3, "the 2D autosaves (timed, phase change, story hub) mark the save as last played in 2D");
ok(app.includes("onContinue3d={onOpen3d?(id)=>onOpen3d({saveId:id}):null}") && title.includes('item("Continue in 3D"'), "2D Story Mode offers Continue in 3D");
ok(root.includes("startStory={story3d}") && root.includes("onOpen3d={(story) =>"), "the 2D game passes the story to the 3D menu");
ok(root.includes('CLASSIC && !onScene ? "game" : "3d"') && !root.includes("show3d"), "the site opens on the 3D menu, and ?2d opens the old 2D game");

ok(DISCLAIMER_KEY === "proximate_disclaimer_seen", "the notice shares the 2D game's key, so it is accepted once per browser");

// ── The partner picker ────────────────────────────────────────────────────
ok(savedPartnerId() === "sam", "with nothing saved (or no storage) the partner is Sam");
ok(partnerById("nobody") === null && partnerById(undefined) === null, "a call that picks nobody gets no roster partner");
ok(JSON.stringify(partnerById("sam").person) === JSON.stringify(partnerStats(mulberry32(7 + 101))), "Sam keeps the traits the default seed drew before there was a choice");
ok(new Set(PARTNERS.map((p) => partnerNotes(p).join())).size === PARTNERS.length, "no two partners read the same on the menu");

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
