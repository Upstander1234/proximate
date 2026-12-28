// cardiacLogic.js: the defibrillator, AED and pacer half of the portable monitor, with no Babylon,
// no audio and no physiology writes in it, so src/scripts/verifyCardiac3d.mjs can run it in Node.
// It decides what the device does when a key is pressed. What a delivered shock or a pacing current
// does to the patient is the engine's (the 2D game's own procedures, given by ../call/cardiac.js).

/** Energies on the selector, joules. */
export const ENERGIES = [50, 100, 150, 200];
/** Capacitor charge time: [A] portable defibrillators take about 5 to 10 s to reach 200 J. */
export const CHARGE_S = 6;
/** AED rhythm analysis: [A] commercial AEDs take about 5 to 15 s. */
export const ANALYZE_S = 8;
/** A charge nobody delivers is dumped: [A] 60 s is the common default. */
export const DISARM_S = 60;
/** The 2D game's own capture threshold on the current dial (miscDragRules.js paceMa). */
export const PACE_CAPTURE_MA = 50;
/** The engine paces at the pacing procedure's own rate; the dial here has no other to offer. */
export const PACE_RATE = 70;
export const PACE_STEPS_MA = [20, 40, 50, 60, 70, 80, 100];
/** Below this energy a synchronized shock does not convert (the 2D cardioversion minigame's rule). */
export const SYNC_MIN_J = 30;

/** Rhythms an AED advises a shock for: the 2D game's own rule. */
export const aedShockable = (rhythm) => rhythm === "VF" || rhythm === "VT";
/** Rhythms with no R wave for a synchronized shock to time itself on. */
const NO_R_WAVE = new Set(["VF", "vf", "vfib", "asystole", "torsades"]);
export const hasRWave = (rhythm) => !NO_R_WAVE.has(rhythm);

export function createCardiacLogic() {
  const st = {
    energy: null,
    charge: null,     // { from, source: "manual" | "aed", ready }
    sync: false,
    analysis: null,   // { from, lastMotion }
    advice: null,     // "shock" | "none" after an analysis
    paceMa: 0,        // 0 is pacer off
    shocks: 0,
  };

  const disarm = () => { st.charge = null; if (st.advice === "shock") st.advice = null; };

  /** Everything the device forgets when it is switched off. */
  function powerOff() { disarm(); st.analysis = null; st.advice = null; st.paceMa = 0; st.sync = false; }

  function setEnergy(j) {
    if (!ENERGIES.includes(j)) return false;
    st.energy = j; disarm();
    return true;
  }

  /** The manual CHARGE key. Returns null, or why nothing happened. */
  function charge(t) {
    if (st.analysis) return "ANALYZING";
    if (st.energy == null) return "SELECT ENERGY";
    st.advice = null;
    st.charge = { from: t, source: "manual", ready: false };
    return null;
  }

  /** The AED ANALYZE key. Returns null, or why nothing happened. */
  function analyze(t, { pads }) {
    if (!pads) return "CONNECT PADS";
    if (st.analysis) return null;
    disarm(); st.advice = null;
    st.analysis = { from: t, lastMotion: -Infinity };
    return null;
  }

  function toggleSync() { st.sync = !st.sync; disarm(); return st.sync; }

  function setPace(ma) { st.paceMa = Math.max(0, ma); return st.paceMa; }

  /**
   * The SHOCK key. Returns { fired, why, proc, energy }. `proc` is the 2D procedure the shock is,
   * or null when the energy left the device without enough to be one.
   */
  function shock({ pads, rhythm }) {
    if (!st.charge?.ready) return { fired: false, why: "NOT CHARGED" };
    if (!pads) return { fired: false, why: "CONNECT PADS" };
    const aed = st.charge.source === "aed";
    const energy = aed ? null : st.energy;
    if (!aed && st.sync && !hasRWave(rhythm)) return { fired: false, why: "NO SYNC" };
    const proc = aed ? "aedShock" : !st.sync ? "defib" : st.energy >= SYNC_MIN_J ? "cardiovert" : null;
    st.charge = null; st.advice = null; st.shocks++;
    return { fired: true, why: null, proc, energy };
  }

  /**
   * Advance to time t. `motion` is somebody's hands moving the patient, which an analysis cannot
   * read through. Returns the things that happened: "motion", "advised", "noAdvice", "charged",
   * "disarmed".
   */
  function tick(t, { rhythm, pads, motion = false }) {
    const out = [];
    if (!pads && (st.analysis || st.charge)) { st.analysis = null; disarm(); out.push("disarmed"); }
    const a = st.analysis;
    if (a) {
      if (motion) {
        if (t - a.lastMotion > 3) out.push("motion");
        a.lastMotion = t; a.from = t;
      } else if (t - a.from >= ANALYZE_S) {
        st.analysis = null;
        if (aedShockable(rhythm)) {
          st.advice = "shock";
          st.charge = { from: t, source: "aed", ready: false };
          out.push("advised");
        } else { st.advice = "none"; out.push("noAdvice"); }
      }
    }
    const c = st.charge;
    if (c && !c.ready && t - c.from >= CHARGE_S) { c.ready = true; c.readyAt = t; out.push("charged"); }
    else if (c?.ready && t - c.readyAt >= DISARM_S) { disarm(); out.push("disarmed"); }
    return out;
  }

  /** The one status line on the screen. */
  function status() {
    const bits = [];
    if (st.analysis) bits.push("ANALYZING. DO NOT TOUCH");
    else if (st.charge) {
      const j = st.charge.source === "aed" ? "AED" : `${st.energy} J`;
      if (st.charge.source === "aed") bits.push("SHOCK ADVISED");
      bits.push(st.charge.ready ? `${j} READY` : `CHARGING ${j}`);
    } else if (st.advice === "none") bits.push("NO SHOCK ADVISED");
    else if (st.energy != null) bits.push(`SEL ${st.energy} J`);
    if (st.sync) bits.push("SYNC");
    if (st.paceMa > 0) bits.push(`PACER ${PACE_RATE}/min ${st.paceMa} mA`);
    if (st.shocks) bits.push(`SHOCKS ${st.shocks}`);
    return bits.join("  ");
  }

  return { state: st, powerOff, setEnergy, charge, analyze, toggleSync, setPace, shock, tick, status };
}
