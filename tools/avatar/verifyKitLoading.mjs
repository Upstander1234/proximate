import fs from "fs";
// The kit loads lazily: a combination that is not bundled first renders a bundled stand-in, then the kit member.
//   node tools/avatar/verifyKitLoading.mjs
import { openHarness } from "./harness.mjs";
const { page, errors, close } = await openHarness();
await page.addScriptTag({ type: "module", content: `import * as I from '/src/avatar/index.js'; window.I = I; window.Iready = true;` });
await page.waitForFunction(() => window.Iready);
const r = await page.evaluate(async () => {
  const I = window.I; await I.preloadSprites(); const a = { ...I.newAvatar(3), sprite: "medic", spriteHair: "twintails", spriteOutfit: "dress", face: { ...I.newAvatar(3).face, glasses: "none" } };
  const first = I.resolveSprite(a)?.id;
  for (let i = 0; i < 100; i++) { const id = I.resolveSprite(a)?.id; if (id && id.startsWith("kit_")) break; await new Promise((res) => setTimeout(res, 50)); }
  const second = I.resolveSprite(a)?.id; const src = I.avatarSrc(a);
  const exact = I.resolveSprite({ ...a, spriteHair: "twintails", spriteOutfit: "uniform", face: { ...a.face, glasses: "rect" } })?.id;
  return { first, second, srcIsSvg: src.startsWith("data:image/svg"), srcHasLayers: decodeURIComponent(src).includes("data:image/webp"), exact, outfits: I.spriteOutfits("medic").map((o) => o.id).join(","), styles: I.spriteStyles("medic").length };
});
const EXPECTED = [...new Set(JSON.parse(fs.readFileSync("public/avatars/kit/index.json", "utf8")).members.map((m) => m.outfitKind))].sort().join();
const checks = { "stand-in first": r.first && !r.first.startsWith("kit_"), "kit member loads": r.second === "kit_twintails_dress_n", "svg with layers": r.srcIsSvg && r.srcHasLayers, "bundled original preferred": r.exact === "medic_twintails", // the expected list comes from the built index, so imported outfits (which come and go with the QC gate) are covered
  "editor sees every built outfit": r.outfits.split(",").sort().join() === EXPECTED };
let bad = 0; for (const [k, v] of Object.entries(checks)) { console.log(v ? "PASS" : "FAIL", k); if (!v) bad++; }
console.log(JSON.stringify(r)); console.log(`${5 - bad} passed, ${bad} failed; console errors: ${errors.length}`, errors.slice(0, 2)); await close(); process.exit(bad ? 1 : 0);
