// status.js: how busy each hospital is right now, and what it has open.
//
// The hospital profile (./profile.js) says what a hospital can take. This file says whether it
// can take it at this hour: how many emergency beds are free, how many nurses are on shift, how
// many admitted patients are boarding in the emergency department, which specialty service is
// tied up, and how long a crew should expect to wait before their patient is off the ambulance
// cot. Destination choice only has consequences if the picture changes during a shift, so this
// is a function of the clock: crowded late in the day, calmer overnight, with short outages that
// come and go, all deterministic from the hospital, the hour and a seed. Two systems that ask
// about the same hospital at the same time of day get the same answer, and a saved shift needs
// to store nothing extra to restore it.
//
// Nothing here reads a patient or the physiological engine. Every number marked [G] is a game
// setting, not a measured figure: the arrival pattern by hour, how often a service goes out,
// the shift staffing and the offload wait.
//
// The offload wait is modelled on ambulance patient offload time (APOT), the interval from
// ambulance arrival to transfer of the patient to an emergency department bed. State EMS
// programs commonly track it against a 30-minute target (California EMSA:
// https://emsa.ca.gov/ambulance-patient-offload-time/). Diversion follows the ACEP position that
// ambulance diversion is not a crowding solution and should be limited
// (https://www.acep.org/patient-care/policy-statements/ambulance-diversion): here a hospital
// either accepts everyone with a warning ("saturation"), or only its safety-net hospitals
// ("specialty-only") never close to everyone at all. A patient with a required specialty is
// never turned away by whole-department saturation or diversion (see ./accept.js).
import { hospitalProfile, meets, withinHours, doorWaitS, SERVICE_LABELS } from "./profile.js";

/** [G] The load is redrawn every 15 minutes of sim time. */
export const BUCKET_S = 15 * 60;
/** [G] A service outage holds for one cycle: six buckets, 90 minutes. */
export const CYCLE_BUCKETS = 6;
/** [A] The offload time state EMS programs commonly track against, in seconds (30 minutes). */
export const OFFLOAD_TARGET_S = 30 * 60;

// [G] How crowded an emergency department tends to be by hour of day, 0..1, midnight first.
// Reproduces the usual pattern: quiet before dawn, a late-afternoon and early-evening peak.
const HOUR_LOAD = [
  0.56, 0.50, 0.45, 0.42, 0.40, 0.42, 0.48, 0.56, 0.64, 0.70, 0.74, 0.76,
  0.78, 0.80, 0.83, 0.86, 0.89, 0.92, 0.94, 0.93, 0.88, 0.80, 0.70, 0.62,
];

/** [G] Chance that a hospital has one specialty service out for a 90-minute cycle. */
export const OUTAGE_RATE = 0.16;
/** [G] Psychiatric units run closer to full than emergency departments do by the evening. */
export const PSYCH_FILL = 1.12;

// What takes a service offline. Each is the situation, not a policy: the service is tied up.
const OUTAGE_REASONS = {
  trauma: "the trauma team is in the operating room",
  stroke: "the CT scanner is down for service",
  stemi: "the cath lab team is unavailable",
  burn: "the burn unit is full",
  neonatal: "the NICU is full",
  psychiatric: "no psychiatric bed is free",
  obstetric: "labor and delivery is at capacity",
};
const OUTAGE_ORDER = ["trauma", "stroke", "stemi", "burn", "neonatal", "psychiatric", "obstetric"];

// [G] Offload waits, seconds. A staffed free bed takes a few minutes; a full department starts
// at the 30-minute APOT target plus time for each boarded patient and each missing nurse.
const OFFLOAD_FREE_S = [180, 300];
const OFFLOAD_FULL_BASE_S = 1800;
const OFFLOAD_BOARDING_S = 240;
const OFFLOAD_NURSE_SHORT_S = 360;
const OFFLOAD_CAP_S = 120 * 60;

function hash32(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function unit(...parts) { return hash32(parts.join("|")) / 4294967296; }
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const mod = (v, m) => ((v % m) + m) % m;

/**
 * A status board over the hospitals on a map. startHour is the clock at sim time 0; statusOf(id, t)
 * is then a pure function of (hospital, startHour + t), so nothing has to be saved to restore it.
 */
export function createHospitalBoard(map, { startHour = 14, seed = "northwood" } = {}) {
  const profiles = new Map();
  for (const b of map?.buildings ?? []) if (b.type === "hospital") profiles.set(b.id, hospitalProfile(b));

  /** The hospital's status at sim time t, or null when the id is not a hospital on this map. */
  function statusOf(id, t = 0) {
    const profile = profiles.get(id);
    if (!profile) return null;
    const clock = mod(startHour * 3600 + t, 86400);
    const hour = clock / 3600;
    const bucket = Math.floor(clock / BUCKET_S);
    const cycle = Math.floor(bucket / CYCLE_BUCKETS);
    const cap = profile.capacity;
    const name = profile.name;

    // How full the department is. Bigger departments swing less around the hour's average.
    const base = HOUR_LOAD[Math.floor(hour) % 24];
    const swing = 1 - Math.min(0.45, cap.edBeds / 90);
    const load = clamp(base + (unit(seed, id, "load", bucket) - 0.5) * 0.34 * swing, 0.12, 1.05);

    // One service, if any, has a bad cycle. Only services this hospital actually runs.
    const offered = OUTAGE_ORDER.filter((s) => meets(profile, s, null));
    const outage = offered.length && unit(seed, id, "outage", cycle) < OUTAGE_RATE
      ? offered[Math.floor(unit(seed, id, "which", cycle) * offered.length)]
      : null;

    // Emergency department census.
    const beds = cap.edBeds;
    const resusTotal = cap.resus;
    const dayShift = hour >= 7 && hour < 19;
    let occupied = 0, boarding = 0, free = 0, resusFree = 0, nurses = 0, needed = 0, nurseFree = 0, nurseShort = 0;
    if (beds > 0) {
      occupied = Math.min(beds, Math.round(beds * load));
      // [G] Admitted patients stuck in the ED: a small share of the census at normal load, a
      // third of it when the department is full.
      boarding = Math.min(occupied, Math.round(occupied * (0.12 + 0.30 * Math.max(0, load - 0.55))));
      free = beds - occupied;
      const resusBusy = Math.ceil(resusTotal * clamp((load - 0.35) / 0.65, 0, 1));
      resusFree = Math.max(0, resusTotal - resusBusy);
      // [G] Night shift runs 18 percent leaner than days.
      nurses = Math.max(1, Math.round(cap.nurses * (dayShift ? 1 : 0.82)));
      needed = cap.ratio > 0 ? Math.ceil(occupied / cap.ratio) : 0;
      nurseFree = Math.max(0, nurses - needed);
      nurseShort = Math.max(0, needed - nurses);
    }
    // Psychiatric beds on a behavioral hospital (or any hospital that lists them).
    const psychBeds = cap.psychBeds ?? 0;
    const psychFree = psychBeds > 0
      ? Math.max(0, psychBeds - Math.min(psychBeds, Math.round(psychBeds * clamp(load * PSYCH_FILL, 0, 1))))
      : null;

    // Which services are open, by hours and by the cycle's outage.
    const services = {};
    for (const s of OUTAGE_ORDER) {
      if (!meets(profile, s, null)) continue;
      const win = profile.hours?.[s] ?? null;
      if (!withinHours(win, hour)) {
        services[s] = { ok: false, code: "hours", reason: `${SERVICE_LABELS[s]} service is open ${win[0]}:00 to ${win[1]}:00` };
      } else if (outage === s) {
        services[s] = { ok: false, code: "outage", reason: OUTAGE_REASONS[s] };
      } else {
        services[s] = { ok: true, code: "open", reason: null };
      }
    }
    if (services.psychiatric?.ok && psychBeds > 0 && psychFree <= 0) {
      services.psychiatric = { ok: false, code: "full", reason: "no psychiatric bed is free" };
    }

    // How long a new ambulance patient should expect to wait for a bed and a nurse.
    let offloadS = 0;
    if (beds > 0) {
      if (free > 0 && nurseFree > 0) {
        offloadS = Math.round(OFFLOAD_FREE_S[0] + (OFFLOAD_FREE_S[1] - OFFLOAD_FREE_S[0]) * unit(seed, id, "offload", bucket));
      } else {
        const noBed = free <= 0 ? OFFLOAD_FULL_BASE_S : 0;
        offloadS = Math.min(OFFLOAD_CAP_S, Math.round(noBed + boarding * OFFLOAD_BOARDING_S + nurseShort * OFFLOAD_NURSE_SHORT_S));
      }
    }

    // Whole-department diversion, by the hospital's own rule.
    const reasons = [];
    if (beds > 0) {
      if (free <= 0) reasons.push("no emergency bed is free");
      if (nurseShort > 0) reasons.push(`${nurseShort} nurse${nurseShort > 1 ? "s" : ""} short for the beds in use`);
      if (boarding >= Math.max(4, Math.round(beds * 0.25))) reasons.push(`${boarding} admitted patients boarding in the emergency department`);
    }
    if (beds === 0 && psychBeds > 0 && psychFree <= 0) reasons.push("no psychiatric bed is free");
    const crowded = beds > 0 ? free <= 0 || nurseShort > 0 || load >= 0.88 : reasons.length > 0;
    let level = crowded ? "saturation" : "open";
    // Only a standard-policy ED with nothing left to give goes on diversion; the regional centers
    // (specialty-only) stay open to everyone and can only lose a specialty service.
    const overwhelmed = beds > 0 && profile.diversionPolicy === "standard" && free <= 0 && resusFree <= 0 && load >= 0.96;
    if (overwhelmed) level = "divert";

    const divertedServices = {};
    for (const [s, v] of Object.entries(services)) if (!v.ok) divertedServices[s] = v.reason;
    const waitAtDoor = doorWaitS(profile, hour);

    return {
      id, name, hour, bucket, load: Math.round(load * 100) / 100,
      policy: profile.diversionPolicy,
      ed: { beds, occupied, free, boarding, resusTotal, resusFree, nurses, needed, nurseFree, nurseShort },
      psych: psychBeds > 0 ? { beds: psychBeds, free: psychFree } : null,
      services,
      diversion: { level, reasons, services: divertedServices },
      offloadS,
      door: { kind: waitAtDoor > 0 ? "intercom" : "open", waitS: waitAtDoor },
      helipad: !!profile.services.helipad,
    };
  }

  return {
    startHour, seed,
    profileOf: (id) => profiles.get(id) ?? null,
    profiles: () => [...profiles.values()],
    ids: () => [...profiles.keys()],
    statusOf,
    statuses: (t = 0) => [...profiles.keys()].map((id) => statusOf(id, t)),
  };
}

/** One line for a screen or a log: "High volume: 2 nurses short · 4 of 24 beds free · 25 min for a bed". */
export function describeStatus(status) {
  if (!status) return "Unknown";
  const parts = [];
  const d = status.diversion ?? { level: "open", reasons: [], services: {} };
  if (d.level === "divert") parts.push(`Diverted: ${d.reasons?.length ? d.reasons.join(", ") : "overwhelmed"}`);
  else if (d.level === "saturation") parts.push(`High volume: ${d.reasons?.length ? d.reasons.join(", ") : "crowded"}`);
  else parts.push("Open");
  if (status.ed?.beds > 0 && d.level === "open") parts.push(`${status.ed.free} of ${status.ed.beds} beds free`);
  for (const [svc, reason] of Object.entries(d.services ?? {})) {
    parts.push(`${SERVICE_LABELS[svc] ?? svc} diverted: ${reason}`);
  }
  if (status.offloadS >= 600) parts.push(`about ${Math.max(1, Math.round(status.offloadS / 60))} min for a bed`);
  if (status.door?.waitS > 0) parts.push("ambulance door on intercom");
  return parts.join(" · ");
}
