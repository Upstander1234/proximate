// tools/avatar/sweep.mjs: render every wardrobe item through the real preview (blank base, bald, default skin) into
// $OUT/<id>.png at 479x1024 on transparent, plus base.png (underwear only). Analysis is tools/avatar/sweep_analyze.py.
// Run: PROXIMATE_URL=http://localhost:5199 OUT=/path node tools/avatar/sweep.mjs [ONLY=substr]
import fs from "fs";
import { launch, setState, getState, toTitleScreen } from "../browser/driver.mjs";
const URL = process.env.PROXIMATE_URL || "http://localhost:5199", OUT = process.env.OUT || "tools/avatar/sweep_out", ONLY = process.env.ONLY;
fs.mkdirSync(OUT, { recursive: true });
const { browser, page } = await launch({ headless: true });
const BASE_DIR = process.env.BASE_DIR, SKIN = process.env.SKIN || "#e3b89d"; let SKINCUR = SKIN;   // BASE_DIR: folder with base_skin.webp + base_face.webp served in place of public/avatars/base (nothing in public/ changes)
if (BASE_DIR) for (const f of ["base_skin.webp", "base_face.webp"]) await page.route("**/avatars/base/" + f, (r) => r.fulfill({ body: fs.readFileSync(BASE_DIR + "/" + f), contentType: "image/webp", headers: { "cache-control": "no-store" } }));
await page.setViewportSize({ width: 1280, height: 1000 });
await page.goto(URL); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForTimeout(600);
await toTitleScreen(page);
await setState(page, { phase: "campaignCustomize", gmode: "career", learningMode: "zth" }); await page.waitForTimeout(1200);
await page.getByRole("button", { name: "Randomize" }).click(); await page.waitForTimeout(500);
const g = await getState(page);
const ix = await page.evaluate(async () => (await fetch("/avatars/wardrobe/index.json")).json());
const png = () => page.evaluate(async () => {
  const svg = document.querySelector(".avm-pic svg"); if (!svg) return null;
  const cl = svg.cloneNode(true);   // drop the hair and its ink so garments and base are seen bare
  cl.querySelectorAll('image[data-layer="hair"],image[data-layer="glasses"]').forEach((n) => n.remove());
  const s = cl.outerHTML.replace(/^<svg([^>]*?) width="[^"]*"/, '<svg$1 width="479"').replace(/(<svg[^>]*?) height="[^"]*"/, '$1 height="1024"');
  const img = new Image(); img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(s); await img.decode();
  const c = document.createElement("canvas"); c.width = 479; c.height = 1024; c.getContext("2d").drawImage(img, 0, 0);
  return { url: c.toDataURL("image/png"), n: svg.querySelectorAll("image").length };
});
const look = (w) => ({ ...g.avatar, sprite: "kit_halfup_underwear_g", spriteHair: "", hair: { ...g.avatar.hair }, skin: { ...g.avatar.skin, hex: SKINCUR }, wardrobe: { underwear: { id: "underwear:underwear" }, ...w } });
async function shot(name, w) {
  await setState(page, { avatar: look(w) });
  let prev = -1, stable = 0, r = null;
  for (let i = 0; i < 40; i++) {            // wait until the number of drawn layers stops changing
    await page.waitForTimeout(300); r = await png().catch(() => null); if (!r) continue;
    if (r.n === prev) { if (++stable >= 3) break; } else { stable = 0; prev = r.n; }
  }
  if (!r) { console.log("FAILED", name); return false; }
  fs.writeFileSync(`${OUT}/${name}.png`, Buffer.from(r.url.split(",")[1], "base64")); return true;
}
const done = new Set();
// MODE=outfits: wear each outfit whole (top+bottom+outer+legwear, or the dress) once per skin tone in SKINS (comma list of hex),
// writing o__<outfit>__s<i>.png plus _base__s<i>.png. These are the training targets for the edit LoRA (tools/avatar/lora/build_edit_pairs.py).
if (process.env.MODE === "outfits") {
  const skins = (process.env.SKINS || SKIN).split(","), by = {};
  for (const it of ix.items) if (["top", "bottom", "dress", "outer", "legwear"].includes(it.slot)) (by[it.outfit] ||= {})[it.slot] = { id: it.id };
  for (let i = 0; i < skins.length; i++) {
    SKINCUR = skins[i];
    if (!fs.existsSync(`${OUT}/_base__s${i}.png`)) await shot(`_base__s${i}`, {});
    for (const [o, w] of Object.entries(by)) {
      if (ONLY && o !== ONLY) continue; if (!(w.top || w.dress)) continue;
      const key = `o__${o}__s${i}`; if (fs.existsSync(`${OUT}/${key}.png`)) continue; try { await shot(key, w); } catch (e) { console.log("ERR", key, String(e).slice(0, 80)); }
    }
  }
  console.log("rendered outfits"); await browser.close(); process.exit(0);
}
await shot("_base", {}); 
for (const it of ix.items) {
  if (["underwear"].includes(it.slot)) continue;
  const key = it.id.replace(/[:]/g, "__"); if (ONLY && !it.id.includes(ONLY)) continue;
  if (fs.existsSync(`${OUT}/${key}.png`)) { done.add(key); continue; }
  if (await shot(key, { [it.slot]: { id: it.id } })) done.add(key);
}
fs.writeFileSync(`${OUT}/_done.json`, JSON.stringify([...done]));
console.log("rendered", done.size + 1); await browser.close();
