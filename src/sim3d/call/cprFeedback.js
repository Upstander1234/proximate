// cprFeedback.js: the CPR readout a defibrillator shows, as a pure object with no DOM, no
// renderer and no physiology. Once the pads are on and compressions are happening it tracks the
// compression depth and rate, the optional metronome, and the total time the hands were off the
// chest. The monitor draws it; the call review reads handsOffS as one of its key time rows.
export const METRONOME_RATE = 110; // [G] clicks a minute: the middle of the 100 to 120 band in call/cprScore.js
// [G] The partner pushes at a steady target until they tire; the wear comes from
// call/partnerFatigue.js on the call's own compression clock.
import { PARTNER_DEPTH_CM, PARTNER_RATE } from "../../call/partnerFatigue.js";
export { PARTNER_DEPTH_CM, PARTNER_RATE };
/** The mechanical device runs its own steady compressions, shown as the same working target. [G] */
export const DEVICE_DEPTH_CM = 5.5;
export const DEVICE_RATE = METRONOME_RATE;

export function createCprFeedback() {
  let seen = false;          // compressions have happened with the pads on at least once
  let padsOn = false;
  let pressing = false;
  let lastT = null;
  let offS = 0;
  let metronome = false;
  let depthCm = null;
  let rateMin = null;
  let source = null;

  function readout() {
    return {
      active: padsOn && seen, seen, compressing: pressing,
      depthCm, rateMin, handsOffS: Math.round(offS * 10) / 10, metronome, source,
    };
  }

  /**
   * Once a frame. `pad` is the pads sensor, `compressing` means hands are actually pushing
   * (yours or the partner's). `partner` marks the partner's presses, which have no measured
   * depth; `depthCm` and `rateMin` are the player's last compression measurements.
   */
  function tick(t, { pads = false, compressing = false, partner = false, device = false, depthCm: d = null, rateMin: r = null, partnerDepthCm: pd = null, partnerRateMin: pr = null } = {}) {
    const dt = lastT == null ? 0 : Math.max(0, Math.min(0.5, t - lastT));
    lastT = t;
    padsOn = !!pads;
    pressing = padsOn && !!compressing;
    if (pressing) seen = true;
    if (seen && padsOn) {
      if (pressing) {
        if (device) {
          depthCm = DEVICE_DEPTH_CM; rateMin = DEVICE_RATE; source = "device";
        } else if (partner) {
          depthCm = pd ?? PARTNER_DEPTH_CM; rateMin = pr ?? PARTNER_RATE; source = "partner";
        } else {
          depthCm = d ?? depthCm; rateMin = r ?? rateMin; source = "you";
        }
      } else {
        // Hands off the chest while the pads are on and CPR is under way: the time counts.
        offS += dt;
        rateMin = 0;
      }
    }
    return readout();
  }

  return {
    tick, readout,
    get metronome() { return metronome; },
    get handsOffS() { return Math.round(offS * 10) / 10; },
    setMetronome(on) { metronome = !!on; return metronome; },
    toggleMetronome() { metronome = !metronome; return metronome; },
  };
}
