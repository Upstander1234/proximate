// kit.js: the extrication devices as state and rules, with no renderer attached, in the same
// shape as src/sim3d/equipment/stretcher.js. Every apply, strap, vacuum draw, latch and removal
// is checked against the rules below, and every refusal comes back as { ok: false, why } with a
// plain sentence the player can read. Nothing changes on a refusal.
//
// Rules:
//   - a vacuum mattress is soft with the valve open and rigid only after the air is drawn out
//   - a scoop stretcher splits before it slides under, and latches after
//   - head blocks go on only on a board or a scoop
//   - straps are counted per device (chest, hips, legs)
//   - the KED goes on a seated patient, with its collar and its own straps
//   - only one support device is on a patient at a time
//   - a device on a patient blocks moves that need the patient free; removing it restores that
//
// Pure: no Babylon and no protected imports.
import {
  DEVICES, DEVICE_IDS, STRAP_ORDER, STRAP_NAME, STRAPPED_DEVICES, SUPPORT_DEVICES,
  PATIENT_MOVES, deviceName, shortName,
} from "./devices.js";

const no = (why) => ({ ok: false, why });
const yes = () => ({ ok: true, why: "" });
const blankStraps = () => Object.fromEntries(STRAP_ORDER.map((s) => [s, false]));
const listNames = (ids) => ids.map((id) => deviceName(id).toLowerCase()).join(" and ");
const isLying = (p) => p === "supine" || p === "left" || p === "right";

/**
 * One patient's extrication kit. Options:
 *   patientPosition  "supine" (default) or "sitting"; the KED needs sitting
 *   record(kind, extra)  the call's record (sceneUi.record), called on every real change
 *   note(text)           a line for the feed
 *   now()                the call's clock, for the panel's history
 */
export function createExtricationKit({ patientPosition = "supine", record = () => {}, note = () => {}, now = () => 0 } = {}) {
  const state = {
    patientPosition,
    scoop: { where: "stowed", x: 0, y: 0, z: 0, yaw: 0, split: false, under: false, latched: false },
    board: { where: "stowed", x: 0, y: 0, z: 0, yaw: 0, applied: false },
    headBlocks: { where: "stowed", x: 0, y: 0, z: 0, yaw: 0, applied: false, strapped: false },
    straps: { where: "stowed", x: 0, y: 0, z: 0, yaw: 0,
      fitted: Object.fromEntries(STRAPPED_DEVICES.map((d) => [d, blankStraps()])) },
    vacuum: { where: "stowed", x: 0, y: 0, z: 0, yaw: 0, applied: false, valve: "open", rigid: false },
    ked: { where: "stowed", x: 0, y: 0, z: 0, yaw: 0, applied: false, collar: false, straps: blankStraps() },
  };
  const history = [];
  // How many rescuers the panel and ring assume are present when picking a device up. The scene
  // sets it from who is on scene; by default one, which is why the scoop refuses until two.
  let peopleForCheck = 1;

  const onPatient = (id) => {
    switch (id) {
      case "scoop": return state.scoop.under || state.scoop.latched;
      case "board": return state.board.applied;
      case "headBlocks": return state.headBlocks.applied;
      case "vacuum": return state.vacuum.applied;
      case "ked": return state.ked.applied;
      default: return false;
    }
  };
  const activeDevices = () => ["scoop", "board", "vacuum", "ked", "headBlocks"].filter(onPatient);
  const supported = () => SUPPORT_DEVICES.filter(onPatient);
  const atPatient = (id) => state[id].where === "down" || state[id].where === "carried" || onPatient(id);
  const strapCount = (id) => STRAP_ORDER.filter((s) => state.straps.fitted[id]?.[s]).length;
  const allStrapsOn = (id) => strapCount(id) === STRAP_ORDER.length;
  const kedStrapCount = () => STRAP_ORDER.filter((s) => state.ked.straps[s]).length;
  const allKedStrapsOn = () => kedStrapCount() === STRAP_ORDER.length;
  const handsUsed = () => DEVICE_IDS.filter((id) => state[id].where === "carried")
    .reduce((n, id) => n + DEVICES[id].carry.hands, 0);

  function log(extra, text) {
    record("extrication", extra);
    history.push({ t: now(), ...extra, text });
    if (history.length > 40) history.shift();
  }

  /** Checks one operation. `dry: true` only checks; otherwise it changes state and records it. */
  function perform(name, opts = {}, dry = false) {
    const { which, device } = opts;
    switch (name) {
      case "board_apply": {
        const s = state.board;
        if (s.applied) return no("The long backboard is already under the patient.");
        if (!atPatient("board")) return no("Bring the long backboard to the patient first.");
        if (supported().length) return no(`The patient is already on the ${deviceName(supported()[0]).toLowerCase()}. Remove it first.`);
        if (!isLying(state.patientPosition)) return no("Lay the patient flat before sliding the board under.");
        if (!dry) { s.applied = true; s.where = "onPatient"; log({ device: "board", action: "apply" }, "You slide the long backboard under the patient."); note("The long backboard is under the patient."); }
        return yes();
      }
      case "board_remove": {
        const s = state.board;
        if (!s.applied) return no("No long backboard is under the patient.");
        if (state.headBlocks.applied) return no("Take the head blocks off the long backboard first.");
        if (strapCount("board")) return no("Remove the straps from the long backboard first.");
        if (!dry) { s.applied = false; s.where = "down"; log({ device: "board", action: "remove" }, "You slide the long backboard out from under the patient."); note("The long backboard is off the patient."); }
        return yes();
      }
      case "scoop_split": {
        const s = state.scoop;
        if (onPatient("scoop")) return no("The scoop stretcher is already under the patient.");
        if (s.split) return no("The scoop stretcher is already split.");
        if (!atPatient("scoop")) return no("Bring the scoop stretcher to the patient first.");
        if (!dry) { s.split = true; log({ device: "scoop", action: "split" }, "You split the two halves of the scoop stretcher."); note("The scoop stretcher is split in two halves."); }
        return yes();
      }
      case "scoop_slide": {
        const s = state.scoop;
        if (s.under) return no("The scoop stretcher is already under the patient.");
        if (!s.split) return no("Split the scoop stretcher into its two halves first.");
        if (supported().length) return no(`The patient is already on the ${deviceName(supported()[0]).toLowerCase()}. Remove it first.`);
        if (!isLying(state.patientPosition)) return no("Lay the patient flat before sliding the scoop under.");
        if (!dry) { s.under = true; s.where = "onPatient"; log({ device: "scoop", action: "slide" }, "You slide the halves of the scoop stretcher under the patient."); note("The scoop halves are under the patient."); }
        return yes();
      }
      case "scoop_latch": {
        const s = state.scoop;
        if (s.latched) return no("The scoop stretcher is already latched.");
        if (!s.under) return no("Slide the scoop halves under the patient before latching them.");
        if (!dry) { s.latched = true; log({ device: "scoop", action: "latch" }, "You latch the two halves of the scoop stretcher together."); note("The scoop stretcher is latched shut around the patient."); }
        return yes();
      }
      case "scoop_unlatch": {
        const s = state.scoop;
        if (!s.latched) return no("The scoop stretcher is not latched.");
        if (!dry) { s.latched = false; log({ device: "scoop", action: "unlatch" }, "You unlatch the scoop stretcher."); note("The scoop stretcher is unlatched."); }
        return yes();
      }
      case "scoop_out": {
        const s = state.scoop;
        if (!s.under) return no("The scoop stretcher is not under the patient.");
        if (s.latched) return no("Unlatch the scoop stretcher first.");
        if (state.headBlocks.applied) return no("Take the head blocks off the scoop stretcher first.");
        if (strapCount("scoop")) return no("Remove the straps from the scoop stretcher first.");
        if (!dry) { s.under = false; s.split = false; s.where = "down"; log({ device: "scoop", action: "remove" }, "You slide the scoop halves out and close them."); note("The scoop stretcher is off the patient."); }
        return yes();
      }
      case "scoop_close": {
        const s = state.scoop;
        if (!s.split) return no("The scoop stretcher is already closed.");
        if (s.under || s.latched) return no("The scoop stretcher is under the patient.");
        if (!dry) { s.split = false; log({ device: "scoop", action: "close" }, "You close the scoop stretcher."); note("The scoop stretcher is closed."); }
        return yes();
      }
      case "vacuum_apply": {
        const s = state.vacuum;
        if (s.applied) return no("The patient is already on the vacuum mattress.");
        if (!atPatient("vacuum")) return no("Bring the vacuum mattress to the patient first.");
        if (supported().length) return no(`The patient is already on the ${deviceName(supported()[0]).toLowerCase()}. Remove it first.`);
        if (!isLying(state.patientPosition)) return no("Lay the patient flat before putting them on the vacuum mattress.");
        if (s.valve !== "open" || s.rigid) return no("Open the vacuum valve so the mattress is soft first.");
        if (!dry) { s.applied = true; s.where = "onPatient"; log({ device: "vacuum", action: "apply" }, "You settle the patient onto the soft vacuum mattress."); note("The vacuum mattress is under the patient and still soft."); }
        return yes();
      }
      case "vacuum_draw": {
        const s = state.vacuum;
        if (!s.applied) return no("The patient is not on the vacuum mattress.");
        if (s.rigid) return no("The vacuum mattress is already rigid.");
        if (!dry) { s.rigid = true; s.valve = "closed"; log({ device: "vacuum", action: "draw" }, "You draw the air out of the vacuum mattress."); note("The vacuum mattress sets rigid around the patient."); }
        return yes();
      }
      case "vacuum_open": {
        const s = state.vacuum;
        if (s.valve === "open" && !s.rigid) return no("The vacuum valve is already open.");
        if (!dry) { s.rigid = false; s.valve = "open"; log({ device: "vacuum", action: "open" }, "You open the vacuum valve and the mattress goes soft."); note("Air runs back into the vacuum mattress. It is soft again."); }
        return yes();
      }
      case "vacuum_remove": {
        const s = state.vacuum;
        if (!s.applied) return no("The patient is not on the vacuum mattress.");
        if (strapCount("vacuum")) return no("Remove the straps from the vacuum mattress first.");
        if (s.rigid) return no("Open the vacuum valve to let the air in first.");
        if (!dry) { s.applied = false; s.where = "down"; log({ device: "vacuum", action: "remove" }, "You slide the soft vacuum mattress out from under the patient."); note("The vacuum mattress is off the patient."); }
        return yes();
      }
      case "head_apply": {
        const s = state.headBlocks;
        if (s.applied) return no("The head blocks are already on.");
        if (!atPatient("headBlocks")) return no("Bring the head blocks to the patient first.");
        if (!(state.board.applied || onPatient("scoop"))) return no("Head blocks go on only on a long backboard or a scoop stretcher.");
        if (state.patientPosition !== "supine") return no("Lay the patient flat on their back for the head blocks.");
        if (!dry) { s.applied = true; s.where = "onPatient"; log({ device: "headBlocks", action: "apply" }, "You place the head blocks either side of the head."); note("The head blocks sit either side of the head."); }
        return yes();
      }
      case "head_strap": {
        const s = state.headBlocks;
        if (!s.applied) return no("Put the head blocks on first.");
        if (s.strapped) return no("The forehead strap is already on.");
        if (!dry) { s.strapped = true; log({ device: "headBlocks", action: "strap" }, "You fasten the strap across the forehead."); note("The forehead strap is fastened."); }
        return yes();
      }
      case "head_unstrap": {
        const s = state.headBlocks;
        if (!s.applied) return no("The head blocks are not on.");
        if (!s.strapped) return no("The forehead strap is not on.");
        if (!dry) { s.strapped = false; log({ device: "headBlocks", action: "unstrap" }, "You undo the forehead strap."); note("The forehead strap is undone."); }
        return yes();
      }
      case "head_remove": {
        const s = state.headBlocks;
        if (!s.applied) return no("The head blocks are not on.");
        if (s.strapped) return no("Unstrap the head blocks first.");
        if (!dry) { s.applied = false; s.where = "down"; log({ device: "headBlocks", action: "remove" }, "You lift the head blocks away."); note("The head blocks are off the patient."); }
        return yes();
      }
      case "ked_apply": {
        const s = state.ked;
        if (s.applied) return no("The KED is already on the patient.");
        if (!atPatient("ked")) return no("Bring the KED to the patient first.");
        if (supported().length) return no(`The patient is already on the ${deviceName(supported()[0]).toLowerCase()}. Remove it first.`);
        if (state.patientPosition !== "sitting") return no("The KED goes on a patient who is sitting up. Sit the patient up first.");
        if (!dry) { s.applied = true; s.where = "onPatient"; s.collar = false; s.straps = blankStraps(); log({ device: "ked", action: "apply" }, "You slip the KED behind the seated patient and wrap it round the torso."); note("The KED is round the patient's torso."); }
        return yes();
      }
      case "ked_collar_on": {
        const s = state.ked;
        if (!s.applied) return no("Put the KED on first.");
        if (s.collar) return no("The KED collar is already on.");
        if (!dry) { s.collar = true; log({ device: "ked", action: "collar", on: true }, "You fit the KED collar."); note("The KED collar is round the neck."); }
        return yes();
      }
      case "ked_collar_off": {
        const s = state.ked;
        if (!s.applied) return no("The KED is not on.");
        if (!s.collar) return no("The KED collar is not on.");
        if (kedStrapCount()) return no("Remove the KED straps first.");
        if (!dry) { s.collar = false; log({ device: "ked", action: "collar", on: false }, "You take the KED collar off."); note("The KED collar is off."); }
        return yes();
      }
      case "ked_remove": {
        const s = state.ked;
        if (!s.applied) return no("The KED is not on the patient.");
        if (kedStrapCount()) return no("Remove the KED straps first.");
        if (s.collar) return no("Take the collar off the KED first.");
        if (!dry) { s.applied = false; s.where = "down"; log({ device: "ked", action: "remove" }, "You take the KED off the patient."); note("The KED is off the patient."); }
        return yes();
      }
      case "strap_apply": {
        if (!STRAPPED_DEVICES.includes(device)) return no("That device takes no straps.");
        if (!STRAP_ORDER.includes(which)) return no("No such strap.");
        const fit = state.straps.fitted[device];
        if (!onPatient(device)) return no(`The ${deviceName(device).toLowerCase()} is not on the patient.`);
        if (!atPatient("straps")) return no("Bring the patient straps to the patient first.");
        if (fit[which]) return no(`The ${STRAP_NAME[which]} strap is already on the ${deviceName(device).toLowerCase()}.`);
        if (!dry) { fit[which] = true; log({ device, action: "strap", part: which }, `You fasten the ${STRAP_NAME[which]} strap on the ${deviceName(device).toLowerCase()}.`); note(`The ${STRAP_NAME[which]} strap is fastened on the ${deviceName(device).toLowerCase()}.`); }
        return yes();
      }
      case "strap_remove": {
        if (!STRAPPED_DEVICES.includes(device)) return no("That device takes no straps.");
        if (!STRAP_ORDER.includes(which)) return no("No such strap.");
        const fit = state.straps.fitted[device];
        if (!fit[which]) return no(`The ${STRAP_NAME[which]} strap is not on the ${deviceName(device).toLowerCase()}.`);
        if (!dry) { fit[which] = false; log({ device, action: "unstrap", part: which }, `You undo the ${STRAP_NAME[which]} strap on the ${deviceName(device).toLowerCase()}.`); note(`The ${STRAP_NAME[which]} strap is undone.`); }
        return yes();
      }
      case "straps_remove": {
        if (!STRAPPED_DEVICES.includes(device)) return no("That device takes no straps.");
        if (!strapCount(device)) return no(`No straps are on the ${deviceName(device).toLowerCase()}.`);
        if (!dry) {
          state.straps.fitted[device] = blankStraps();
          log({ device, action: "unstrap", part: "all" }, `You undo all the straps on the ${deviceName(device).toLowerCase()}.`);
          note(`All the straps are off the ${deviceName(device).toLowerCase()}.`);
        }
        return yes();
      }
      case "ked_strap_apply": {
        if (!STRAP_ORDER.includes(which)) return no("No such strap.");
        if (!state.ked.applied) return no("Put the KED on first.");
        if (state.ked.straps[which]) return no(`The KED ${STRAP_NAME[which]} strap is already done up.`);
        if (!dry) { state.ked.straps[which] = true; log({ device: "ked", action: "strap", part: which }, `You do up the ${STRAP_NAME[which]} strap on the KED.`); note(`The KED ${STRAP_NAME[which]} strap is done up.`); }
        return yes();
      }
      case "ked_strap_remove": {
        if (!STRAP_ORDER.includes(which)) return no("No such strap.");
        if (!state.ked.straps[which]) return no(`The KED ${STRAP_NAME[which]} strap is not done up.`);
        if (!dry) { state.ked.straps[which] = false; log({ device: "ked", action: "unstrap", part: which }, `You undo the ${STRAP_NAME[which]} strap on the KED.`); note(`The KED ${STRAP_NAME[which]} strap is undone.`); }
        return yes();
      }
      case "ked_straps_remove": {
        if (!state.ked.applied) return no("The KED is not on the patient.");
        if (!kedStrapCount()) return no("No KED straps are done up.");
        if (!dry) {
          state.ked.straps = blankStraps();
          log({ device: "ked", action: "unstrap", part: "all" }, "You undo all the KED straps.");
          note("All the KED straps are undone.");
        }
        return yes();
      }
      default: return no(`${name} is not an extrication action.`);
    }
  }

  // ---- operating rules exposed by name ------------------------------------------------
  const boardApply = () => perform("board_apply");
  const boardRemove = () => perform("board_remove");
  const scoopSplit = () => perform("scoop_split");
  const scoopSlide = () => perform("scoop_slide");
  const scoopLatch = () => perform("scoop_latch");
  const scoopUnlatch = () => perform("scoop_unlatch");
  const scoopOut = () => perform("scoop_out");
  const scoopClose = () => perform("scoop_close");
  const vacuumApply = () => perform("vacuum_apply");
  const drawVacuum = () => perform("vacuum_draw");
  const openVacuum = () => perform("vacuum_open");
  const vacuumRemove = () => perform("vacuum_remove");
  const headBlocksApply = () => perform("head_apply");
  const strapHeadBlocks = () => perform("head_strap");
  const unstrapHeadBlocks = () => perform("head_unstrap");
  const headBlocksRemove = () => perform("head_remove");
  const kedApply = () => perform("ked_apply");
  const kedCollarOn = () => perform("ked_collar_on");
  const kedCollarOff = () => perform("ked_collar_off");
  const kedRemove = () => perform("ked_remove");
  const applyStrap = (device, which) => perform("strap_apply", { device, which });
  const removeStrap = (device, which) => perform("strap_remove", { device, which });
  const removeStraps = (device) => perform("straps_remove", { device });
  const strapKed = (which) => perform("ked_strap_apply", { which });
  const unstrapKed = (which) => perform("ked_strap_remove", { which });
  const removeKedStraps = () => perform("ked_straps_remove");

  /** Pick a device up from the ambulance or the ground. Needs the rescuers and free hands. */
  function pickUp(id, { people = 1 } = {}) {
    const s = state[id];
    if (!s) return no("No such device.");
    if (onPatient(id)) return no(`The ${shortName(id)} is on the patient.`);
    if (s.where === "carried") return no(`You are already carrying the ${shortName(id)}.`);
    const def = DEVICES[id];
    if (people < def.carry.people) {
      return no(def.carry.people === 2 ? `The ${shortName(id)} takes two people to carry.` : `The ${shortName(id)} takes ${def.carry.people} people to carry.`);
    }
    if (handsUsed() + def.carry.hands > 2) {
      return no(def.carry.hands === 2 ? `The ${shortName(id)} takes both hands. Put something else down first.` : "Your hands are full.");
    }
    s.where = "carried";
    log({ device: id, action: "pickUp" }, `You pick up the ${shortName(id)}.`);
    note(`You pick up the ${shortName(id)}.`);
    return yes();
  }

  /** Set a carried device down. */
  function setDown(id, { x = 0, z = 0, y = 0, yaw = 0 } = {}) {
    const s = state[id];
    if (!s) return no("No such device.");
    if (s.where !== "carried") return no(`You are not carrying the ${shortName(id)}.`);
    s.where = "down"; s.x = x; s.y = y; s.z = z; s.yaw = yaw;
    log({ device: id, action: "setDown" }, `You set the ${shortName(id)} down.`);
    note(`You set the ${shortName(id)} down.`);
    return yes();
  }

  /** The patient is put into a position (supine, sitting, left, right) by the scene. */
  function setPatientPosition(position) {
    if (!["supine", "left", "right", "sitting"].includes(position)) return no("No such patient position.");
    state.patientPosition = position;
    return yes();
  }

  /**
   * Lifting or moving a patient on a device, as the device allows.
   * people: rescuers on the lift. headEnd: a partner is at the head end (board only).
   */
  function liftPatient(id, { people = 1, headEnd = false } = {}) {
    if (!DEVICE_IDS.includes(id)) return no("No such device.");
    if (!onPatient(id)) return no(`No patient is on the ${shortName(id)}.`);
    if (id === "board") {
      if (!allStrapsOn("board")) return no("Strap the patient to the long backboard first.");
      if (people < 2) return no("A long backboard needs two people to lift.");
      if (!headEnd) return no("A long backboard needs a partner at the head end.");
    } else if (id === "scoop") {
      if (!state.scoop.latched) return no("Latch the scoop stretcher first.");
      if (!allStrapsOn("scoop")) return no("Strap the patient to the scoop stretcher first.");
      if (people < 2) return no("A scoop stretcher is carried by two people.");
    } else if (id === "vacuum") {
      if (!state.vacuum.rigid) return no("Draw the air out of the vacuum mattress first; it is still soft.");
      if (!allStrapsOn("vacuum")) return no("Strap the patient to the vacuum mattress first.");
      if (people < 2) return no("A vacuum mattress with a patient on it takes two people.");
    } else if (id === "ked") {
      if (!state.ked.collar) return no("Put the collar on the KED first.");
      if (!allKedStrapsOn()) return no("Do up all three KED straps first.");
      if (people < 2) return no("Lifting a patient in a KED takes two people.");
    } else {
      return no(`The ${shortName(id)} is not carried with the patient.`);
    }
    log({ device: id, action: "lift", people, headEnd: !!headEnd }, `You take the weight of the ${shortName(id)}.`);
    note(`You take the weight of the ${shortName(id)} with ${people === 2 ? "your partner" : "both hands"}${headEnd ? ", a partner at the head end" : ""}.`);
    return { ok: true, why: "", by: people, headEnd: !!headEnd, device: id };
  }

  /** The moves a device on the patient blocks, and why. Empty when the patient is free. */
  function blockedMoves() {
    const active = activeDevices();
    if (!active.length) return [];
    const names = listNames(active);
    return Object.keys(PATIENT_MOVES).map((move) => ({
      move, label: PATIENT_MOVES[move], devices: [...active],
      why: `The patient is on the ${names}. Remove it before ${PATIENT_MOVES[move]}.`,
    }));
  }

  /** Whether a single move may happen now. Unknown moves are not blocked. */
  function canMove(move) {
    const hit = blockedMoves().find((b) => b.move === move);
    return hit ? { ok: false, why: hit.why } : yes();
  }

  /** One line of state for the panel and the ring caption. */
  function status(id) {
    const s = state[id];
    if (!s) return "";
    const where = s.where === "stowed" ? "in the ambulance" : s.where === "carried" ? "carried"
      : s.where === "onPatient" ? "on the patient" : "set down";
    switch (id) {
      case "scoop": {
        const part = s.latched ? "latched" : s.under ? "under the patient, unlatched" : s.split ? "split open" : "closed";
        return `Scoop stretcher: ${part}, ${where}.`;
      }
      case "board": return `Long backboard: ${s.applied ? "under the patient" : where}.`;
      case "headBlocks": return `Head blocks: ${s.applied ? (s.strapped ? "on, forehead strap fastened" : "on, forehead strap open") : where}.`;
      case "straps": {
        const parts = STRAPPED_DEVICES.filter((d) => strapCount(d))
          .map((d) => `${strapCount(d)} of 3 on the ${shortName(d)}`);
        return `Patient straps: ${where}${parts.length ? `, ${parts.join(", ")}` : ", none fitted"}.`;
      }
      case "vacuum": return `Vacuum mattress: ${s.applied ? "under the patient" : where}, ${s.rigid ? "rigid" : "soft"}, valve ${s.valve}.`;
      case "ked": return `KED: ${s.applied ? `on, collar ${s.collar ? "on" : "off"}, ${kedStrapCount()} of 3 straps` : where}.`;
      default: return "";
    }
  }

  const A = (id, label, can, run) => {
    const r = can();
    const out = { id, label, run: () => { const res = run(); if (!res.ok && res.why) note(res.why); return res; } };
    if (!r.ok) { out.disabled = true; out.reason = r.why; }
    return out;
  };

  /** Actions for the patient ring and the workstation panel: apply, strap, draw, remove. */
  function actions() {
    const out = [];
    // Long backboard.
    if (state.board.applied) out.push(A("ext_board_remove", "Remove the long backboard", () => perform("board_remove", {}, true), boardRemove));
    else out.push(A("ext_board_apply", "Apply the long backboard", () => perform("board_apply", {}, true), boardApply));
    // Scoop stretcher: split, slide, latch, and the way back.
    if (onPatient("scoop")) {
      if (state.scoop.latched) out.push(A("ext_scoop_unlatch", "Unlatch the scoop stretcher", () => perform("scoop_unlatch", {}, true), scoopUnlatch));
      else {
        out.push(A("ext_scoop_latch", "Latch the scoop stretcher", () => perform("scoop_latch", {}, true), scoopLatch));
        out.push(A("ext_scoop_remove", "Slide the scoop out from under the patient", () => perform("scoop_out", {}, true), scoopOut));
      }
    } else {
      if (state.scoop.split) {
        out.push(A("ext_scoop_slide", "Slide the scoop under the patient", () => perform("scoop_slide", {}, true), scoopSlide));
        out.push(A("ext_scoop_close", "Close the scoop stretcher", () => perform("scoop_close", {}, true), scoopClose));
      } else {
        out.push(A("ext_scoop_split", "Split the scoop stretcher", () => perform("scoop_split", {}, true), scoopSplit));
      }
    }
    // Vacuum mattress: apply, draw or open, remove.
    if (state.vacuum.applied) {
      if (state.vacuum.rigid) out.push(A("ext_vacuum_open", "Open the vacuum valve", () => perform("vacuum_open", {}, true), openVacuum));
      else out.push(A("ext_vacuum_draw", "Draw the vacuum", () => perform("vacuum_draw", {}, true), drawVacuum));
      out.push(A("ext_vacuum_remove", "Remove the vacuum mattress", () => perform("vacuum_remove", {}, true), vacuumRemove));
    } else {
      out.push(A("ext_vacuum_apply", "Apply the vacuum mattress", () => perform("vacuum_apply", {}, true), vacuumApply));
    }
    // Head blocks, only useful on a board or a scoop.
    if (state.headBlocks.applied) {
      if (state.headBlocks.strapped) out.push(A("ext_head_unstrap", "Unstrap the head blocks", () => perform("head_unstrap", {}, true), unstrapHeadBlocks));
      else out.push(A("ext_head_strap", "Strap the head blocks", () => perform("head_strap", {}, true), strapHeadBlocks));
      out.push(A("ext_head_remove", "Remove the head blocks", () => perform("head_remove", {}, true), headBlocksRemove));
    } else {
      out.push(A("ext_head_apply", "Apply head blocks", () => perform("head_apply", {}, true), headBlocksApply));
    }
    // Straps, counted per device: one entry per strap, then one to take them all off.
    for (const device of STRAPPED_DEVICES.filter(onPatient)) {
      for (const which of STRAP_ORDER) {
        const on = state.straps.fitted[device][which];
        const label = on
          ? `Remove the ${STRAP_NAME[which]} strap from the ${shortName(device)}`
          : `Apply the ${STRAP_NAME[which]} strap to the ${shortName(device)}`;
        out.push(A(`ext_strap_${device}_${which}`, label,
          () => perform(state.straps.fitted[device][which] ? "strap_remove" : "strap_apply", { device, which }, true),
          () => (state.straps.fitted[device][which] ? removeStrap(device, which) : applyStrap(device, which))));
      }
      if (strapCount(device)) out.push(A(`ext_straps_${device}_remove`, `Remove straps from the ${shortName(device)}`,
        () => perform("straps_remove", { device }, true), () => removeStraps(device)));
    }
    // KED: vest, collar, own straps.
    if (state.ked.applied) {
      out.push(A("ext_ked_collar", state.ked.collar ? "Take the collar off the KED" : "Put the collar on the KED",
        () => perform(state.ked.collar ? "ked_collar_off" : "ked_collar_on", {}, true),
        () => (state.ked.collar ? kedCollarOff() : kedCollarOn())));
      for (const which of STRAP_ORDER) {
        const on = state.ked.straps[which];
        out.push(A(`ext_ked_${which}`, on ? `Undo the KED ${STRAP_NAME[which]} strap` : `Do up the KED ${STRAP_NAME[which]} strap`,
          () => perform(state.ked.straps[which] ? "ked_strap_remove" : "ked_strap_apply", { which }, true),
          () => (state.ked.straps[which] ? unstrapKed(which) : strapKed(which))));
      }
      if (kedStrapCount()) out.push(A("ext_ked_straps_remove", "Remove the KED straps",
        () => perform("ked_straps_remove", {}, true), removeKedStraps));
      out.push(A("ext_ked_remove", "Remove the KED", () => perform("ked_remove", {}, true), kedRemove));
    } else {
      out.push(A("ext_ked_apply", "Apply the KED", () => perform("ked_apply", {}, true), kedApply));
    }
    return out;
  }

  /** Picking up and setting down the devices, for the panel. */
  function carryActions() {
    const out = [];
    for (const id of DEVICE_IDS) {
      const s = state[id];
      if (s.where === "carried") {
        out.push({ id: `ext_down_${id}`, label: `Set the ${shortName(id)} down`, run: () => setDown(id) });
      } else if (!onPatient(id)) {
        const r = (() => {
          // The same checks pickUp makes, without changing anything.
          if (peopleForCheck < DEVICES[id].carry.people) return no(`The ${shortName(id)} takes ${DEVICES[id].carry.people} people to carry.`);
          if (handsUsed() + DEVICES[id].carry.hands > 2) return no("Your hands are full.");
          return yes();
        })();
        const a = { id: `ext_up_${id}`, label: `Pick up the ${shortName(id)}`, run: () => { const res = pickUp(id, { people: peopleForCheck }); if (!res.ok) note(res.why); return res; } };
        if (!r.ok) { a.disabled = true; a.reason = r.why; }
        out.push(a);
      }
    }
    return out;
  }

  return {
    state,
    history,
    onPatient,
    activeDevices,
    patientFree: () => activeDevices().length === 0,
    atPatient,
    strapCount,
    allStrapsOn,
    kedStrapCount,
    allKedStrapsOn,
    handsUsed,
    weightCarried: () => DEVICE_IDS.filter((id) => state[id].where === "carried")
      .reduce((kg, id) => kg + DEVICES[id].kg, 0),
    boardApply, boardRemove,
    scoopSplit, scoopSlide, scoopLatch, scoopUnlatch, scoopOut, scoopClose,
    vacuumApply, drawVacuum, openVacuum, vacuumRemove,
    headBlocksApply, strapHeadBlocks, unstrapHeadBlocks, headBlocksRemove,
    kedApply, kedCollarOn, kedCollarOff, kedRemove,
    applyStrap, removeStrap, removeStraps, strapKed, unstrapKed, removeKedStraps,
    pickUp, setDown, setPatientPosition, liftPatient, blockedMoves, canMove, status, actions, carryActions,
    setPeople: (n) => { peopleForCheck = Math.max(1, Math.floor(Number(n) || 1)); },
    get people() { return peopleForCheck; },
  };
}
