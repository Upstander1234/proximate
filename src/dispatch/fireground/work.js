// work.js: the work a fire apparatus can do on a scene, as plain state and functions.
// Pump engaged and discharging, tank water that runs down, hose stretched and opened, a supply
// line to a hydrant that charges, an aerial ladder raised, and a hazmat entry that needs a suit and
// air supply. Pure: no dispatch, no DOM, no clock of its own. The caller passes dt to tickWork.
// [G] every time and threshold below is a game setting unless marked [A].
import { APPARATUS, GPM_TO_LPS } from "./apparatus.js";
import { roleForKind, resolveKind } from "./roles.js";

export const DEPLOY_S = 30;     // [G] stretch and charge one handline
export const CHARGE_S = 90;     // [G] connect a supply line and charge it (per kind below)
export const LADDER_RAISE_S = 45; // [G] raise the aerial to working angle
export const SUIT_S = 30;       // [G] don the chemical suit and check the seal
export const LADDER_ANGLE_DEG = 70; // [G] working angle of the aerial

/** Lines a kind can discharge. Pumping kinds use apparatus.js; a tender has one dump line. */
export function linesFor(kind) {
  const k = resolveKind(kind);
  if (!k) return [];
  if (APPARATUS[k]) return APPARATUS[k].lines.map((l) => ({ name: l.name, gpm: l.gpm }));
  if (k === "waterTender") return [{ name: "Tender dump line", gpm: 250 }];
  return [];
}

/** Seconds to charge a supply line: the kind's own supplyS, or CHARGE_S. */
export function chargeSeconds(kind) {
  const k = resolveKind(kind);
  return APPARATUS[k]?.supplyS ?? CHARGE_S;
}

const hasPump = (kind) => linesFor(kind).length > 0;

export function createWork(kind, { tankL = null } = {}) {
  const k = resolveKind(kind), role = roleForKind(kind);
  if (!role) return null;
  const lines = linesFor(k).map((l) => ({ ...l, deployed: false, deployLeftS: null, open: false }));
  const tankMaxL = tankL ?? role.capacity.waterL ?? 0;
  return {
    kind: k,
    tankL: tankMaxL, tankMaxL, tankUsedL: 0,
    pumpOn: false, pumpRunS: 0, pumpMinutes: 0,
    lines,
    supply: { connected: false, chargeLeftS: null, chargeS: chargeSeconds(k), charged: false, said: false },
    ladder: { available: k === "truck", raised: false, raiseLeftS: null, angleDeg: 0, said: false },
    hazmat: {
      available: k === "hazmat", suitDone: false, suitLeftS: null, airOn: false,
      airMinutes: role.capacity.airMinutes ?? 30, airFraction: 1, entered: false,
    },
    notes: [],
  };
}

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (reason) => ({ ok: false, reason });

/** Engage the pump. Needs a pump; lines can only be opened while it runs. */
export function engagePump(w) {
  if (!w || !hasPump(w.kind)) return no("This apparatus has no pump.");
  if (w.pumpOn) return no("The pump is already engaged.");
  w.pumpOn = true;
  return ok();
}

export function disengagePump(w) {
  if (!w?.pumpOn) return no("The pump is not engaged.");
  w.pumpOn = false;
  for (const l of w.lines) l.open = false;
  return ok();
}

/** Start stretching a line to the fire. It is usable once it has been stretched and charged. */
export function deployHose(w, index = 0) {
  const l = w?.lines?.[index];
  if (!l) return no("This apparatus has no such line.");
  if (l.deployed || l.deployLeftS != null) return no("That line is already deployed.");
  l.deployLeftS = DEPLOY_S;
  return ok({ line: l });
}

/** Open a deployed line. Water only flows with the pump running and water in the tank or supply. */
export function openLine(w, index = 0) {
  const l = w?.lines?.[index];
  if (!l) return no("This apparatus has no such line.");
  if (l.open) return no("That line is already open.");
  if (!l.deployed) return no("That line is not deployed yet.");
  if (!w.pumpOn) return no("Engage the pump first.");
  if (!(w.supply.charged || w.tankL > 0)) return no("No water: the tank is dry and no supply is charged.");
  l.open = true;
  return ok({ line: l });
}

export function closeLine(w, index = 0) {
  const l = w?.lines?.[index];
  if (!l || !l.open) return no("That line is not open.");
  l.open = false;
  return ok({ line: l });
}

/** Start a supply line to a hydrant. It is charged after chargeSeconds(kind). */
export function connectSupply(w, chargeS = null) {
  if (!w || !hasPump(w.kind)) return no("This apparatus cannot take a hydrant supply.");
  if (w.supply.charged || w.supply.chargeLeftS != null) return no("The supply line is already connected.");
  w.supply.connected = true;
  w.supply.chargeLeftS = chargeS ?? w.supply.chargeS;
  w.supply.chargeS = w.supply.chargeLeftS;
  return ok({ seconds: w.supply.chargeLeftS });
}

export function disconnectSupply(w) {
  if (!w?.supply?.connected) return no("No supply line is connected.");
  w.supply.connected = false; w.supply.chargeLeftS = null; w.supply.charged = false;
  return ok();
}

/** Raise the aerial ladder (ladder kind only). It reaches working angle after LADDER_RAISE_S. */
export function raiseLadder(w) {
  if (!w?.ladder?.available) return no("This apparatus has no aerial ladder.");
  if (w.ladder.raised || w.ladder.raiseLeftS != null) return no("The aerial is already raised or raising.");
  w.ladder.raiseLeftS = LADDER_RAISE_S;
  return ok();
}

export function lowerLadder(w) {
  if (!w?.ladder?.available || (!w.ladder.raised && w.ladder.raiseLeftS == null)) return no("The aerial is not raised.");
  w.ladder.raised = false; w.ladder.raiseLeftS = null; w.ladder.angleDeg = 0; w.ladder.said = false;
  return ok();
}

/** Don the chemical suit (hazmat kind only). */
export function donSuit(w) {
  if (!w?.hazmat?.available) return no("This apparatus carries no chemical suits.");
  if (w.hazmat.suitDone || w.hazmat.suitLeftS != null) return no("The suit is already on.");
  w.hazmat.suitLeftS = SUIT_S;
  return ok();
}

/** Turn on the air supply. Needs the suit on and air in the cylinder. */
export function airOn(w) {
  if (!w?.hazmat?.available) return no("This apparatus carries no breathing air.");
  if (!w.hazmat.suitDone) return no("Put the chemical suit on first.");
  if (w.hazmat.airOn) return no("The air supply is already on.");
  if (w.hazmat.airFraction <= 0) return no("The air cylinder is empty.");
  w.hazmat.airOn = true;
  return ok();
}

export function airOff(w) {
  if (!w?.hazmat?.airOn) return no("The air supply is not on.");
  w.hazmat.airOn = false;
  return ok();
}

/** Enter the hot zone. Needs the suit on and the air supply running with air left. */
export function enterHazmat(w) {
  const h = w?.hazmat;
  if (!h?.available) return no("This apparatus is not a hazmat unit.");
  if (h.entered) return no("The crew is already inside.");
  if (!h.suitDone) return no("A chemical suit is required to enter.");
  if (!h.airOn) return no("The air supply must be on to enter.");
  if (h.airFraction <= 0) return no("No air left in the cylinder.");
  h.entered = true;
  return ok();
}

export function leaveHazmat(w) {
  if (!w?.hazmat?.entered) return no("The crew is not inside.");
  w.hazmat.entered = false;
  return ok();
}

/** L/s through the open lines right now: only with the pump on and water to push. */
export function workFlow(w) {
  if (!w || !w.pumpOn) return 0;
  if (!(w.supply.charged || w.tankL > 0)) return 0;
  let lps = 0;
  for (const l of w.lines) if (l.open && l.deployed) lps += l.gpm * GPM_TO_LPS;
  return lps;
}

/** Advance every timed action and drain the tank and air cylinder by dt seconds. */
export function tickWork(w, dt) {
  if (!w || !(dt > 0)) return w;
  for (const l of w.lines) {
    if (l.deployLeftS != null) {
      l.deployLeftS = Math.max(0, l.deployLeftS - dt);
      if (l.deployLeftS === 0) { l.deployed = true; l.deployLeftS = null; }
    }
  }
  const sup = w.supply;
  if (sup.chargeLeftS != null) {
    sup.chargeLeftS = Math.max(0, sup.chargeLeftS - dt);
    if (sup.chargeLeftS === 0) { sup.chargeLeftS = null; sup.charged = true; }
  }
  const lad = w.ladder;
  if (lad.raiseLeftS != null) {
    lad.raiseLeftS = Math.max(0, lad.raiseLeftS - dt);
    lad.angleDeg = LADDER_ANGLE_DEG * (1 - lad.raiseLeftS / LADDER_RAISE_S);
    if (lad.raiseLeftS === 0) { lad.raised = true; lad.raiseLeftS = null; lad.angleDeg = LADDER_ANGLE_DEG; }
  }
  const haz = w.hazmat;
  if (haz.suitLeftS != null) {
    haz.suitLeftS = Math.max(0, haz.suitLeftS - dt);
    if (haz.suitLeftS === 0) { haz.suitDone = true; haz.suitLeftS = null; }
  }
  if (w.pumpOn) { w.pumpRunS += dt; w.pumpMinutes = w.pumpRunS / 60; }
  const lps = workFlow(w);
  if (lps > 0 && !w.supply.charged) {
    // On tank water: the tank drains at the flow of the open lines. A dry tank stops the flow.
    const use = Math.min(w.tankL, lps * dt);
    w.tankL -= use;
    w.tankUsedL += use;
    if (w.tankL <= 1e-9) {
      w.tankL = 0;
      for (const l of w.lines) l.open = false;
    }
  }
  if (haz.airOn) {
    haz.airFraction = Math.max(0, haz.airFraction - dt / (haz.airMinutes * 60));
    if (haz.airFraction <= 1e-9) { haz.airFraction = 0; haz.airOn = false; haz.entered = false; }
  }
  return w;
}

/** Plain view of the work state for the UI and status(). */
export function workView(w) {
  if (!w) return null;
  return {
    kind: w.kind, pumpOn: w.pumpOn, pumpMinutes: Math.round(w.pumpMinutes * 100) / 100,
    tankL: Math.round(w.tankL), tankMaxL: Math.round(w.tankMaxL), tankFraction: w.tankMaxL ? Number((w.tankL / w.tankMaxL).toFixed(3)) : 0,
    lps: Number(workFlow(w).toFixed(3)),
    lines: w.lines.map((l) => ({ name: l.name, gpm: l.gpm, deployed: l.deployed, open: l.open, deploying: l.deployLeftS != null })),
    supply: { connected: w.supply.connected, charged: w.supply.charged, charging: w.supply.chargeLeftS != null, chargeLeftS: w.supply.chargeLeftS ?? 0 },
    ladder: { available: w.ladder.available, raised: w.ladder.raised, raising: w.ladder.raiseLeftS != null, angleDeg: Math.round(w.ladder.angleDeg) },
    hazmat: {
      available: w.hazmat.available, suitDone: w.hazmat.suitDone, donning: w.hazmat.suitLeftS != null, airOn: w.hazmat.airOn,
      airFraction: Number(w.hazmat.airFraction.toFixed(3)), airMinutesLeft: Math.round(w.hazmat.airFraction * w.hazmat.airMinutes * 10) / 10, entered: w.hazmat.entered,
    },
  };
}
