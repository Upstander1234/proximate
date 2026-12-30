// profile.js: what a hospital can actually take, and how an ambulance gets in.
//
// The map gives each hospital a few designations (ACS trauma level, stroke tier, STEMI,
// pediatric, psychiatric) and a `capabilities` list. That is enough to rank destinations. It is
// not enough to run a receiving department: two hospitals that both say "trauma" are not the
// same place if one has a burn unit and a helipad and the other closes its ambulance door at
// nine. This file turns a hospital building into one profile with every capability, the support
// services behind it, the hours each one keeps, how the ambulance gets in, and the diversion
// rule the hospital works under.
//
// Hospitals this file does not name fall back to what their designations imply, so a new
// hospital on the map still gets a sane profile. Pure data and functions: no renderer, no DOM,
// no physiology.
//
// Vocabulary and sources:
//   - ACS trauma center levels I to IV (Level I most capable): https://www.facs.org/quality-programs/trauma/verification/
//   - Stroke center tiers (Comprehensive, Thrombectomy-Capable, Primary, Acute Stroke-Ready):
//     https://www.jointcommission.org/our-priorities/stroke/
//   - Burn center verification: https://ameriburn.org/quality-care/verification/
//   - AAP levels of neonatal care I to IV: https://publications.aap.org/pediatrics/article/130/3/587/30835/Levels-of-Neonatal-Care
// Every number marked [G] is a game setting, not a measured figure.

/** [G] A child for destination purposes, the same line dispatch/generate/hospitals.js draws. */
export const CHILD_UNDER = 15;

/** Stroke center tiers, least to most capable. */
export const STROKE_TIERS = { "acute-ready": 1, primary: 2, "thrombectomy-capable": 3, comprehensive: 4 };
export const STROKE_LABELS = {
  "acute-ready": "Acute Stroke-Ready",
  primary: "Primary Stroke",
  "thrombectomy-capable": "Thrombectomy-Capable Stroke",
  comprehensive: "Comprehensive Stroke",
};

/** Trauma center rank where higher is more capable; Level I is the highest (ACS). */
export const TRAUMA_RANK = { 1: 4, 2: 3, 3: 2, 4: 1 };
const TRAUMA_NUMERAL = { 1: "I", 2: "II", 3: "III", 4: "IV" };

export const NEONATAL_LABELS = { 1: "Newborn nursery", 2: "Special care nursery", 3: "NICU (Level III)", 4: "Regional NICU (Level IV)" };

export const SERVICE_LABELS = {
  trauma: "Trauma", stroke: "Stroke", stemi: "STEMI", cardiac: "Cardiac", burn: "Burn center",
  pediatric: "Pediatric", neonatal: "Neonatal", psychiatric: "Psychiatric", obstetric: "Obstetric",
};

/** The rank a hospital needs for a service, by the tier the patient needs. */
export const NEED_TIERS = {
  trauma: { any: 1, trauma3: 1, trauma2: 3, trauma1: 4 },
  stroke: { ready: 1, thrombectomy: 3 },
  stemi: { pci: 1 },
  cardiac: { cath: 1 },
  burn: { burn: 1 },
  pediatric: { pediatric: 1 },
  neonatal: { special: 2, nicu: 3, regional: 4 },
  psychiatric: { psychiatric: 1 },
  obstetric: { obstetric: 1 },
};

/**
 * [G] The traits that make the hospitals on the Northwood maps different from one another:
 * support services, staffed capacity, ambulance door, service hours and the diversion rule.
 * Anything not written here is derived from the building's own designations.
 *
 * Diversion policies, following the ACEP position that ambulance diversion is not a crowding
 * solution and should be limited (https://www.acep.org/patient-care/policy-statements/ambulance-diversion):
 *   standard       a small or mid-size ED may close to non-specialty patients when it is
 *                  overwhelmed (status.js); specialty patients are still accepted.
 *   specialty-only a regional or safety-net center never closes its doors to everyone; only a
 *                  specialty service can be unavailable.
 */
const TRAITS = {
  // The county's Level I trauma center and comprehensive stroke center. The safety net: it does
  // not close its doors to anyone, and only a specialty service can go on diversion. No burn unit.
  "city-trauma": {
    traumaLevel: 1, stroke: "comprehensive", stemi: true, burn: false, pediatric: true, pediatricOnly: false,
    psychiatric: false, obstetric: true, neonatal: 3,
    services: { or: true, icu: true, ct: true, blood: true, lab: true, cathLab: true, helipad: true },
    diversionPolicy: "specialty-only",
    capacity: { edBeds: 44, resus: 6, nurses: 18, ratio: 4 },
  },
  // A community hospital: general ED with a cath lab and a primary stroke program.
  "west-community": {
    traumaLevel: 3, stroke: "primary", stemi: true, burn: false, pediatric: false, pediatricOnly: false,
    psychiatric: false, obstetric: false, neonatal: 0,
    services: { or: true, icu: true, ct: true, blood: true, lab: true, cathLab: true, helipad: false },
    diversionPolicy: "standard",
    capacity: { edBeds: 24, resus: 3, nurses: 9, ratio: 4 },
  },
  // The academic medical center: everything, including the region's burn center and a Level IV NICU.
  "nsu-medical": {
    traumaLevel: 1, stroke: "comprehensive", stemi: true, burn: true, pediatric: true, pediatricOnly: false,
    psychiatric: false, obstetric: true, neonatal: 4,
    services: { or: true, icu: true, ct: true, blood: true, lab: true, cathLab: true, helipad: true },
    diversionPolicy: "specialty-only",
    capacity: { edBeds: 52, resus: 8, nurses: 22, ratio: 4 },
  },
  // A children's hospital: only children, with a pediatric trauma program and a Level IV NICU.
  childrens: {
    kind: "pediatric",
    traumaLevel: 1, stroke: null, stemi: false, burn: false, pediatric: true, pediatricOnly: true,
    psychiatric: false, obstetric: false, neonatal: 4,
    services: { or: true, icu: true, ct: true, blood: true, lab: true, cathLab: false, helipad: true },
    diversionPolicy: "specialty-only",
    capacity: { edBeds: 30, resus: 4, nurses: 14, ratio: 3 },
  },
  "harbor-hospital": {
    traumaLevel: 2, stroke: "primary", stemi: true, burn: false, pediatric: false, pediatricOnly: false,
    psychiatric: false, obstetric: false, neonatal: 0,
    services: { or: true, icu: true, ct: true, blood: true, lab: true, cathLab: true, helipad: true },
    diversionPolicy: "standard",
    capacity: { edBeds: 30, resus: 4, nurses: 12, ratio: 4 },
  },
  // A small community hospital with a cath lab and a primary stroke program.
  "shinmachi-general": {
    traumaLevel: 4, stroke: "primary", stemi: true, burn: false, pediatric: false, pediatricOnly: false,
    psychiatric: false, obstetric: false, neonatal: 0,
    services: { or: true, icu: true, ct: true, blood: true, lab: true, cathLab: true, helipad: false },
    diversionPolicy: "standard",
    capacity: { edBeds: 20, resus: 2, nurses: 8, ratio: 4 },
  },
  // A community hospital: Level III trauma, primary stroke, no cath lab.
  "eastgate-community": {
    traumaLevel: 3, stroke: "primary", stemi: false, burn: false, pediatric: false, pediatricOnly: false,
    psychiatric: false, obstetric: false, neonatal: 0,
    services: { or: true, icu: true, ct: true, blood: true, lab: true, cathLab: false, helipad: true },
    diversionPolicy: "standard",
    capacity: { edBeds: 22, resus: 2, nurses: 8, ratio: 4 },
  },
  // A small hospital: no trauma designation, no ICU, a CT scanner and a stroke-ready program in
  // daytime hours only, and an ambulance door on an intercom after 21:00. [G] for the hours.
  "canyon-valley": {
    traumaLevel: null, stroke: "acute-ready", stemi: false, burn: false, pediatric: false, pediatricOnly: false,
    psychiatric: false, obstetric: false, neonatal: 0,
    services: { or: false, icu: false, ct: true, blood: false, lab: true, cathLab: false, helipad: false },
    diversionPolicy: "standard",
    access: { door: "intercom", doorHours: [7, 21] },
    hours: { stroke: [7, 19] },
    capacity: { edBeds: 10, resus: 1, nurses: 4, ratio: 4 },
  },
  // A thrombectomy-capable stroke center and STEMI center without a trauma designation.
  "palisades-medical": {
    traumaLevel: null, stroke: "thrombectomy-capable", stemi: true, burn: false, pediatric: false, pediatricOnly: false,
    psychiatric: false, obstetric: false, neonatal: 0,
    services: { or: true, icu: true, ct: true, blood: true, lab: true, cathLab: true, helipad: true },
    diversionPolicy: "standard",
    capacity: { edBeds: 24, resus: 3, nurses: 9, ratio: 4 },
  },
  // A freestanding psychiatric hospital: no emergency department and no medical services. It takes
  // a behavioral patient only when no medical need is reported and a bed is free. Secure entrance
  // on an intercom at all hours. [G]
  "behavioral-health": {
    kind: "psychiatric",
    traumaLevel: null, stroke: null, stemi: false, burn: false, pediatric: false, pediatricOnly: false,
    psychiatric: true, obstetric: false, neonatal: 0,
    services: { or: false, icu: false, ct: false, blood: false, lab: false, cathLab: false, helipad: false },
    diversionPolicy: "specialty-only",
    access: { door: "intercom" },
    capacity: { edBeds: 0, resus: 0, nurses: 6, ratio: 0, psychBeds: 32 },
  },
  // The slice map's hospital (tests and the vertical slice).
  "slice-hospital": {
    traumaLevel: 3, stroke: "primary", stemi: true, burn: false, pediatric: false, pediatricOnly: false,
    psychiatric: false, obstetric: false, neonatal: 0,
    services: { or: true, icu: true, ct: true, blood: true, lab: true, cathLab: true, helipad: false },
    diversionPolicy: "standard",
    capacity: { edBeds: 20, resus: 2, nurses: 8, ratio: 4 },
  },
};

// [G] A typical small community ED when the building has no named traits.
const DEFAULT_CAPACITY = { edBeds: 18, resus: 2, nurses: 7, ratio: 4, psychBeds: 0 };

/**
 * The capability profile of one hospital building. Returns null for anything that is not a
 * hospital. Accepts the building record straight off the map.
 */
export function hospitalProfile(building) {
  if (!building || building.type !== "hospital") return null;
  const t = TRAITS[building.id] ?? {};
  const d = building.designations ?? {};
  const caps = building.capabilities ?? [];
  const kind = t.kind ?? building.kind ?? "general";
  const traumaLevel = t.traumaLevel !== undefined ? t.traumaLevel : (d.traumaLevel ?? null);
  const stroke = t.stroke !== undefined ? t.stroke : (d.stroke ?? null);
  const stemi = t.stemi !== undefined ? t.stemi : !!d.stemi;
  const pick = (key, fallback) => (t[key] !== undefined ? t[key] : fallback);
  const support = t.services ?? {};
  const services = {
    burn: pick("burn", !!d.burn || caps.includes("burn")),
    pediatric: pick("pediatric", !!d.pediatric || caps.includes("pediatric") || kind === "pediatric"),
    pediatricOnly: pick("pediatricOnly", !!d.pediatricOnly || kind === "pediatric" || building.kind === "pediatric"),
    psychiatric: pick("psychiatric", !!d.psychiatric || caps.includes("psychiatric") || kind === "psychiatric"),
    obstetric: pick("obstetric", caps.includes("obstetric") || !!d.obstetric),
    neonatal: pick("neonatal", d.neonatal ?? (kind === "pediatric" ? 4 : 0)),
    or: support.or ?? (traumaLevel != null && traumaLevel <= 3),
    icu: support.icu ?? (traumaLevel != null && traumaLevel <= 3),
    ct: support.ct ?? (stroke != null || traumaLevel != null),
    blood: support.blood ?? (traumaLevel != null && traumaLevel <= 3),
    lab: support.lab ?? true,
    cathLab: support.cathLab ?? (stemi || caps.includes("cardiac")),
    helipad: support.helipad ?? (traumaLevel != null && traumaLevel <= 2),
  };
  return {
    id: building.id, name: building.name ?? building.id, kind,
    academic: !!building.academic,
    designations: { ...d },
    traumaLevel, stroke, stemi, services,
    capacity: { ...DEFAULT_CAPACITY, ...(t.capacity ?? {}) },
    diversionPolicy: t.diversionPolicy ?? "standard",
    access: { door: "open24", doorHours: null, ...(t.access ?? {}) },
    hours: { ...(t.hours ?? {}) },
    capabilities: [...caps],
  };
}

/** How capable the hospital is for a service: 0 means it does not offer it. */
export function serviceRank(profile, service) {
  if (!profile) return 0;
  switch (service) {
    case "trauma": return TRAUMA_RANK[profile.traumaLevel] ?? 0;
    case "stroke": return STROKE_TIERS[profile.stroke] ?? 0;
    case "stemi": return profile.stemi || profile.services.cathLab ? 1 : 0;
    case "cardiac": return profile.stemi || profile.services.cathLab || (profile.capabilities ?? []).includes("cardiac") ? 1 : 0;
    case "burn": return profile.services.burn ? 1 : 0;
    case "pediatric": return profile.services.pediatric ? 1 : 0;
    case "neonatal": return profile.services.neonatal ?? 0;
    case "psychiatric": return profile.services.psychiatric ? 1 : 0;
    case "obstetric": return profile.services.obstetric ? 1 : 0;
    default: return 0;
  }
}

/** Does the hospital have the service at the tier the patient needs? */
export function meets(profile, service, tier = null) {
  const table = NEED_TIERS[service];
  if (!table) return false;
  const need = tier != null && table[tier] != null ? table[tier] : 1;
  return serviceRank(profile, service) >= need;
}

/** The service's opening hours, [open, close) in 24-hour clock units, or null for 24/7. */
export function serviceHours(profile, service) {
  return profile?.hours?.[service] ?? null;
}

/** Is `hour` inside an [open, close) window on a 24-hour clock? A null window is 24/7. */
export function withinHours(window, hour) {
  if (!window) return true;
  const [open, close] = window;
  if (open === close || (open <= 0 && close >= 24)) return true;
  const h = ((hour % 24) + 24) % 24;
  return open < close ? h >= open && h < close : h >= open || h < close;
}

/** [G] Seconds lost at an ambulance door on an intercom: finding the button and waiting for staff. */
export const INTERCOM_WAIT_S = 90;

/**
 * Seconds the crew waits at the ambulance door at this hour. A door on the intercom waits only
 * outside its staffed hours; a door always on an intercom (a secure behavioral entrance) waits at
 * every hour.
 */
export function doorWaitS(profile, hour) {
  const a = profile?.access ?? {};
  if (a.door !== "intercom") return 0;
  if (a.doorHours == null) return INTERCOM_WAIT_S;
  return withinHours(a.doorHours, hour) ? 0 : INTERCOM_WAIT_S;
}

/** Short labels for what the hospital is, for a screen or a handoff line. */
export function profileLabels(profile) {
  if (!profile) return [];
  const out = [];
  if (profile.traumaLevel) out.push(`Trauma Level ${TRAUMA_NUMERAL[profile.traumaLevel] ?? profile.traumaLevel}`);
  if (profile.stroke) out.push(STROKE_LABELS[profile.stroke] ?? profile.stroke);
  if (profile.stemi) out.push("STEMI");
  if (profile.services.burn) out.push("Burn");
  if (profile.services.pediatricOnly) out.push("Children's hospital");
  else if (profile.services.pediatric) out.push("Pediatric");
  if (profile.services.neonatal >= 3) out.push(NEONATAL_LABELS[profile.services.neonatal]);
  if (profile.services.psychiatric) out.push("Psychiatric");
  if (profile.services.obstetric) out.push("Obstetric");
  if (profile.services.helipad) out.push("Helipad");
  return out;
}

/** What the hospital is, as one line: "Trauma Level I · Comprehensive Stroke · STEMI · Burn". */
export function profileSummary(profile) {
  return profileLabels(profile).join(" · ");
}
