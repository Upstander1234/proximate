// oxygen.js: the oxygen cylinder, its regulator and the three delivery devices. Rules only, no
// rendering and no DOM, so a plain Node check can drive them (src/scripts/verifyOxygen.mjs).
//
// The player picks the cylinder, opens it, sets a flow on the regulator and puts a device on the
// patient's face. Nothing prints a target flow. What the patient breathes follows from the flow,
// the device and the patient's own breathing, and three things can go wrong on their own:
//   * the flow does not fit the device. Under about 5 L/min a simple mask's own dead space is not
//     flushed between breaths and the patient rebreathes it; a non-rebreather whose reservoir
//     collapses on inspiration is drawing room air through its side port and rebreathing the mask.
//   * the non-rebreather goes on the face before the reservoir is filled, so the first breaths
//     come out of an empty bag.
//   * the cylinder runs out. Pressure falls as gas leaves it, and a non-rebreather at 15 L/min
//     empties a D cylinder inside half an hour.
//
// Cylinder factors (liters of gas per psig of gauge pressure) are the standard EMS table: D 0.16,
// E 0.28, M 1.56, G 2.41, H/K 3.14 (AAOS, Emergency Care and Transportation of the Sick and
// Injured; Brady, Emergency Care, oxygen cylinder duration). Aluminum D and E cylinders carry a
// 2015 psi service pressure and are treated here as 2000 psi full. Changing the cylinder at 200
// psi of residual is standard practice, so duration is quoted to that point, not to empty.
//
// Delivered oxygen fractions are the published device ranges: nasal cannula 1 to 6 L/min for
// roughly 24 to 44 percent (the "four percent per liter" approximation, which real measurements
// show varies widely with the patient's own minute ventilation); simple mask 5 to 10 L/min for 35
// to 50 percent; non-rebreather 10 to 15 L/min for a measured 60 to 80 percent rather than the
// often-quoted 100, because of entrainment through the side port and leak at the mask (AARC
// Clinical Practice Guideline, Oxygen Therapy; Egan's Fundamentals of Respiratory Care). Mask and
// reservoir volumes are the real sizes of the parts.
//
// What the patient gets reaches the engine as the oxygen procedure's own FiO2, carried on the dose
// (physio/pk.js reads `fio2` off the dose in place of the procedure's nominal value), plus the
// rebreathed volume as apparatus dead space in series with the patient's own
// (physio/respiratory.js). Nothing here writes a vital.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Liters of gas per psig, by cylinder. */
export const CYLINDER_FACTOR = { D: 0.16, E: 0.28, M: 1.56, G: 2.41, H: 3.14 };
/** Treated as full, in psig. */
export const FULL_PSI = 2000;
/** Change the cylinder at this much residual. */
export const RESIDUAL_PSI = 200;
/** The flows a regulator's dial actually stops at. */
export const FLOW_STEPS = [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 25];

/**
 * Minutes of gas left to the residual line, at this flow. The classic EMS formula:
 * (gauge pressure minus safe residual) times the cylinder factor, divided by the flow.
 */
export function minutesLeft(psi, kind, flowLpm) {
  const f = CYLINDER_FACTOR[kind];
  if (!f || !(flowLpm > 0)) return Infinity;
  return Math.max(0, (psi - RESIDUAL_PSI) * f / flowLpm);
}

/** Liters of gas in the cylinder above the residual line. */
export const litersLeft = (psi, kind) => Math.max(0, (psi - RESIDUAL_PSI) * (CYLINDER_FACTOR[kind] ?? 0));

/** Gauge pressure after `seconds` at `flowLpm`. */
export function drawDown(psi, kind, flowLpm, seconds) {
  const f = CYLINDER_FACTOR[kind];
  if (!f || !(flowLpm > 0)) return psi;
  return Math.max(0, psi - (flowLpm * seconds / 60) / f);
}

/**
 * The three devices. `fio2` is the published range over the device's own flow range; `deadSpaceL`
 * is the gas the patient rebreathes if the fresh flow does not clear it; `reservoirL` is the bag.
 * `proc` names the engine procedure the dose is given as.
 */
export const O2_DEVICES = {
  cannula: { proc: "o2nc", name: "Nasal cannula", minLpm: 1, maxLpm: 6, fio2: [0.24, 0.44], deadSpaceL: 0, reservoirL: 0, flushLpm: 0 },
  mask: { proc: "o2mask", name: "Simple face mask", minLpm: 5, maxLpm: 10, fio2: [0.35, 0.50], deadSpaceL: 0.15, reservoirL: 0, flushLpm: 5 },
  nrb: { proc: "o2nrb", name: "Non-rebreather mask", minLpm: 10, maxLpm: 15, fio2: [0.60, 0.80], deadSpaceL: 0.20, reservoirL: 1.0, flushLpm: 0 },
};

/**
 * A reservoir bag as a volume that fills from the flow and empties into the patient. State is
 * plain data so a check can step it:
 *   { level, drawn, supplied, fresh }
 * `fresh` is the fraction of the last completed breath that came from oxygen rather than from
 * room air through the side port. Call step() every tick; call breath() when an inspiration ends.
 */
export function createReservoir(capacityL = 0) {
  return { level: 0, drawn: 0, supplied: 0, breaths: 0, fresh: capacityL > 0 ? 0 : 1, capacityL };
}

/**
 * One tick of the bag.
 *   flowLpm   what the regulator is passing (0 if the cylinder is shut or empty)
 *   drawLps   how fast the patient is pulling right now, in liters per second (0 between breaths,
 *             and 0 whenever the device is not on the face)
 * Returns the liters of oxygen that reached the patient this tick.
 */
export function stepReservoir(r, dt, { flowLpm = 0, drawLps = 0 } = {}) {
  const fresh = (flowLpm / 60) * dt;
  const need = Math.max(0, drawLps) * dt;
  const direct = Math.min(need, fresh);
  const fromBag = Math.min(r.level, Math.max(0, need - direct));
  r.level = clamp(r.level + (fresh - direct) - fromBag, 0, r.capacityL);
  r.drawn += need;
  r.supplied += direct + fromBag;
  return direct + fromBag;
}

/** Close off a breath: work out what fraction of it was oxygen and start the next one. */
export function reservoirBreath(r) {
  if (r.drawn > 0) { r.fresh = clamp(r.supplied / r.drawn, 0, 1); r.breaths++; }
  r.drawn = 0; r.supplied = 0;
  return r.fresh;
}

/**
 * The fraction of the NEXT breath that will come from oxygen. Before anybody has breathed through
 * the device it is simply how full the bag is, which is what priming fills; after that it is what
 * the last breath measured.
 */
export function freshFraction(r) {
  if (!r || r.capacityL <= 0) return 1;
  return r.breaths > 0 ? r.fresh : clamp(r.level / r.capacityL, 0, 1);
}

/**
 * What the patient is actually breathing.
 *   device     a key of O2_DEVICES
 *   flowLpm    the regulator setting, after the cylinder has had its say (0 when empty)
 *   fresh      the fraction of each breath coming from oxygen rather than entrained room air.
 *              For a reservoir device this is the bag's own measurement; for the others it is 1.
 * Returns { fio2, rebreathedL, collapsed }:
 *   fio2         the fraction of inspired oxygen to hand the engine on the dose
 *   rebreathedL  the device's own dead space that is not being flushed, in liters, which the
 *                engine adds in series with the patient's anatomic dead space
 *   collapsed    the reservoir emptied on this breath, or the mask is not being flushed
 */
export function delivery(device, flowLpm, { fresh = 1 } = {}) {
  const d = O2_DEVICES[device];
  if (!d) throw new Error(`unknown oxygen device: ${device}`);
  const [lo, hi] = d.fio2;
  if (!(flowLpm > 0)) {
    // No gas. A cannula leaves the patient on room air; a mask on the face without flow is a bag
    // of their own exhaled gas held over their nose and mouth.
    return { fio2: 0.21, rebreathedL: d.deadSpaceL, collapsed: d.deadSpaceL > 0 };
  }
  if (d.reservoirL > 0) {
    // Non-rebreather: the bag decides. A full bag through the whole breath is the device's top of
    // range; a bag that runs out part way is diluted in proportion, because the rest of the breath
    // came through the side port.
    const f = clamp(fresh, 0, 1);
    return { fio2: 0.21 + (hi - 0.21) * f, rebreathedL: d.deadSpaceL * (1 - f), collapsed: f < 0.95 };
  }
  // Cannula and simple mask: flow against the device's own range, and against the flow it needs to
  // flush its dead space.
  const span = Math.max(1e-6, d.maxLpm - d.minLpm);
  const base = lo + (hi - lo) * clamp((flowLpm - d.minLpm) / span, 0, 1);
  const flush = d.flushLpm > 0 ? clamp(flowLpm / d.flushLpm, 0, 1) : 1;
  return { fio2: 0.21 + (base - 0.21) * flush, rebreathedL: d.deadSpaceL * (1 - flush), collapsed: flush < 1 };
}

/**
 * The cylinder and regulator as one piece of state the session steps.
 *   kind  a key of CYLINDER_FACTOR
 *   psi   gauge pressure; defaults to full
 */
export function createCylinder(kind = "D", psi = FULL_PSI) {
  return { kind, psi, open: false, flowLpm: 0, step: 0 };
}

/** What the regulator is passing: nothing unless the valve is open and there is gas behind it. */
export const flowing = (c) => (c.open && c.psi > 0 ? FLOW_STEPS[c.step] ?? 0 : 0);

/** Turn the dial. `by` is in detents. */
export function turnFlow(c, by) {
  c.step = clamp(c.step + by, 0, FLOW_STEPS.length - 1);
  c.flowLpm = flowing(c);
  return c.flowLpm;
}

/** One tick of the cylinder: gas leaves it at whatever the regulator is passing. */
export function stepCylinder(c, dt) {
  const f = flowing(c);
  c.flowLpm = f;
  if (f > 0) c.psi = drawDown(c.psi, c.kind, f, dt);
  c.flowLpm = flowing(c);
  return c.flowLpm;
}

/**
 * What the crew actually has to run oxygen from: the cylinder the regulator is on, the spare in the
 * bag, and the onboard cylinder in the ambulance, which is reachable only once the patient is in
 * the back of it. A portable D at 15 L/min lasts a little over nineteen minutes to the residual
 * line, so a long call on a non-rebreather genuinely needs the spare, and the onboard M carries
 * about ten times as much gas as a D, which is why the change on arrival is worth making.
 *
 * Changing it is the real step and the real cost: the regulator comes off the empty cylinder, so
 * nothing is flowing while it is off, the reservoir on a non-rebreather drains into the patient and
 * then collapses, and the fraction the patient is breathing falls to room air. That reaches the
 * engine through the FiO2 and dead space the session already carries on the dose, so a change made
 * too late costs the patient oxygen rather than costing the player a message. The regulator keeps
 * its dial setting across the change, because it is the same regulator, but the new cylinder's
 * valve starts shut: a crew that fits a fresh cylinder and forgets to open it delivers nothing, and
 * the flat bag and the still gauge are the only thing that says so.
 */
export const CHANGE_S = 30;   // seconds to swap the regulator over. A feel setting, no anchor.

export function createOxygenSupply({ portable = "D", spares = ["D"], onboard = "M" } = {}) {
  return {
    inUse: createCylinder(portable, FULL_PSI),
    spares: spares.map((k) => createCylinder(k, FULL_PSI)),
    onboard: onboard ? createCylinder(onboard, FULL_PSI) : null,
    spent: [],
    changing: 0,      // seconds left before the new cylinder is on the regulator
    pending: null,    // the cylinder being fitted
    changes: 0,
  };
}

/** The cylinders that could be fitted right now, newest-looking first. */
export function available(supply, { aboard = false } = {}) {
  const out = supply.spares.filter((c) => c.psi > RESIDUAL_PSI);
  if (aboard && supply.onboard && supply.onboard.psi > RESIDUAL_PSI) out.unshift(supply.onboard);
  return out;
}

/**
 * Start fitting another cylinder. `which` is one of `available()`, or left out for the first of
 * them. Returns the cylinder being fitted, or null if there is nothing to fit or a change is
 * already under way.
 */
export function startChange(supply, which = null, { aboard = false } = {}) {
  if (supply.changing > 0) return null;
  const can = available(supply, { aboard });
  const next = which ?? can[0] ?? null;
  if (!next || !can.includes(next)) return null;
  supply.pending = next;
  supply.changing = CHANGE_S;
  return next;
}

/** What the regulator is passing: nothing at all while it is off the cylinder. */
export const supplyFlow = (supply) => (supply.changing > 0 ? 0 : flowing(supply.inUse));

/**
 * One tick of the whole supply. While a change is running nothing flows; when it finishes, the old
 * cylinder is set aside, the new one is on the regulator with the same dial setting and its valve
 * shut. Returns what the regulator is passing afterward.
 */
export function stepSupply(supply, dt) {
  if (supply.changing > 0) {
    supply.changing = Math.max(0, supply.changing - dt);
    if (supply.changing === 0 && supply.pending) {
      const old = supply.inUse, next = supply.pending;
      supply.spent.push(old);
      supply.spares = supply.spares.filter((c) => c !== next);
      next.step = old.step;     // the same regulator, with the dial where it was
      next.open = false;        // but a fresh cylinder's valve is shut
      next.flowLpm = 0;
      old.open = false; old.flowLpm = 0;
      supply.inUse = next;
      supply.pending = null;
      supply.changes++;
    }
    return 0;
  }
  return stepCylinder(supply.inUse, dt);
}
