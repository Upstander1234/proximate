// callPatientSession.js: save and restore the physiology engine session for a resumed 3D call.
// The saved copy is plain JSON; restoring rebuilds the Patient, AgeProfile and DrugInstance class
// instances around the scenario's fresh roster and copies the saved plain state on. Nothing here
// writes physiology; it only puts back what the engine already had.
import { DRUGS } from "../../data/drugs.js";
import { PROCS } from "../../data/procedures.js";
import { seedPastDose } from "../../physio/pk.js";
import { activePatient } from "../../physiology.js";

function serializePatient(pat) {
  const out = {};
  for (const k of Object.keys(pat)) {
    if (k === "drugDef" || k === "_conditions" || k === "_condition") continue;
    if (k === "drugInstances") {
      out.drugInstances = pat.drugInstances.map((d) => {
        const c = {};
        for (const q of Object.keys(d)) if (q !== "drugDef") c[q] = d[q];
        return c;
      });
      continue;
    }
    if (k === "_dosesAdministered" || k === "_suctionedAt") {
      out[k] = pat[k] instanceof Set ? [...pat[k]] : [];
      continue;
    }
    out[k] = pat[k];
  }
  return JSON.parse(JSON.stringify(out));
}

/** Plain, JSON-safe copy of the engine session, roster and all. */
export function savePatientSession(s) {
  const out = {};
  for (const k of Object.keys(s)) {
    if (k === "_roster" || k === "patient") continue;
    out[k] = s[k];
  }
  if (Array.isArray(s._roster)) {
    out._roster = s._roster.map((e) => ({ id: e.id, role: e.role ?? null, name: e.name ?? null, patient: serializePatient(e.patient) }));
  }
  return JSON.parse(JSON.stringify(out));
}

function restorePatient(fresh, sp) {
  if (!fresh || !sp || typeof sp !== "object") return false;
  const keep = { conditions: fresh._conditions, condition: fresh._condition };
  if (sp.ageProfile && fresh.ageProfile) Object.assign(fresh.ageProfile, sp.ageProfile);
  for (const k of Object.keys(sp)) {
    if (k === "ageProfile" || k === "drugInstances" || k === "_conditions" || k === "_condition"
      || k === "_dosesAdministered" || k === "_suctionedAt") continue;
    fresh[k] = sp[k];
  }
  fresh._conditions = keep.conditions;
  fresh._condition = keep.condition;
  if (Array.isArray(sp.drugInstances)) {
    fresh.drugInstances = sp.drugInstances.map((d) => {
      const def = DRUGS[d.id] || PROCS[d.id];
      const inst = seedPastDose(fresh, d.id, d.givenDose ?? d.dose ?? 0, 0, d.bioavailability ?? 1, d.route ?? null);
      Object.assign(inst, d, { drugDef: inst.drugDef ?? def });
      return inst;
    });
  }
  fresh._dosesAdministered = Array.isArray(sp._dosesAdministered) ? new Set(sp._dosesAdministered) : (fresh._dosesAdministered ?? new Set());
  if (Array.isArray(sp._suctionedAt)) fresh._suctionedAt = new Set(sp._suctionedAt);
  return true;
}

/**
 * Put a saved session back into `s` (the live object the runtime holds). The fresh roster gives
 * each Patient and AgeProfile its class prototype back; the saved plain fields are then copied on.
 * Returns false if the roster no longer matches the scenario (a stale save).
 */
export function restorePatientSession(s, saved) {
  if (!s || !saved || !Array.isArray(saved._roster)) return false;
  const temp = { scen: saved.scen, customParams: saved.customParams, t: 0, activePatientId: null };
  activePatient(temp);   // builds the fresh roster from the scenario
  const fresh = temp._roster ?? [];
  const restored = [];
  for (const e of saved._roster) {
    const f = fresh.find((q) => q.id === e.id);
    if (!f) return false;
    if (!restorePatient(f.patient, e.patient)) return false;
    restored.push({ id: e.id, role: f.role ?? e.role ?? null, name: f.name ?? e.name ?? null, patient: f.patient });
  }
  for (const k of Object.keys(s)) if (k !== "_roster" && k !== "patient") delete s[k];
  for (const k of Object.keys(saved)) {
    if (k === "_roster") continue;
    s[k] = saved[k];
  }
  s._roster = restored;
  s.patient = activePatient(s);
  return true;
}
