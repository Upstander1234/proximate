// ─── Northwood EMS Scope of Practice ───────────────────────────────────────
// The one scope of practice for the fictional city of Northwood. Each number is
// the lowest certification that may use the item:
//   0 = Layperson   1 = EMR   2 = EMT   3 = AEMT   4 = Paramedic   5 = Unlimited
//
// To change what a level may do, change the number on that line.
//
// HOW THE NUMBERS WERE MERGED, from the National Model 2019, LA County and San
// Diego County (the comment on each line shows all three; "-" means that county
// sheet does not grant the item at any level):
//   - Where all three name a level, the middle one wins.
//   - Otherwise the national level stands.
//   - No county sheet covers EMR or laypeople, so national decides items it
//     gives to them.
//   - A few house rules keep the EMT and AEMT levels worth playing. They are
//     marked "House rule".
export default {
  id: "northwood",
  name: "Northwood EMS",
  levels: {
    // ── MEDICATIONS ──
    naloxone_in:         0,   // Naloxone (IN). National 0, LA 2, SD 2
    naloxone_im:         1,   // Naloxone (IM). National 1, LA 4, SD 3
    naloxone_iv:         3,   // Naloxone (IV). National 2, LA 4, SD 3
    epiAuto:             1,   // Epinephrine auto-injector. National 1, LA 2, SD 2
    duodote:             1,   // DuoDote auto-injector. National 1, LA 4, SD -
    aspirin:             2,   // Aspirin 324 mg. National 2, LA 2, SD 2
    oralGlucose:         2,   // Oral Glucose 15 g. National 2, LA 2, SD 2
    albuterol:           2,   // Albuterol 5 mg. National 2, LA 4, SD 3. House rule: EMT keeps nebulizers
    ipratropium:         2,   // Ipratropium 0.5 mg. National 2, LA -, SD 4
    epiIM:               3,   // Epinephrine 0.5 mg (1:1000). National 3, LA 4, SD 3
    nebEpi:              3,   // Epinephrine (nebulized) 5 mg (1:1000). National 3, LA -, SD -
    nitroOwn:            2,   // Nitroglycerin - patient's own. National 2, LA 2, SD 2
    nitrous:             2,   // Nitrous oxide (Entonox). National 2, LA -, SD -
    otcAnalgesic:        2,   // OTC analgesic (paracetamol/ibuprofen). National 2, LA -, SD -
    nitro:               3,   // Nitroglycerin 0.4 mg. National 3, LA 4, SD 3
    saline:              3,   // Normal Saline 500 mL. National 3, LA 4, SD 3
    salineMinor:         3,   // Normal Saline 250 mL. National 3, LA -, SD -
    d10:                 3,   // Dextrose 10% 125 mL. National 3, LA 4, SD 3
    glucagon:            3,   // Glucagon 1 mg. National 3, LA 4, SD 3
    fentanyl:            4,   // Fentanyl 50 mcg. National 3, LA 4, SD 4
    morphine:            4,   // Morphine 4 mg. National 3, LA 4, SD 4
    ondansetron:         4,   // Ondansetron 4 mg. National 3, LA 4, SD 4
    metoclopramide:      4,   // Metoclopramide 10 mg. National 4, LA 4, SD 4
    epiIV:               4,   // Epinephrine 1 mg (0.1 mg/mL). National 3, LA 4, SD 4
    ketamine:            4,   // Ketamine. National 4, LA -, SD 4
    ketorolac:           4,   // Ketorolac 15 mg. National 4, LA 4, SD -
    acetaminophenIV:     4,   // Acetaminophen 1 g. National 4, LA -, SD 4
    amiodarone:          4,   // Amiodarone 300 mg. National 4, LA 4, SD 4
    amiodarone2:         4,   // Amiodarone 150 mg (repeat). National 4, LA -, SD -
    lidocaine:           4,   // Lidocaine. National 4, LA 4, SD 4
    lidocaineBlock:      4,   // Lidocaine (hematoma block). National 4, LA -, SD -
    atropine:            4,   // Atropine 1 mg. National 4, LA 4, SD 4
    adenosine:           4,   // Adenosine 12 mg. National 4, LA 4, SD 4
    diltiazem:           4,   // Diltiazem 20 mg. National 4, LA -, SD -
    metoprolol:          4,   // Metoprolol 5 mg. National 4, LA -, SD -
    calcium:             4,   // Calcium Chloride 1 g. National 4, LA 4, SD 4
    bicarb:              4,   // Sodium Bicarbonate 50 mEq. National 4, LA 4, SD 4
    vasopressin:         4,   // Vasopressin 40 U. National 4, LA -, SD -
    pushEpi:             4,   // Push-dose Epinephrine. National 4, LA 4, SD 4
    dexamethasone:       4,   // Dexamethasone 10 mg. National 4, LA -, SD -
    angiotensinII:       5,   // Angiotensin II (Giapreza). National 5, LA -, SD -
    hydrocortisone:      5,   // Hydrocortisone 100 mg. National 5, LA -, SD -
    diphen:              4,   // Diphenhydramine 50 mg. National 4, LA 4, SD 4
    midazolam:           4,   // Midazolam 5 mg. National 4, LA 4, SD 4
    olanzapine:          4,   // Olanzapine 10 mg ODT. National 4, LA -, SD -
    magnesium:           4,   // Magnesium Sulfate 4 g. National 4, LA 4, SD 4
    txa:                 4,   // Tranexamic Acid 1 g. National 4, LA 4, SD 4
    hydroxo:             4,   // Hydroxocobalamin 5 g. National 4, LA 4, SD -
    oxytocin:            4,   // Oxytocin 10 U. National 4, LA -, SD -
    heparin:             4,   // Heparin. National 4, LA -, SD -
    norepi:              5,   // Norepinephrine infusion. National 5, LA 5, SD 5
    phenylephrine:       5,   // Phenylephrine. National 5, LA 5, SD 5
    blood:               5,   // Whole Blood 500 mL. National 5, LA 4, SD 5
    plasma:              5,   // Plasma 500 mL. National 5, LA 4, SD 5
    plasmalyte:          5,   // Plasma-Lyte 500 mL. National 5, LA 5, SD 5
    etomidate:           5,   // Etomidate 20 mg. National 5, LA 5, SD 5
    rocuronium:          5,   // Rocuronium 100 mg. National 5, LA 5, SD 5
    thrombolytic:        4,   // Thrombolytic (alteplase). National 4, LA -, SD -

    // ── PROCEDURES ──
    headTilt:            0,   // Head-tilt / chin-lift. National 0, LA 0, SD 0
    jawThrust:           0,   // Jaw-thrust. National 0, LA 0, SD 0
    mouthMask:           0,   // Mouth-to-mask (pocket mask). National 0, LA 0, SD 0
    mouthMouth:          0,   // Mouth-to-mouth / barrier. National 0, LA 0, SD 0
    cpr:                 0,   // Chest compressions. National 0, LA 0, SD 0
    lucas:               2,   // Mechanical CPR device (LUCAS). National 2, LA 2, SD 2
    aedAnalyze:          0,   // AED, analyze rhythm. National 0, LA 0, SD 0
    aedShock:            0,   // AED, deliver shock. National 0, LA 0, SD 0
    recovery:            0,   // Recovery position. National 0, LA 0, SD 0
    abdThrust:           0,   // Back blows / abdominal thrusts. National 0, LA 0, SD 0
    directPressure:      0,   // Direct pressure. National 0, LA 0, SD 0
    tq:                  0,   // Tourniquet. National 0, LA 0, SD 0
    pack:                0,   // Wound packing. National 0, LA 0, SD 0
    opa:                 1,   // Oropharyngeal airway. National 1, LA 2, SD 2
    bvm:                 1,   // Bag-valve-mask. National 1, LA 2, SD 2
    o2nc:                1,   // Oxygen, nasal cannula. National 1, LA 2, SD 2
    o2nrb:               1,   // Oxygen, NRB 15 L/min. National 1, LA 2, SD 2
    o2mask:              1,   // Oxygen, simple face mask. National 1, LA -, SD -
    suction:             1,   // Suction, upper airway. National 1, LA 2, SD 2
    manualBP:            1,   // Blood pressure - manual. National 1, LA 2, SD 2
    cspine:              0,   // Manual C-spine stabilization. National 0, LA -, SD -
    cCollar:             1,   // Cervical collar. National 1, LA 2, SD 2
    splint:              1,   // Extremity splinting. National 1, LA 2, SD 2
    npa:                 2,   // Nasopharyngeal airway. National 2, LA 2, SD 2
    sga:                 3,   // Supraglottic airway (i-gel / King LT). National 3, LA 4, SD 4. House rule: AEMT keeps supraglottic airways
    cpap:                2,   // CPAP. National 2, LA 2, SD 2
    pulseox:             2,   // Pulse oximeter. National 2, LA 2, SD 2
    autoBP:              2,   // Blood pressure, automated (background). National 2, LA 2, SD 2
    ecgAcquire:          2,   // 12-lead, acquire and transmit. National 2, LA 4, SD 4. House rule: EMT can record and send a 12-lead
    traction:            2,   // Traction splint. National 2, LA 2, SD 2
    hematomaBlock:       4,   // Hematoma block (lidocaine, fracture site). National 4, LA -, SD -
    fundalMassage:       2,   // Fundal massage. National 2, LA -, SD -
    chestSeal:           1,   // Vented chest seal. National 1, LA 2, SD 2
    pelvicBinder:        1,   // Pelvic binder. National 1, LA 2, SD -
    warm:                1,   // Active warming. National 1, LA 2, SD -
    moveToShade:         0,   // Move to shade. National 0, LA -, SD -
    activeCooling:       1,   // Active cooling (ice packs / misting). National 1, LA -, SD -
    passiveCooling:      1,   // Passive cooling (remove excess clothing/blankets). National 1, LA -, SD -
    iv:                  3,   // IV - 18g antecubital. National 3, LA 4, SD 3
    io:                  3,   // IO - humeral head. National 3, LA 4, SD 4. House rule: AEMT keeps IO
    etco2:               3,   // Waveform capnography. National 3, LA 4, SD 4. House rule: AEMT keeps capnography
    defib:               4,   // Defibrillate 200 J (manual). National 4, LA 4, SD 4
    cardiovert:          4,   // Synchronised cardioversion. National 4, LA 4, SD 4
    pacing:              4,   // Transcutaneous pacing. National 4, LA 4, SD 4
    icdMagnet:           4,   // Magnet (suspend ICD therapy). National 4, LA -, SD -
    headElevate:         0,   // Elevate head of bed 30°. National 0, LA -, SD -
    ett:                 4,   // Endotracheal intubation. National 4, LA 4, SD 4
    laryngoscopy:        4,   // Direct laryngoscopy (Magill forceps). National 4, LA 4, SD 4
    cric:                4,   // Cricothyrotomy. National 4, LA -, SD -
    sutureCric:          4,   // Suture the cric site. National 4, LA -, SD -
    needleD:             4,   // Needle decompression. National 4, LA 4, SD 4
    valsalva:            4,   // Valsalva maneuver. National 4, LA 4, SD 4
    chestTube:           5,   // Tube thoracostomy. National 5, LA 5, SD 5
    vent:                5,   // Transport ventilator. National 5, LA 5, SD 5
    ultrasound:          5,   // Ultrasound (eFAST). National 5, LA 5, SD 5
    reboa:               5,   // REBOA. National 5, LA 5, SD 5
    paCath:              5,   // Pulmonary artery catheter. National 5, LA 5, SD 5
    artLine:             5,   // Arterial line. National 5, LA 5, SD 5
    glucometer:          2,   // Glucometer. National 2, LA 2, SD 2
    pads:                0,   // Defib pads. National 0, LA 0, SD 0
  },
};
