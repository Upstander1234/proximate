// Every art path the life sim and the campaign request must exist on disk (2026-12-01).
// Reads the source text instead of importing (assets.js depends on Vite's import.meta.env), so it runs under plain node.
// Two-sided: also checks that the parser actually found the entries, so an empty match cannot pass.
//   node src/scripts/verifyArtWiring.mjs
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const pub = path.join(root, "public");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
let fail = 0, pass = 0;
const check = (ok, msg) => { if (ok) pass++; else { fail++; console.log("FAIL", msg); } };

// CAST portraits (storyEvents.js) -> public/assets/characters/<file>
const cast = [...read("src/campaign/storyEvents.js").matchAll(/^ {2}([a-z]+): \{ name: .*?portrait: "([^"]+)"/gm)];
check(cast.length >= 17, `expected all 17 cast members to have a portrait, found ${cast.length}`);
for (const [, id, file] of cast) check(fs.existsSync(path.join(pub, "assets/characters", file)), `portrait for ${id}: ${file}`);

// LIFE_SCENES (LifeHub.jsx) -> public/assets/backgrounds/life/<file>
const hub = read("src/campaign/LifeHub.jsx");
const block = hub.slice(hub.indexOf("const LIFE_SCENES"), hub.indexOf("};", hub.indexOf("const LIFE_SCENES")));
const scenes = [...block.matchAll(/([a-z0-9]+): "([^"]+\.jpg)"/g)];
check(scenes.length >= 16, `expected at least 16 life scenes, found ${scenes.length}`);
for (const [, id, file] of scenes) check(fs.existsSync(path.join(pub, "assets/backgrounds/life", file)), `life scene ${id}: ${file}`);
for (const id of ["thrift", "mall", "coffee", "grocery", "bar", "dealership", "bikeshop"]) check(scenes.some((s) => s[1] === id), `life scene ${id} is painted, not tinted`);

// BACKGROUNDS (assets.js) -> public/assets/backgrounds/...
const assets = read("src/assets.js");
const bgBlock = assets.slice(assets.indexOf("export const BACKGROUNDS"), assets.indexOf("export const OVERLAYS"));
const bgs = [...bgBlock.matchAll(/([A-Za-z]+): `\$\{BASE\}\/([^`]+)`/g)];
check(bgs.length >= 16, `expected at least 16 BACKGROUNDS entries, found ${bgs.length}`);
for (const [, id, rel] of bgs) {
  check(fs.existsSync(path.join(pub, "assets", rel)), `BACKGROUNDS.${id}: ${rel}`);
  check(rel.startsWith("backgrounds/life/"), `BACKGROUNDS.${id} points at a painting, not a placeholder card: ${rel}`);
}

// PHASE_BACKDROPS (phaseBackdrops.js) -> a BACKGROUNDS key; Shell.jsx silently draws nothing for an unknown key
const bgKeys = new Set(bgs.map((b) => b[1]));
const phases = [...read("src/phaseBackdrops.js").matchAll(/([A-Za-z]+): \["([A-Za-z]+)", [0-9.]+\]/g)];
check(phases.length >= 30, `expected at least 30 phase backdrops, found ${phases.length}`);
for (const [, phase, key] of phases) check(bgKeys.has(key), `phase ${phase} uses BACKGROUNDS.${key}`);
for (const [phase, key] of [["response", "responseWindshield"], ["approach", "arrivedStreet"], ["arrived", "hospitalBay"]])
  check(phases.some((p) => p[1] === phase && p[2] === key), `phase ${phase} shows ${key}, not the town map`);

// event backdrops (public/assets/backgrounds/events/): every shipped file is named by an event (BACKDROP table or an
// event's own bg), so nothing ships unused; and the five made 2026-12-01 are present
const evNames = new Set([...read("src/campaign/events/backdrops.js").matchAll(/^ {2}([a-z_]+): \[/gm)].map((m) => m[1]));
for (const f of fs.readdirSync(path.join(root, "src/campaign"), { recursive: true }).filter((f) => f.endsWith(".js")))
  for (const m of read(`src/campaign/${f}`).matchAll(/bg: "([a-z_]+)"/g)) evNames.add(m[1]);
const evDir = path.join(pub, "assets/backgrounds/events");
for (const f of fs.readdirSync(evDir)) check(evNames.has(f.replace(/\.jpg$/, "")), `event backdrop ${f} is used by an event`);
for (const id of ["bus_stop", "diner_night", "apartment_night", "ambulance_interior", "campus_quad_night"])
  check(fs.existsSync(path.join(evDir, `${id}.jpg`)), `event backdrop ${id}.jpg ships`);

console.log(`${pass} passed / ${fail} failed`);
process.exit(fail ? 1 : 0);
