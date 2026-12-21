// Hides the outfits listed in quarantine.json from the game: drops them (and their __inner/__variant pieces) from
// public/avatars/wardrobe/index.json and public/avatars/kit/index.json. The art files stay on disk; the original
// indexes are saved once under tools/avatar/quarantine/ so this is reversible. Idempotent.
//   node tools/avatar/applyQuarantine.mjs [check]     (check exits 1 if a quarantined outfit is still listed)
import fs from "node:fs";
const Q = JSON.parse(fs.readFileSync("tools/avatar/quarantine.json", "utf8")).outfits;
const key = (s) => String(s).split(":")[0].split("__")[0];
const W = "public/avatars/wardrobe/index.json", K = "public/avatars/kit/index.json";
fs.mkdirSync("tools/avatar/quarantine", { recursive: true });
const w = JSON.parse(fs.readFileSync(W, "utf8")), k = JSON.parse(fs.readFileSync(K, "utf8"));
const wLeft = w.items.filter((i) => Q.includes(key(i.id))), kLeft = k.members.filter((m) => Q.includes(m.outfitKind));
if (process.argv[2] === "check") { console.log(`${wLeft.length} wardrobe items, ${kLeft.length} kit looks still listed`); process.exit(wLeft.length + kLeft.length ? 1 : 0); }
for (const [f, name] of [[W, "wardrobe_index.json"], [K, "kit_index.json"]]) { const b = "tools/avatar/quarantine/" + name; if (!fs.existsSync(b)) fs.copyFileSync(f, b); }
w.items = w.items.filter((i) => !Q.includes(key(i.id))); k.members = k.members.filter((m) => !Q.includes(m.outfitKind));
fs.writeFileSync(W, JSON.stringify(w)); fs.writeFileSync(K, JSON.stringify(k));
console.log(`hid ${wLeft.length} wardrobe items and ${kLeft.length} kit looks`);
