// verifyRideAlong.mjs: the station ride-along offer, choice, cab seat and call review note
// (sim3d/call/rideAlongChoice.js, call/transportUi.js and the call3d/station wiring).
//   node src/scripts/verifyRideAlong.mjs
import { readFileSync } from "node:fs";
import { RIDE_ALONG_ROLES, rideAlongOffer, rideAlongAsk, rideAlongNote, partnerSeatSlot, rideAlongSeat } from "../sim3d/call/rideAlongChoice.js";
import { createTransport } from "../sim3d/call/transport.js";
import { createSettings } from "../sim3d/ui/settings.js";
import { pron } from "../pronouns.js";
import { SLICE_MAP } from "../sim3d/world/maps/sliceMap.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const noDash = (s) => !/[\u2013\u2014]/.test(s);

// Sometimes at the station: deterministic, sometimes nobody asks, and all three roles show up.
const offers = Array.from({ length: 80 }, (_, seed) => rideAlongOffer(seed));
check("someone asks on some shifts and not others", offers.some(Boolean) && offers.some((o) => o === null));
check("the same seed offers the same person", JSON.stringify(rideAlongOffer(5)) === JSON.stringify(rideAlongOffer(5)));
check("student, reporter and family friend all ask sometimes", RIDE_ALONG_ROLES.every((r) => offers.some((o) => o?.id === r.id)));
const student = RIDE_ALONG_ROLES.find((r) => r.id === "student");
check("the ask line is plain and names yes or no", /^A student asks to ride along\./.test(rideAlongAsk(student)) && /yes or no/.test(rideAlongAsk(student)) && noDash(rideAlongAsk(student)));
check("no offer asks nothing", rideAlongAsk(null) === null);

// Review: notes they were aboard when yes, nothing when no.
check("the review says the guest was aboard and not in care", /^A student rode along up front and took no part in patient care\.$/.test(rideAlongNote(student)) && noDash(rideAlongNote(student)));
check("no guest leaves no review note", rideAlongNote(null) === null && rideAlongNote(undefined) === null);

// Seats: guest up front; partner keeps the wheel, or moves back when the player drives.
check("the guest sits in the front passenger seat", rideAlongSeat().front === true && rideAlongSeat().x === 0.46);
check("with no guest the partner sits passenger", partnerSeatSlot() === "passenger");
check("with the partner driving and a guest, the partner keeps the wheel", partnerSeatSlot({ partnerAtWheel: true, hasGuest: true }) === "driver");
check("with the player driving and a guest, the partner moves back", partnerSeatSlot({ partnerAtWheel: false, hasGuest: true }) === "back");

// Real review screen: the debrief text includes the ride-along note.
const el = (tag = "div") => { const o = { tag, style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {} },
  children: [], textContent: "", value: "", disabled: false, hidden: false, className: "",
  append(...k) { o.children.push(...k); }, appendChild(k) { o.children.push(k); },
  addEventListener() {}, remove() {}, focus() {}, setAttribute() {}, querySelector: () => null };
  return o; };
globalThis.document = { createElement: (tag) => el(tag), body: el(), head: el(), documentElement: el(), querySelector: () => null };
globalThis.window ??= { addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) };
const { createTransportUi } = await import("../sim3d/call/transportUi.js");
const find = (node, ok) => ok(node) ? node : (node?.children ?? []).reduce((hit, k) => hit ?? find(k, ok), null);
const store = new Map();
const settings = createSettings({ storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }, prefersReducedMotion: false });
const t = createTransport({ map: SLICE_MAP, log: [], now: () => 300 });
const mount = el();
const pr = pron({ pronouns: "she" });
let clock = 8;
const ui = createTransportUi({ transport: t, observed: () => ({}), events: [], now: () => clock, mount, settings,
  patient: { age: 32, sex: "woman", pr, chiefComplaint: "unresponsive" }, rideAlong: () => student,
  conclude: () => ({ truth: "Opioid overdose", correct: false, notes: [] }) });
clock = 100; t.loadPatient(110); t.depart(120);
t.update(1, 300, { x: t.hospital.bay.x, y: t.hospital.bay.y, vx: 0, vy: 0 });
clock = 300; ui.update();
const act = find(mount, (n) => n.tag === "button" && "transportAction" in n.dataset);
const entry = find(mount, (n) => n.tag === "textarea");
const body = find(mount, (n) => n.tag === "pre");
entry.value = "32 year old female, unresponsive.";
act.onclick();
while (ui.screen === "bay") act.onclick();
check("the call review opens on the debrief", ui.screen === "debrief", ui.screen);
check("the debrief notes the ride-along was aboard", /Ride-along\nA student rode along up front and took no part in patient care\./.test(body.textContent), body.textContent.slice(-160));
check("the debrief note has no em dash", noDash(body.textContent));
ui.dispose();

// Wiring: station offer and answer, cab spawn and seat, result and review hookup.
{
  const call = readFileSync(new URL("../sim3d/game/call3d.js", import.meta.url), "utf8");
  const review = readFileSync(new URL("../sim3d/call/transportUi.js", import.meta.url), "utf8");
  check("the station sometimes offers a ride-along", /const rideOffer = home && !PATROL && !ON_SCENE && !coop \? rideAlongOffer\(SEED\) : null;/.test(call));
  check("the station start asks and the self ring answers yes or no", /if \(rideOffer\) say\(rideAlongAsk\(rideOffer\)\);/.test(call) && /id: "ride_yes"/.test(call) && /id: "ride_no"/.test(call));
  check("yes spawns the guest and seats them up front", /spawnPerson\(scene, randomLook\(mulberry32\(SEED \+ 303\)\), \{ name: "ride_along" \}\)/.test(call) && /const s = rideAlongSeat\(\);/.test(call) && /rideGuestPerson\.root\.position\.set\(s\.x, SEAT\.top/.test(call));
  check("no keeps no guest", /function declineRideAlong\(role\)[\s\S]*?rideGuest = null;/.test(call) && /rideGuest \? \{ id: rideGuest\.id, label: rideGuest\.label, line: rideAlongNote\(rideGuest\) \} : null/.test(call));
  check("the partner seat follows the guest", /partnerSeatSlot\(\{ partnerAtWheel, hasGuest: !!rideGuest \}\)/.test(call));
  check("the call review gets the guest and prints the note", /rideAlong: \(\) => rideGuest,/.test(call) && /const guestLine = rideAlongNote\(rideAlong\?\.\(\)\);/.test(review));
}

console.log(`verifyRideAlong: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
