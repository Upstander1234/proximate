// apparatus.js: what each pumping apparatus brings to a fire: its water tank, how long its crew
// takes to get a hydrant supply charged, and the handlines it can stretch, largest line second.
// Plain data. [E] published figure, [A] typical US municipal apparatus, [G] game setting.
//
// Web lookups were down when this was written (2026-12-30). The handline flows and the NFPA 1901
// tank minimum are the usual published figures; check them against current NFPA 1901 and the
// USFA Fire Stream Management Handbook before relying on the numbers outside the game.

/** [E] 1 US gallon per minute in liters per second. */
export const GPM_TO_LPS = 0.0630902;

/** [E] 1 US gallon in liters. */
export const GAL_TO_L = 3.785412;

// [A] Pumper: 500 gal tank, a 1.75-inch attack line at 150 gpm and a 2.5-inch line at 250 gpm.
// [E] USFA planning flows: about 150 gpm for a 1.75-inch handline, about 250 gpm for 2.5-inch.
// [G] 150 s to connect a supply line to a hydrant and charge it.
export const APPARATUS = {
  engine: { tankL: 500 * GAL_TO_L, supplyS: 150, lines: [{ name: "1.75-inch attack line", gpm: 150 }, { name: "2.5-inch attack line", gpm: 250 }] },
  // [A] Ladder truck with a pump: the NFPA 1901 minimum 300 gal tank, one 1.75-inch line. [G] A
  // shorter crew gets its hydrant in 120 s.
  truck: { tankL: 300 * GAL_TO_L, supplyS: 120, lines: [{ name: "1.75-inch attack line", gpm: 150 }] },
  // [A] Brush truck: 200 gal tank, a 1-inch forestry line at 50 gpm. [G] Hydrant in 90 s.
  brush: { tankL: 200 * GAL_TO_L, supplyS: 90, lines: [{ name: "1-inch forestry line", gpm: 50 }] },
  // [A] Airfield crash truck: 1000 gal tank, a roof turret and a bumper line at 250 gpm each.
  // [G] Hydrant in 90 s.
  arff: { tankL: 1000 * GAL_TO_L, supplyS: 90, lines: [{ name: "Roof turret", gpm: 250 }, { name: "Bumper line", gpm: 250 }] },
};
