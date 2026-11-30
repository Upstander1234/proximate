// Builds the medic hairstyle variants (paper-doll / layered-image approach used by visual novels: one character,
// several artist-drawn variants, each split into recolourable material layers by buildSpriteLayers.mjs).
//   node tools/avatar/buildMedicVariants.mjs
// Each variant reuses medic.config.json (same body, pose, badges) with seeds re-validated against that image: a seed
// whose colour does not look like its material is dropped, and hair seeds are found automatically (pink, saturated).
import sharp from "sharp";
import fs from "node:fs";
import { execFileSync } from "node:child_process";

const SRC = "src/assets/avatar-src";
const base = JSON.parse(fs.readFileSync(`${SRC}/medic.config.json`, "utf8"));
export const VARIANTS = [
  { key: "", style: "halfup", label: "Half-up bun" },
  { key: "ponytail", style: "ponytail", label: "High ponytail" },
  { key: "braid", style: "braid", label: "Side braid" },
  { key: "odango", style: "odango", label: "Twin buns, long" },
  { key: "twinbraids", style: "twinbraids", label: "Twin braids" },
  { key: "twintails", style: "twintails", label: "Twin tails" },
  { key: "bun", style: "messybun", label: "Messy bun" },
  { key: "bunnoglasses", style: "messybun", label: "Messy bun", glasses: false },
  // other outfits (same body and pose): materials differ from the uniform set
  { key: "bun-dress", style: "messybun", label: "Messy bun", glasses: false, outfit: "dress", outfitLabel: "Sundress" },
  { key: "bun-crop", style: "messybun", label: "Messy bun", glasses: false, outfit: "crop", outfitLabel: "Crop top and cargos" },
];
const rules = {
  hair: ([r, g, b]) => r > 140 && r - g > 50 && b >= g - 8,
  skin: ([r, g, b]) => r > 170 && r - g > 15 && r - g < 85 && g > b + 6,
  eyes: ([r, g, b]) => g >= r - 6 && g > 40,
  shirt: ([r, g, b]) => Math.max(r, g, b) < 95 && b - r > 6,
  pants: ([r, g, b]) => Math.max(r, g, b) < 95 && Math.abs(b - r) <= 12 && r > 35,
  glasses: ([r, g, b]) => Math.max(r, g, b) < 80,
  dress: ([r, g, b]) => b > 195 && r - b < 40 && r > 225,
  top: ([r, g, b]) => Math.max(r, g, b) < 85 && Math.abs(r - b) < 14,
};
// the skin rule must reject the near-white dress
const skinRule = rules.skin; rules.skin = (c) => skinRule(c) && c[0] - c[2] > 45;
// per-outfit material sets: seeds (searched in a box), bindings, draw order, bands
const OUTFITS = {
  dress: { mats: { dress: [[140, 330, 380, 1000]] }, bind: { hair: "hair", skin: "skin", eyes: "eyes", dress: "upper" }, order: ["skin", "dress", "hair", "eyes", "fixed", "ink"], bands: { dress: [300, 1024], eyes: [140, 240] } },
  crop: { mats: { top: [[150, 330, 360, 540]], pants: [[150, 680, 380, 1000]] }, bind: { hair: "hair", skin: "skin", eyes: "eyes", top: "upper", pants: "lower" }, order: ["skin", "pants", "top", "hair", "eyes", "fixed", "ink"], bands: { top: [300, 600], pants: [590, 1024], eyes: [140, 240] }, noInk: [[150, 330, 380, 560]] },
};
for (const v of VARIANTS) {
  const id = v.key ? `medic_${v.key.replace(/-/g, "_")}` : "medic";
  const file = `${SRC}/medic${v.key ? "-" + v.key : ""}.jpg`;
  const { data, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
  const px = (x, y) => { const i = (y * info.width + x) * info.channels; return [data[i], data[i + 1], data[i + 2]]; };
  const seeds = {};
  const O = v.outfit ? OUTFITS[v.outfit] : null;
  for (const [m, pts] of Object.entries(base.seeds)) {
    if (m === "glasses" && v.glasses === false) continue;
    if (O && (m === "shirt" || m === "pants")) continue;
    if (m === "hair") continue;
    seeds[m] = pts.filter((p) => rules[m](px(p[0], p[1])));
    if (!seeds[m].length) console.warn(`${id}: no valid ${m} seed`);
  }
  // hair: scan a grid, keep pink saturated pixels whose 5x5 neighbourhood is also hair, spread over height
  const hair = [];
  for (let y = 20; y < info.height - 20 && hair.length < 14; y += 37) for (let x = 20; x < info.width - 20; x += 23) {
    let ok = true; for (let j = -2; j <= 2 && ok; j++) for (let k = -2; k <= 2 && ok; k++) ok = rules.hair(px(x + k, y + j));
    if (ok) { hair.push([x, y]); break; }
  }
  seeds.hair = hair;
  // skin: the same grid scan, seeded over the face, neck and both arms so arm shadows stay skin
  const skin = [...seeds.skin];
  for (let y = 150; y < info.height - 20 && skin.length < 14; y += 29) for (let x = 20; x < info.width - 20; x += 11) {
    let ok = true; for (let j = -2; j <= 2 && ok; j++) for (let k = -2; k <= 2 && ok; k++) ok = rules.skin(px(x + k, y + j));
    if (ok) { skin.push([x, y]); x += 60; }
  }
  seeds.skin = skin;
  if (O) for (const [m, boxes] of Object.entries(O.mats)) { const found = []; for (const [x0, y0, x1, y1] of boxes) for (let y = y0; y <= y1 && found.length < 12; y += 23) for (let x = x0; x <= x1; x += 17) { let ok = true; for (let j = -2; j <= 2 && ok; j++) for (let k = -2; k <= 2 && ok; k++) ok = rules[m](px(x + k, y + j)); if (ok) { found.push([x, y]); x += 50; } } seeds[m] = found; }
  const extra = O ? { bind: O.bind, order: O.order, bands: O.bands, noInk: O.noInk, bgMaxSat: O.bgMaxSat, fixedRegions: [], overlay: null, outfitKind: v.outfit, outfitLabel: v.outfitLabel } : { outfitKind: "uniform", outfitLabel: "EMS uniform" };
  const cfg = { ...base, id, label: `EMT (${v.label}${v.glasses === false ? ", no glasses" : ""})`, source: file, out: `src/avatar/sprites/${id}`, seeds, family: "medic", familyLabel: "EMT (illustrated)", hairStyle: v.style, hairLabel: v.label, glasses: v.glasses !== false,
    order: base.order.filter((m) => v.glasses !== false || m !== "glasses"),
    fixedRegions: base.fixedRegions.map((r) => ({ ...r, from: r.from.filter((m) => m !== "glasses" || v.glasses !== false) })), ...extra };
  const cfgPath = `${SRC}/${id}.config.json`;
  if (v.key) fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2));
  console.log(id, Object.fromEntries(Object.entries(seeds).map(([k, p]) => [k, p.length])));
  execFileSync("node", ["tools/avatar/buildSpriteLayers.mjs", v.key ? cfgPath : `${SRC}/medic.config.json`, `tools/avatar/compare-out/${id}-debug.png`], { stdio: "inherit" });
}
