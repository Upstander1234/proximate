// medicinePrep.js: preparing an injectable medicine properly, as rules only. No Babylon, no DOM,
// no physiology, so src/scripts/verifyMedicinePrep.mjs checks it in Node.
//
// Only the injectable medicines the 3D call already offers by name are prepared here: the
// epinephrine dose as an ampule and the glucagon dose as a vial. No drug data is added or changed.
//
// What the rules enforce:
//   - An ampule is snapped at the neck before anything is drawn. Drawing from a sealed ampule fails,
//     says why and leaves nothing in the syringe.
//   - An ampule is drawn with a filter needle or a blunt fill needle. A regular needle still draws,
//     but it records a fault and the shift score carries the error.
//   - A vial is primed with air before the draw. Without air the draw still happens, but it takes
//     much longer (the caller passes NO_AIR_MULT to the existing act timer).
//   - The syringe is labelled with the medicine name before it is given. Giving an unlabelled
//     syringe records a fault.

/** [G] How much longer a draw from a vial that was not primed with air takes. */
export const NO_AIR_MULT = 2.5;

/** The injectable medicines the scene already offers, with the container each one comes in. */
export const PREP_MEDS = Object.freeze([
  Object.freeze({ id: "epiIM", drugId: "epiIM", name: "Epinephrine 0.5 mg IM", short: "epinephrine", container: "ampule", needle: "filter" }),
  Object.freeze({ id: "glucagonIM", drugId: "glucagon", name: "Glucagon 1 mg IM", short: "glucagon", container: "vial", needle: "blunt" }),
]);

/** The needles on the tray: the two fill needles and a regular needle. */
export const NEEDLES = Object.freeze(["filter", "blunt", "regular"]);
export const NEEDLE_LABEL = Object.freeze({ filter: "filter needle", blunt: "blunt fill needle", regular: "regular needle" });

export const medById = (id) => PREP_MEDS.find((m) => m.id === id) ?? null;

/** The short message for a draw from a sealed ampule. */
export const SEALED_AMPULE = "The ampule is still sealed. Break the top off first.";

/**
 * The preparation state for the injectables. Each medicine has its own container state; nothing
 * here knows the patient or the engine.
 */
export function createMedicinePrep() {
  const state = {};
  for (const m of PREP_MEDS) {
    state[m.id] = { broken: false, air: false, needle: null, drawn: false, label: null };
  }
  const get = (id) => {
    const med = medById(id);
    return med ? { med, st: state[id] } : null;
  };

  /** Break the top off an ampule. A vial has no ampule neck to break. */
  function breakAmpule(id) {
    const g = get(id);
    if (!g) return { ok: false, why: "That medicine is not on the tray." };
    if (g.med.container !== "ampule") return { ok: false, why: `The ${g.med.short} comes in a vial, not an ampule.` };
    if (g.st.broken) return { ok: false, why: "The ampule is already open." };
    g.st.broken = true;
    return { ok: true, text: `You snap the ${g.med.short} ampule open at the neck.` };
  }

  /** Inject air into a vial before drawing. An ampule has no stopper. */
  function injectAir(id) {
    const g = get(id);
    if (!g) return { ok: false, why: "That medicine is not on the tray." };
    if (g.med.container !== "vial") return { ok: false, why: "An ampule has no rubber stopper to inject air through." };
    if (g.st.air) return { ok: false, why: "The vial already has air in it." };
    g.st.air = true;
    return { ok: true, text: `You inject air into the ${g.med.short} vial.` };
  }

  /**
   * Draw the medicine into a syringe with `needle`. Returns what happened so the caller can show it
   * and record a fault:
   *   { ok, why?, fault?, slow, drew, text? }
   * `slow` multiplies the existing act timer; 1 is a normal draw.
   */
  function draw(id, { needle = "regular" } = {}) {
    const g = get(id);
    if (!g) return { ok: false, why: "That medicine is not on the tray.", slow: 1, drew: false };
    if (!NEEDLES.includes(needle)) return { ok: false, why: "That is not a needle on the tray.", slow: 1, drew: false };
    if (g.st.drawn) return { ok: false, why: "The syringe is already drawn.", slow: 1, drew: false };
    if (g.med.container === "ampule" && !g.st.broken) {
      return { ok: false, why: SEALED_AMPULE, slow: 1, drew: false };
    }
    let fault = null, slow = 1;
    if (g.med.container === "ampule" && !["filter", "blunt"].includes(needle)) {
      fault = "drew from an ampule with a regular needle";
    }
    if (g.med.container === "vial" && !g.st.air) slow = NO_AIR_MULT;
    g.st.needle = needle;
    g.st.drawn = true;
    const text = fault
      ? `You draw the ${g.med.short} with a regular needle. Glass and rubber can come up with it.`
      : g.med.container === "ampule"
        ? `You draw the ${g.med.short} through the ${NEEDLE_LABEL[needle]}.`
        : slow > 1
          ? `You draw the ${g.med.short} without priming the vial. The plunger pulls back hard.`
          : `You draw the ${g.med.short} through the ${NEEDLE_LABEL[needle]}.`;
    return { ok: true, fault, slow, drew: true, text };
  }

  /** Put the medicine name on the syringe. The name must be what is actually in the syringe. */
  function label(id, name) {
    const g = get(id);
    if (!g) return { ok: false, why: "That medicine is not on the tray." };
    if (!g.st.drawn) return { ok: false, why: "There is nothing in the syringe to label." };
    const want = String(name ?? "").trim().toLowerCase();
    if (want !== g.med.short.toLowerCase() && want !== g.med.name.toLowerCase()) {
      return { ok: false, why: "That is not the medicine in the syringe." };
    }
    g.st.label = g.med.short;
    return { ok: true, text: `You label the syringe ${g.med.short}.` };
  }

  /**
   * What giving this medicine comes to. An unlabelled syringe is still given, and records a fault
   * that the shift score reads.
   */
  function give(id) {
    const g = get(id);
    if (!g) return { ok: false, labelled: false, fault: "unknown medicine" };
    const labelled = g.st.label === g.med.short;
    return { ok: true, labelled, fault: labelled ? null : "gave an unlabelled syringe" };
  }

  /** Start the medicine over after it has been given, or for a fresh attempt. */
  function reset(id) {
    const g = get(id);
    if (!g) return false;
    g.st.broken = false; g.st.air = false; g.st.needle = null; g.st.drawn = false; g.st.label = null;
    return true;
  }

  return { state, breakAmpule, injectAir, draw, label, give, reset };
}

/** The fault strings the call records and the shift score reads, one per kind. */
export const PREP_FAULTS = Object.freeze({
  regularNeedle: "drew from an ampule with a regular needle",
  unlabelled: "gave an unlabelled syringe",
});
