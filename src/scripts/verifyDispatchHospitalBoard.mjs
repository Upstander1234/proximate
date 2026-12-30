// verifyDispatchHospitalBoard.mjs: the hospital status board as dispatch sees it
// (dispatch/core/dispatch.js, dispatch/generate/hospitals.js, src/hospital/status.js).
//   node src/scripts/verifyDispatchHospitalBoard.mjs
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { createDispatch } from "../dispatch/core/index.js";
import { hospitalsFor } from "../dispatch/generate/hospitals.js";
import { createHospitalBoard, describeStatus } from "../hospital/status.js";
import { needFromCall, checkAcceptance } from "../hospital/accept.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const noDash = (s) => !String(s ?? "").includes("\u2014");

const map = gameMap();
const d = createDispatch({ map });

// 1. Every hospital on the dispatch board carries its live status.
{
  const list = d.hospitals();
  check("all ten hospitals are listed", list.length === 10, `${list.length}`);
  check("each hospital has a live status and a diversion level", list.every((h) => h.status && ["open", "saturation", "divert"].includes(h.diversion) && h.status.id === h.id));
  check("the status names beds, nursing and offload", list.every((h) => h.status.ed && h.status.diversion && Array.isArray(h.status.diversion.reasons) && typeof h.status.offloadS === "number"));
  const west = d.hospitalStatus("west-community");
  check("dispatch and the board agree at the same moment", JSON.stringify(west) === JSON.stringify(createHospitalBoard(map, { startHour: 14 }).statusOf("west-community", 0)));
  check("the hospital profile is reachable from dispatch", d.hospitalProfile("nsu-medical")?.services?.burn === true && d.hospitalProfile("canyon-valley")?.hours?.stroke?.[0] === 7);
  const flagged = list.filter((h) => h.diversion !== "open" || Object.values(h.status.services ?? {}).some((s) => !s.ok));
  check("at least one hospital on the shift is worth flagging to the dispatcher", flagged.length > 0, flagged.map((h) => `${h.name}: ${describeStatus(h.status)}`).join(" | "));
  check("status text is free of em dashes", list.every((h) => noDash(describeStatus(h.status))));
}

// 2. Capacity changes during a shift, and the change reaches dispatch.
{
  const before = d.hospitalStatus("west-community");
  d.step(6 * 3600);
  const after = d.hospitalStatus("west-community");
  check("six hours into the shift the picture has changed", JSON.stringify(before) !== JSON.stringify(after), `free ${before.ed.free} -> ${after.ed.free}, load ${before.load} -> ${after.load}`);
  check("the clock moved with it", Math.abs(d.hour - 20) < 0.01, `${d.hour.toFixed(2)}`);
  const h = d.hospitals().find((x) => x.id === "west-community");
  check("the board now reports the new status", JSON.stringify(h.status) === JSON.stringify(after));
}

// 3. Destination advice carries acceptance, refusal and diversion.
{
  const d2 = createDispatch({ map });
  const id = d2.create(null, { type: "trauma", address: map.callAddress, age: 35 }, 1);
  const rec = d2.recommend(id);
  const hs = rec.hospitals;
  check("the hospital list is annotated with live status", hs.length > 3 && hs.every((h) => "accept" in h && "divert" in h && h.status && h.diversion && h.suited !== undefined));
  check("the advice is still suited first, then nearest", hs.every((h, i) => !i || hs[i - 1].suited > h.suited || (hs[i - 1].suited === h.suited && hs[i - 1].etaS <= h.etaS)));
  check("no refused hospital is offered as suited", hs.every((h) => !(h.suited && h.divert)));
  check("a hospital that would refuse is marked with the reason", hs.some((h) => h.divert && h.accept === false && typeof h.reason === "string" && h.reason.length > 10));
  check("someone who can take the patient is offered first", hs[0].suited === true && hs[0].accept === true, `${hs[0].name}`);
  const accepting = hs.filter((h) => h.accept);
  check("every accepting hospital for a trauma really has a trauma designation", accepting.every((h) => d2.hospitalProfile(h.id).traumaLevel != null));

  // A major burn needs the burn center, and the trauma the caller described is still a trauma.
  const burnId = d2.create(null, { type: "trauma", address: map.callAddress, age: 44 }, 2);
  d2.report(burnId, { burnPercent: 25 }, { from: "caller", t: 3 });
  const burnRec = d2.recommend(burnId).hospitals;
  const acceptingBurn = burnRec.filter((h) => h.accept);
  check("a major burn is only offered hospitals that can take it", acceptingBurn.length === 1 && acceptingBurn[0].id === "nsu-medical" && acceptingBurn[0].suited === true, acceptingBurn.map((h) => h.id).join(", "));
  check("the other hospitals carry the burn refusal", burnRec.filter((h) => h.id !== "nsu-medical").every((h) => h.accept === false && h.divert === true && h.suited === false && /burn center/.test(h.reason)));

  // A child goes only to a hospital that takes children.
  const kidId = d2.create(null, { type: "breathing", address: map.callAddress, age: 3 }, 4);
  const kidAcc = d2.recommend(kidId).hospitals.filter((h) => h.accept).map((h) => h.id).sort();
  check("a child is only offered hospitals that take children", kidAcc.length === 3 && ["city-trauma", "childrens", "nsu-medical"].every((x) => kidAcc.includes(x)), kidAcc.join(", "));
  check("an adult at a children's hospital is refused by the hospital list filter", !d2.recommend(id).hospitals.some((h) => h.id === "childrens"));
}

// 4. hospitalsFor with a fabricated status shows diversion and specialty outages reaching the list.
{
  const node = map.buildings.find((b) => b.id === "city-trauma").node;
  const board = createHospitalBoard(map, { startHour: 14 });
  const open = (id) => ({ ...board.statusOf(id, 0), diversion: { level: "open", reasons: [], services: {} }, services: {}, door: { kind: "open", waitS: 0 } });
  const statusOf = (id, t) => {
    if (id === "west-community") return { ...open(id), diversion: { level: "divert", reasons: ["no emergency bed is free"], services: {} } };
    if (id === "harbor-hospital") return { ...open(id), services: { trauma: { ok: false, code: "outage", reason: "the trauma team is in the operating room" } } };
    return open(id);
  };
  const opts = { statusOf, profileOf: (id) => board.profileOf(id), now: 0 };
  const stable = hospitalsFor(map, node, { type: "fall", age: 70, hour: 14, ...opts });
  const west = stable.find((h) => h.id === "west-community");
  const city = stable.find((h) => h.id === "city-trauma");
  check("a diverting ED is marked diverted and not suited for a stable patient", west.divert === true && west.code === "diverted" && west.suited === false && west.diversion === "divert", west.reason);
  check("a safety-net hospital stays suited for the same patient", city.accept === true && city.suited === true && city.diversion === "open");
  check("the stable patient still sorts open hospitals ahead of a diverting one", stable.findIndex((h) => h.id === "city-trauma") < stable.findIndex((h) => h.id === "west-community"));
  const trauma = hospitalsFor(map, node, { type: "trauma", age: 30, hour: 14, ...opts });
  const harbor = trauma.find((h) => h.id === "harbor-hospital");
  check("a trauma team in the OR takes that hospital out of the suited list", harbor.divert === true && harbor.code === "specialty-diverted" && harbor.suited === false && /trauma team/.test(harbor.reason), harbor.reason);
  check("a trauma patient is not turned away by the diverting ED", trauma.find((h) => h.id === "west-community").accept === true && trauma.find((h) => h.id === "west-community").code === "accepted-specialty");
  const plain = hospitalsFor(map, node, { type: "trauma", age: 30, hour: 14 });
  check("without a board the list is the plain drive-time list it was", plain.length > 3 && plain.every((h) => !("accept" in h)) && plain.every((h, i) => !i || plain[i - 1].suited > h.suited || plain[i - 1].etaS <= h.etaS));
}

// 5. The board needs nothing in the save: a resumed shift sees the same hospitals.
{
  const d3 = createDispatch({ map, startHour: 9 });
  d3.step(3 * 3600);
  const saved = d3.save();
  const resumed = createDispatch({ map, saved });
  const a = d3.hospitals().map((h) => ({ id: h.id, status: h.status }));
  const b = resumed.hospitals().map((h) => ({ id: h.id, status: h.status }));
  check("a saved shift resumes with the same hospital status", JSON.stringify(a) === JSON.stringify(b));
  check("no board state is stored in the save", !("board" in saved) && !("hospitals" in saved));
}

// 6. The acceptance helper agrees with the dispatch annotations on the real board.
{
  const board = createHospitalBoard(map, { startHour: 14 });
  const cases = [
    { type: "trauma", age: 30 }, { type: "stroke", age: 70 },
    { tags: ["burn", "major burn"], age: null }, { type: "fall", age: 70 },
  ];
  let mismatch = 0, compared = 0;
  for (const id of board.ids()) {
    const profile = board.profileOf(id), status = board.statusOf(id, 0);
    for (const opts of cases) {
      const need = needFromCall(opts);
      const c = checkAcceptance(profile, status, need);
      const list = hospitalsFor(map, map.nodes[0].id, { ...opts, hour: 14, statusOf: () => status, profileOf: () => profile }).find((h) => h.id === id);
      // The behavioral hospital and the children's hospital (for an adult) are filtered out by design.
      if (!list) {
        const filtered = id === "behavioral-health" || (profile.services.pediatricOnly && !need.child);
        if (!filtered) mismatch++;
        continue;
      }
      compared++;
      if (list.accept !== c.accept || list.divert !== !c.accept) mismatch++;
    }
  }
  check("the list and the acceptance check never disagree", mismatch === 0 && compared >= 30, `${mismatch} mismatches over ${compared} comparisons`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
