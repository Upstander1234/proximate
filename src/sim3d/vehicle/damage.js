// damage.js: tire and suspension damage from a kerb strike, and what a hurt wheel does to
// the truck. Pure, no engine, so raycastVehicle.js and the checks share the rules.
//
// A wheel that rolls up a step taller than KERB.stepM in one physics step has hit a kerb.
// The wheel center must climb the step on an arc about the kerb edge, so the speed along the
// radius from the edge to the hub is v * sqrt(2rh - h^2) / r (r the tire radius, h the step
// height; for a 0.15 m curb, the 6 in height in world/units.js, and a 0.40 m tire it is 0.78 v).
// Below KERB.safeMps nothing is harmed (a crawl over a kerb); at KERB.fullMps the tire is
// wrecked. [G] the thresholds and the effects below: no published crash-damage curve for this
// model exists; tune them against play.
//
// A hurt tire loses grip and drags (a wrecked one drags like a flat, pulling the truck to that
// side through the ordinary physics of the asymmetric rolling resistance). Hurt suspension
// pulls to its side the way a knocked-out alignment does. Both are repaired in repair().

export const KERB = {
  stepM: 0.03,      // [G] ground-contact rise in one step that counts as hitting a kerb
  minSpeed: 0.6,    // [G] m/s of road speed below which a wheel cannot hit a kerb
  safeMps: 2.0,     // [G] impact speed up to which a kerb does no harm
  fullMps: 8.0,     // [G] impact speed that wrecks the tire
};
export const SUSPENSION_SHARE = 0.5;  // [G] suspension damage per unit of tire damage
export const TIRE_GRIP_LOSS = 0.35;   // [G] share of grip a wrecked tire loses
export const SUSP_GRIP_LOSS = 0.15;   // [G] share of grip knocked-out suspension loses
export const FLAT_DRAG = 24;          // [G] rolling-resistance multiple of a wrecked tire (x25 with the base 1)
export const SUSP_DRAG = 4;           // [G] extra rolling resistance of hurt suspension
export const SUSP_PULL = 0.12;        // [G] sideways force of knocked-out suspension, as a share of the wheel's load

/** A fresh wheel's damage: 0 sound, 1 wrecked. */
export const createWheelDamage = () => ({ tire: 0, suspension: 0 });

/** Speed along the radius from the kerb edge to the hub, m/s (0 when the step is not a step). */
export function kerbImpactSpeed(speedMps, stepM, wheelRadius) {
  if (!(stepM > 0) || !(speedMps > 0) || !(wheelRadius > 0)) return 0;
  const r = Math.min(stepM / wheelRadius, 1);
  return speedMps * Math.sqrt(Math.max(0, 2 * r - r * r));
}

/** Wheel damage caused by one kerb strike: 0 below the safe impact speed, 1 at full, smooth between. */
export function kerbDamage(impactMps) {
  if (!(impactMps > KERB.safeMps)) return 0;
  const u = Math.min(1, (impactMps - KERB.safeMps) / (KERB.fullMps - KERB.safeMps));
  return u * u * (3 - 2 * u);
}

/**
 * One wheel rolls over a step: { speedMps, stepM, wheelRadius }.
 * Adds to `dmg` (from createWheelDamage) and returns { impact, damage }.
 */
export function applyKerbStrike(dmg, { speedMps, stepM, wheelRadius }) {
  const impact = kerbImpactSpeed(speedMps, stepM, wheelRadius);
  const damage = kerbDamage(impact);
  if (damage > 0) {
    dmg.tire = Math.min(1, dmg.tire + damage);
    dmg.suspension = Math.min(1, dmg.suspension + damage * SUSPENSION_SHARE);
  }
  return { impact, damage };
}

/** Share of the road's friction this wheel still has (1 sound, less when hurt). */
export const wheelGripFactor = (d) => Math.max(0.2, 1 - TIRE_GRIP_LOSS * d.tire - SUSP_GRIP_LOSS * d.suspension);

/** Multiple of the base rolling resistance on this wheel (1 sound, large for a wrecked tire). */
export const rollingResistanceFactor = (d) => 1 + FLAT_DRAG * d.tire * d.tire + SUSP_DRAG * d.suspension;

/** Sideways pull of knocked-out suspension, as a share of the wheel's load (signed by the caller). */
export const pullFactor = (d) => SUSP_PULL * d.suspension;

/** A copy of the damage made sound again. */
export const repairWheel = (d) => { d.tire = 0; d.suspension = 0; return d; };

/** Whether a wheel is still fit for a shift (for the vehicle readiness check). */
export const wheelServiceable = (d, limit = 0.5) => d.tire < limit && d.suspension < limit;
