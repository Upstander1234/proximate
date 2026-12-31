// verifyApparatusWork.mjs: workable apparatus actions (src/dispatch/fireground/work.js): pump
// engage and discharge, tank water, hose deployment, hydrant supply, ladder raise, and hazmat
// entry with a suit and air supply. Pure state and tick checks.
// node src/scripts/verifyApparatusWork.mjs
import { GPM_TO_LPS } from "../dispatch/fireground/apparatus.js";
import { DEPLOY_S, CHARGE_S, LADDER_RAISE_S, SUIT_S, LADDER_ANGLE_DEG, createWork, tickWork, workFlow, workView, engagePump, disengagePump, deployHose, openLine, closeLine, connectSupply, disconnectSupply, raiseLadder, lowerLadder, donSuit, airOn, airOff, enterHazmat, leaveHazmat, linesFor, chargeSeconds } from "../dispatch/fireground/work.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const near = (a, b, eps = 0.01) => Math.abs(a - b) <= eps;
const first = 150 * GPM_TO_LPS, second = 250 * GPM_TO_LPS;

// 1. Pump engaged and discharged: no flow until the pump runs and a stretched line is opened.
{
  const w = createWork("engine");
  check("a new engine pump is off and no line is deployed or open", !w.pumpOn && w.lines.length === 2 && w.lines.every((l) => !l.deployed && !l.open) && workFlow(w) === 0);
  check("opening a line before it is deployed is refused", openLine(w, 0).ok === false && /not deployed/.test(openLine(w, 0).reason));
  check("stretching the first line starts deployment", deployHose(w, 0).ok && w.lines[0].deployLeftS === DEPLOY_S && !w.lines[0].deployed);
  check("a line being stretched cannot be stretched again", deployHose(w, 0).ok === false);
  tickWork(w, DEPLOY_S - 1);
  check("a line is not ready one second before the stretch time", !w.lines[0].deployed);
  tickWork(w, 1);
  check("after 30 s the line is deployed and charged", w.lines[0].deployed && w.lines[0].deployLeftS === null);
  check("opening a line with the pump off is refused", !openLine(w, 0).ok && /Engage the pump/.test(openLine(w, 0).reason));
  check("engaging the pump succeeds once", engagePump(w).ok && w.pumpOn && engagePump(w).ok === false);
  check("opening the deployed line starts flow at 150 gpm", openLine(w, 0).ok && near(workFlow(w), first), `${workFlow(w).toFixed(2)} L/s`);
  check("the second line needs its own stretch first", !openLine(w, 1).ok);
  deployHose(w, 1); tickWork(w, DEPLOY_S); openLine(w, 1);
  check("two open lines flow 150 + 250 gpm", near(workFlow(w), first + second), `${workFlow(w).toFixed(2)} L/s`);
  check("closing a line stops its flow", closeLine(w, 1).ok && near(workFlow(w), first) && closeLine(w, 1).ok === false);
  check("disengaging the pump closes the open lines and stops flow", disengagePump(w).ok && !w.pumpOn && !w.lines[0].open && workFlow(w) === 0 && disengagePump(w).ok === false);
  const runBefore = w.pumpMinutes;
  tickWork(w, 60);
  check("the pump runs only while engaged", runBefore > 0 && w.pumpMinutes === runBefore);
}

// 2. Tank water runs down with the flow and stops when dry.
{
  const w = createWork("engine");
  const tank = w.tankL;
  check("tank starts full at 500 gal", near(tank, 500 * 3.785412, 0.01) && near(w.tankL / w.tankMaxL, 1));
  engagePump(w); deployHose(w, 0); tickWork(w, DEPLOY_S); openLine(w, 0);
  const before = w.tankL;
  tickWork(w, 10);
  check("10 s of 150 gpm flow takes 10 s times 9.46 L/s from the tank", near(before - w.tankL, first * 10, 0.05), `${(before - w.tankL).toFixed(1)} L used`);
  const dryIn = w.tankL / first;
  tickWork(w, dryIn - 5);
  check("the tank still flows just before it runs dry", workFlow(w) > 0 && w.tankL > 0);
  tickWork(w, 6);
  check("the tank runs dry and the flow stops", w.tankL === 0 && workFlow(w) === 0 && !w.lines[0].open, `${w.tankL.toFixed(2)} L left`);
  check("a dry tank cannot feed a newly opened line", openLine(w, 0).ok === false && /No water/.test(openLine(w, 0).reason));
  check("tank used equals the starting tank", near(w.tankUsedL, tank, 0.05));
}

// 3. Hydrant supply charges after the kind's time, then feeds the lines without draining the tank.
{
  const w = createWork("engine");
  check("an engine's charge time is its 150 s supply time", chargeSeconds("engine") === 150 && w.supply.chargeS === 150);
  check("brush charges in 90 s and a tender in its own time", chargeSeconds("brush") === 90 && chargeSeconds("waterTender") === CHARGE_S);
  check("connecting the supply starts a charge", connectSupply(w).ok && !w.supply.charged && w.supply.chargeLeftS === 150 && connectSupply(w).ok === false);
  tickWork(w, 149);
  check("not charged one second early", !w.supply.charged);
  tickWork(w, 1);
  check("charged after 150 s", w.supply.charged && w.supply.chargeLeftS === null);
  engagePump(w); deployHose(w, 0); tickWork(w, DEPLOY_S); openLine(w, 0);
  const before = w.tankL;
  tickWork(w, 300);
  check("a charged supply feeds the line and the tank stays full", near(workFlow(w), first) && w.tankL === before);
  check("the tank could run completely dry before the supply and still flow once charged", (() => { const t = createWork("brush"); engagePump(t); deployHose(t, 0); tickWork(t, DEPLOY_S); openLine(t, 0); tickWork(t, 10000); const dry = workFlow(t) === 0 && t.tankL === 0; connectSupply(t); tickWork(t, 90); const reopened = openLine(t, 0).ok; return dry && t.supply.charged && reopened && workFlow(t) > 0; })());
  check("disconnecting the supply drops back to the tank", disconnectSupply(w).ok && !w.supply.charged && disconnectSupply(w).ok === false);
}

// 4. Tender pumps through a dump line; rescue has no pump; extra lines per kind.
{
  const t = createWork("waterTender");
  check("a tender has a 250 gpm dump line and a pump", linesFor("waterTender").length === 1 && linesFor("waterTender")[0].gpm === 250 && engagePump(t).ok);
  const r = createWork("rescue");
  check("a rescue has no lines, no pump and cannot connect a supply", r.lines.length === 0 && !engagePump(r).ok && /no pump/.test(engagePump(r).reason) && !connectSupply(r).ok);
  const h = createWork("hazmat");
  check("a hazmat unit has no pump or lines", h.lines.length === 0 && !engagePump(h).ok);
  const b = createWork("brush");
  check("a brush truck has one forestry line at 50 gpm", b.lines.length === 1 && b.lines[0].gpm === 50);
}

// 5. Aerial ladder: only the ladder truck, raises over 45 s to working angle, lowers back.
{
  const w = createWork("ladder");
  check("a ladder truck has the aerial available", w.ladder.available && !w.ladder.raised && w.ladder.angleDeg === 0);
  check("raising succeeds once and angles start at zero", raiseLadder(w).ok && w.ladder.raiseLeftS === LADDER_RAISE_S && raiseLadder(w).ok === false);
  tickWork(w, LADDER_RAISE_S / 2);
  check("halfway up the aerial is partway and not yet raised", !w.ladder.raised && w.ladder.angleDeg > 0 && w.ladder.angleDeg < LADDER_ANGLE_DEG, `${w.ladder.angleDeg.toFixed(1)} deg`);
  tickWork(w, LADDER_RAISE_S / 2);
  check("after 45 s the aerial is raised to 70 degrees", w.ladder.raised && w.ladder.angleDeg === LADDER_ANGLE_DEG && w.ladder.raiseLeftS === null);
  check("lowering brings it back down", lowerLadder(w).ok && !w.ladder.raised && w.ladder.angleDeg === 0 && lowerLadder(w).ok === false);
  check("an engine and a rescue have no aerial", !raiseLadder(createWork("engine")).ok && !createWork("rescue").ladder.available);
}

// 6. Hazmat entry needs a suit and a running air supply, and air runs out.
{
  const w = createWork("hazmat");
  check("a hazmat unit carries suits and 30 minute air", w.hazmat.available && w.hazmat.airMinutes === 30 && w.hazmat.airFraction === 1);
  check("entry without a suit is refused", !enterHazmat(w).ok && /suit is required/.test(enterHazmat(w).reason));
  check("air cannot be turned on before the suit is on", !airOn(w).ok && /suit on first/.test(airOn(w).reason));
  check("donning the suit starts and takes 30 s", donSuit(w).ok && w.hazmat.suitLeftS === SUIT_S && donSuit(w).ok === false);
  tickWork(w, SUIT_S);
  check("after 30 s the suit is on", w.hazmat.suitDone && w.hazmat.suitLeftS === null);
  check("entry with the suit but no air is refused", !enterHazmat(w).ok && /air supply must be on/.test(enterHazmat(w).reason));
  check("turning air on succeeds once", airOn(w).ok && w.hazmat.airOn && airOn(w).ok === false);
  check("entry with suit and air succeeds once", enterHazmat(w).ok && w.hazmat.entered && enterHazmat(w).ok === false);
  tickWork(w, 600);
  check("10 minutes of air leaves two thirds of the cylinder", near(w.hazmat.airFraction, 2 / 3, 0.005) && w.hazmat.airOn && w.hazmat.entered, `${w.hazmat.airFraction.toFixed(3)}`);
  tickWork(w, 1200);
  check("after 30 minutes the air is out, the crew is out and the air supply is off", w.hazmat.airFraction === 0 && !w.hazmat.airOn && !w.hazmat.entered);
  check("an empty cylinder cannot be switched on or entered", !airOn(w).ok && !enterHazmat(w).ok);
  const w2 = createWork("hazmat");
  donSuit(w2); tickWork(w2, SUIT_S); airOn(w2); enterHazmat(w2);
  check("air can be switched off and the crew leaves", airOff(w2).ok && !w2.hazmat.airOn && leaveHazmat(w2).ok && !w2.hazmat.entered && airOff(w2).ok === false && leaveHazmat(w2).ok === false);
  check("an engine carries no suits and cannot enter", !donSuit(createWork("engine")).ok && !enterHazmat(createWork("engine")).ok);
}

// 7. View for the UI reports plain numbers.
{
  const w = createWork("engine");
  engagePump(w); deployHose(w, 0); tickWork(w, DEPLOY_S); openLine(w, 0); tickWork(w, 5);
  const v = workView(w);
  check("view shows pump, tank, flow, lines and supply", v.pumpOn && v.tankL < v.tankMaxL && v.tankFraction < 1 && v.lps > 9 && v.lines[0].deployed && v.lines[0].open && v.supply.connected === false);
  check("view is JSON-safe", JSON.parse(JSON.stringify(v)).lps === v.lps && workView(null) === null);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
