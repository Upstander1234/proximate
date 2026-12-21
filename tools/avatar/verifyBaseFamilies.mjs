// Every sprite family registers in the editor and renders as a layered SVG, including bases added by
// tools/avatar/transfer/makebase.py. Also renders each family once with recoloured hair/skin/outfit to a PNG for review.
//   node tools/avatar/verifyBaseFamilies.mjs
import { openHarness } from "./harness.mjs";
const { page, errors, close } = await openHarness();
await page.addScriptTag({ type: "module", content: `import * as I from '/src/avatar/index.js'; window.I = I; window.Iready = true;` });
await page.waitForFunction(() => window.Iready);
const r = await page.evaluate(async () => {
  const I = window.I; await I.preloadSprites(); const fams = Object.keys(I.SPRITE_FAMILIES); const out = {};
  for (const f of fams) {
    const a = { ...I.newAvatar(7), sprite: f };
    const id = I.resolveSprite(a)?.id; const src = I.avatarSrc(a);
    out[f] = { id, svg: src.startsWith("data:image/svg"), layers: decodeURIComponent(src).includes("data:image/webp"), src };
  }
  // masculine hairstyles (art brief section C, makehair.py --base bases/masc.json, 2026-12-01): each one is offered by
  // the editor and resolves to its own sprite, not silently to the spiky base
  const mascStyles = I.spriteStyles("masc").map((s) => s.id);
  const mascPick = Object.fromEntries(mascStyles.map((s) => [s, I.resolveSprite({ ...I.newAvatar(7), sprite: "masc", spriteHair: s, spriteOutfit: "polkashirt" })?.id]));
  return { fams, out, mascStyles, mascPick };
});
const MASC_HAIR = ["spiky", "buzz", "crew", "sidepart", "quiff", "undercut", "curtains", "messy", "manbun", "long", "wolf", "curly", "afro", "locs", "cornrows", "mohawk", "bald", "ponytail"];
const checks = { "masc family registered": r.fams.includes("masc"), "medic family registered": r.fams.includes("medic") };
for (const s of MASC_HAIR) {
  checks[`masc hairstyle ${s} offered`] = r.mascStyles.includes(s);
  checks[`masc hairstyle ${s} resolves to its own sprite`] = r.mascPick[s] === (s === "spiky" ? "masc_spiky" : `masc_${s}`);
}
for (const [f, v] of Object.entries(r.out)) checks[`${f} renders layered svg`] = !!v.id && v.svg && v.layers;
// review image: the masc base with a random appearance
if (r.out.masc) { await page.setContent(`<body style="margin:0;background:#ccc"><img id=i src="${r.out.masc.src}" style="height:640px"></body>`); await page.waitForTimeout(500); await page.locator("#i").screenshot({ path: "tools/browser/screenshots/masc_base.png" }); }
let pass = 0, fail = 0;
for (const [k, v] of Object.entries(checks)) { console.log((v ? "PASS " : "FAIL ") + k); v ? pass++ : fail++; }
console.log(`${pass} passed, ${fail} failed; console errors: ${errors.length}`, errors.slice(0, 3));
await close(); process.exit(fail ? 1 : 0);
