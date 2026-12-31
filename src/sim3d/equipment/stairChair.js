// stairChair.js: the tracked stair chair, as state and rules with no renderer attached (like
// stretcher.js for the cot). Unfold, footrest, handles, tracks, straps, seating the patient,
// and the descent of a flight: tracked by one operator at the top handle, or carried by two.
// Everything that goes wrong comes from the physical situation and is reported as an event the
// scene can show (a jolt, a slip, a tip, the operator's grip giving out); nothing is printed as a
// rule, and no score is kept here.
//
// Sources and anchors (spec: src/assets/equipment/stair_chair.md):
// - Stair geometry: US residential code limits are a riser of at most 7 3/4 in (196 mm) and a
//   tread of at least 10 in (254 mm) (International Residential Code R311.7.5), so the steepest
//   legal flight is about 37.7 degrees. Default flight: 190 mm risers on 250 mm treads.
// - Lift load: the NIOSH lifting equation's load constant is 23 kg, the recommended weight for an
//   ideal two-handed lift (Waters et al., Ergonomics 1993). It is used here as the share of the
//   load one rescuer can hold without tiring.
// - Track rake, tolerances, the share of the weight on the operator's hands, step rates and the
//   tip angle are our chair's own design and gameplay settings, with no anchor; each says so.

import { GRAVITY } from "../../world/units.js";

/** Seconds to unfold or fold the frame; to swing the tracks out. Feel settings, no anchor. */
export const UNFOLD_S = 2.5, TRACKS_S = 1;
/** The chair's own mass, kg (class-typical, approximate). */
export const CHAIR_KG = 15;
/** Angle between the tracks and the back frame, from the tracked-chair reference: 90 - 37 - 17 = 36
 * (docs/design/animation_reference/stair_carry.md). */
export const TRACK_RAKE_DEG = 36;
/** How far the top handle slides up the back frame to where the carrier's hands hold it, m.
 * Set against the measured carry hold: at idealTilt the extended handle sits within 1 mm of the
 * palms (verifyStairChair.mjs measures the gap out of the model and the carry pose). */
export const HANDLE_RISE = 0.2;
/** Within this many degrees of the stair's pitch, both ends of each track ride the nosings (no anchor). */
export const TRACK_TOL_DEG = 6;
/** Tilted back less than this on a flight, the chair's weight is ahead of its front contact (no anchor). */
export const TIP_DEG = 15;
/** Steps per second the tracks take smoothly; faster and the belts skip a nosing (no anchor). */
export const SMOOTH_STEPS_PER_S = 0.8;
/**
 * The nodes the model carries and the view drives, in the order the spec lists them
 * (src/assets/equipment/stair_chair.md). Here rather than in the view so a check can hold them
 * against the model's own node names under node, where Babylon will not import.
 */
export const NODES = ["ChairFrame", "ChairSeat", "ChairFootrest", "ChairTopHandle", "ChairLiftBar",
  "ChairTracks", "ChairStraps"];

/** One rescuer's sustainable share of a lift, kg (NIOSH load constant). */
export const SUSTAIN_KG = 23;
const G = GRAVITY;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const deg = (r) => (r * 180) / Math.PI;

/** Stair pitch in degrees from a riser and a tread in meters. */
export const pitchDeg = (rise, run) => deg(Math.atan2(rise, run));
/** The back tilt (degrees from vertical) that lays the tracks along a flight of this pitch. */
export const idealTilt = (pitch) => 90 - pitch - TRACK_RAKE_DEG;

export function createStairChair({ rise = 0.19, run = 0.25 } = {}) {
  const state = {
    open: false, footrest: "up", topHandle: "stowed", liftBar: "in", tracks: "stowed",
    straps: { chest: false, legs: false },
    patient: null, slumped: false, tilt: 0,
    site: "level", flight: null, step: 0, progress: 0,
    mode: null,          // "track" (one operator, top handle) or "lift" (two rescuers)
    strain: 0,           // operator fatigue 0..1 (1: the grip gives out)
    jolts: 0, fallen: false, tipped: false,
  };
  const pitch = pitchDeg(rise, run);
  const events = [];
  let busy = null;       // { what, left, total }
  const no = (why) => ({ ok: false, why });
  const yes = { ok: true, why: "" };
  const emit = (type, extra) => events.push({ type, ...extra });
  const loadKg = () => CHAIR_KG + (state.patient?.massKg ?? 0);

  function unfold(on = true) {
    if (busy) return no("The chair is still moving.");
    if (state.patient) return no("Somebody is sitting in it.");
    if (state.site !== "level") return no("Not on the stairs.");
    if (state.open === on) return no(on ? "It is already open." : "It is already folded.");
    busy = { what: on ? "unfold" : "fold", left: UNFOLD_S, total: UNFOLD_S };
    return yes;
  }

  function set(part, value) {
    const allowed = { footrest: ["up", "down"], topHandle: ["stowed", "extended"], liftBar: ["in", "out"], tracks: ["stowed", "deployed"] };
    if (!allowed[part]?.includes(value)) return no("No such setting.");
    if (!state.open) return no("The chair is folded.");
    if (state.mode && part !== "footrest") return no("Not while it is being moved.");
    if (part === "tracks") { if (busy) return no("The chair is still moving."); busy = { what: `tracks_${value}`, left: TRACKS_S, total: TRACKS_S }; return yes; }
    state[part] = value;
    return yes;
  }

  /**
   * The patient sits down in it (the transfer itself is people work in the scene).
   * patient: { massKg, cons } where cons is the engine's consciousness word.
   */
  function seat(patient) {
    if (!state.open) return no("The chair is folded.");
    if (state.patient) return no("Somebody is already in it.");
    if (state.site !== "level" || state.tilt > 5) return no("Set it upright on the flat first.");
    state.patient = { massKg: patient.massKg, cons: patient.cons };
    // Somebody who cannot hold their own trunk up folds forward in a chair.
    state.slumped = !/awake|confused/.test(patient.cons ?? "");
    emit("seated", { slumped: state.slumped });
    return yes;
  }
  function unseat() {
    if (!state.patient) return no("Nobody is in it.");
    if (state.site !== "level") return no("Not on the stairs.");
    if (state.straps.chest || state.straps.legs) return no("The straps are still buckled.");
    state.patient = null; state.slumped = false;
    return yes;
  }
  function strap(which, on) {
    if (!(which in state.straps)) return no("No such strap.");
    if (!state.patient && on) return no("Nobody is in it.");
    state.straps[which] = !!on;
    return yes;
  }

  /** Start down a flight of `steps`: "track" needs the top handle and the tracks; "lift" needs two rescuers and both handles. */
  function startDown(steps, { mode = "track", crew = 1 } = {}) {
    if (state.site !== "level") return no("Already on the stairs.");
    if (!state.open) return no("The chair is folded.");
    if (busy) return no("The chair is still moving.");
    if (mode === "track") {
      if (state.topHandle !== "extended") return no("The top handle is stowed.");
      if (state.tracks !== "deployed") return no("The tracks are folded up under the chair.");
    } else {
      if (crew < 2) return no("Carrying it down takes two.");
      if (state.topHandle !== "extended" || state.liftBar !== "out") return no("Both handles have to be out to lift it.");
    }
    state.site = "stairs"; state.flight = steps; state.step = 0; state.progress = 0; state.mode = mode;
    state.crew = crew;
    return yes;
  }

  /** A jolt passes through the patient: what stays in the chair depends on the straps and who it is. */
  function jolt(hard) {
    state.jolts++;
    emit("jolt", { hard });
    if (!state.patient || state.fallen) return;
    if (!state.straps.chest && (state.slumped || hard)) { state.fallen = true; emit("fall", { why: "unstrapped" }); }
    else if (!state.straps.chest) emit("slip");
  }

  /**
   * One frame. input: { tilt: degrees back the operator is pulling toward, rate: steps per second
   * they let it go down (0 holds it), spotter: someone below at the foot }.
   */
  function update(dt, input = {}) {
    if (busy) {
      busy.left -= dt;
      if (busy.left <= 0) {
        if (busy.what === "unfold") state.open = true;
        else if (busy.what === "fold") { state.open = false; state.footrest = "up"; state.topHandle = "stowed"; state.liftBar = "in"; state.tracks = "stowed"; }
        else state.tracks = busy.what.split("_")[1];
        busy = null;
      }
    }
    // The chair tilts back about its rear wheels as fast as the operator pulls (no anchor: 60 deg/s).
    const want = clamp(input.tilt ?? state.tilt, 0, 85);
    state.tilt += clamp(want - state.tilt, -60 * dt, 60 * dt);
    if (state.site !== "stairs" || state.tipped || !state.patient) { state.strain = Math.max(0, state.strain - dt / 60); return; }

    const rate = clamp(input.rate ?? 0, 0, 3);
    const err = state.tilt - idealTilt(pitch);
    const contact = Math.abs(err) <= TRACK_TOL_DEG ? "both" : err < 0 ? "lower" : "upper";
    state.contact = contact;
    // Tipping forward: the weight goes ahead of the front contact once it leaves the stair's line.
    if (state.mode === "track" && rate > 0 && state.tilt < TIP_DEG) {
      if (input.spotter) { emit("caught"); state.tilt = TIP_DEG + 5; jolt(false); }
      else { state.tipped = true; emit("tip"); if (state.patient) { state.fallen = true; emit("fall", { why: "tipped" }); } return; }
    }
    // What the operator's hands carry. Tracked with both ends on the nosings: the stairs take most
    // of it (gameplay: 15%, no anchor); on one end, the hands take the rest of the swing (45%).
    // Lifted: the load splits between the two rescuers.
    const share = state.mode === "track" ? (contact === "both" ? 0.15 : 0.45) : 1 / Math.max(2, state.crew ?? 2);
    const heldKg = loadKg() * share;
    // Strain builds with what is held past the sustainable share and recovers below it (no anchor
    // for the time scale: a minute at double the share wears the grip out).
    state.strain = clamp(state.strain + ((heldKg - SUSTAIN_KG) / SUSTAIN_KG) * dt / 60, 0, 1);
    state.heldN = heldKg * G;
    if (state.strain >= 1) {
      // The grip gives out: the chair runs down what is left of the flight.
      emit("runaway", { from: state.step });
      state.step = state.flight; jolt(true); jolt(true);
      state.fallen = state.fallen || !state.straps.chest || !state.straps.legs;
      finishFlight();
      return;
    }
    state.progress += rate * dt;
    while (state.progress >= 1 && state.step < state.flight) {
      state.progress -= 1; state.step++;
      emit("step", { step: state.step });
      // Each nosing: smooth on both track ends at a steady pace, a drop otherwise.
      if (state.mode === "track" && (contact !== "both" || rate > SMOOTH_STEPS_PER_S)) jolt(contact !== "both" && rate > SMOOTH_STEPS_PER_S);
      if (state.mode === "lift" && rate > SMOOTH_STEPS_PER_S) jolt(false);
    }
    if (state.step >= state.flight) finishFlight();
  }
  function finishFlight() {
    state.site = "level"; state.mode = null; state.progress = 0;
    emit("landing", { jolts: state.jolts });
  }

  return {
    state, pitch,
    get busy() { return busy?.what ?? null; },
    /** How far through the current move, 0 to 1, for a view that draws it part way. 1 when idle. */
    get busyPart() { return busy ? 1 - Math.max(0, busy.left) / busy.total : 1; },
    unfold: () => unfold(true), fold: () => unfold(false),
    set, seat, unseat, strap, startDown, update,
    /** Events since the last call. */
    take: () => events.splice(0),
  };
}
