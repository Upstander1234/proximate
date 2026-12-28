// verifyCoop3d.mjs: two browsers in one 3D call, through the start menu. Needs the dev server and the
// relay (npm run coop-server):
//   PROXIMATE_URL=http://localhost:5395 node tools/browser/verifyCoop3d.mjs
import { chromium } from "playwright";

const URL_ = process.env.PROXIMATE_URL || "http://localhost:5395";
const RELAY = process.env.PROXIMATE_RELAY || "ws://127.0.0.1:8787";
const browser = await chromium.launch({ headless: !process.env.HEADED, executablePath: process.env.PROXIMATE_CHROMIUM || undefined,
  args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
const errors = [];
let failed = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${name} ${extra}`); if (!ok) failed++; };

async function player(name) {
  const context = await browser.newContext({ viewport: { width: 520, height: 340 } });
  await context.addInitScript(() => {
    localStorage.setItem("proximate_disclaimer_seen", "1");
    localStorage.setItem("proximate.avatar3d", "{}");
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(`${name}: ${e}`));
  await page.goto(URL_);
  await page.getByRole("button", { name: "Co-op: two players" }).click({ timeout: 120000 });
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Relay address").fill(RELAY);
  await page.getByLabel("Room code").fill("ECHO42");
  return page;
}
const wait = (page, fn, arg = null, ms = 240000) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
const shot = async (page, file) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${file}.png`, timeout: 120000 }); };

const host = await player("Ana"), guest = await player("Bo");
await host.getByRole("button", { name: "Host", exact: true }).click();
await guest.getByRole("button", { name: "Join as partner" }).click();
await host.getByRole("button", { name: "Start the call" }).click({ timeout: 30000 });
const inCall = () => !!window.__proximateCoop;
check("both players load the same call", await wait(host, inCall) && await wait(guest, inCall));
const patient = (p) => p.evaluate(() => window.__proximateCoop.patientRt.scenario.key + " " + window.__proximateCoop.patientRt.scenario.name);
check("same patient", (await patient(host)) === (await patient(guest)), await patient(guest));

// Where this browser draws the other player.
const figure = (p) => p.evaluate(() => { const v = window.__proximateCoop.partnerPerson.root.getAbsolutePosition(); return [v.x, v.z]; });
const self = (p) => p.evaluate(() => { const v = window.__proximateCoop.foot.position; return [v.x, v.z]; });
const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.4;
const seen = async (watcher, walker) => {
  for (let i = 0; i < 60; i++) { if (near(await figure(watcher), await self(walker))) return true; await watcher.waitForTimeout(1000); }
  return false;
};
check("the host sees the guest where they stand", await seen(host, guest));
check("the guest sees the host where they stand", await seen(guest, host));

const before = await self(guest);
await guest.bringToFront();
await guest.keyboard.down("KeyS"); // backwards: the guest starts facing a wall
await guest.waitForTimeout(4000);
await guest.keyboard.up("KeyS");
const walked = await self(guest);
check("the guest can walk", Math.hypot(walked[0] - before[0], walked[1] - before[1]) > 0.15, `${before} -> ${walked}`);
check("and the host sees them move", await seen(host, guest));

await host.evaluate(() => window.__proximateCoop.doors.set("side", true));
check("a door the host opens opens for the guest", await wait(guest, () => window.__proximateCoop.doors.isOpen("side"), null, 60000));
await guest.evaluate(() => window.__proximateCoop.doors.set("side", false));
const sides = () => Promise.all([host, guest].map((p) => p.evaluate(() => window.__proximateCoop.doors.isOpen("side"))));
check("and the guest can shut it", await wait(host, () => !window.__proximateCoop.doors.isOpen("side"), null, 90000), `host/guest open: ${await sides()}`);
// Turn each to face the other, for the pictures.
for (const [me, them] of [[host, guest], [guest, host]]) {
  const [x, z] = await self(them);
  await me.evaluate(([x, z]) => { const f = window.__proximateCoop.foot, p = f.position; f.yaw = Math.atan2(x - p.x, z - p.z); }, [x, z]);
  await me.waitForTimeout(3000);
}
await shot(host, "coop-host"); await shot(guest, "coop-guest");

await host.evaluate(() => window.__proximateCoop.call.dispatchNow());
check("the host's dispatch reaches the guest", await wait(guest, () => window.__proximateCoop.call.state.phase !== "available", null, 90000));

// The host drives (the truck is moved here by hand); the guest's truck goes with it.
await host.evaluate(() => {
  const v = window.__proximateCoop.veh, V = v.body.getLinearVelocity().constructor;
  v.body.setLinearVelocity(v.mesh.getDirection(new V(0, 0, 1)).scale(6));
});
await host.waitForTimeout(6000);
const truck = (p) => p.evaluate(() => { const v = window.__proximateCoop.chassis.position; return [v.x, v.z]; });
let same = false;
for (let i = 0; i < 40 && !same; i++) { same = near(await truck(host), await truck(guest)); await guest.waitForTimeout(1000); }
check("the guest's truck follows the host's", same, `${await truck(host)} / ${await truck(guest)}`);

await guest.close();
check("the host's call goes on when the guest leaves", await wait(host, () => !window.__proximateCoop.session.peer, null, 60000));
check("no page errors", !errors.length, errors.slice(0, 5).join(" | "));
await browser.close();
process.exit(failed ? 1 : 0);
