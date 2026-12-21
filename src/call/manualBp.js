// manualBp.js: one manual (auscultatory) blood pressure, as state the player works with their hands.
// Pure: it takes the true pressures and the clock from the caller and writes nothing to the patient.
// The reading is whatever the player marked off the needle; nothing checks it or corrects it.
import { cuffSizeBiasMmHg } from "./measurement/biases.js";

// Adult mid-upper-arm circumference used until a patient carries one. [G] no per-patient anthropometry.
export const ARM_CM = 32;
export const MAX_MMHG = 300;
export const PUMP_MMHG_PER_S = 40;   // [G] a bulb squeezed steadily
export const VALVE_MMHG_PER_S = 3;   // [E] AHA auscultatory technique: deflate 2 to 3 mmHg/s (Pickering 2005)
export const DUMP_MMHG_PER_S = 60;   // [G] valve wide open

export function createManualBp(cuff) {
  let pressure = 0, sys = null, dia = null;
  return {
    cuff,
    get pressure() { return pressure; },
    get marks() { return { sys, dia }; },
    pump(dt) { pressure = Math.min(MAX_MMHG, pressure + PUMP_MMHG_PER_S * dt); },
    release(dt, wide = false) { pressure = Math.max(0, pressure - (wide ? DUMP_MMHG_PER_S : VALVE_MMHG_PER_S) * dt); },
    /**
     * Whether a beat now makes a Korotkoff sound: cuff pressure between the two arterial pressures as
     * this cuff transmits them (a bladder too small for the arm needs more pressure, so both read high).
     * No pulse, no sound.
     */
    audible(v) {
      if (!v || !(v.hr > 0) || !(v.sbp > 0)) return false;
      const b = cuffSizeBiasMmHg(ARM_CM, cuff);
      return pressure <= v.sbp + b && pressure > v.dbp + b;
    },
    /** Note the number under the needle (even numbers, as the dial is graduated). First systolic, then diastolic. */
    mark() {
      const at = 2 * Math.round(pressure / 2);
      if (sys == null) sys = at; else if (dia == null) dia = at;
      return { sys, dia };
    },
    reading: () => (sys != null && dia != null ? `${sys}/${dia}` : null),
  };
}
