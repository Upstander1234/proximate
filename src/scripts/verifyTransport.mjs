// verifyTransport.mjs: the transport phases, the bay arrival, the handoff report
// and the debrief (src/sim3d/call/transport.js), against the real slice map.
//   node src/scripts/verifyTransport.mjs
import { createTransport, buildHandoff, buildDebrief, extendToBay } from "../sim3d/call/transport.js";
import { SLICE_MAP } from "../sim3d/world/maps/sliceMap.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const copy = (t) => JSON.stringify(t.state);

// 1. The hospital comes off the map.
{
  const tr = createTransport({ map: SLICE_MAP });
  check("the hospital resolves from the map",
    tr.hospital.name === "Valley General Hospital" && Number.isFinite(tr.hospital.x) && Number.isFinite(tr.hospital.y),
    `${tr.hospital.name} at ${tr.hospital.x}, ${tr.hospital.y}`);
  // The bay is the apron, not the middle of a 70 by 45 m building.
  const away = Math.hypot(tr.hospital.bay.x - tr.hospital.x, tr.hospital.bay.y - tr.hospital.y);
  check("the ambulance bay is outside the building", away > 35, `bay is ${away.toFixed(0)} m from the building center`);
  let msg = "";
  try { createTransport({ map: SLICE_MAP, hospitalId: "no-such-place" }); } catch (e) { msg = e.message; }
  check("an unknown hospital is named in the error", msg.includes("no-such-place"), msg);
}

// 2. The phases only go forward, and only in order.
{
  const tr = createTransport({ map: SLICE_MAP });
  const before = copy(tr);
  const early = [tr.depart(10), tr.giveHandoff(10, "x"), tr.clear(10)];
  check("nothing happens out of order", early.every((r) => r === false) && copy(tr) === before, early.join(","));

  const log = [];
  const t2 = createTransport({ map: SLICE_MAP, log });
  const amb = { x: t2.hospital.bay.x, y: t2.hospital.bay.y, vx: 0, vy: 0 };
  check("load, depart, arrive, hand off, clear",
    t2.loadPatient(100) && t2.depart(130) && (t2.update(1, 400, amb), t2.state.phase === "atHospital")
    && t2.giveHandoff(430, "report") && t2.patientToBed(460) && t2.clear(500) && t2.state.phase === "cleared",
    t2.state.phase);
  // Seven: the five phases, what the bay had waiting (radioReport.js), and the move onto the bed,
  // which clearing now waits for (edBay.js).
  check("each step is in the log", log.length === 7 && log.every((l) => typeof l.text === "string"),
    log.map((l) => l.text).join(" | "));

  // You cannot drive off with the patient. A run that hands over and then tries to clear with
  // somebody still on our cot is refused and says so.
  const t3 = createTransport({ map: SLICE_MAP, log: [] });
  const amb3 = { x: t3.hospital.bay.x, y: t3.hospital.bay.y, vx: 0, vy: 0 };
  t3.loadPatient(0); t3.depart(10); t3.update(1, 100, amb3); t3.giveHandoff(120, "report");
  // The rule only bites once the scene has a bed to move onto, so it is attached here the way the
  // scene attaches it (edBay.js). Without one, a bay with no bed would strand the player.
  t3.attachBedTransfer({});
  const refusedClear = t3.clear(130);
  check("clearing is refused while the patient is still on the cot",
    refusedClear === false && t3.state.phase === "handoff" && t3.patientToBed(140) && t3.clear(150),
    t3.state.phase);
  const T = t2.times();
  check("the times come from the timestamps",
    T["loaded to rolling"] === 30 && T.transport === 270 && T.atBay === 30 && T.total === 400, JSON.stringify(T));
}

// 3. Arriving needs both stopped and at the bay.
{
  const mk = () => { const tr = createTransport({ map: SLICE_MAP }); tr.loadPatient(0); tr.depart(1); return tr; };
  const moving = mk();
  moving.update(1, 60, { x: moving.hospital.bay.x, y: moving.hospital.bay.y, vx: 3, vy: 0 });
  check("still rolling is not an arrival", moving.state.phase === "transporting");
  const far = mk();
  far.update(1, 60, { x: far.hospital.bay.x + 100, y: far.hospital.bay.y, vx: 0, vy: 0 });
  check("stopped a block away is not an arrival", far.state.phase === "transporting");
  const there = mk();
  there.update(1, 60, { x: there.hospital.bay.x + 10, y: there.hospital.bay.y, vx: 0.2, vy: 0 });
  check("stopped at the bay is an arrival", there.state.phase === "atHospital");
}

// 3b. The player can drive the patient in themselves: the loaded truck pulling away departs.
{
  const tr = createTransport({ map: SLICE_MAP });
  tr.loadPatient(0);
  tr.update(1, 5, { x: 0, y: 0, vx: 0.3, vy: 0 });
  check("a parked, loaded truck has not departed", tr.state.phase === "loading", tr.state.phase);
  tr.update(1, 20, { x: 0, y: 0, vx: 6, vy: 0 });
  check("the loaded truck pulling away departs", tr.state.phase === "transporting" && tr.state.departedAt === 20, tr.state.phase);
  tr.update(1, 200, { x: tr.hospital.bay.x, y: tr.hospital.bay.y, vx: 0, vy: 0 });
  check("and a self-driven arrival reaches the bay", tr.state.phase === "atHospital", tr.state.phase);
  const empty = createTransport({ map: SLICE_MAP });
  empty.update(1, 20, { x: 0, y: 0, vx: 6, vy: 0 });
  check("driving with nobody aboard is not a transport", empty.state.phase === "scene", empty.state.phase);
}

// 4. The times read null until each pair exists.
{
  const tr = createTransport({ map: SLICE_MAP });
  check("no times before anything happened", Object.values(tr.times()).every((v) => v === null));
  tr.loadPatient(10);
  check("no times with only one end of the pair", tr.times()["loaded to rolling"] === null);
}

// 5. The report is exactly the record, in handoff order.
{
  const hospital = createTransport({ map: SLICE_MAP }).hospital;
  const { text, lines } = buildHandoff({
    observed: {
      "SpO₂": { value: "94%", at: 100, ageSec: 4, stale: false },
      "BP (R)": { value: "118/74", at: 10, ageSec: 180.2, stale: true },
    },
    doses: [{ id: "naloxone_in", amount: 4, t: 65 }, { id: "oxygen", amount: null, t: 80 }],
    findings: [{ what: "pupils", text: "Pupils pinpoint, equal, sluggish to light.", t: 30 },
      { what: "avpu", text: "No response to a tap and a shout.", t: 20 }],
    hospital, age: 34, sex: "male", chiefComplaint: "found unresponsive",
  });
  const idx = (s) => lines.findIndex((l) => l.includes(s));
  check("the report opens with the patient", lines[0] === "34 year old male, found unresponsive.", lines[0]);
  check("findings come before vitals, vitals before treatment",
    idx("Findings:") < idx("Vitals:") && idx("Vitals:") < idx("Treatment:"), lines.join(" | "));
  check("the stale reading is marked, the fresh one is not",
    /BP \(R\) 118\/74, taken 180 s ago STALE/.test(text) && /SpO₂ 94%, taken 4 s ago$/m.test(text), text.replace(/\n/g, " | "));
  check("a dose with no amount drops the milligrams",
    text.includes("naloxone_in 4 mg at 1:05") && text.includes("oxygen at 1:20"), text.replace(/\n/g, " | "));
  check("the receiving line names the trauma level", text.includes("Receiving: Valley General Hospital, trauma level 3."));
  // The record keeps the id; the readable name rides beside it, so a check that reads the record
  // by id still finds "bvm" while the handoff still reads "bag-mask ventilation".
  const labelled = buildHandoff({ hospital, doses: [{ id: "bvm", label: "bag-mask ventilation", t: 90 }] });
  check("a dose with a readable name is printed by it",
    labelled.text.includes("bag-mask ventilation at 1:30") && !labelled.text.includes("  bvm at"),
    labelled.text.replace(/\n/g, " | "));
  const empty = buildHandoff({ hospital });
  check("nothing measured and nothing given says so",
    empty.text.includes("Vitals: none measured.") && empty.text.includes("Treatment: none given."), empty.text.replace(/\n/g, " | "));
  check("no em dash in the report", !text.includes("—") && !empty.text.includes("—"));
}

// 6. The report cannot leak the engine: an unknown input is ignored outright.
{
  const secret = "SECRET_PATIENT_STATE";
  const { text } = buildHandoff({ observed: { HR: { value: "58", at: 0, ageSec: 1, stale: false } }, patient: { note: secret }, vitals: { rr: secret } });
  check("the report ignores anything but the record", !text.includes(secret) && text.includes("HR 58"), text.replace(/\n/g, " | "));
}

// 7. The debrief recounts the call.
{
  const events = [
    { t: 40, kind: "dose", id: "naloxone_in", amount: 4 },
    { t: 5, kind: "attach", id: "pulseox" },
    { t: 20, kind: "finding", what: "pupils", text: "Pupils pinpoint." },
    { t: 60, kind: "phase", phase: "transporting" },
  ];
  const d = buildDebrief({ events, times: { transport: 270, atBay: null }, handoff: "report" });
  check("the debrief counts what was done",
    d.counts.attach === 1 && d.counts.dose === 1 && d.counts.finding === 1, JSON.stringify(d.counts));
  check("the debrief runs in order", d.lines[0].startsWith("0:05") && d.lines[1].startsWith("0:20"), d.lines.slice(0, 2).join(" | "));
  check("a null duration is left out", !d.text.includes("after arriving") && d.text.includes("The drive to the hospital took 4 minutes 30 seconds."), d.text.replace(/\n/g, " | "));
  check("the debrief is in sentences", d.lines[0] === "0:05  You put on the pulse oximeter." && !/\b(attach|dose|phase)\b/.test(d.text), d.lines[0]);
  check("the debrief records the handoff", d.lines[d.lines.length - 1] === "Handoff given.");
  check("with no handoff it says so", buildDebrief({ events }).lines.pop() === "No handoff recorded.");
  const hurt = buildDebrief({ events, exposures: [{ what: "needlestick", at: 60, washedAt: 90, reportedAt: null }] });
  check("the debrief says what the crew did about an exposure",
    hurt.text.includes("Needlestick at 1:00. Washed 30 seconds later. Not reported."), hurt.lines.at(-2));
  check("no em dash in the debrief", !d.text.includes("—"));
}

// 8. The route is carried the last stretch into the bay.
{
  const poly = { pts: [{ x: 0, y: 0, s: 0 }, { x: 0, y: 100, s: 100 }], len: 100, controls: [], edgeStart: [] };
  const out = extendToBay(poly, 0, 160, { stopShort: 8 });
  const last = out.pts[out.pts.length - 1];
  check("the route reaches the bay door", Math.abs(last.y - 152) < 0.01 && Math.abs(out.len - 152) < 0.01,
    `ends at ${last.y} m, length ${out.len}`);
  check("its arc lengths stay in order", out.pts.every((p, i) => i === 0 || p.s > out.pts[i - 1].s));
  check("a bay already under the wheels is left alone",
    extendToBay(poly, 0, 104, { stopShort: 8 }).len === 100);
  check("the original polyline is untouched", poly.pts.length === 2 && poly.len === 100);

  // A bay off to the side is reached by a curve, not a corner: the first step of
  // the driveway still runs along the road, and it turns gradually from there.
  const side = extendToBay(poly, 40, 130, { stopShort: 0 });
  const seg = (i) => Math.atan2(side.pts[i].x - side.pts[i - 1].x, side.pts[i].y - side.pts[i - 1].y);
  const n = side.pts.length;
  const firstTurn = Math.abs(seg(2) - seg(1));
  const worstTurn = Math.max(...Array.from({ length: n - 2 }, (_, k) => Math.abs(seg(k + 2) - seg(k + 1))));
  check("the driveway leaves along the road", firstTurn < 0.2, `${(firstTurn * 180 / Math.PI).toFixed(1)} degrees at the join`);
  check("and never kinks", worstTurn < 0.35, `worst ${(worstTurn * 180 / Math.PI).toFixed(1)} degrees between steps`);
  check("the driveway ends on the bay",
    Math.abs(side.pts[n - 1].x - 40) < 0.01 && Math.abs(side.pts[n - 1].y - 130) < 0.01,
    `${side.pts[n - 1].x.toFixed(2)}, ${side.pts[n - 1].y.toFixed(2)}`);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
