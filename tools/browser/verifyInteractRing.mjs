// verifyInteractRing.mjs: the ACE-style interaction ring (src/sim3d/ui/interact.js)
// and the warning lights and siren behind it. The key is held, not tapped: holding
// it opens the ring, the mouse moves onto an entry, and letting go does that one
// thing. Letting go on nothing does nothing. An action that cannot be done now
// keeps its place with its reason instead of running.
// Needs the dev server: PROXIMATE_URL (default http://127.0.0.1:5391).
import { chromium } from "playwright";

const URL = (process.env.PROXIMATE_URL ?? "http://127.0.0.1:5391") + "/sim3d-pad.html?map=slice&cars=0&dispatch=999";
let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const b = await chromium.launch({ headless: true, executablePath: process.env.PROXIMATE_CHROMIUM || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const pg = await b.newPage({ viewport: { width: 1000, height: 640 } });
const errs = [];
pg.on("pageerror", (e) => errs.push(e.message));
pg.on("console", (m) => m.type() === "error" && errs.push(m.text()));
await pg.goto(URL, { waitUntil: "load" });
await pg.waitForFunction(() => window.__proximate3d?.controls, null, { timeout: 180000 });
await pg.waitForTimeout(1200);

const M = () => pg.evaluate(() => {
  const m = window.__proximate3d.menu;
  return { open: m.isOpen, held: m.isHeld, labels: m.labels(), highlighted: m.highlighted };
});
const st = () => pg.evaluate(() => ({ ...window.__proximate3d.controls.state }));
// A ring left pinned (let go on nothing, or on an action that cannot run) stays
// up, and pressing the key again closes it, so each hold starts from closed.
const hold = async (self) => { if (await pg.evaluate(() => window.__proximate3d.menu.isOpen)) await pg.keyboard.press("Escape"); if (self) await pg.keyboard.down("Control"); await pg.keyboard.down("Meta"); await pg.waitForTimeout(150); };
const letGo = async (self) => { await pg.keyboard.up("Meta"); if (self) await pg.keyboard.up("Control"); await pg.waitForTimeout(200); };
async function onto(id) {
  const bx = await pg.locator(`button[data-interact="${id}"]`).boundingBox({ timeout: 4000 });
  if (!bx) return false;
  await pg.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2);
  await pg.waitForTimeout(100);
  return true;
}
/** Hold, slide onto one entry, let go. */
async function pick(id, { self = true, via = null } = {}) {
  await hold(self);
  if (via) await onto(via);
  const found = await onto(id);
  await letGo(self);
  return found;
}

// 1. Holding the key alone in the cab, with nothing but road under the crosshair,
// offers nothing: the ring is for what is actually in reach.
await hold(false);
const empty = await M();
await letGo(false);
check("holding the key with nothing in reach opens nothing", empty.open === false, JSON.stringify(empty.labels));

// 2. Ctrl with it is the self ring, and the light and siren head is on it.
await hold(true);
const self = await M();
check("the self ring opens from the driver's seat", self.open === true && self.held === true);
for (const want of ["Warning lights on", "Siren: off", "Sound the air horn", "Get out"]) {
  check(`the self ring offers "${want}"`, self.labels.some((l) => l.startsWith(want)), self.labels.join(" | "));
}

// 3. Letting go with the mouse on nothing does nothing, and leaves the ring up so
// the player can still reach an entry.
await letGo(true);
const afterNothing = await M(), s0 = await st();
check("letting go on nothing runs nothing", s0.lights === false && s0.siren === "OFF");
check("and leaves the ring up, no longer held", afterNothing.open === true && afterNothing.held === false);
await pg.keyboard.press("Escape");
await pg.waitForTimeout(150);
check("escape closes the ring", (await M()).open === false);

// 4. Hold, slide onto the lights, let go: the lights come on. Again: they go off.
// The hold is not a toggle of its own, letting go on the entry is what acts.
check("the lights entry is on the ring", await pick("lights"));
check("letting go on the lights turns them on", (await st()).lights === true);
await pick("lights");
check("and doing it again turns them off", (await st()).lights === false);

// 5. A branch opens when the mouse reaches it, and the mode under it is one slide away.
check("the siren branch opens and Yelp is under it", await pick("siren_YELP", { via: "siren" }));
const s1 = await st();
check("letting go on Yelp runs the siren in yelp", s1.siren === "YELP");
check("and the head brings the lights up with it", s1.lights === true);

// 6. The rumbler needs the siren: with one running it is available, and off it is
// not, with its own reason rather than disappearing.
await hold(true);
await onto("rumbler");
const rumOn = await M();
await letGo(true);
check("the rumbler runs while a siren tone is going", (await st()).rumbler === true, rumOn.highlighted ?? "");
await pick("siren_OFF", { via: "siren" });
await hold(true);
await onto("rumbler");
const rumOff = await M();
const rumDisabledSays = await pg.evaluate(() => document.querySelector("[data-interact-caption]")?.textContent ?? "");
await letGo(true);
check("with the siren off the rumbler is still listed", rumOff.labels.some((l) => /Rumbler/.test(l)));
check("and it says why it cannot run", /needs a siren mode/.test(rumDisabledSays), rumDisabledSays);

// 7. The air horn is a blast that ends by itself: the menu cannot hold a button down.
await pick("horn");
const hornNow = await st();
await pg.waitForTimeout(1800);
const hornLater = await st();
check("the air horn sounds when let go on", hornNow.horn === true);
check("and stops on its own", hornLater.horn === false);

// 8. Everything off, from the ring.
await pick("siren_WAIL", { via: "siren" });
await pick("alloff");
const off = await st();
check("lights and siren off clears the head", off.lights === false && off.siren === "OFF" && off.rumbler === false);

// 9. The same head is on the world ring when the player looks at it: free look down
// and right until the console is under the crosshair.
await pg.mouse.move(500, 320);
await pg.keyboard.down("Alt");
let reached = false;
outer: for (let x = 0; x <= 60; x += 3) {
  for (let y = 0; y <= 60; y += 3) {
    await pg.mouse.move(500 + x * 4, 320 + y * 4);
    if (/\[hold\] /.test(await pg.evaluate(() => document.getElementById("hud").textContent))) { reached = true; break outer; }
  }
  await pg.mouse.move(500 + x * 4, 320);
}
await pg.keyboard.up("Alt");
check("free look can bring the control head under the crosshair", reached);
await hold(false);
const atHead = await M();
await letGo(false);
await pg.keyboard.press("Escape");
check("looking at the head, the world ring offers it", atHead.open && atHead.labels.some((l) => /Warning lights/.test(l)), atHead.labels.join(" | "));

// 10. On foot at the back of the truck the ring is the cot's; standing at the cab
// door it is not.
await pg.keyboard.press("KeyF");
await pg.waitForFunction(() => window.__proximate3d.foot.active, null, { timeout: 30000 });
await pg.evaluate(() => { const d = window.__proximate3d, r = d.rearPoint(); d.foot.enter({ x: r.x, z: r.z }, 0); });
await pg.waitForTimeout(400);
await hold(false);
const rear = await M();
await letGo(false);
await pg.keyboard.press("Escape");
check("at the back of the truck the ring offers the cot", rear.open && rear.labels.some((l) => /cot/i.test(l)), rear.labels.join(" | "));
await pg.evaluate(() => { const d = window.__proximate3d, r = d.rearPoint(); d.foot.enter({ x: r.x + 14, z: r.z + 14 }, 0); });
await pg.waitForTimeout(400);
await hold(false);
const away = await M();
await letGo(false);
await pg.keyboard.press("Escape");
check("standing away from it, the cot is not on the ring", !away.labels.some((l) => /cot/i.test(l)), away.labels.join(" | "));

check("no page errors", errs.length === 0, errs.slice(0, 2).join(" | "));
console.log(`${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
