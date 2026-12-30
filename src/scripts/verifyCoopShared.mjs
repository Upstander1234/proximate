// verifyCoopShared.mjs: the shared call state between the two players in co-op
// (src/sim3d/coop/shared.js) and the seat wiring that sends and applies it.
// Pure Node, no browser and no Babylon: fake call and patient runtime objects stand in, shaped
// like the real sliceCall.js and patientRuntime.js parts seat.js attaches.
//   node src/scripts/verifyCoopShared.mjs
import { readFileSync } from "node:fs";
import { shareOf, applyShare, createShareHub, plainVitals, doseOf, SHARE_MIN_MS, SHARE_HEARTBEAT_MS, FEED_MAX } from "../sim3d/coop/shared.js";

let pass = 0, fail = 0;
const ok = (c, name, info = "") => { if (c) pass++; else { fail++; console.log(`FAIL ${name}${info ? "  " + info : ""}`); } };
const keys = (o) => Object.keys(o).join();

// ---- fakes shaped like the real parts ---------------------------------------------------------
// sliceCall.js: { state { phase, t, dispatchedAt, arrivedAt }, log, dispatchNow(t), arriveNow(t) }
function fakeCall() {
  const log = [];
  const state = { phase: "available", t: 0, dispatchedAt: null, arrivedAt: null };
  const note = (t, text) => log.push({ t, text });
  return {
    state, log,
    dispatchNow(t = state.t) {
      if (state.phase !== "available") return;
      state.phase = "enroute"; state.dispatchedAt = t;
      note(t, "Dispatched: 12 Oak Street. Chest pain.");
    },
    arriveNow(t = state.t) {
      if (state.phase !== "enroute") return;
      state.phase = "onScene"; state.arrivedAt = t;
      note(t, `On scene at 12 Oak Street. Response ${Math.round(t - state.dispatchedAt)} s.`);
    },
  };
}

// patientRuntime.js: state, pres, position getter, setPosition, vitals getter, update.
function fakePatient(v0 = { hr: 88, sbp: 120, dbp: 78, spo2: 97, rhythm: "sinus", _cons: "awake", tv: 0.5, _pregnancy: { weeks: 30 }, _lastVitals: { hr: 88 } }) {
  const state = { scen: "chest", customParams: null, t: 0, onSceneAt: null, given: {}, done: {}, devices: {}, doses: [], fired: {}, activePatientId: null };
  let position = "supine", vitalsObj = v0;
  const rt = {
    state, pres: { breathPhase: 0.2, chest: 0.4, eyesOpen: true },
    positionCalls: [],
    get position() { return position; },
    setPosition(name, progress = 1) { position = name; rt.positionCalls.push([name, progress]); return name; },
    get vitals() { return vitalsObj; },
  };
  return rt;
}

// ---- what a snapshot contains, and what it leaves behind ---------------------------------------
const hostCall = fakeCall(), hostPt = fakePatient();
hostCall.dispatchNow(0.5);
hostPt.state.t = 12.4; hostPt.state.onSceneAt = 10.2;
hostPt.state.given = { o2nc: 1 }; hostPt.state.done = { pads: 1 };
hostPt.state.devices = { leads: 1, pulseox: 1 };
hostPt.state.doses = [{ id: "o2nc", at: 3, fio2: 0.24, rebreathedL: 0 }, { id: "bvm", at: 5, amount: 0.5, cleared: 0.8 }];
const snap0 = shareOf({ call: hostCall, patientRt: hostPt }, [{ t: 1, text: "Hi" }]);
ok(keys(snap0) === "call,care,position,vitals,feed", "a snapshot has exactly the five shared parts", keys(snap0));
ok(keys(snap0.call) === "phase,dispatchedAt,arrivedAt" && snap0.call.phase === "enroute" && snap0.call.dispatchedAt === 0.5 && snap0.call.arrivedAt === null,
  "the call part carries phase and the two times, nothing else");
ok(keys(snap0.care) === "t,onSceneAt,given,done,devices,doses" && snap0.care.t === 12.4 && snap0.care.onSceneAt === 10.2,
  "the care part carries the clock and the care records", keys(snap0.care));
ok(!("scen" in snap0.care) && !("fired" in snap0.care) && !("activePatientId" in snap0.care) && !("customParams" in snap0.care),
  "engine-only fields of the patient state stay on the host");
ok(snap0.care.doses[0].id === "o2nc" && snap0.care.doses[0].at === 3 && snap0.care.doses[0].fio2 === undefined
  && snap0.care.doses[1].amount === 0.5 && snap0.care.doses[1].cleared === undefined && keys(snap0.care.doses[0]) === "id,at",
  "dose records are cut to id, at and amount", JSON.stringify(snap0.care.doses));
ok(snap0.vitals.hr === 88 && snap0.vitals.rhythm === "sinus" && snap0.vitals._cons === "awake"
  && !("_pregnancy" in snap0.vitals) && !("_lastVitals" in snap0.vitals), "vitals keep plain values only");
ok(snap0.position === "supine" && snap0.feed.length === 1 && snap0.feed[0].text === "Hi" && snap0.feed[0].t === 1, "position and feed ride along");

ok(plainVitals({ a: 1, b: "x", c: true, d: null, e: NaN, f: Infinity, g: {}, h: [] }).a === 1 && !("e" in plainVitals({ e: NaN })) && !("f" in plainVitals({ f: Infinity }))
  && !("g" in plainVitals({ g: {} })) && "d" in plainVitals({ d: null }), "plainVitals drops non-finite numbers and nested objects, keeps null");
ok(keys(doseOf({ id: "x", at: 2, amount: 1, extra: 9 })) === "id,at,amount" && keys(doseOf({ id: "x", at: 2 })) === "id,at" && doseOf(null).id === undefined,
  "doseOf keeps only the three fields, and omits an absent amount");
ok(shareOf({}, []) .call === null && shareOf(null).care === null && shareOf({}).position === null, "shareOf tolerates missing parts");
const bareSnap = shareOf({ call: fakeCall(), patientRt: fakePatient() }, []);
ok(bareSnap.vitals.hr === 88 && bareSnap.call.phase === "available" && bareSnap.feed.length === 0, "a fresh call packs cleanly");
ok(JSON.stringify(snap0).length < 900, "a snapshot stays small on the wire", String(JSON.stringify(snap0).length));

// ---- host hub: the feed capture and the pacing -------------------------------------------------
const hubCall = fakeCall(), hubPt = fakePatient();
const hub = createShareHub({ call: hubCall, patientRt: hubPt });
ok(hub.wrapped && hub.rev === 0 && hub.pending === 0, "the hub wraps the host call log and starts empty");
hubCall.dispatchNow(4);                                                     // own line: guest writes its own
hubCall.log.push({ t: 5, text: "Patient looks pale." });                   // a scene note
hubCall.log.push({ t: 6, text: "On scene at 12 Oak Street. Response 4 s." }); // own line
hubCall.log.push({ t: 6, text: "Transport: cot locked." });
ok(hub.pending === 2, "the host's own dispatch and arrival lines are not queued for the guest", String(hub.pending));
ok(hubCall.log.length === 4, "the wrapped push still writes the host's own log");
const t1 = 1000;
const s1 = hub.next(t1);
ok(s1 && s1.rev === 1 && s1.feed.length === 2 && s1.feed[0].text === "Patient looks pale." && s1.feed[1].text === "Transport: cot locked." && hub.pending === 0,
  "the first snapshot goes out at once with the queued lines");
ok(hub.next(t1 + 10) === null && hub.next(t1 + SHARE_MIN_MS - 1) === null, "nothing inside SHARE_MIN_MS");
hubPt.state.given = { aspirin: 1 };
ok(hub.next(t1 + SHARE_MIN_MS - 1) === null, "a change inside SHARE_MIN_MS still waits for the window");
const t2 = t1 + SHARE_MIN_MS;
const s2 = hub.next(t2);
ok(s2 && s2.rev === 2 && s2.care.given.aspirin === 1 && s2.feed.length === 0, "a change at the window goes out as the next rev", JSON.stringify(s2 && { rev: s2.rev, given: s2.care.given }));
ok(hub.next(t2 + SHARE_MIN_MS) === null && hub.next(t2 + SHARE_HEARTBEAT_MS - 1) === null, "no change and no heartbeat yet: nothing sent for the rest of the second");
const s3 = hub.next(t2 + SHARE_HEARTBEAT_MS);
ok(s3 && s3.rev === 3 && s3.care.given.aspirin === 1 && s3.feed.length === 0, "the heartbeat resends the same state once a second for live vitals");
ok(hub.next(t2 + SHARE_HEARTBEAT_MS + 10) === null, "and then stays quiet again");

for (let i = 0; i < FEED_MAX + 6; i++) hubCall.log.push({ t: 20 + i, text: `Line ${i}` });
const t3 = t2 + SHARE_HEARTBEAT_MS;
ok(hub.next(t3) === null && hub.next(t3 + SHARE_MIN_MS - 1) === null, "a feed burst waits for the window like any change");
const s4 = hub.next(t3 + SHARE_MIN_MS);
ok(s4 && s4.feed.length === FEED_MAX && s4.feed[0].text === "Line 0" && s4.feed[FEED_MAX - 1].text === `Line ${FEED_MAX - 1}` && hub.pending === 6,
  "a burst is capped per snapshot and the rest waits its turn", `feed ${s4?.feed.length}, pending ${hub.pending}`);
const s5 = hub.next(t3 + 2 * SHARE_MIN_MS);
ok(s5 && s5.feed.length === 6 && s5.feed[0].text === `Line ${FEED_MAX}` && s5.feed[5].text === `Line ${FEED_MAX + 5}` && hub.pending === 0,
  "the rest goes out on the next snapshot, in order");

for (let i = 0; i < 80; i++) hubCall.log.push({ t: 100 + i, text: `Burst ${i}` });
ok(hub.pending === 60, "queued lines are capped at 60, oldest dropped", String(hub.pending));
const s6 = hub.next(t3 + 3 * SHARE_MIN_MS);
ok(s6 && s6.feed.length === FEED_MAX && s6.feed[0].text === "Burst 20" && hub.pending === 36, "the cap keeps the newest lines", `${s6?.feed[0]?.text}, ${hub.pending}`);
// The pose stream asks every SEND_MS (80 ms). With nothing changed and no heartbeat due, no pose carries a share.
const quietHub = createShareHub({ call: fakeCall(), patientRt: fakePatient() });
ok(quietHub.next(500)?.rev === 1 && quietHub.next(580) === null && quietHub.next(660) === null && quietHub.next(760) === null
  && quietHub.next(1400) === null && quietHub.next(1500)?.rev === 2 && quietHub.next(1580) === null,
  "an unchanged call sends nothing between heartbeats, whatever the pose rate");
const emptyHub = createShareHub(null);
ok(emptyHub.wrapped === false && emptyHub.next(0)?.call === null && emptyHub.next(10) === null, "a hub with no call log still builds and sends a null-call snapshot once");

// ---- guest side: applyShare ----------------------------------------------------------------------
const gCall = fakeCall(), gPt = fakePatient({ hr: 0, sbp: 0, dbp: 0, spo2: 60, rhythm: "asystole", _cons: "unresponsive" });
const gParts = { call: gCall, patientRt: gPt };
ok(applyShare(gParts, null) === false && applyShare(gParts, undefined) === false && applyShare(gParts, 7) === false, "non-object snapshots are refused");
ok(applyShare({}, snap0) === true && applyShare({ call: null, patientRt: null }, snap0) === true, "a snapshot against missing parts is a no-op, not a crash");
ok(gCall.log.length === 0 && gCall.state.phase === "available", "a no-op snapshot leaves the guest alone");

const snapA = { rev: 1, call: { phase: "enroute", dispatchedAt: 4, arrivedAt: null },
  care: { t: 6.5, onSceneAt: null, given: {}, done: {}, devices: {}, doses: [] }, position: "supine",
  vitals: { hr: 96, sbp: 118, dbp: 76, spo2: 96, rhythm: "sinus", _cons: "awake" }, feed: [] };
ok(applyShare(gParts, snapA) === true, "a snapshot is applied");
ok(gCall.state.phase === "enroute" && gCall.state.dispatchedAt === 4 && gCall.log.filter((e) => /^Dispatched:/.test(e.text)).length === 1 && gCall.log.length === 1,
  "the guest's call dispatches at the host's time, once");
ok(gPt.state.t === 6.5 && gPt.state.onSceneAt === null && gPt.vitals.hr === 96 && gPt.vitals.rhythm === "sinus" && gPt.vitals.spo2 === 96,
  "the guest's care clock and vitals read the host's");
ok(gPt.position === "supine" && gPt.positionCalls.length === 0, "a position that matches does not call setPosition");

const snapB = { rev: 2, call: { phase: "onScene", dispatchedAt: 4, arrivedAt: 22 },
  care: { t: 25, onSceneAt: 23.5, given: { aspirin: 1, o2nc: 1 }, done: { pads: 1, aspirin: 1 }, devices: { leads: 1, pads: 1 },
    doses: [{ id: "o2nc", at: 24 }, { id: "bvm", at: 24.5, amount: 0.6 }] },
  position: "leftLateral", vitals: { hr: 104, sbp: 102, dbp: 64, spo2: 94, rhythm: "sinus", _cons: "drowsy" },
  feed: [{ t: 23.5, text: "Sam: full set of vitals" }, { t: 24, text: "Oxygen on, 15 liters by non-rebreather." }] };
applyShare(gParts, snapB);
ok(gCall.state.phase === "onScene" && gCall.state.arrivedAt === 22 && gCall.log.filter((e) => /^On scene at/.test(e.text)).length === 1,
  "arrival follows the host, logged once");
ok(gPt.state.onSceneAt === 23.5 && gPt.state.given.aspirin === 1 && gPt.state.done.pads === 1 && gPt.state.devices.leads === 1
  && gPt.state.doses.length === 2 && gPt.state.doses[1].amount === 0.6, "care state lands on the guest's copy");
ok(gPt.position === "leftLateral" && gPt.positionCalls.length === 1 && gPt.positionCalls[0][0] === "leftLateral" && gPt.positionCalls[0][1] === 1,
  "patient position moves on the guest, once per change");
ok(gPt.vitals.hr === 104 && gPt.vitals.spo2 === 94 && gPt.vitals._cons === "drowsy", "live vitals move to the host's latest");
ok(gCall.log.some((e) => e.text === "Sam: full set of vitals" && e.t === 23.5) && gCall.log.some((e) => e.text === "Oxygen on, 15 liters by non-rebreather."),
  "new feed lines reach the guest's call log with their times");

// The guest's copies are replaced, not merged: a device or a dose taken back on the host goes away.
applyShare(gParts, { ...snapB, rev: 3, care: { ...snapB.care, t: 26, devices: {}, doses: [{ id: "o2nc", at: 24 }] }, feed: [] });
ok(gPt.state.doses.length === 1 && gPt.state.doses[0].id === "o2nc" && gPt.state.devices.pads === undefined && gPt.state.t === 26,
  "a dose or device the host took back is gone on the guest too");
ok(gPt.vitals.hr === 104 && gPt.vitals.sbp === 102, "vitals stay readable between snapshots");
ok(gPt.positionCalls.length === 1, "an unchanged position does not call setPosition again");

// ---- a guest whose own call timer fired first lines up with the host, without a second line ------
const eCall = fakeCall(), ePt = fakePatient();
eCall.state.t = 15; eCall.dispatchNow(15);            // the guest's own 15 s timer
applyShare({ call: eCall, patientRt: ePt }, snapA);
ok(eCall.state.phase === "enroute" && eCall.state.dispatchedAt === 4 && eCall.log.filter((e) => /^Dispatched:/.test(e.text)).length === 1,
  "a guest that dispatched on its own timer takes the host's dispatch time, still one dispatch line");
eCall.state.t = 30; eCall.arriveNow(30);              // and its own arrival
applyShare({ call: eCall, patientRt: ePt }, snapB);
ok(eCall.state.phase === "onScene" && eCall.state.arrivedAt === 22 && eCall.log.filter((e) => /^On scene at/.test(e.text)).length === 1,
  "the same for arrival: the host's time, one arrival line");

// ---- own-line lookalikes in the feed are dropped on the guest as well ------------------------------
const before = gCall.log.length;
applyShare(gParts, { ...snapB, rev: 4, feed: [{ t: 1, text: "Dispatched: 12 Oak Street. Chest pain." }, { t: 2, text: "On scene at 12 Oak Street. Response 18 s." }, { t: 3, text: "Cap refill 2 seconds." }] });
ok(gCall.log.length === before + 1 && gCall.log.at(-1).text === "Cap refill 2 seconds.", "the guest drops dispatch and arrival lookalikes from the feed too");

// ---- end to end: host hub -> JSON (the wire) -> guest apply -----------------------------------------
const h2Call = fakeCall(), h2Pt = fakePatient();
const hub2 = createShareHub({ call: h2Call, patientRt: h2Pt });
h2Call.dispatchNow(3.5);
h2Pt.state.t = 8; h2Pt.state.onSceneAt = 5; h2Pt.state.given = { o2nc: 1 };
h2Pt.state.doses = [{ id: "o2nc", at: 4, fio2: 0.24 }];
h2Call.log.push({ t: 8, text: "You: SpO2 94 percent." });
const sent = hub2.next(50000);
const wire = JSON.parse(JSON.stringify(sent));
const g2Call = fakeCall(), g2Pt = fakePatient({ hr: 1, sbp: 1, dbp: 1, spo2: 1, rhythm: "asystole" });
applyShare({ call: g2Call, patientRt: g2Pt }, wire);
ok(g2Call.state.phase === "enroute" && g2Call.state.dispatchedAt === 3.5 && g2Pt.state.given.o2nc === 1 && g2Pt.state.t === 8,
  "after a JSON round trip the guest has the phase and the care state");
ok(g2Pt.state.doses.length === 1 && g2Pt.state.doses[0].id === "o2nc" && g2Pt.state.doses[0].fio2 === undefined, "and the trimmed dose record");
ok(g2Pt.vitals.hr === 88 && g2Pt.vitals._cons === "awake" && g2Pt.position === "supine", "and the host's vitals and position");
ok(g2Call.log.some((e) => e.text === "You: SpO2 94 percent.") && g2Call.log.filter((e) => /^Dispatched:/.test(e.text)).length === 1,
  "and the feed line exactly once, next to its own dispatch line");
ok(JSON.stringify(sent).length < 1200, "the whole end to end snapshot stays small", String(JSON.stringify(sent).length));

// ---- seat.js wiring: host sends the snapshot with the pose, guest applies it ------------------------
const seat = readFileSync(new URL("../sim3d/coop/seat.js", import.meta.url), "utf8");
ok(/import \{ createShareHub, applyShare \} from "\.\/shared\.js";/.test(seat), "seat.js imports the share hub and applyShare");
ok(/if \(!guest\) hub = createShareHub\(parts\);/.test(seat), "the host builds the hub once the parts are attached");
ok(/const share = hub\?\.next\(now\);\s*\n\s*if \(share\) msg\.share = share;/.test(seat), "the host adds the snapshot to the pose message when the hub says it is time");
ok(/if \(guest && msg\.share\) applyShare\(parts, msg\.share\);/.test(seat), "the guest applies the snapshot it receives");
ok(/if \(parts\.patientRt\) parts\.patientRt\.update = \(\) => \{\};/.test(seat), "the guest's patient runtime still does not step its own physiology");
ok(!/src\/physio|physiology\.js/.test(readFileSync(new URL("../sim3d/coop/shared.js", import.meta.url), "utf8")), "shared.js stays free of the physiology engine");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
