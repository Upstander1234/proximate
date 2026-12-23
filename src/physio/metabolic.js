// Blood volume, capillary fluid shifts (Starling), lactate/acid-base metabolism.
import { oncoticPressureFromMass, HCT_NORMAL, NORMAL_HB } from "./constants.js";

export function updateHemorrhage(pat, dt) {
    if (pat.activeBleedRate <= 0) return;
    const clotMod = Math.max(0.1, pat.clotStrength);
    // Hemorrhage is PRESSURE-DRIVEN FLOW through a wound: Q = dP / R_wound. The
    // declared activeBleedRate is the rate at the patient's normal perfusion
    // pressure, so it must be scaled by how much pressure is actually left.
    //
    // WHAT WAS WRONG: the rate was independent of perfusion, so bleeding
    // continued at full declared rate all the way to an empty circulation.
    // Measured on the `motorcycle` scenario, blood volume reached 0.000 L within
    // 15 minutes and the engine then integrated the corpse — HR 175 in PEA held
    // for six minutes, serum sodium pinned at exactly 100 and lactate at exactly
    // 20.0 (both clamp rails), still bleeding 0.360 L/min from a circulation
    // with nothing in it. Five scenarios did this. scenarioSweep passed ~497k
    // checks throughout, because every value stayed finite, non-negative and
    // mass-conserving on the way down — see the survivable-range checks added
    // there, which is what surfaced this.
    //
    // With the pressure term, exsanguination ASYMPTOTES instead of draining the
    // tank: as volume falls, mean arterial pressure falls, and the bleeding
    // slows itself. That is the same physiology behind permissive hypotension as
    // a resuscitation strategy, and it is why compensated early hemorrhage keeps
    // bleeding briskly — the baroreflex is defending MAP, so the pressure term
    // stays near 1 until compensation fails.
    //
    // Normalized against the patient's OWN age-appropriate baseline MAP
    // (ageProfile.baselineMAP(), already the baroreflex setpoint) so a patient at
    // rest bleeds at exactly the declared rate and every existing bleed
    // coefficient keeps its meaning. Capped at 1.5 so a hypertensive patient
    // bleeds faster but boundedly.
    const mapRef = Math.max(40, pat.ageProfile?.baselineMAP?.() ?? 93);
    const perfusionFactor = Math.max(0, Math.min(1.5, (pat.map ?? mapRef) / mapRef));
    const rate = pat.activeBleedRate * perfusionFactor / clotMod;
    const loss = rate * dt;
    if (loss <= 0) return;
    const hct = pat.totalBloodVol > 0 ? pat.rbcVol / pat.totalBloodVol : HCT_NORMAL;
    const rbcLoss = loss * hct;
    const plasmaLoss = loss * (1 - hct);
    pat.totalBloodVol = Math.max(0, pat.totalBloodVol - loss);
    pat.rbcVol = Math.max(0, pat.rbcVol - rbcLoss);
    pat.plasmaVol = Math.max(0, pat.plasmaVol - plasmaLoss);
    // Hemorrhage is an ISOTONIC loss — sodium leaves dissolved in the lost
    // plasma water, so the concentration is unchanged. This is why bleeding
    // causes hypovolemia without hypernatremia.
    pat.naMass = Math.max(0, (pat.naMass ?? 0) - (pat.na || 140) * plasmaLoss);
    // Potassium leaves with the same plasma water, so bleeding does not by itself
    // derange the serum potassium.
    if (pat.kMass != null) pat.kMass = Math.max(0, pat.kMass - (pat.k || 4) * plasmaLoss);
    pat.rbcMass = pat.rbcVol * NORMAL_HB * 10 / HCT_NORMAL;
    const albuminLoss = pat.ivAlbuminMass * (plasmaLoss / Math.max(0.001, pat.plasmaVol + plasmaLoss));
    pat.ivAlbuminMass = Math.max(0, pat.ivAlbuminMass - albuminLoss);
    // TRANSCAPILLARY AUTOTRANSFUSION IS NO LONGER A SWITCH HERE. This block used
    // to move 0.008 L/min from the interstitium into plasma whenever blood volume
    // was under 85% of normal: unconditional on pressure, unbounded until the
    // deficit or the interstitium ran out, water only (no protein), and silent
    // for any bleed under 15%, while updateFluidShifts' Starling term ALSO pulled
    // from the same pool. Absorption after hemorrhage is the Starling forces
    // themselves responding to the fall in capillary hydrostatic pressure
    // (arteriolar pressure drop, precapillary tone, lower venous pressure) and
    // limited by the interstitial pressure the absorption itself produces, so it
    // is a bounded, transient shift that carries protein with the water. That
    // is implemented in updateFluidShifts; there is now ONE path.
}

// Queue item 7 (standing condition-library workstream) — Malaria.
// Genuinely NEW mechanism category: pure red-cell DESTRUCTION, distinct in
// kind from every existing bleeding pathway. updateHemorrhage above (and
// every wound/internal-bleed condition in this engine) removes whole blood
// PROPORTIONALLY — rbcVol and plasmaVol both fall at the patient's own hct
// ratio, because a wound loses whatever mixture of red cells and plasma is
// actually flowing through it. Hemolysis is mechanistically the opposite:
// P. falciparum ruptures parasitized (and, via splenic clearance of
// rigidified/opsonized cells, a larger share of NON-parasitized) red cells
// IN PLACE, inside the vascular space — the plasma itself is not lost, only
// the cells suspended in it. That is why acute malarial anemia does not
// produce hypovolemic shock the way an equivalent blood LOSS would: the
// intravascular volume is refilled by the plasma that was never removed.
//
// pat.hemolysisRate (fraction of rbcMass destroyed per minute) is the one
// thing a condition declares, the same "declare the lesion" idiom
// cytochromeBlock/pathogenBurden already establish elsewhere in this
// engine. rbcVol/rbcMass fall; totalBloodVol falls by exactly the same
// amount (red cells are gone, so the space they occupied is gone too);
// plasmaVol is UNTOUCHED — the real, distinguishing two-sided signature
// versus updateHemorrhage's proportional loss.
//
// MAGNITUDE, cited not guessed: WHO severe-malaria criteria (WHO, "Severe
// falciparum malaria," Trans R Soc Trop Med Hyg 2000/WHO 2015 guidelines)
// define severe malarial anemia as Hb < 5 g/dL (Hct < 15%) — a real,
// large fall from a normal ~13-15 g/dL, but one that is documented as
// developing over DAYS in a heavy, sustained parasitemia (commonly cited
// >5% parasitized erythrocytes / >250,000 parasites/uL is the threshold
// associated with severe disease — WHO 2000). Within one ~15-30 minute EMS
// encounter, the honest, measurable consequence is a SMALL fraction of
// that total — the same "real, present, small and slow within one call"
// precedent thermalBurn's/hepaticStunning's own comments already establish
// for a process whose real timescale is hours-to-days, not minutes.
export function updateHemolysis(pat, dt) {
    const rate = pat.hemolysisRate || 0;
    if (rate <= 0) return;
    const rbcLoss = pat.rbcMass * rate * dt / 100; // rate is %/min of rbcMass
    if (rbcLoss <= 0) return;
    const hct = pat.totalBloodVol > 0 ? pat.rbcVol / pat.totalBloodVol : HCT_NORMAL;
    const rbcVolLoss = hct > 0 ? Math.min(pat.rbcVol, rbcLoss / (NORMAL_HB * 10 / HCT_NORMAL)) : 0;
    pat.rbcMass = Math.max(0, pat.rbcMass - rbcLoss);
    pat.rbcVol = Math.max(0, pat.rbcVol - rbcVolLoss);
    // The destroyed cells' own volume leaves the vascular space (they are
    // gone, not converted to plasma), but nothing removes plasma — this is
    // the one line that makes this mechanism genuinely different from
    // updateHemorrhage's proportional loss above.
    pat.totalBloodVol = Math.max(0, pat.totalBloodVol - rbcVolLoss);
}

export function updateFluidShifts(pat, dt) {
    // --- ENDOTHELIAL BARRIER INJURY -----------------------------------------
    // sigma and Kf were both hard constants, which meant no disease in the
    // library could express the single most important thing a damaged
    // endothelium does. Every capillary-leak state — preeclampsia, sepsis,
    // burns, anaphylaxis, ARDS — had to be faked as an edema number or a blood
    // volume write, because the Starling equation the engine already solves had
    // no injury input. pat.capillaryLeak is that input (0 intact, 1 maximal).
    //
    // The two coefficients move for different reasons and are identified
    // separately:
    //
    //   sigma (reflection coefficient) is how well the barrier retains albumin.
    //   The whole-body value in health is ~0.9. Endothelial injury opens the
    //   protein-permeable pathway: the transcapillary escape rate of albumin,
    //   ~5%/h normally, roughly doubles-to-triples in severe systemic
    //   inflammation and is measurably raised in preeclampsia. A fall to ~0.55
    //   at maximal injury reproduces that order of magnitude, and — this is the
    //   part that matters clinically — it also collapses the oncotic term
    //   sigma*(ivOnc - isOnc) that normally HOLDS water in the vessel, because
    //   protein that has crossed raises isOnc on the far side of the membrane.
    //
    //   Kf (filtration coefficient) is bulk hydraulic conductivity — surface
    //   area times permeability to water. It rises several-fold in the same
    //   states; 3x at maximal injury is the conservative end of the reported
    //   range and is what sets the SPEED of accumulation rather than its
    //   endpoint.
    //
    // The pathognomonic combination of these two is a patient who is
    // simultaneously intravascularly DEPLETED and grossly EDEMATOUS. That is
    // emergent here: neither state is written anywhere. It is what preeclampsia
    // looks like, and it is why filling such a patient with crystalloid drowns
    // her rather than restoring her pressure.
    // --- GLYCOCALYX DAMAGE (shock- and volume-driven barrier injury) ---------
    // capillaryLeak is a condition-owned input (sepsis, burns, anaphylaxis...).
    // The endothelial glycocalyx is also shed by the circulation itself: by
    // hypoperfusion/shock (catecholamine surge, ischemia-reperfusion, hypoxia
    // and inflammatory mediators) and by acute hypervolaemia (atrial natriuretic
    // peptide release on stretch). It is lost over tens of minutes and rebuilt
    // over days, so a patient resuscitated from prolonged shock retains less of
    // the next litre of crystalloid than the same patient before the insult
    // (Hahn; Milford and Reade, Crit Care 2019). Driven here by three things the
    // engine already tracks: how far MAP is below its own reference, serum
    // lactate above 2, and blood volume above the defended target. Rise
    // tau 20 min, recovery tau 12 h. The coefficients are modelling choices to
    // give those timescales and a bounded 0-1 range, not measured constants.
    const mapRefG = pat.mapBaseline || 93;
    const shockDrive = Math.max(0, Math.min(1, (0.75 * mapRefG - (pat.map ?? mapRefG)) / (0.4 * mapRefG)));
    const lactateDrive = Math.max(0, Math.min(1, ((pat.lactate ?? 1) - 2) / 6));
    const tgtBV = pat.targetBloodVol || pat.totalBloodVol || 1;
    const hypervolDrive = Math.max(0, Math.min(1, ((pat.totalBloodVol || 0) / tgtBV - 1.15) / 0.3));
    const glyTarget = Math.max(shockDrive, lactateDrive, hypervolDrive);
    const glyTau = glyTarget > (pat.glycocalyxDamage ?? 0) ? 20 : 720;   // minutes
    pat.glycocalyxDamage = (pat.glycocalyxDamage ?? 0) + (glyTarget - (pat.glycocalyxDamage ?? 0)) * (1 - Math.exp(-dt / glyTau));
    // Barrier injury as the Starling terms see it: the condition-owned leak and
    // the glycocalyx loss combine as independent insults.
    const leak = 1 - (1 - Math.max(0, Math.min(1, pat.capillaryLeak || 0))) * (1 - 0.7 * pat.glycocalyxDamage);
    const sigma = 0.9 - 0.35 * leak;

    // --- CAPILLARY HYDROSTATIC PRESSURE ---------------------------------------
    // Pc = Pv + f (Pa - Pv): venular-end pressure plus the fraction f of the
    // arteriolar-to-venous drop that reaches the capillary, which is set by the
    // pre- to post-capillary resistance ratio. The previous form carried only
    // the venous half (10 + 0.5 CVP), so a falling arterial pressure and
    // sympathetic precapillary constriction, the two things that actually
    // produce absorption after hemorrhage, had no effect on it at all.
    //   f is ~0.3 at rest (published estimates span ~0.15-0.35 depending on the
    //   bed) and falls as alpha tone constricts the arterioles.
    //   The arterial term is relative to a SLOW reference MAP (tau 3 h, starting
    //   at the typical settled resting fraction of the age baseline) so a
    //   patient's own resting pressure contributes nothing, and absorption fades
    //   as the reference adapts. It is clamped: absorption cannot exceed about
    //   9 mmHg of pressure drop, and a hypertensive patient's arteriolar
    //   autoregulation lets only a small part of a pressure rise through.
    if (pat._pcMapRef == null) pat._pcMapRef = 0.93 * mapRefG;
    pat._pcMapRef += ((pat.map ?? pat._pcMapRef) - pat._pcMapRef) * (1 - Math.exp(-dt / 180));
    const toneAboveRest = Math.max(0, (pat.alphaTone ?? 0.24) - 0.24);
    // Pc_arterial-side = f(tone) x (MAP - 5), where f is the fraction of the
    // arteriolar-to-venous drop that reaches the capillary (0.25 at rest; ~0.15-0.35
    // across beds). Precapillary constriction LOWERS f, which is the main reason
    // capillary pressure falls in hemorrhage even while compensation holds MAP:
    // an earlier form took only the change in MAP, so as the reflexes improved,
    // autotransfusion fell from +0.30 to +0.13 L. The patient's own resting
    // value (f0 x (reference MAP - 5)) is subtracted, so a resting patient adds 0.
    // The 2.5 is chosen so that the tone a 20-25% bleed produces (alpha ~0.55, SVR
    // ~1.9x) roughly doubles the pre:post-capillary resistance ratio (f 0.25 -> 0.14),
    // a modelling choice; 1.2 left autotransfusion at +0.12 L once the reflexes held MAP.
    const F_ART0 = 0.25;
    const fArt = F_ART0 / (1 + 2.5 * toneAboveRest);
    const dPcArt = Math.max(-9, Math.min(2, fArt * ((pat.map ?? pat._pcMapRef) - 5) - F_ART0 * (pat._pcMapRef - 5)));
    // Venous-end offset 9.05 (was 10): with the filtration coefficient raised to
    // its whole-body value below, the settled adult resting net pressure must fall
    // from ~1.3 to ~0.4 mmHg so that net filtration x Kf stays equal to resting
    // lymph return (~0.0025 L/min). Same resting balance, faster dynamics.
    // Resting balance for ADAPTED steady states. A patient who declares
    // `_starlingNeutral` (pregnancy at term: plasma volume +50% with albumin mass
    // +19%, so oncotic pressure sits ~30% lower) is by definition in a stable
    // circulation, but at the physiological filtration coefficient that lower
    // oncotic pressure would be a +6.5 mmHg resting net filtration, ~60 L/day of
    // leak the renal controller could not match, and the expanded plasma volume
    // drained away (term EDV fell 112.6 -> 108.7 mL in 10 min). The offset below
    // cancels, once, the net pressure that patient's own protein state produces
    // at normal venous pressure and normal mean pressure, leaving the same
    // +0.4 mmHg resting balance an adult has. Deviations from that state (a
    // bleed, venous congestion, a capillary leak, a change in albumin) act on top
    // of it unchanged. Opt-in: ordinary patients are already balanced by the
    // constants above and keep a zero offset, and disease states that START with
    // an albumin deficit are deliberately not neutralised.
    if (pat._starlingNeutral && pat._starlingOffset == null) {
      const ivOnc0 = oncoticPressureFromMass(pat.ivAlbuminMass, pat.plasmaVol);
      const isOnc0 = oncoticPressureFromMass(pat.isAlbuminMass, pat.interstitialVol);
      const exc0 = pat.interstitialVol - (pat.interstitialVolBaseline ?? pat.interstitialVol);
      const piRef = -3 + (exc0 < 0 ? exc0 * 8 : 0);
      const netRef = (9.05 + 0.5 * 5 - piRef) - 0.9 * (ivOnc0 - isOnc0);
      pat._starlingOffset = 0.4 - netRef;
    }
    const capPressure = 9.05 + 0.5 * (pat.cvp || 5) + dPcArt + (pat._starlingOffset ?? 0);

    // --- INTERSTITIAL PRESSURE: THE BRAKE ON ABSORPTION -----------------------
    // The interstitium is a tight gel in its negative-pressure range: removing a
    // small volume makes its pressure markedly more negative, which pulls fluid
    // back out of the capillary. That is what makes post-hemorrhage absorption
    // TRANSIENT and self-limiting (the revised Starling picture) instead of a
    // flat flow that continues until something runs out. Above baseline the
    // compliance rises steeply (the edema "safety factor"), so the existing
    // edema behaviour keeps its fixed pressure. 8 mmHg/L below baseline is a
    // calibration choice that bounds absorption near half a litre for a 4 mmHg
    // fall in Pc; it is not a measured constant.
    const interExcess = pat.interstitialVol - (pat.interstitialVolBaseline ?? pat.interstitialVol);
    const interPressure = -3 + (interExcess < 0 ? interExcess * 8 : 0);
    const ivOnc = oncoticPressureFromMass(pat.ivAlbuminMass, pat.plasmaVol);
    const isOnc = oncoticPressureFromMass(pat.isAlbuminMass, pat.interstitialVol);
    const netPressure = (capPressure - interPressure) - sigma * (ivOnc - isOnc);
    // fluidKinetics is a per-patient trait (patient.js): published crystalloid
    // volume-kinetic studies show a several-fold spread in how much of an
    // infusion stays intravascular between individuals.
    // Whole-body filtration coefficient ~6.7 mL/min/mmHg (Guyton and Hall) =
    // 0.0067 L/min/mmHg, up from 0.002, which was too slow for the 0.3-0.5 L
    // of post-hemorrhage autotransfusion over 15-30 min the literature reports
    // (not verified against its primary source; a soft target).
    const Kf = 0.0067 * (1 + 2 * leak) * (pat.fluidKinetics ?? 1);
    const Jv = Kf * netPressure * dt;
    if (Jv > 0) {
      const move = Math.min(Jv, pat.plasmaVol * 0.1);
      pat.plasmaVol -= move;
      pat.interstitialVol += move;
      pat.totalBloodVol -= move;
      const albuminMove = pat.ivAlbuminMass * (move / (pat.plasmaVol + move)) * (1 - sigma);
      pat.ivAlbuminMass -= albuminMove;
      pat.isAlbuminMass += albuminMove;
    } else if (Jv < 0) {
      const move = Math.min(-Jv, pat.interstitialVol * 0.1);
      pat.plasmaVol += move;
      pat.interstitialVol -= move;
      pat.totalBloodVol += move;
      const albuminMove = pat.isAlbuminMass * (move / (pat.interstitialVol + move)) * (1 - sigma);
      pat.isAlbuminMass -= albuminMove;
      pat.ivAlbuminMass += albuminMove;
    }
    // --- LYMPHATIC RETURN (queue item V2-21) ---
    // Net capillary filtration is not a one-way leak: the lymphatics drain the
    // interstitium back into the circulation and carry the filtered protein
    // with it. Without this the Starling equation bleeds plasma into the
    // interstitium indefinitely — a completely healthy patient lost ~3.7% of
    // plasma volume every 30 min and progressively hemoconcentrated. Lymph
    // flow rises as the interstitium distends (the "edema safety factor"), so
    // the interstitium has an equilibrium: at rest, lymph return balances
    // filtration; when filtration rises, a modest interstitial expansion
    // drives enough extra lymph to match it — UP TO A REAL, FINITE CEILING.
    //
    // Normal resting lymph flow (thoracic-duct return) is ~2-4 L/day, i.e.
    // ~0.0014-0.0028 L/min (Guyton & Hall, Textbook of Medical Physiology,
    // ch. 16 — "Lymphatic System" and its discussion of the interstitial
    // fluid/lymph flow curve). Under increased capillary filtration the
    // lymphatics can raise their own flow roughly 10-20x above that resting
    // rate before their pumping capacity is exceeded — this is the
    // physiological "safety factor" that is WHY mild-to-moderate capillary
    // leak (a stable early-sepsis patient, a modest allergic reaction) does
    // not immediately produce visible edema: the lymphatics are quietly
    // absorbing the extra filtrate. Only once filtration exceeds that
    // ~10-20x reserve — severe sepsis, burns, anaphylaxis, preeclampsia at
    // their own shipped severities — does the reserve get exhausted and
    // interstitial fluid genuinely accumulate, unbounded, for as long as the
    // leak persists. `lymphaticCapacity` below is set at 15x the resting
    // reference (a value picked in the middle of that cited 10-20x range,
    // not fitted to any one condition's own already-calibrated trajectory).
    //
    // `pat.lymphaticObstruction` (0-1, default 0) is the mechanism's other
    // real, previously-missing lever: a real, if less commonly encountered,
    // cause of edema in its own right (post-surgical/radiation lymphedema,
    // filariasis, malignant lymphatic invasion) — no condition currently
    // sets it, but the field exists as a general handle the same way
    // `pat.capillaryLeak` is a general handle several conditions share,
    // rather than something a future condition would need to invent state
    // for from scratch.
    const isBase = pat.interstitialVolBaseline ?? pat.interstitialVol;
    const excess = pat.interstitialVol - isBase;
    const lymphaticObstruction = Math.max(0, Math.min(1, pat.lymphaticObstruction || 0));
    // Resting lymph reference and the real, finite reserve ceiling, both in
    // L/min. 0.0025 L/min (~3.6 L/day) sits inside the cited 2-4 L/day range;
    // 15x that is the reserve capacity — the actual, previously-missing cap.
    const lymphRestingRef = 0.0025;
    const lymphaticCapacity = lymphRestingRef * 15 * (1 - lymphaticObstruction);
    pat.lymphaticCapacity = lymphaticCapacity;
    if (excess > 0) {
      const lymphGain = 0.02;                       // L/min per L of interstitial excess, below the ceiling
      // The reserve ceiling is the mechanism this queue item was filed to add:
      // without it, lymphGain*excess grows without bound and can match ANY
      // filtration rate, so even a severe, sustained capillary leak would be
      // fully compensated and produce no visible edema — the opposite of the
      // real clinical picture. Capped here, a filtration rate that exceeds
      // the ceiling genuinely outpaces drainage and the interstitium
      // accumulates fluid for as long as that holds, exactly as real severe
      // capillary-leak edema does.
      const lymphaticFlow = Math.min(lymphGain * excess, lymphaticCapacity);
      pat.lymphaticFlow = lymphaticFlow;
      const lymph = Math.min(lymphaticFlow * dt, pat.interstitialVol * 0.1);
      if (lymph > 0) {
        pat.interstitialVol -= lymph;
        pat.plasmaVol += lymph;
        pat.totalBloodVol += lymph;
        // Lymph returns interstitial protein to the circulation — this is how
        // albumin gets back, and why the oncotic gradient is sustainable.
        const prot = pat.isAlbuminMass * (lymph / Math.max(0.001, pat.interstitialVol + lymph));
        pat.isAlbuminMass -= prot;
        pat.ivAlbuminMass += prot;
      }
    } else {
      pat.lymphaticFlow = 0;
    }
    pat.ivProtein = pat.plasmaVol > 0 ? pat.ivAlbuminMass / pat.plasmaVol : 0;
    pat.isProtein = pat.interstitialVol > 0 ? pat.isAlbuminMass / pat.interstitialVol : 0;
}

export function updateMetabolism(pat, dt) {
    const hb = pat.hb ?? 0;   // derived once per substep in patient.js
    // CARBON MONOXIDE POISONING: the COHb-bound fraction of hemoglobin is
    // simply unavailable to carry oxygen (real functional anemia, not a
    // change to the oxyhemoglobin dissociation curve of the REMAINING
    // Hb — pat.sao2 itself, computed in respiratory.js from PaO2/pH/PaCO2,
    // is left alone). This is the authoritative caO2 site (last write wins
    // over respiratory.js's own intermediate computation, since this runs
    // later in the per-tick substep order) — every organ delivery signal in
    // this engine (brainO2, hepaticDO2, gutDO2, skinDO2, renalDO2, the do2
    // term below) already derives from caO2, so a real, previously-hidden
    // hypoxic consequence reaches all of them from this one change, with no
    // second, per-organ mechanism needed. Deliberately does NOT add a
    // separate direct-cytochrome-oxidase-toxicity term: real CO does have
    // one at high levels, but no well-anchored coefficient for it was found,
    // and the oxygen-delivery collapse alone already reaches the correct
    // downstream severity (confusion via brainO2, ATP failure via
    // energyFailure below) — see conditions.js's carbonMonoxidePoisoning for
    // the full reasoning.
    const cohbFrac = Math.min(0.95, pat.cohb || 0);
    // METHEMOGLOBIN (queue item V2-30): the ferric fraction of Hb, like the
    // CO-bound fraction above, is simply unavailable to carry O2 — a second,
    // separate functional-anemia mechanism composing with cohb rather than
    // replacing it (a real patient could in principle carry both, though no
    // shipped condition does).
    const metHbFrac = Math.min(0.9, pat.metHb || 0);
    pat.caO2 = 1.34 * hb * (1 - cohbFrac - metHbFrac) * pat.sao2 / 100 + 0.003 * pat.pao2;
    const do2 = pat.co * pat.caO2 * 10;
    // PUBLISHED (queue item 7, cyanidePoisoning). This was a local only, which
    // left mechanismWiring.mjs's own snapshot reading a `p.do2` nothing ever
    // assigned — a real dead field, caught by grep before it could assert
    // anything. It is the engine's whole-body oxygen DELIVERY term, and the
    // delivery-vs-utilization contrast cyanide exists to teach cannot be
    // asserted two-sided without being able to read it: the claim is precisely
    // that do2 is NORMAL while energyFailure is severe.
    pat.do2 = do2;
    // METABOLIC RATE IS NOT CONSTANT.
    // Resting VO2 is the floor, not the value. Oxygen consumption — and with it
    // CO2 production — rises with:
    //   * fever      ~10-13% per degree C above 37 (and falls with hypothermia)
    //   * adrenergic drive (catecholamines raise metabolic rate substantially)
    //   * WORK OF BREATHING: normally ~2-3% of total VO2, but 20-30% in severe
    //     respiratory distress — the respiratory muscles become a major consumer
    //   * seizure / shivering: several-fold
    // Treating it as fixed meant a febrile, seizing or severely dyspnoeic patient
    // consumed exactly as much oxygen as one at rest, and therefore produced
    // exactly as much CO2. That is why tachypnoeic patients over-blew their CO2
    // into an implausible alkalosis (measured pH 7.53-7.59 in trauma and PE):
    // real patients breathing hard also MAKE more CO2, which limits how far the
    // arterial value can fall.
    // Scaled by this patient's own metabolicRate trait (queue item 50,
    // patient.js) — real per-patient basal metabolic variability on top of
    // the age/weight-derived reference, independent of any disease process.
    const restVO2 = pat.ageProfile.totalVO2() * (pat.metabolicRate ?? 1);
    const feverFactor = 1 + Math.max(-0.3, Math.min(0.8, ((pat.coreTemp ?? 37) - 37) * 0.11));
    const adrenergic = 1 + Math.min(0.5, Math.max(0, (pat.beta1Tone ?? 0) - 0.2) * 0.35);
    // Work of breathing scales with minute ventilation above resting and with the
    // impedance it must be delivered against.
    const restMV = restVO2 * 0.025;                    // L/min, ~ resting minute ventilation
    const mv = Math.max(0, (pat.vt || 0) * (pat.rr || 0));
    const wobRatio = Math.max(0, mv / Math.max(0.1, restMV) - 1);
    const loadFactor = 1 + (pat.effectiveBroncho ?? pat.broncho ?? 0) * 1.5;
    const wob = 1 + Math.min(0.35, wobRatio * 0.10 * loadFactor);
    const seizing = pat.seizing ? 2.2 : 1;
    // AGITATION-SPECIFIC METABOLIC DEMAND (queue item V2-22, second half).
    // pat.agitationBurden (excitedDelirium/cocaineToxicity/neurolepticMalignant
    // Syndrome/serotoninSyndrome) already drives pat.agitation, a purely
    // BEHAVIORAL/display quantity in neuro.js, and indirectly raises adrenergic
    // demand above only through whatever sympathetic tone the underlying
    // condition separately generates (hrBase/baseSVR) — but nothing here ever
    // treated the physical act of sustained struggling/psychomotor agitation
    // itself as a real, direct oxygen-consuming muscular activity, distinct from
    // the generic sympathetic-tone-driven `adrenergic` term two lines above.
    // Real clinical fact, and the actual reason excited delirium produces severe
    // lactic acidosis and hyperthermia even before any restraint/struggle with
    // responders: sustained gross-motor agitation is genuine, ongoing muscular
    // work, not just an autonomic/thermal side effect of the underlying crisis.
    // No study was found quantifying an agitation-specific VO2 multiplier
    // precisely (stated honestly, per this file's own citation discipline) —
    // the anchor used here is the closest documented proxy: the Ainsworth et al.
    // Compendium of Physical Activities classes "restless/agitated behavior" and
    // comparable low-intensity, intermittent whole-body motor activity around
    // 2-3 METs, i.e. roughly 30-40% above resting VO2 for a WHOLE-BODY average
    // (agitation is not sustained peak full-body exertion the way a seizure's
    // generalized tonic-clonic contraction is, hence a materially smaller
    // multiplier than the seizure term just above, not the same order).
    const agitationVO2 = 1 + Math.min(0.4, (pat.agitationBurden ?? 0) * 0.4);
    pat.vo2Demand = restVO2 * feverFactor * adrenergic * wob * seizing * agitationVO2;
    const vo2Demand = pat.vo2Demand;
    const criticalDO2 = vo2Demand * 1.2;
    let actualVO2;
    if (do2 >= criticalDO2) {
      actualVO2 = vo2Demand;
    } else if (do2 <= 0) {
      actualVO2 = 0;
    } else {
      actualVO2 = vo2Demand * (do2 / criticalDO2);
    }
    // HISTOTOXIC HYPOXIA (cyanide poisoning, queue item 7, Toxicology):
    // cytochrome c oxidase inhibition blocks the terminal step of the
    // electron transport chain, so tissue cannot USE oxygen no matter how
    // much is delivered (do2 above can be normal or high). This is the
    // genuinely missing mechanism CO's own comment above explains it did NOT
    // need — CO's route is a pure delivery (caO2) collapse. pat.cytochromeBlock
    // (0-1, conditions.js's cyanidePoisoning; general enough for any future
    // cytochrome-oxidase toxin) caps actualVO2 at vo2Demand*(1-block),
    // independent of the do2-limited branch above — the two terms compose by
    // MIN, so either delivery failure or utilization failure alone can drive
    // oxygenDebt/energyFailure/lactate, and a patient with both takes the
    // worse of the two rather than double-penalizing.
    const cytochromeBlock = Math.min(1, Math.max(0, pat.cytochromeBlock ?? 0));
    if (cytochromeBlock > 0) actualVO2 = Math.min(actualVO2, vo2Demand * (1 - cytochromeBlock));
    // MICROVASCULAR EXTRACTION FAILURE — the same shape as the histotoxic term
    // above, and for the same reason: oxygen that reaches the capillary bed but
    // not the cell is oxygen the tissue cannot use, however much is delivered.
    // The difference is where the block sits. Cyanide stops the mitochondrion;
    // heterogeneous capillary flow in sepsis and other cytokine-driven states
    // means blood bypasses whole capillary units, so it is a DISTRIBUTION
    // failure inside an organ rather than a cellular one. Both compose by MIN
    // with each other and with the delivery-limited branch, so the worst of the
    // three binds and a patient with two of them is not penalized twice.
    // pat.o2ExtractionDefect is written by inflammation.js from cytokineLoad;
    // see that file for the mechanism, the De Backer anchor and the
    // measurement. The consequence chain is the one that already exists:
    // oxygenDebt -> energyFailure -> tissue lactate, plus a RISING svO2
    // (respiratory.js derives it as sao2 * (1 - actualVO2/do2)), which is the
    // real bedside signature of this lesion and needs no write of its own.
    const extractionDefect = Math.min(1, Math.max(0, pat.o2ExtractionDefect ?? 0));
    if (extractionDefect > 0) actualVO2 = Math.min(actualVO2, vo2Demand * (1 - extractionDefect));
    pat.actualVO2 = actualVO2;
    const oxygenDebt = Math.max(0, vo2Demand - actualVO2);
    // CELLULAR ENERGY FAILURE, published as the fraction of oxidative demand
    // that delivery cannot meet: 0 when perfusion covers metabolism, 1 when
    // there is no delivery at all. It was computed here already and thrown
    // away after making lactate. Publishing it gives the rest of the engine a
    // single, mechanistically-derived measure of how far short of its ATP
    // requirement the tissue is running — which is what actually drives
    // ion-pump failure (see the Na/K-ATPase term in renal.js) rather than each
    // module inventing its own ischemia proxy.
    pat.energyFailure = vo2Demand > 0 ? Math.min(1, oxygenDebt / vo2Demand) : 0;
    // NON-ISCHEMIC lactate sources: these are systemic (sepsis's impaired
    // mitochondrial pyruvate utilization even in well-perfused tissue,
    // stress/beta-2-agonist-driven aerobic glycolysis), not a regional
    // no-flow phenomenon, so they add to SERUM lactate directly rather than
    // routing through the tissue compartment below.
    let lactateProd = 0;
    if (pat.riskFactors.sepsis) lactateProd += 0.05;
    lactateProd += (pat.sympathetic - 0.3) * 0.05;
    // REGIONAL HYPOPERFUSION. Global oxygen delivery (do2 vs criticalDO2 above)
    // stays well above the anaerobic threshold through most of a hemorrhage, yet
    // lactate rises early in class II-III shock: sympathetic vasoconstriction
    // deliberately shuts down the skin, muscle and splanchnic beds to defend the
    // brain and heart, and those beds go anaerobic first. gutDO2 and skinDO2
    // (neuro.js, last tick's values) are the engine's regional delivery signals
    // and until now fed nothing in this function. Both read ~0.77 at rest (they
    // are 1 - alpha tone), so the term is the fractional shortfall from rest, zero
    // for a resting patient. 0.08 mmol/L/min at a total shutdown of both beds is a
    // modelling choice sized so a 30% hemorrhage drifts to a lactate of ~2-4
    // within an hour (0.02 and 0.05, added to serum, gave only 1.4-1.6 at 90 min) once clearance (also hepatic-flow limited) saturates; it is
    // not a measured rate. It also means a pressor-driven vasoconstricted patient
    // makes lactate, which is real.
    const REST_REGIONAL_DO2 = 0.77;
    const regionalDO2 = 0.5 * ((pat.gutDO2 ?? REST_REGIONAL_DO2) + (pat.skinDO2 ?? REST_REGIONAL_DO2));
    // Made LOCALLY, so it goes into the tissue compartment below and reaches serum
    // through the washout exchange (added straight to serum it was cancelled by
    // that exchange, which pulls serum back toward the tissue level at 0.15/min:
    // measured, production of 0.075/min raised serum lactate by only 0.027/min).
    const regionalLactateProd = 0.08 * Math.max(0, Math.min(1, 1 - regionalDO2 / REST_REGIONAL_DO2));
    if (pat.beta2Tone > 0.2) lactateProd += 0.02;

    // TISSUE / SERUM LACTATE SPLIT (queue item 15) — RESOLVED. In true
    // no-flow, anaerobic glycolysis still produces lactate LOCALLY, but there
    // is no circulation to carry it to the venous sampling site — this
    // model previously let ISCHEMIC lactate production add straight to
    // pat.lactate every tick regardless of flow, so serum lactate rose
    // smoothly THROUGH an arrest instead of staying relatively flat and then
    // spiking after ROSC (the documented "washout phenomenon": tissue
    // lactate that accumulated during no-flow is released once circulation
    // resumes). pat.tissueLactate now accumulates unconditionally from the
    // SAME oxygen-debt term (unchanged coefficient, just relocated) and
    // exchanges into serum at a rate set by how much flow is actually
    // reaching the tissue — do2/criticalDO2 is already computed above for
    // actualVO2, reused here rather than inventing a second flow proxy. At
    // true no-flow (do2=0) the exchange rate is genuinely zero: nothing
    // ischemic reaches the sample. Once flow is restored the two
    // compartments equilibrate quickly, producing the spike.
    if (pat.tissueLactate == null) pat.tissueLactate = pat.lactate;
    const tissueLactateProd = oxygenDebt * 0.005 + regionalLactateProd;   // global debt (old coefficient) + regional hypoperfusion
    pat.tissueLactate = Math.min(80, pat.tissueLactate + tissueLactateProd * dt);
    const perfusionFrac = criticalDO2 > 0 ? Math.max(0, Math.min(1, do2 / criticalDO2)) : 1;
    const washoutRate = 0.15 * perfusionFrac;          // per-minute equilibration toward tissue level
    const ischemicWashout = (pat.tissueLactate - pat.lactate) * Math.min(1, washoutRate * dt);

    pat.lactate += lactateProd * dt + ischemicWashout;
    // QUEUE ITEM V2-12 — hepatic clearance is now gated on REAL-TIME hepatic
    // flow (pat.hepaticDO2, item 42), not only on accumulated structural
    // liver injury. Before this fix, clearance read `pat.liverInjury` only —
    // a slow accumulator that takes tens of minutes to move — so a patient
    // in acute cardiogenic/obstructive shock with hepaticDO2 collapsed to
    // near zero (real hepatic hypoperfusion, right now) still cleared
    // lactate at nearly the full baseline rate, because the liver hadn't yet
    // accrued measurable structural injury. That is the real "type A lactic
    // acidosis" gap this item names: shock worsens serum lactate via BOTH
    // increased production (already modeled above, sepsis/sympathetic) AND
    // impaired clearance (previously NOT modeled in real time).
    //
    // Coefficient: hepatic lactate clearance capacity roughly halving at
    // ~50% reduction in hepatic blood flow is a commonly cited
    // approximation in the critical-care lactate literature (a rough
    // clinical rule of thumb, not a single precise trial figure — stated
    // honestly since a more precise number was not found). hepaticDO2 is
    // already normalized to ~1 at rest (hepaticFlow * caO2/20, neuro.js), so
    // a direct multiply on the hepatic-clearance term reproduces that
    // roughly-linear halving relationship without inventing a new curve.
    // Floored at 0.15 (not 0) because some lactate clearance persists via
    // skeletal muscle/kidney/heart even with near-total hepatic flow loss —
    // the 0.03 baseline term below already represents that non-hepatic
    // route and is left untouched by this gate.
    const hepaticFlowFactor = Math.max(0.15, Math.min(1, pat.hepaticDO2 ?? 1));
    const clearanceCapacity = 0.03 + (1 - pat.liverInjury * 0.5) * 0.02 * hepaticFlowFactor + (pat.gfr > 30 ? 0.01 : 0);
    // BASAL PRODUCTION AND SATURABLE CLEARANCE. Clearance used to be a
    // zero-order sink of 0.06 mmol/L/min against a basal source of ~0, so a
    // resting, healthy patient was pulled from the constructed 1.0 to the 0.5
    // floor within minutes and stayed there. Real resting lactate (~1 mmol/L) is
    // a steady state: red cells, skin, gut and muscle make lactate continuously
    // by glycolysis and the liver, kidney and heart clear it. Clearance is
    // therefore Michaelis-Menten in concentration, approaching the old
    // zero-order capacity when lactate is high (so every shock trajectory that
    // sits well above 1 is nearly unchanged) while falling toward the basal
    // production rate near 1, giving a stable fixed point at 1.0 for a healthy
    // patient. Basal production is a property of tissue, not of the liver, so
    // impaired clearance (liver injury, low hepatic flow) now raises the
    // resting level instead of leaving it at the floor. LACTATE_KM is a
    // calibration choice (the point of half-maximal clearance), not a measured
    // constant.
    const LACTATE_KM = 1.0;
    const CLEARANCE_FULL = 0.06;   // capacity at which the old zero-order sink was sized
    const lactateBasal = CLEARANCE_FULL * (1.0 / (LACTATE_KM + 1.0));
    const lactateClear = (L) => clearanceCapacity * (L / (LACTATE_KM + L));
    pat.lactate = Math.max(0.3, pat.lactate + (lactateBasal - lactateClear(pat.lactate)) * dt);
    // Tissue lactate clears too, once perfusion returns — otherwise a
    // patient who was briefly hypoperfused decades ago (in engine terms, one
    // bad minute) would carry an ever-rising tissue reservoir forever. Same
    // clearance mechanism as serum (hepatic/renal elimination reaches
    // tissue via the SAME circulation that washes it out), applied once
    // flow is meaningfully restored.
    if (perfusionFrac > 0.5) pat.tissueLactate = Math.max(0.3, pat.tissueLactate + (lactateBasal - lactateClear(pat.tissueLactate)) * dt);
    // CEILING IS A NUMERICAL GUARD, NOT A PHYSIOLOGICAL LIMIT.
    //
    // This was Math.min(20), and the physiology genuinely reached it: measured
    // pinned at exactly 20.0 in three trauma scenarios and by ~14 min of
    // untreated arrest. A value resting exactly on a round guard number is the
    // model running out of mechanism, and here it truncated a real consequence —
    // excessLactate below feeds the metabolic acidosis, so clamping lactate was
    // silently clamping how acidotic a dying patient could become.
    //
    // Severe shock and post-arrest states are documented at 20-30+ mmol/L, with
    // survivable extremes reported around 30-40, so 20 sat INSIDE the real
    // range rather than beyond it. Raised to 40 and labeled for what it is: a
    // guard against numerical runaway, not a claim that 40 is a physiological
    // maximum.
    //
    // KNOWN MISSING MECHANISM, deliberately not faked here: in a true no-flow
    // state SERUM lactate cannot track tissue lactate, because there is no
    // circulation to carry it from tissue to the sampling site. Real arrests
    // show the large lactate rise AFTER ROSC — the washout phenomenon — whereas
    // this model raises serum lactate smoothly during the arrest itself.
    // Representing that needs a tissue/serum compartment split, which is a
    // larger change than a rail; noted so the next reader knows the ceiling is
    // not the only thing simplified here.
    pat.lactate = Math.min(40, pat.lactate);
    // hco3/ph/anionGap used to be finished off right here (a direct hco3
    // ratchet from excess lactate, then Henderson-Hasselbalch). Queue item
    // 44 moved that to acidbase.js's updateAcidBase(), which runs later in
    // patient.js's own per-tick pipeline (after renal.js has settled na/k
    // for this tick) — see that file's header for the real strong-ion-
    // difference mechanism lactate now feeds instead of a bare rate.
}
