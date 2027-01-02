// bodyFindings.js: the small things a crew looks for on the body, as pure rules.
//
// Presence comes only from the scenario's own existing data. A finding that no existing
// scenario or patient data supports is not offered, so this module never invents a device,
// condition, drug, procedure or vital. The 3D view that draws the mark lives in
// ../people/bodyFindingView.js and reads the same definitions.
import { initialExposure } from "../../clothing.js";

/** Regions that can hide a mark until the clothing over them is opened. */
export const EXPOSED_BY_CLOTHING = new Set(["torso", "armR", "armL", "legR", "legL"]);

/**
 * The findings this module can place on the 3D patient. Each one is supported by existing
 * case text:
 *   - dialysis fistula: the case says the patient is on dialysis (missed sessions or dialysis
 *     mentioned in the dispatch or impression). Dialysis patients have dialysis access.
 *   - cardiac device scar: the case says an implanted defibrillator or ICD placement.
 * Hearing aids, dentures, an insulin pump, a feeding tube, medicine patches and a medical ID
 * bracelet have no supporting data in any existing scenario and are deliberately absent.
 */
export const BODY_FINDINGS = [
  {
    id: "dialysisFistula",
    label: "dialysis fistula",
    checkLabel: "Check the left forearm for dialysis access",
    region: "armL",
    what: "device:dialysis_fistula",
    caption: "A healed, bumpy swelling on the left forearm: a dialysis fistula.",
    history: "Dialysis fistula in the left forearm.",
    covered: "The sleeve covers the left forearm. Open the sleeve first.",
    test: (text) => /\bdialysis\b/i.test(text) && !/\bnot on dialysis\b/i.test(text),
  },
  {
    id: "cardiacDeviceScar",
    label: "cardiac device scar",
    checkLabel: "Check the chest for a device scar",
    region: "torso",
    what: "device:cardiac_device_scar",
    caption: "A healed scar under the left collarbone, over an implanted cardiac device.",
    history: "Implanted cardiac device under the left collarbone, with a healed scar.",
    covered: "The shirt covers the chest. Open the clothing first.",
    test: (text) => /\bpacemaker\b|\bimplanted defibrillator\b|\bAICD\b|\bICD\b/.test(text)
      || /\bimplantable cardioverter\b/i.test(text),
  },
];

/** All the case text that is allowed to say what is on this patient. */
export function caseText(sc = {}) {
  const S = sc.S ?? sc;
  return [
    sc.key, S.id, S.title, S.condition,
    ...(Array.isArray(S.dispatch) ? S.dispatch : []),
    ...(Array.isArray(S.update) ? S.update : []),
    S.impression, S.bystanders,
  ].filter(Boolean).join(" ");
}

/** The findings this case supports, in a stable order. */
export function bodyFindingsFor(sc = {}) {
  const text = caseText(sc);
  if (!text) return [];
  return BODY_FINDINGS.filter((f) => f.test(text));
}

/** The findings that belong to one head-to-toe region. */
export const findingsInRegion = (findings = [], region) => findings.filter((f) => f.region === region);

/** Clothing exposure for the call: the scenario's own starting state, plus anything opened since. */
export function exposedRegions(clothing, state = {}) {
  const start = initialExposure(clothing);
  const since = state?.exposed ?? {};
  const out = {};
  for (const r of new Set([...Object.keys(start), ...Object.keys(since)])) out[r] = !!(since[r] || start[r]);
  return out;
}

/**
 * Check one finding with the hands or the eyes on its body area. A covered area reports why
 * and reveals nothing; an exposed area finds the mark and returns its short caption and history.
 */
export function checkBodyFinding(finding, { clothing, state } = {}) {
  if (!finding) return { status: "absent" };
  const exposed = exposedRegions(clothing, state);
  if (EXPOSED_BY_CLOTHING.has(finding.region) && !exposed[finding.region]) {
    return { status: "covered", text: finding.covered };
  }
  return { status: "found", caption: finding.caption, history: finding.history, what: finding.what };
}
