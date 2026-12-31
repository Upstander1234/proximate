// kit.js: the IV fluid line as state and rules, with no renderer attached. Every step the player
// does (spike a bag, squeeze and release the drip chamber, prime the line, clear the bubbles, hang
// the bag, attach the line, open the roller clamp, set the drip by the drops counted, squeeze or
// deflate the pressure bag, take the line down) is checked against the rules below. Every refusal
// comes back as { ok: false, why } with a plain sentence the player can read, and nothing changes.
//
// Rules:
//   - a bag is spiked before anything else
//   - the drip chamber is squeezed and released before the line is primed
//   - priming leaves one bubble in the line; it is cleared before the line is attached
//   - the bag is hung at least a meter above the patient before the line is attached
//   - the drip is set only on a primed, bubble-free line attached to the patient, with the clamp open,
//     and only from a count of drops over a number of seconds
//   - the pressure bag is squeezed only on a running line with the roller clamp open, and it is
//     deflated by opening its valve
//   - taking the line down puts every part back to its clean state
//
// Pure: no Babylon and no protected imports.
import {
  FLUID_BAGS, FLUID_BAG_IDS, DRIP_FACTOR, PRESSURE_BAG, TUBING, fluidBagName,
} from "./devices.js";

const no = (why) => ({ ok: false, why });
const yes = () => ({ ok: true, why: "" });
const round1 = (n) => Math.round(n * 10) / 10;

/** The clean state of a line that is not set up. */
export function initialFluidState() {
  return {
    bagId: null,        // which bag is spiked, or null
    spiked: false,      // the spike is in the bag
    chamber: "empty",   // "empty" or "filled"
    primed: false,      // fluid has run down the tubing
    bubbles: 0,         // air left in the line after priming
    hung: false,        // the bag is hung above the patient
    heightM: 0,         // how high the bag hangs, meters
    attached: false,    // the tubing is connected to the patient
    clamp: "closed",    // "closed" or "open"
    dropsPerMinute: 0,  // the set drip rate, as counted
    rateSet: false,     // a drip rate has been set
    pressure: "deflated", // "deflated" or "inflated"
    pressureMmHg: 0,    // the pressure bag's gauge
  };
}

/**
 * One IV fluid line. Options:
 *   record(kind, extra)  the call's record (sceneUi.record), called on every real change
 *   note(text)           a line for the feed
 *   now()                the call's clock, for the panel's history
 */
export function createFluidKit({ record = () => {}, note = () => {}, now = () => 0 } = {}) {
  const state = initialFluidState();
  const history = [];

  const bag = () => (state.bagId ? FLUID_BAGS[state.bagId] : null);
  const flowing = () => state.spiked && state.primed && state.bubbles === 0 && state.attached && state.clamp === "open";
  const mlPerHour = () => (state.rateSet ? Math.round((state.dropsPerMinute / DRIP_FACTOR) * 60) : null);

  function log(extra, text) {
    record("fluids", extra);
    history.push({ t: now(), ...extra, text });
    if (history.length > 40) history.shift();
  }

  /** Checks one operation. `dry: true` only checks; otherwise it changes state and records it. */
  function perform(name, opts = {}, dry = false) {
    switch (name) {
      case "spike": {
        const id = opts.bagId;
        if (!FLUID_BAGS[id]) return no("No such fluid bag.");
        if (state.spiked) return no("A fluid bag is already spiked.");
        if (!dry) {
          state.bagId = id;
          state.spiked = true;
          log({ action: "spike", bag: id, name: fluidBagName(id) }, `You spike the ${fluidBagName(id)} bag.`);
          note(`The ${fluidBagName(id)} bag is spiked.`);
        }
        return yes();
      }
      case "chamber": {
        if (!state.spiked) return no("Spike the fluid bag first.");
        if (state.chamber === "filled") return no("The drip chamber is already full.");
        if (state.clamp === "open") return no("Close the roller clamp before you squeeze the drip chamber.");
        if (!dry) {
          state.chamber = "filled";
          log({ action: "chamber" }, "You squeeze and release the drip chamber.");
          note("The drip chamber fills to the fill line.");
        }
        return yes();
      }
      case "prime": {
        if (!state.spiked) return no("Spike the fluid bag first.");
        if (state.chamber !== "filled") return no("Squeeze and release the drip chamber first.");
        if (state.primed) return no("The IV line is already primed.");
        if (!dry) {
          state.primed = true;
          state.bubbles = 1;
          log({ action: "prime" }, "You prime the IV line.");
          note("Fluid runs down the tubing. One bubble is left in the line.");
        }
        return yes();
      }
      case "clear": {
        if (!state.spiked) return no("Spike the fluid bag first.");
        if (!state.primed) return no("Prime the IV line first.");
        if (state.bubbles === 0) return no("There are no bubbles in the line.");
        if (!dry) {
          state.bubbles = 0;
          log({ action: "clear" }, "You tap the tubing and clear the bubbles out of the line.");
          note("The bubbles clear and the line runs with no air in it.");
        }
        return yes();
      }
      case "hang": {
        if (!state.spiked) return no("Spike the fluid bag first.");
        if (state.hung) return no("The fluid bag is already hanging.");
        const h = opts.heightM == null ? 1.8 : Number(opts.heightM);
        if (!Number.isFinite(h) || h < 1) return no("Hang the bag at least a meter above the patient.");
        if (!dry) {
          state.hung = true;
          state.heightM = round1(h);
          log({ action: "hang", heightM: state.heightM }, `You hang the bag at ${state.heightM} meters.`);
          note(`The bag hangs at ${state.heightM} meters above the patient.`);
        }
        return yes();
      }
      case "attach": {
        if (!state.spiked) return no("Spike the fluid bag first.");
        if (!state.primed) return no("Prime the IV line before you attach it to the patient.");
        if (state.bubbles > 0) return no("Clear the bubbles out of the line before you attach it.");
        if (!state.hung) return no("Hang the fluid bag before you attach the line.");
        if (state.attached) return no("The IV line is already attached to the patient.");
        if (!dry) {
          state.attached = true;
          log({ action: "attach", bag: state.bagId }, "You attach the IV line to the patient.");
          note("The IV line is connected to the patient.");
        }
        return yes();
      }
      case "open": {
        if (!state.spiked) return no("Spike the fluid bag first.");
        if (!state.primed) return no("Prime the IV line first.");
        if (state.bubbles > 0) return no("Clear the bubbles out of the line before you open the roller clamp.");
        if (!state.attached) return no("Attach the IV line to the patient before you open the roller clamp.");
        if (state.clamp === "open") return no("The roller clamp is already open.");
        if (!dry) {
          state.clamp = "open";
          log({ action: "clamp", open: true }, "You open the roller clamp.");
          note("The roller clamp is open.");
        }
        return yes();
      }
      case "close": {
        if (state.clamp === "closed") return no("The roller clamp is already closed.");
        if (!dry) {
          state.clamp = "closed";
          log({ action: "clamp", open: false }, "You close the roller clamp.");
          note("The roller clamp is closed and the drip stops.");
        }
        return yes();
      }
      case "drip": {
        if (!state.spiked) return no("Spike the fluid bag first.");
        if (!state.primed) return no("Prime the IV line before you set the drip.");
        if (state.bubbles > 0) return no("Clear the bubbles out of the line before you set the drip.");
        if (!state.attached) return no("Attach the IV line to the patient before you set the drip.");
        if (state.clamp !== "open") return no("Open the roller clamp before you set the drip.");
        const drops = Number(opts.drops), seconds = Number(opts.seconds);
        if (!Number.isFinite(drops) || !Number.isFinite(seconds) || drops <= 0 || seconds <= 0) {
          return no("Count the drops for a few seconds first.");
        }
        const rate = Math.round((drops * 60) / seconds);
        if (rate < 1 || rate > 400) return no("That is not a drip rate you can count.");
        if (!dry) {
          const ml = Math.round((rate / DRIP_FACTOR) * 60);
          state.dropsPerMinute = rate;
          state.rateSet = true;
          log({ action: "drip", dropsPerMinute: rate, drops, seconds, mlPerHour: ml },
            `You count ${drops} drops in ${seconds} seconds and set the drip at ${rate} drops a minute.`);
          note(`The drip runs at ${rate} drops a minute (${ml} mL an hour).`);
        }
        return yes();
      }
      case "pressureOn": {
        if (!state.spiked) return no("Spike the fluid bag first.");
        if (!state.primed) return no("Prime the IV line before you squeeze the pressure bag.");
        if (state.bubbles > 0) return no("Clear the bubbles out of the line before you squeeze the pressure bag.");
        if (!state.hung) return no("Hang the fluid bag before you squeeze the pressure bag.");
        if (!state.attached) return no("Attach the IV line to the patient before you squeeze the pressure bag.");
        if (state.clamp !== "open") return no("Open the roller clamp before you squeeze the pressure bag.");
        if (state.pressure === "inflated") return no("The pressure bag is already inflated.");
        if (!dry) {
          state.pressure = "inflated";
          state.pressureMmHg = PRESSURE_BAG.targetMmHg;
          log({ action: "pressure", on: true, mmHg: state.pressureMmHg },
            `You squeeze the pressure bag to ${state.pressureMmHg} mmHg.`);
          note(`The pressure bag is inflated to ${state.pressureMmHg} mmHg.`);
        }
        return yes();
      }
      case "pressureOff": {
        if (state.pressure !== "inflated") return no("The pressure bag is already deflated.");
        if (!dry) {
          state.pressure = "deflated";
          state.pressureMmHg = 0;
          log({ action: "pressure", on: false }, "You open the valve and deflate the pressure bag.");
          note("The pressure bag deflates.");
        }
        return yes();
      }
      case "take_down": {
        const setup = state.spiked || state.primed || state.attached || state.hung
          || state.chamber !== "empty" || state.pressure === "inflated";
        if (!setup) return no("The IV line is not set up.");
        if (!dry) {
          const name = state.bagId ? fluidBagName(state.bagId) : null;
          Object.assign(state, initialFluidState());
          log({ action: "takeDown", bag: name }, "You take the IV line down.");
          note("You take the IV line down. The line is clear.");
        }
        return yes();
      }
      default: return no(`${name} is not an IV line action.`);
    }
  }

  // ---- operating rules exposed by name ------------------------------------------------
  const spikeBag = (bagId) => perform("spike", { bagId });
  const primeChamber = () => perform("chamber");
  const primeLine = () => perform("prime");
  const clearBubbles = () => perform("clear");
  const hangBag = (heightM = 1.8) => perform("hang", { heightM });
  const attachLine = () => perform("attach");
  const openClamp = () => perform("open");
  const closeClamp = () => perform("close");
  const countDrops = (opts = {}) => perform("drip", opts);
  const inflatePressureBag = () => perform("pressureOn");
  const deflatePressureBag = () => perform("pressureOff");
  const takeDown = () => perform("take_down");
  /** Put the state machine back to a clean line without recording anything. */
  const reset = () => { Object.assign(state, initialFluidState()); return yes(); };

  /** One line of state for the panel and the ring caption. part: "bag", "line" or "pressure". */
  function status(part) {
    if (part === "bag") {
      if (!state.spiked) return "Fluid bag: none spiked, in the ambulance.";
      return `Fluid bag: ${FLUID_BAGS[state.bagId].name}, ${state.hung ? `hanging at ${state.heightM} meters` : "not hung"}.`;
    }
    if (part === "line") {
      if (!state.spiked) return "Line: not set up.";
      const bits = [`drip chamber ${state.chamber === "filled" ? "filled" : "empty"}`];
      bits.push(state.primed ? "primed" : "not primed");
      if (state.primed) bits.push(state.bubbles > 0 ? `${state.bubbles} bubble${state.bubbles === 1 ? "" : "s"} in the line` : "no bubbles");
      bits.push(state.hung ? "bag hung" : "bag not hung");
      bits.push(state.attached ? "attached to the patient" : "not attached");
      bits.push(state.clamp === "open" ? "roller clamp open" : "roller clamp closed");
      if (state.rateSet) {
        bits.push(`set at ${state.dropsPerMinute} drops a minute (${mlPerHour()} mL an hour)${flowing() ? ", running" : ", not running"}`);
      }
      return `Line: ${bits.join(", ")}.`;
    }
    if (part === "pressure") {
      return `Pressure bag: ${state.pressure === "inflated" ? `inflated to ${state.pressureMmHg} mmHg` : "deflated"}.`;
    }
    return "";
  }

  /** One stock row's state in the panel: where one bag, the tubing or the pressure bag is now. */
  function itemStatus(id) {
    if (FLUID_BAGS[id]) {
      if (state.bagId === id && state.spiked) return state.hung ? `spiked, hanging at ${state.heightM} meters` : "spiked, not hung";
      return "in the ambulance";
    }
    if (id === TUBING.id) {
      if (state.attached) return "attached to the patient";
      if (state.spiked) return "spiked on the bag";
      return "in the ambulance";
    }
    if (id === PRESSURE_BAG.id) {
      return state.pressure === "inflated" ? `inflated to ${state.pressureMmHg} mmHg` : "deflated";
    }
    return "";
  }

  const A = (id, label, can, run) => {
    const r = can();
    const out = { id, label, run: () => { const res = run(); if (!res.ok && res.why) note(res.why); return res; } };
    if (!r.ok) { out.disabled = true; out.reason = r.why; }
    return out;
  };

  /** Actions for the patient ring and the workstation panel, with plain labels and live state. */
  function actions() {
    const out = [];
    if (!state.spiked) {
      for (const id of FLUID_BAG_IDS) {
        out.push(A(`fluid_bag_${id}`, `Spike the ${FLUID_BAGS[id].short} bag`,
          () => perform("spike", { bagId: id }, true), () => spikeBag(id)));
      }
      return out;
    }
    if (state.chamber !== "filled") out.push(A("fluid_chamber", "Squeeze and release the drip chamber", () => perform("chamber", {}, true), primeChamber));
    if (!state.primed) out.push(A("fluid_prime", "Prime the line", () => perform("prime", {}, true), primeLine));
    else if (state.bubbles > 0) out.push(A("fluid_clear", "Clear the bubbles", () => perform("clear", {}, true), clearBubbles));
    if (!state.hung) out.push(A("fluid_hang", "Hang the bag at 1.8 meters", () => perform("hang", {}, true), () => hangBag()));
    if (!state.attached) out.push(A("fluid_attach", "Attach the line to the patient", () => perform("attach", {}, true), attachLine));
    if (state.clamp === "closed") out.push(A("fluid_clamp_open", "Open the roller clamp", () => perform("open", {}, true), openClamp));
    else out.push(A("fluid_clamp_close", "Close the roller clamp", () => perform("close", {}, true), closeClamp));
    if (state.pressure === "deflated") out.push(A("fluid_pressure_on", "Squeeze the pressure bag", () => perform("pressureOn", {}, true), inflatePressureBag));
    else out.push(A("fluid_pressure_off", "Deflate the pressure bag", () => perform("pressureOff", {}, true), deflatePressureBag));
    out.push(A("fluid_take_down", "Take the IV line down", () => perform("take_down", {}, true), takeDown));
    return out;
  }

  return {
    state,
    history,
    bag,
    flowing,
    mlPerHour,
    spikeBag, primeChamber, primeLine, clearBubbles, hangBag, attachLine, openClamp, closeClamp,
    countDrops, inflatePressureBag, deflatePressureBag, takeDown, reset,
    canSetDrip: () => perform("drip", { drops: 1, seconds: 15 }, true),
    status, itemStatus, actions,
  };
}
