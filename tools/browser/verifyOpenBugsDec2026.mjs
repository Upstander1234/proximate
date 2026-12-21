// tools/browser/verifyOpenBugsDec2026.mjs: regression click-through for the
// 2026-11 bug list (CLAUDE.md "Open bugs"). Starts CHEST-002 through the real
// approach -> scene transition at the game's real tick size and checks:
//  A/C  no collapse and no crew "stopped responding" line in the first minute
//  B    partner does not start BVM on an awake patient
//  I    the bystander line appears once
//  L    crew tab count excludes the bystander
//  P    the HR tile fills once ECG leads are on
//  Q    an applied BP cuff can be cycled (NIBP action exists)
//  W    the floating top-right buttons do not cover the HR tile
// Run against `npx vite --config vite.nowatch.config.mjs` (dev hooks needed).
import { launch, clickText, waitForPhase, setState, getState, toTitleScreen } from "./driver.mjs";

const BASE_URL = process.env.PROXIMATE_URL || "http://localhost:5173";
const findings = [];
const ok = (cond, msg) => { if (cond) console.log("PASS:", msg); else { findings.push(msg); console.log("FAIL:", msg); } };

async function freshCharacter(page) {
  await page.goto(BASE_URL);
  await page.evaluate(() => { try { localStorage.clear(); } catch {} });
  await page.reload();
  await page.waitForTimeout(500);
  await toTitleScreen(page);
  await clickText(page, "Go on shift");
  await waitForPhase(page, "disclaimer", 5000);
  await clickText(page, "I understand");
  await waitForPhase(page, "saves", 5000);
  await clickText(page, "New save");
  await waitForPhase(page, "disclaimer", 5000);
  await clickText(page, "I understand");
  await waitForPhase(page, "namesave", 5000);
  await page.fill('input[placeholder="First"]', "Bug");
  await page.fill('input[placeholder="Last"]', "Hunt");
  await clickText(page, "Start");
  await waitForPhase(page, "loading", 5000).catch(() => {});
  await waitForPhase(page, "gmodePick", 5000);
}

async function main() {
  const { browser, page, consoleErrors } = await launch({ headless: true });
  await page.setViewportSize({ width: 1400, height: 900 });
  await freshCharacter(page);
  const partner = { id: "p1", name: "Sam Ortiz", level: "emt", role: "partner", morale: 90 };
  await setState(page, {
    phase: "approach", gmode: "sandbox", scen: "chest", level: "emt", practiceScenarios: 1,
    t: 5000, speed: 4, crew: [partner], cBusy: {}, log: [], region: "torso", tab: "assess",
    bags: ["monitor", "airway", "drug", "trauma"], pockets: ["scope", "penlight"],
  });
  await waitForPhase(page, "scene", 20000);
  // ~60 s of game time at speed 4 (dt = 0.4 s per tick)
  await page.waitForTimeout(16000);
  let st = await getState(page);
  const logText = (st.log || []).map((l) => l.text || "");
  const bys = logText.filter((t) => t.startsWith("BYSTANDERS:")).length;
  ok(bys === 1, `I: bystander line logged once (got ${bys})`);
  const domBys = await page.getByText(/^BYSTANDERS:/).count();
  ok(domBys <= 1, `I: bystander line rendered at most once (got ${domBys})`);
  ok((st.patient?.co ?? 0) > 2.5, `A: cardiac output holds at the real tick (co=${st.patient?.co?.toFixed(2)})`);
  ok(st.patient?.consciousness === "awake", `C: patient still awake at ~60 s (${st.patient?.consciousness})`);
  const fake = logText.filter((t) => /stopped responding|lost (him|her|them)|not responding anymore/i.test(t));
  ok(fake.length === 0, `C: no fake-deterioration crew lines (${fake.join(" | ")})`);
  ok(!(st.doses || []).some((d) => d.id === "bvm"), "B: no BVM started on an awake patient");
  const crewTab = (await page.evaluate(() => document.body.innerText.match(/Crew · \d+/i)?.[0] || "")).replace(/^CREW/, "Crew");
  ok(crewTab === "Crew · 1", `L: crew tab counts providers only (${crewTab})`);

  // P/Q: attach leads and cuff directly, then check the HR tile and the NIBP action.
  await setState(page, { devices: { leads: { at: st.t }, bpcuff: { at: st.t } }, monitorPresent: 1, region: "armR", tab: "assess" });
  await page.waitForTimeout(2500);
  st = await getState(page);
  ok(!!st.vitals?.HR, `P: HR tile filled from ECG leads (${JSON.stringify(st.vitals?.HR)})`);
  const nibp = await page.getByText("Cycle the NIBP cuff (automated)").count();
  ok(nibp > 0, "Q: NIBP cycle action available with the cuff on");

  // W: overlap between the floating buttons and the HR vitals tile.
  const boxes = await page.evaluate(() => {
    const r = (el) => el && el.getBoundingClientRect();
    const hr = [...document.querySelectorAll("div,span")].find((e) => e.textContent.trim() === "HR" && e.children.length === 0);
    const floats = [...document.querySelectorAll("button")].filter((b) => /🏆|⚙/.test(b.textContent));
    return { hr: hr && r(hr.parentElement), floats: floats.map(r) };
  });
  const overlap = (a, b) => a && b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  ok(!boxes.floats.some((f) => overlap(f, boxes.hr)), "W: floating buttons do not cover the HR tile");
  await page.screenshot({ path: "tools/browser/screenshots/openbugs-scene.png" });

  // Headless Chromium has no WebGPU, so the local-LLM load failure is expected here.
  const realErrors = consoleErrors.filter((e) => !/compatible GPU|WebGPU/i.test(e));
  ok(realErrors.length === 0, `no console errors (${realErrors.slice(0, 3).join(" | ")})`);
  console.log(`\n${findings.length ? findings.length + " FINDING(S)" : "all checks passed"}`);
  process.exitCode = findings.length ? 1 : 0;
  await browser.close();
}
main().catch((e) => { console.error("FAIL:", e); process.exitCode = 1; });
