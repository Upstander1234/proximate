// Pure mapping checks: saved 2D avatar -> person.js look. Run: node src/scripts/verifyPlayerAvatar.mjs
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { playerLook, hairMesh, wardrobeBaseColors, DEFAULT_CLOTHES } from "../sim3d/people/playerAvatar.js";
import { DEFAULT_APPEARANCE, SKIN_PALETTE, HAIR_COLORS_ALL, EYE_PALETTE, clone } from "../avatar/model.ts";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) pass++; else { fail++; console.log(`FAIL ${name} ${extra}`); } };
const eq = (name, got, want) => ok(name, got === want, `(got ${got}, want ${want})`);
const av = (f) => { const a = clone(DEFAULT_APPEARANCE); f?.(a); return a; };
const MESHES = ["Hair_Short", "Hair_Bob", "Hair_Pony", "Hair_Long", "none"];
const HEX = /^#[0-9a-f]{6}$/i;

// build
eq("masculine -> a", playerLook(av((a) => { a.body.base = "masculine_lean"; })).build, "a");
eq("standard -> b", playerLook(av()).build, "b");
// colors follow the save, and only the save
for (const [list, key, set] of [[SKIN_PALETTE, "skin", (a, id) => { a.skin.tone = id; }],
  [HAIR_COLORS_ALL, "hair", (a, id) => { a.hair.color = id; }], [EYE_PALETTE, "eyes", (a, id) => { a.face.eyeColor = id; }]]) {
  for (const s of list) eq(`${key} ${s.id}`, playerLook(av((a) => set(a, s.id)))[key], s.hex);
  const x = playerLook(av((a) => set(a, list[0].id))), y = playerLook(av((a) => set(a, list.at(-1).id)));
  ok(`${key} change is local`, x[key] !== y[key] && JSON.stringify({ ...x, [key]: 0 }) === JSON.stringify({ ...y, [key]: 0 }));
}
eq("custom skin hex wins", playerLook(av((a) => { a.skin.hex = "#123456"; })).skin, "#123456");
// hair
for (const [id, want] of [["bob", "Hair_Bob"], ["ponytail", "Hair_Pony"], ["twintails", "Hair_Pony"], ["frenchbraid", "Hair_Pony"],
  ["long", "Hair_Long"], ["longwavy", "Hair_Long"], ["buzz", "Hair_Short"], ["crew", "Hair_Short"], ["pixie", "Hair_Short"],
  ["bald", "none"], ["shaved", "none"], ["p_blunt_straight_bob_no_bangs", "Hair_Bob"]]) eq(`hair ${id}`, hairMesh(id), want);
eq("sprite uses spriteHair", playerLook(av((a) => { a.sprite = "medic"; a.spriteHair = "highpony"; a.hair.style = "bob"; })).hairStyle, "Hair_Pony");
eq("doll ignores spriteHair", playerLook(av((a) => { a.spriteHair = "highpony"; })).hairStyle, "Hair_Bob");
// every saved sprite hair id maps to a mesh, and only the bald one hides hair
const sprites = new URL("../avatar/sprites/", import.meta.url);
const ids = new Set(readdirSync(sprites).map((d) => new URL(`${d}/manifest.json`, sprites)).filter(existsSync).map((u) => JSON.parse(readFileSync(u)).hairStyle));
const kit = JSON.parse(readFileSync(new URL("../../public/avatars/kit/index.json", import.meta.url)));
for (const m of kit.members) ids.add(m.hairStyle);
ok("enumerated sprite styles", ids.size > 50, `(${ids.size})`);
for (const id of ids) { const m = hairMesh(id); ok(`mesh for ${id}`, MESHES.includes(m) && (m === "none") === (id === "bald"), m); }
// clothes
let l = playerLook(av((a) => { a.outfit = [{ id: "polotucked", main: "#111111" }, { id: "cargo", main: "#222222" }, { id: "workboots", main: "#333333" }, { id: "belt", main: "#444444" }, { id: "backpack", main: "#555555" }]; }));
ok("outfit slots", l.top === "#111111" && l.bottom === "#222222" && l.shoes === "#333333", JSON.stringify(l));
l = playerLook(av((a) => { a.outfit = [{ id: "dress", main: "#abcdef" }]; }));
ok("dress covers both, not shoes", l.top === "#abcdef" && l.bottom === "#abcdef" && l.shoes === DEFAULT_CLOTHES.shoes);
const uniform = [{ id: "shirttucked", main: "#1f2a44" }, { id: "cargo", main: "#1f2a44" }, { id: "combat", main: "#1c1d21" }];
l = playerLook(av(), { uniform });
ok("uniform replaces outfit", l.top === "#1f2a44" && l.bottom === "#1f2a44" && l.shoes === "#1c1d21");
ok("no uniform keeps outfit", playerLook(av()).top === "#f4f2fa");
const index = JSON.parse(readFileSync(new URL("../../public/avatars/wardrobe/index.json", import.meta.url)));
const wardrobeBase = wardrobeBaseColors(index);
const ward = av((a) => { a.wardrobe = { top: { id: "loosetee:top" }, bottom: { id: "loosetee:bottom", main: "#0a0b0c" } }; });
l = playerLook(ward, { wardrobeBase });
ok("wardrobe base and recolor", l.top === wardrobeBase["loosetee:top"] && l.bottom === "#0a0b0c", JSON.stringify(l));
ok("uniform beats wardrobe", playerLook(ward, { uniform, wardrobeBase }).bottom === "#1f2a44");
eq("unresolved wardrobe color falls back", playerLook(ward).top, DEFAULT_CLOTHES.top);
// height and robustness
ok("height scales", playerLook(av((a) => { a.body.height = 0; })).scale < 1 && playerLook(av((a) => { a.body.height = 4; })).scale > 1 && playerLook(av()).scale === 1);
for (const [n, input] of [["null", null], ["undefined", undefined], ["empty", {}], ["junk colors", { hair: { color: "zzz" }, skin: { tone: "zzz" } }]]) {
  const k = playerLook(input);
  ok(`${n} avatar gives a full look`, ["skin", "hair", "eyes", "top", "bottom", "shoes"].every((f) => HEX.test(k[f])) && MESHES.includes(k.hairStyle) && "ab".includes(k.build), JSON.stringify(k));
}
const before = av(); const snap = JSON.stringify(before); playerLook(before);
ok("input not mutated", JSON.stringify(before) === snap);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
