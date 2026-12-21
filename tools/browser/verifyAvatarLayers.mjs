// tools/browser/verifyAvatarLayers.mjs: regression checks for three avatar-art bugs seen in the character editor
// (2026-12-01, grey half-up bun in the starter tee and jeans):
//   1. the underwear body's right thigh stuck out beside the jeans (garments were drawn on a slimmer pose): the body is
//      now clipped to the worn bottom's waist-to-hem band (wardrobe index.json `band`, sprite.js)
//   2. the base drawing's black haircut showed beside the face under light hair (tools/avatar/transfer/fixhairbleed.py)
//   3. a wristwatch was painted into the tee's arm; the watch is a separate accessory you buy (acc_watch)
// Pixel checks run on the rendered preview against the editor's dark panel colour. Screenshots: $OUT.
// Run: node tools/browser/verifyAvatarLayers.mjs   (needs the dev server; PROXIMATE_URL to override)
import fs from "fs";
import { launch, setState, getState, toTitleScreen } from "./driver.mjs";
const URL = process.env.PROXIMATE_URL || "http://localhost:5173", OUT = process.env.OUT || "tools/browser/tmp/layers";
fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log(c ? "PASS" : "FAIL", m); if (!c) fails++; };
const { browser, page, consoleErrors } = await launch({ headless: true });
await page.setViewportSize({ width: 1280, height: 1000 });
await page.goto(URL); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForTimeout(600);
await toTitleScreen(page);
await setState(page, { phase: "campaignCustomize", gmode: "career", learningMode: "zth" }); await page.waitForTimeout(1200);
await page.getByRole("button", { name: "Randomize" }).click(); await page.waitForTimeout(500);
const g = await getState(page);
const look = (extra = {}) => ({ ...g.avatar, sprite: "kit_halfup_underwear_g", spriteHair: "halfup", hair: { ...g.avatar.hair, color: "#c9ccd6" },
  wardrobe: { underwear: { id: "underwear:underwear" }, top: { id: "loosetee:top" }, bottom: { id: "loosetee:bottom" }, ...extra } });
// draw the preview's SVG onto a canvas at its own size and hand back its pixels as RGBA
const pixels = () => page.evaluate(async () => {
  const svg = document.querySelector(".avm-pic svg"); const w = +svg.getAttribute("width"), h = +svg.getAttribute("height");
  const img = new Image(); img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg.outerHTML); await img.decode();
  const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"); x.drawImage(img, 0, 0);
  return { w, h, d: Array.from(x.getImageData(0, 0, w, h).data), html: svg.outerHTML.length, clip: svg.outerHTML.includes("band\"") };
});
const settle = async () => { for (let i = 0; i < 20; i++) { await page.waitForTimeout(400); const p = await pixels().catch(() => null); if (p && p.clip) return p; } return pixels(); };

await setState(page, { avatar: look() });
let p = await settle(); await page.locator(".avm-pic").screenshot({ path: `${OUT}/tee_jeans.png` });
// regions are given in the art's own 479x1024 pixels; the preview SVG is drawn smaller
const k = p.w / 479, at = (q, x, y) => (Math.round(y * k) * q.w + Math.round(x * k)) * 4;
const A = (x, y) => p.d[at(p, x, y) + 3];
ok(p.clip, "the body is clipped to the jeans' waist-to-hem band");
// 1. the right thigh, beside and below the jeans' right leg (x 330..410, y 640..1000 of 479x1024): no skin there
//    (the jeans are blue, skin has red above blue; the tee's hanging hand reaches y 800 so start below it)
let thigh = 0; for (let y = 810; y < 1000; y += 3) for (let x = 330; x < 410; x += 3) { const i = at(p, x, y); if (p.d[i + 3] > 128 && p.d[i] > p.d[i + 2] + 15) { thigh++; if (process.env.DBG) console.log("thigh px", x, y); } }
ok(thigh < 15, `no bare thigh beside the jeans (${thigh} skin samples)`);
// 2. beside the face, left of the cheek (x 145..178, y 218..265, below the glasses frame, where the base haircut showed): only hair or nothing, no near-black base hair
let dark = 0; for (let y = 218; y < 265; y += 2) for (let x = 145; x < 178; x += 2) { const i = at(p, x, y); if (p.d[i + 3] > 200 && Math.max(p.d[i], p.d[i + 1], p.d[i + 2]) < 60) dark++; }
ok(dark < 8, `no black base hair beside the face under grey hair (${dark} near-black samples)`);
// 3. the tee's wrist (x 330..362, y 694..718) is skin, not a dark strap or white dial
let strap = 0; for (let y = 694; y < 718; y += 2) for (let x = 334; x < 358; x += 2) { const i = at(p, x, y); const [r, gg, b] = [p.d[i], p.d[i + 1], p.d[i + 2]]; if (p.d[i + 3] > 200 && !(r > gg && r - b > 20)) strap++; }
ok(strap < 6, `no watch painted on the tee's wrist (${strap} non-skin samples)`);

// the watch is an accessory you can buy, and it draws when worn
const shop = await page.evaluate(async () => { const m = await import("/src/campaign/clothing.js"); return JSON.stringify(m).length >= 0 && Object.keys(m); });
ok(Array.isArray(shop), "clothing module loads");
await setState(page, { avatar: look({ acc_wrists: { id: "underwear__acc_watch:acc_wrists" } }) });
await page.waitForTimeout(2500); const p2 = await pixels(); await page.locator(".avm-pic").screenshot({ path: `${OUT}/with_watch.png` });
let atWrist = 0, elsewhere = 0;
for (let y = 0; y < 1024; y += 3) for (let x = 0; x < 479; x += 3) {
  const i = at(p2, x, y); const d = Math.abs(p2.d[i] - p.d[i]) + Math.abs(p2.d[i + 1] - p.d[i + 1]) + Math.abs(p2.d[i + 2] - p.d[i + 2]) + Math.abs(p2.d[i + 3] - p.d[i + 3]);
  if (d > 60) { if (x >= 320 && x <= 375 && y >= 685 && y <= 728) atWrist++; else elsewhere++; }
}
ok(atWrist > 20, `the bought watch draws on the tee's wrist (${atWrist} changed samples there)`);
ok(elsewhere < 10, `and nowhere else: no stray arm from the underwear pose (${elsewhere} changed samples elsewhere)`);
const errs = consoleErrors.filter((e) => !e.includes("LocalLLM"));
ok(errs.length === 0, `no console errors${errs.length ? ": " + errs[0].slice(0, 150) : ""}`);
await browser.close();
console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
