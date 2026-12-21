// Regression check for the drive pad's cab controls (dev page sim3d-pad.html):
// holding Alt (Option) and moving the real mouse must be able to bring the
// console control head under the crosshair, and holding the interact key
// (Meta: Windows / Command) over it must offer the head on the ring, with the
// siren mode one slide and one release away. Bug 2026-12-14: free look could not
// reach the panel (pitch clamp at -0.7 rad, and the unlocked cursor stopped at
// the window edge). Bug 2026-12-17: the key acted on press, so the head could
// only be worked by pixel-hunting a 5 cm button; it is held now.
// Usage: node tools/browser/verifyDrivePadControls.mjs [--url http://localhost:5391] [--shots DIR]
import { chromium } from "playwright";
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const base = arg("--url", "http://localhost:5391");
const shots = arg("--shots", null);
const b = await chromium.launch({ headless: true, executablePath: process.env.PROXIMATE_CHROMIUM || undefined,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
let fail = 0;
for (const type of ["I", "II", "III"]) {
  const page = await b.newPage({ viewport: { width: 1000, height: 640 } });
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(`${base}/sim3d-pad.html?map=slice&type=${type}`);
  await page.waitForFunction(() => window.__proximate3d?.model, null, { timeout: 90000 });
  await page.waitForTimeout(800);
  await page.mouse.move(500, 320);
  await page.keyboard.down("Alt");
  let found = false;
  // Sweep right then down with real mouse moves until WAIL is under the crosshair.
  outer: for (let x = 0; x <= 60; x += 3) {
    for (let y = 0; y <= 60; y += 3) {
      await page.mouse.move(500 + x * 4, 320 + y * 4);
      const hud = await page.evaluate(() => document.getElementById("hud").textContent);
      if (/\[hold\] WAIL/.test(hud)) { found = true; break outer; }
    }
    await page.mouse.move(500 + x * 4, 320);
  }
  // Hold over the head, slide onto the siren branch, then onto Wail, let go.
  await page.keyboard.down("Meta");
  await page.waitForTimeout(150);
  for (const id of ["siren", "siren_WAIL"]) {
    const bx = await page.locator(`button[data-interact="${id}"]`).boundingBox({ timeout: 5000 }).catch(() => null);
    if (!bx) continue;
    await page.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2);
    await page.waitForTimeout(100);
  }
  await page.keyboard.up("Meta");
  await page.waitForTimeout(200);
  if (shots) await page.screenshot({ path: `${shots}/controls_${type}.png` });
  await page.keyboard.up("Alt");
  const st = await page.evaluate(() => window.__proximate3d.controls.state);
  const look = await page.evaluate(() => window.__proximate3d.getLook());
  const ok = found && st.siren === "WAIL" && st.lights && !look.freeLook && look.lookYaw === 0 && errs.length === 0;
  console.log(`${ok ? "PASS" : "FAIL"} type ${type}: reached=${found} siren=${st.siren} lights=${st.lights} snapBack=${look.lookYaw === 0} errors=${errs.length}`);
  if (!ok) fail++;
  await page.close();
}
await b.close();
console.log(`${3 - fail} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
