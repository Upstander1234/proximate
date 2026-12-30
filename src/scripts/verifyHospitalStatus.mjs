// verifyHospitalStatus.mjs: hospital capability profiles and the live status board
// (src/hospital/profile.js, src/hospital/status.js) against the city map.
//   node src/scripts/verifyHospitalStatus.mjs
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { SLICE_MAP } from "../sim3d/world/maps/sliceMap.js";
import { hospitalProfile, profileLabels, profileSummary, meets, withinHours, doorWaitS, SERVICE_LABELS } from "../hospital/profile.js";
import { createHospitalBoard, describeStatus, OFFLOAD_TARGET_S, BUCKET_S, OUTAGE_RATE } from "../hospital/status.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const noDash = (s) => !String(s).includes("\u2014");

const map = gameMap();
const board = createHospitalBoard(map, { startHour: 14 });
const P = (id) => board.profileOf(id);
const S = (id, h) => board.statusOf(id, (h - 14) * 3600);
const building = (id) => map.buildings.find((b) => b.id === id);

// 1. Profiles: the hospitals on the city map really differ.
{
  check("a non-hospital has no profile", hospitalProfile({ id: "b", type: "house" }) === null && hospitalProfile(null) === null);
  check("the map's hospitals all get a profile", board.ids().length === 10 && board.ids().every((id) => !!P(id)), board.ids().join(", "));

  const nsu = P("nsu-medical"), city = P("city-trauma"), kids = P("childrens"), canyon = P("canyon-valley");
  const west = P("west-community"), palisades = P("palisades-medical"), psych = P("behavioral-health");
  const eastgate = P("eastgate-community"), harbor = P("harbor-hospital");

  check("the academic center has the region's burn center", nsu.services.burn && meets(nsu, "burn", "burn") && !city.services.burn && !meets(city, "burn", "burn"));
  check("the burn center is named in its summary", /Burn/.test(profileSummary(nsu)) && !/Burn/.test(profileSummary(west)));
  check("neonatal care differs by hospital", nsu.services.neonatal === 4 && kids.services.neonatal === 4 && city.services.neonatal === 3
    && west.services.neonatal === 0 && meets(nsu, "neonatal", "nicu") && !meets(west, "neonatal", "nicu"));
  check("a Level III NICU does not meet a Level IV need", meets(city, "neonatal", "nicu") && !meets(city, "neonatal", "regional"));
  check("only the children's hospital is pediatric-only", kids.services.pediatricOnly && !city.services.pediatricOnly && !nsu.services.pediatricOnly);
  check("the psychiatric hospital is its own kind", psych.kind === "psychiatric" && psych.services.psychiatric && psych.capacity.edBeds === 0 && psych.capacity.psychBeds > 0);
  check("trauma levels rank as ACS designates them", meets(city, "trauma", "any") && meets(harbor, "trauma", "any") && meets(eastgate, "trauma", "any")
    && !meets(canyon, "trauma", "any") && !meets(palisades, "trauma", "any"));
  check("stroke tiers rank as the stroke center tiers do", palisades.stroke === "thrombectomy-capable" && meets(palisades, "stroke", "thrombectomy")
    && meets(city, "stroke", "thrombectomy") && !meets(west, "stroke", "thrombectomy") && meets(west, "stroke", "ready") && meets(canyon, "stroke", "ready"));
  check("a STEMI need is met only where there is a cath lab", meets(west, "stemi", "pci") && meets(palisades, "stemi", "pci") && !meets(eastgate, "stemi", "pci") && !meets(canyon, "stemi", "pci") && !meets(kids, "stemi", "pci"));
  check("support services follow the designations", nsu.services.or && nsu.services.icu && nsu.services.ct && nsu.services.blood && nsu.services.cathLab
    && !canyon.services.or && !canyon.services.icu && !canyon.services.blood && canyon.services.ct && canyon.services.lab);
  check("helipads are listed where there is one", nsu.services.helipad && city.services.helipad && !west.services.helipad && !canyon.services.helipad
    && /Helipad/.test(profileSummary(city)));
  check("hours: the small hospital's stroke service is daytime only", canyon.hours.stroke?.[0] === 7 && canyon.hours.stroke?.[1] === 19 && Object.keys(west.hours).length === 0);
  check("ambulance doors differ", canyon.access.door === "intercom" && canyon.access.doorHours?.[0] === 7 && west.access.door === "open24" && psych.access.door === "intercom");
  check("the intercom door waits only outside staffed hours", doorWaitS(canyon, 12) === 0 && doorWaitS(canyon, 23) > 0 && doorWaitS(west, 23) === 0 && doorWaitS(psych, 12) > 0);
  check("diversion rules differ", city.diversionPolicy === "specialty-only" && west.diversionPolicy === "standard" && nsu.diversionPolicy === "specialty-only");
  check("a hospital the catalog does not name falls back to its designations", (() => {
    const p = hospitalProfile({ id: "new-hospital", type: "hospital", name: "New Hospital", capabilities: ["trauma", "cardiac"], designations: { traumaLevel: 2, stemi: true, pediatric: true } });
    return p.traumaLevel === 2 && p.stemi && p.services.pediatric && p.services.cathLab && p.capacity.edBeds > 0 && p.diversionPolicy === "standard";
  })());
  check("the slice map's hospital has a profile too", (() => {
    const p = hospitalProfile(SLICE_MAP.buildings.find((b) => b.type === "hospital"));
    return p.id === "slice-hospital" && meets(p, "trauma", "any") && meets(p, "stemi", "pci");
  })());
  check("labels string together for a screen", profileLabels(city).includes("Trauma Level I") && /Comprehensive Stroke/.test(profileSummary(city)) && SERVICE_LABELS.psychiatric === "Psychiatric");
  check("withinHours wraps the clock as a window should", withinHours(null, 3) && withinHours([7, 19], 7) && !withinHours([7, 19], 19) && withinHours([22, 6], 23) && withinHours([22, 6], 5) && !withinHours([22, 6], 12));
  check("a building named in the catalog keeps its name", building("nsu-medical").name === nsu.name);
}

// 2. The board is deterministic and tied to the clock, not to a saved blob.
{
  const b2 = createHospitalBoard(map, { startHour: 14 });
  check("two boards agree at the same time", JSON.stringify(board.statusOf("west-community", 7200)) === JSON.stringify(b2.statusOf("west-community", 7200)));
  const later = createHospitalBoard(map, { startHour: 15 });
  check("status follows the time of day, so two shifts at one clock agree", JSON.stringify(board.statusOf("harbor-hospital", 3600)) === JSON.stringify(later.statusOf("harbor-hospital", 0)));
  check("an unknown hospital has no status", board.statusOf("not-a-hospital", 0) === null);

  const a = board.statusOf("west-community", 0), b = board.statusOf("west-community", 6 * 3600);
  check("the picture changes during a shift", JSON.stringify(a) !== JSON.stringify(b), `load ${a.load} at 14:00, ${b.load} at 20:00`);
  let changes = 0;
  for (let k = 1; k < 96; k++) {
    const x = board.statusOf("west-community", (k - 1) * BUCKET_S), y = board.statusOf("west-community", k * BUCKET_S);
    if (JSON.stringify(x) !== JSON.stringify(y)) changes++;
  }
  check("the status is redrawn bucket by bucket", changes > 40, `${changes} of 95 bucket boundaries changed something`);
}

// 3. Census arithmetic holds at every sample of the day.
{
  let okay = true, checked = 0, sample = null;
  for (const id of board.ids()) {
    for (let m = 0; m < 1440; m += 13) {
      const s = board.statusOf(id, (m - 0) * 60);
      checked++;
      const e = s.ed;
      const good = e.free === e.beds - e.occupied && e.occupied >= 0 && e.occupied <= e.beds && e.boarding >= 0 && e.boarding <= e.occupied
        && e.resusFree >= 0 && e.resusFree <= e.resusTotal && e.nurseFree >= 0 && s.offloadS >= 0
        && ["open", "saturation", "divert"].includes(s.diversion.level) && Array.isArray(s.diversion.reasons)
        && noDash(describeStatus(s));
      if (!good && !sample) sample = { id, m, s };
      okay = okay && good;
    }
  }
  check("every status is internally consistent", okay, sample ? JSON.stringify(sample) : `${checked} samples`);
}

// 4. Crowding by hour, staffing, boarding and offload delay.
{
  const avgLoad = (h) => {
    const vals = board.ids().map((id) => S(id, h)).filter((s) => s.ed.beds > 0).map((s) => s.load);
    return vals.reduce((a, b) => a + b, 0) / vals.length;
  };
  check("the evening is busier than the small hours", avgLoad(18) > avgLoad(4) + 0.25, `18:00 ${avgLoad(18).toFixed(2)} vs 04:00 ${avgLoad(4).toFixed(2)}`);
  const quiet = S("city-trauma", 4), nightStaff = S("west-community", 3).ed.nurses, dayStaff = S("west-community", 12).ed.nurses;
  check("night staffing is leaner than days", P("west-community").capacity.nurses === 9 && nightStaff === 7 && dayStaff === 9, `night ${nightStaff}, day ${dayStaff}`);
  check("a quiet department has beds free and a short offload wait", quiet.ed.free > 0 && quiet.ed.nurseFree > 0 && quiet.offloadS > 0 && quiet.offloadS <= 300, `${quiet.ed.free} free, ${quiet.offloadS} s`);
  let longWait = null, shortWait = null, boarded = 0;
  for (let m = 0; m < 1440; m += 7) {
    const s = board.statusOf("west-community", m * 60);
    if (s.ed.free === 0 && (!longWait || s.offloadS > longWait.offloadS)) longWait = { m, ...s };
    if (!shortWait && s.ed.boarding > 0) shortWait = s;
    if (s.ed.boarding > boarded) boarded = s.ed.boarding;
  }
  check("a full department makes the crew wait on the cot", !!longWait && longWait.offloadS >= OFFLOAD_TARGET_S, longWait ? `${Math.round(longWait.offloadS / 60)} min at minute ${longWait.m}` : "never full");
  check("admitted patients board in the emergency department", !!shortWait && boarded >= 2, `peak ${boarded} boarding`);
  check("a long offload wait comes with crowding, not by itself", (() => {
    for (let m = 0; m < 1440; m += 11) {
      const s = board.statusOf("nsu-medical", m * 60);
      if (s.offloadS > 300 && s.ed.free > 0 && s.ed.nurseFree > 0) return false;
    }
    return true;
  })());
}

// 5. Diversion follows each hospital's own rule.
{
  let divertSeen = 0, badDivert = 0, specialtyDivert = 0;
  for (const id of board.ids()) {
    const p = P(id);
    for (let m = 0; m < 1440; m += 5) {
      const s = board.statusOf(id, m * 60);
      if (s.diversion.level === "divert") {
        divertSeen++;
        // Only a standard-policy ED with nothing left (no bed, no resus bay, load at the top) diverts.
        if (p.diversionPolicy !== "standard" || p.capacity.edBeds === 0 || s.ed.free > 0 || s.ed.resusFree > 0 || s.load < 0.96 || !s.diversion.reasons.length) badDivert++;
      }
      if (s.diversion.level === "saturation" && s.diversion.reasons.length) specialtyDivert++;
    }
  }
  check("regional and safety-net hospitals never close to everyone", !["city-trauma", "nsu-medical", "childrens", "behavioral-health"].some((id) => {
    for (let m = 0; m < 1440; m += 5) if (board.statusOf(id, m * 60).diversion.level === "divert") return true;
    return false;
  }));
  check("some community hospitals do go on diversion, and only when overwhelmed", divertSeen > 0 && badDivert === 0, `${divertSeen} divert samples, ${badDivert} bad`);
  check("saturation carries its reasons", specialtyDivert > 0);
  const sat = [0, 1, 2, 3, 4].map((id) => S(board.ids()[id], 14)).find((s) => s.diversion.level === "saturation");
  check("a crowded status says why in plain words", !!sat && sat.diversion.reasons.length > 0 && noDash(describeStatus(sat)), sat ? describeStatus(sat) : "");
}

// 6. Specialty services close by hours and by short outages.
{
  check("the small hospital's stroke service keeps daytime hours", S("canyon-valley", 12).services.stroke.ok && !S("canyon-valley", 23).services.stroke.ok && S("canyon-valley", 23).services.stroke.code === "hours");
  check("and its ambulance door is on the intercom at night", S("canyon-valley", 12).door.waitS === 0 && S("canyon-valley", 23).door.waitS > 0);
  const closed = S("canyon-valley", 23);
  check("a closed service is described without a dash", /Stroke diverted: Stroke service is open 7:00 to 19:00/.test(describeStatus(closed)) && noDash(describeStatus(closed)), describeStatus(closed));

  let outage = null;
  outer: for (const id of board.ids()) {
    for (let m = 0; m < 1440; m += 5) {
      const s = board.statusOf(id, m * 60);
      for (const [svc, st] of Object.entries(s.services)) if (!st.ok && st.code === "outage") { outage = { id, svc, st, m }; break outer; }
    }
  }
  check("a specialty service does go out for a while", !!outage && outage.st.reason.length > 5 && noDash(outage.st.reason), outage ? `${outage.id} ${outage.svc}: ${outage.st.reason}` : "none in a day");
  check("a service the hospital does not offer is never listed", !("burn" in S("west-community", 12).services) && !("trauma" in S("canyon-valley", 12).services) && "trauma" in S("harbor-hospital", 12).services);
  check("outage rate is a modest share of cycles", OUTAGE_RATE > 0 && OUTAGE_RATE < 0.5, `${OUTAGE_RATE}`);

  const psych = S("behavioral-health", 18);
  check("the psychiatric hospital reports beds, not ED beds", psych.psych && psych.psych.beds === P("behavioral-health").capacity.psychBeds && psych.ed.beds === 0 && psych.psych.free >= 0);
  let full = null;
  for (let m = 0; m < 1440; m += 5) { const s = board.statusOf("behavioral-health", m * 60); if (s.psych.free === 0) { full = s; break; } }
  check("when psychiatric beds run out the service says so", !!full && full.services.psychiatric.ok === false && full.diversion.level !== "open", full ? describeStatus(full) : "never full");
  check("helipads come from the profile", S("nsu-medical", 12).helipad && !S("canyon-valley", 12).helipad);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
