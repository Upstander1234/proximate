// Real pointer-drag checks for the rebuilt IV and ECG lead-placement games.
// Run against `npx vite --config vite.nowatch.config.mjs` with PROXIMATE_URL.
import { launch, clickText, waitForPhase, setState, getState, toTitleScreen, toNameScreen } from "./driver.mjs";

const BASE_URL = process.env.PROXIMATE_URL || "http://localhost:5173";
const findings = [];
const ok = (condition, message) => {
  if (condition) console.log("PASS:", message);
  else { findings.push(message); console.log("FAIL:", message); }
};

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
  await toNameScreen(page);
  await page.fill('input[placeholder="First"]', "Acme");
  await page.fill('input[placeholder="Last"]', "Minigames");
  await clickText(page, "Start");
  await waitForPhase(page, "loading", 5000).catch(() => {});
  await waitForPhase(page, "gmodePick", 5000);
}

async function reachScene(page) {
  await setState(page, {
    phase: "approach", gmode: "sandbox", scen: "chest", level: "paramedic", practiceScenarios: 1,
    t: 5000, speed: 4, crew: [], cBusy: {}, log: [], region: "torso", tab: "procedures",
    bags: ["monitor", "drug", "airway", "trauma"], pockets: ["scope", "penlight"],
  });
  await waitForPhase(page, "scene", 20000);
}

async function sceneState(page, patch) {
  await setState(page, {
    phase: "scene", gmode: "sandbox", scen: "chest", level: "paramedic", t: 5, onSceneAt: 0,
    speed: 12, region: "torso", tab: "procedures", bags: ["monitor", "drug", "airway", "trauma"],
    exposed: { torso: true, armR: true }, busy: null, accessMinigame: null, ...patch,
  });
  await page.waitForTimeout(250);
}

async function svgPoint(page, selector, x, y) {
  return page.evaluate(({ selector, x, y }) => {
    const svg = document.querySelector(selector);
    if (!svg) throw new Error(`SVG not found: ${selector}`);
    const point = svg.createSVGPoint();
    point.x = x;
    point.y = y;
    const screen = point.matrixTransform(svg.getScreenCTM());
    return { x: screen.x, y: screen.y };
  }, { selector, x, y });
}

async function sourceCenter(locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("Drag source is not visible.");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function dragToPoint(page, source, target) {
  const from = await sourceCenter(source);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(target.x, target.y, { steps: 20 });
  await page.mouse.up();
}

async function dragToSvg(page, source, selector, x, y) {
  const target = await svgPoint(page, selector, x, y);
  await dragToPoint(page, source, target);
  return target;
}

async function slideBand(page, selector, startY, endY) {
  const from = await svgPoint(page, selector, 180, startY);
  const to = await svgPoint(page, selector, 180, endY);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 16 });
  await page.mouse.up();
}

async function scrubSite(page, selector, x, y) {
  const points = await Promise.all([
    svgPoint(page, selector, x, y),
    svgPoint(page, selector, x - 10, y),
    svgPoint(page, selector, x + 10, y),
  ]);
  const from = await sourceCenter(page.getByRole("button", { name: "PAD", exact: true }));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(points[0].x, points[0].y, { steps: 20 });
  for (let i = 0; i < 10; i++) {
    await page.mouse.move(points[1 + (i % 2)].x, points[1 + (i % 2)].y, { steps: 4 });
    await page.mouse.move(points[0].x, points[0].y, { steps: 4 });
  }
  await page.mouse.up();
}

// Open through real actions so SUCCESS re-enters the original run callback
// and persists the line/device, not just the minigame UI.
async function openIv(page) {
  await sceneState(page, { region: "armR", tab: "iv" });
  await clickText(page, "IV, right arm");
  await page.waitForTimeout(250);
}

async function openLeads(page) {
  await sceneState(page, { region: "torso", tab: "procedures" });
  await clickText(page, "Apply monitor leads");
  await page.waitForTimeout(250);
}

async function placeLead(page, key, x, y) {
  const target = await svgPoint(page, 'svg[aria-label="Front view of the body for ECG electrode placement"]', x, y);
  await dragToPoint(page, page.getByRole("button", { name: new RegExp(`^${key} `) }), target);
}

async function scrubLeads(page) {
  const sel = 'svg[aria-label="Front view of the body for ECG electrode placement"]';
  const points = await Promise.all([[67, 143], [133, 143], [82, 293], [118, 293]].map(([x, y]) => svgPoint(page, sel, x, y)));
  const from = await sourceCenter(page.getByRole("button", { name: /Alcohol prep pad/ }));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (const p of points) {
    await page.mouse.move(p.x, p.y, { steps: 10 });
    for (let i = 0; i < 8; i++) {
      await page.mouse.move(p.x + (i % 2 ? 5 : -5), p.y + (i % 2 ? 4 : -4), { steps: 3 });
      await page.mouse.move(p.x, p.y, { steps: 3 });
    }
  }
  await page.mouse.up();
}

async function plugLeadCable(page) {
  const port = await page.locator('[aria-label="Monitor ECG port"]').first().boundingBox();
  const from = await sourceCenter(page.getByRole("button", { name: /Lead cable/ }));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(port.x + port.width / 2, port.y + port.height / 2, { steps: 20 });
  await page.mouse.up();
}

async function main() {
  const { browser, page, consoleErrors } = await launch({ headless: true });
  try {
    await page.setViewportSize({ width: 1400, height: 900 });
    await freshCharacter(page);
    await reachScene(page);

    // Failed IV setup: the band is left distal to the selected forearm site.
    await openIv(page);
    const ivSvg = 'svg[viewBox="0 0 360 760"]';
    await page.locator('[aria-label="Choose forearm (cephalic)"]').click();
    await dragToSvg(page, page.getByRole("button", { name: "BAND", exact: true }), ivSvg, 180, 500);
    await scrubSite(page, ivSvg, 180, 405);
    await dragToSvg(page, page.getByRole("button", { name: "Drag 18 gauge catheter" }), ivSvg, 180, 405);
    const distalHint = await page.locator("body").innerText();
    ok(distalHint.includes("Move the band to a clear position above the selected site first."),
      "distal IV band blocks the gauge drop and shows the placement hint");
    let state = await getState(page);
    ok(!(state.ivSites || []).includes("armR"), "failed IV setup does not record an armR line");
    await clickText(page, "Done");
    await page.waitForTimeout(150);

    // Successful IV setup: move the band proximal, prep, choose 18g, and
    // complete the real insertion and confirmation sequence.
    await openIv(page);
    await page.locator('[aria-label="Choose forearm (cephalic)"]').click();
    await dragToSvg(page, page.getByRole("button", { name: "BAND", exact: true }), ivSvg, 180, 500);
    await slideBand(page, ivSvg, 500, 250);
    await scrubSite(page, ivSvg, 180, 405);
    await dragToSvg(page, page.getByRole("button", { name: "Drag 18 gauge catheter" }), ivSvg, 180, 405);
    await page.waitForTimeout(100);

    // Drag the needle hub from its resting place beside the limb to the
    // distal side of the site, swung out to about 22 degrees.
    const hubRest = await svgPoint(page, ivSvg, 300, 405);
    const hubDistal = await svgPoint(page, ivSvg, 206, 470);
    await page.mouse.move(hubRest.x, hubRest.y);
    await page.mouse.down();
    await page.mouse.move(hubDistal.x, hubDistal.y, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(80);
    const insertSite = await svgPoint(page, ivSvg, 180, 405);
    await page.mouse.move(insertSite.x, insertSite.y);
    await page.mouse.down();
    await page.waitForTimeout(640);
    await page.mouse.up();
    await page.waitForTimeout(100);
    const stickText = await page.locator("body").innerText();
    if (!stickText.includes("Connect the line")) throw new Error(`IV stick did not produce a flashback:\n${stickText.slice(-900)}`);
    await clickText(page, "Connect the line");
    await clickText(page, "Advance the catheter off the needle");

    const holdButton = async (label, duration) => {
      const point = await sourceCenter(page.getByRole("button", { name: label }));
      await page.mouse.move(point.x, point.y);
      await page.mouse.down();
      await page.waitForTimeout(duration);
      await page.mouse.up();
    };
    await holdButton("Hold to advance", 1250);
    await clickText(page, "Catheter fully advanced");
    await clickText(page, "Withdraw the needle");
    await clickText(page, "Apply pressure and connect the line");
    await holdButton("Hold to flush", 1250);
    await clickText(page, "Flushed, confirm the line");
    const ivSuccess = await page.locator("body").innerText();
    ok(ivSuccess.includes("IV established"), "successful IV placement reaches the established-line confirmation");
    await clickText(page, "Continue");
    await page.waitForTimeout(3500);
    state = await getState(page);
    ok((state.ivSites || []).includes("armR"), "successful IV records armR in game state");
    ok(state.ivGauge?.armR === 18, `successful IV records 18g (got ${state.ivGauge?.armR})`);

    // Failure ECG setup: swap RA and LA while placing the lower leads correctly.
    await openLeads(page);
    await scrubLeads(page);
    await placeLead(page, "RA", 133, 143);
    await placeLead(page, "LA", 67, 143);
    await placeLead(page, "RL", 82, 293);
    await placeLead(page, "LL", 118, 293);
    await plugLeadCable(page);
    await page.getByText(/Leads misplaced/i).waitFor({ timeout: 5000 });
    const ecgFailure = await page.locator("body").innerText();
    ok(/Leads misplaced/i.test(ecgFailure), "swapped RA and LA produce the misplaced-leads failure");
    state = await getState(page);
    ok(!state.devices?.leads, "misplaced ECG leads are not attached in game state");
    await clickText(page, "Continue");
    await page.waitForTimeout(200);

    // Successful ECG setup uses the landmarks defined by EcgTorsoFigure's
    // 200x500 viewBox and DeviceMinigame's ELECTRODE_XY targets.
    await openLeads(page);
    await scrubLeads(page);
    await placeLead(page, "RA", 67, 143);
    await placeLead(page, "LA", 133, 143);
    await placeLead(page, "RL", 82, 293);
    await placeLead(page, "LL", 118, 293);
    await plugLeadCable(page);
    await page.getByText(/Clean trace\./).waitFor({ timeout: 5000 });
    const ecgSuccess = await page.locator("body").innerText();
    ok(ecgSuccess.includes("Clean trace."), "correctly placed, prepped ECG leads show the success message");
    await clickText(page, "Continue");
    await page.waitForTimeout(3500);
    state = await getState(page);
    ok(!!state.devices?.leads, "successful ECG lead placement records devices.leads in game state");

    const realErrors = consoleErrors.filter((error) => !/GPU|WebGPU/i.test(error));
    ok(realErrors.length === 0, `no console errors (${realErrors.slice(0, 3).join(" | ")})`);
  } finally {
    await browser.close();
  }

  console.log(`\n${findings.length ? findings.length + " FAILURE(S)" : "all checks passed"}`);
  process.exitCode = findings.length ? 1 : 0;
}

const hardDeadline = setTimeout(() => {
  console.error("FAIL: hard timeout — minigame verification did not finish.");
  process.exit(1);
}, 90000);

main()
  .catch((error) => { console.error("FAIL:", error); process.exitCode = 1; })
  .finally(() => { clearTimeout(hardDeadline); });
