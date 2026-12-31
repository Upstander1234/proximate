// verifyStationLore.mjs: the new station people and lore pieces, and where the 3D career and
// roster screen shows them. Plain Node, no renderer and no clinical data.
//   node src/scripts/verifyStationLore.mjs
import { readFileSync } from "node:fs";
import { STATION_PEOPLE, STATION_LORE } from "../call/stationLore.js";

let pass = 0, fail = 0;
const ok = (c, name, info = "") => { if (c) pass++; else { fail++; console.log(`FAIL ${name}${info ? "  " + info : ""}`); } };
const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");

// ---- recurring characters: a name, a role and a short story each -------------------------------
ok(Array.isArray(STATION_PEOPLE) && STATION_PEOPLE.length >= 2, "at least two recurring station people", String(STATION_PEOPLE.length));
ok(new Set(STATION_PEOPLE.map((p) => p.id)).size === STATION_PEOPLE.length
  && new Set(STATION_PEOPLE.map((p) => p.name)).size === STATION_PEOPLE.length,
  "each recurring character has a unique id and name");
for (const p of STATION_PEOPLE) {
  ok(typeof p.name === "string" && p.name.trim().length > 2, `${p.id} has a name`);
  ok(typeof p.role === "string" && p.role.trim().length > 4, `${p.id} has a role`);
  ok(typeof p.story === "string" && p.story.trim().length >= 40 && p.story.trim().length <= 320, `${p.id} has a short story`, String(p.story?.length));
  ok(!/\bW\d+|queue item/i.test(p.story), `${p.id}'s story has no queue item numbers`);
}

// ---- station lore: history, running joke and district detail ------------------------------------
ok(Array.isArray(STATION_LORE) && STATION_LORE.length >= 3, "at least three station lore pieces", String(STATION_LORE.length));
ok(new Set(STATION_LORE.map((l) => l.id)).size === STATION_LORE.length, "each lore piece has a unique id");
for (const l of STATION_LORE) {
  ok(typeof l.title === "string" && l.title.trim().length > 3, `${l.id} has a title`);
  ok(typeof l.text === "string" && l.text.trim().length >= 40 && l.text.trim().length <= 320, `${l.id} is short and plain`, String(l.text?.length));
  ok(!/\bW\d+|queue item/i.test(l.text), `${l.id} has no queue item numbers`);
}
const titles = STATION_LORE.map((l) => l.title.toLowerCase()).join(" ");
ok(/history/.test(titles) && /joke/.test(titles) && /district/.test(titles),
  "the lore includes a station history note, a running joke and a district detail", titles);

// ---- plain writing, and shown where the game already shows people and lore ----------------------
const data = read("../call/stationLore.js");
ok(!data.includes("\u2014"), "the station people and lore have no em dash");
ok(!/import\b/.test(data), "the station lore data is a plain module with no imports");
const screen = read("../sim3d/menu/CareerScreen.jsx");
ok(/from "\.\.\/\.\.\/call\/stationLore\.js"/.test(screen), "the career and roster screen imports the station people and lore");
ok(/<Heading>Station people<\/Heading>/.test(screen) && /STATION_PEOPLE\.map/.test(screen),
  "the career screen shows the station people");
ok(/<Heading>Station lore<\/Heading>/.test(screen) && /STATION_LORE\.map/.test(screen),
  "the career screen shows the station lore");
ok(!screen.includes("\u2014"), "the career screen's added text has no em dash");
ok(!/import[^\n]*(babylon|physio|physiology|data\/drugs|data\/procedures)/i.test(screen + data),
  "the career screen and lore data stay free of Babylon and the protected clinical tables");

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
