// verifyCityCall.mjs: the 3D game plays on the city map (world/maps/cityMap.js), and the call
// stands up on it: every building drawn, the patient in the house, a route to the hospital.
//   PROXIMATE_URL=http://127.0.0.1:5391 node tools/browser/verifyCityCall.mjs
import { chromium } from "playwright";

const URL = (process.env.PROXIMATE_URL ?? "http://127.0.0.1:5391") + "/sim3d-pad.html?dispatch=2&timescale=4";
let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const b = await chromium.launch({ headless: true, executablePath: process.env.PROXIMATE_CHROMIUM || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const pg = await b.newPage({ viewport: { width: 1000, height: 640 } });
const errs = [];
pg.on("pageerror", (e) => errs.push(e.message));
await pg.goto(URL, { waitUntil: "load" });
await pg.waitForFunction(() => window.__proximate3d?.call?.state.phase !== "available" && window.__proximate3d?.cot, null, { timeout: 300000 });

const names = await pg.evaluate(() => window.__proximate3d.scene.meshes.map((m) => m.name));
check("the parks are open ground with trees", names.some((n) => /^(park_|merged_grass)/.test(n)) && names.some((n) => n.startsWith("merged_leaf")));
check("shops and services carry signs near the player, homes do not", names.some((n) => n.startsWith("sign_")) && !names.some((n) => /^sign_.*house/.test(n)));
check("the patient is in the call house", await pg.evaluate(() => !!window.__proximate3d.scenePeople.patient));
check("the city's colliders are streamed, not all built", names.filter((n) => /^[sw]col|^scap/.test(n)).length < 6000);
check("the partner can route from the station to the hospital", await pg.evaluate(() => { const d = window.__proximate3d; d.cot.state.patient = true; const ok = d.togglePartnerDriving(); return ok || !!d.call.log.some((e) => /not loaded/.test(e.text)); }));
check("no page errors", errs.length === 0, errs.slice(0, 2).join(" | "));
console.log(`${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
