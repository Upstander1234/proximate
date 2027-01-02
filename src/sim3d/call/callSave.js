// callSave.js: save and resume a 3D call in progress. The save is plain JSON kept in the same
// browser storage dispatch shifts use (localStorage), under its own key so the two never overwrite
// each other. This module owns the pure parts: the saved shape and the small state objects for the
// call, clock, cot, stair chair, pileup and equipment. The physiology session copy lives in
// callPatientSession.js (the only part that imports the engine).

export const CALL_SAVE_KEY = "proximate_3d_call";
export const CALL_SAVE_VERSION = 1;

/** The saved call, or null if there is none or it is from another version. */
export function loadCallSave() {
  try {
    const raw = JSON.parse(localStorage.getItem(CALL_SAVE_KEY));
    return validCallSave(raw) ? raw : null;
  } catch { return null; }
}

/** Keep this call. False if the browser would not store it. */
export function keepCallSave(save) {
  try { localStorage.setItem(CALL_SAVE_KEY, JSON.stringify(save)); return true; } catch { return false; }
}

export function dropCallSave() {
  try { localStorage.removeItem(CALL_SAVE_KEY); } catch { /* storage is blocked: nothing was kept */ }
}

/** True when this looks like a complete save this version can resume. */
export function validCallSave(saved) {
  return !!saved && typeof saved === "object" && saved.version === CALL_SAVE_VERSION
    && typeof saved.scen === "string" && typeof saved.clock === "number"
    && !!saved.params && typeof saved.params === "object" && !!saved.call;
}

/** Build the saved wrapper from the captured parts. */
export function makeCallSave(core, now = Date.now()) {
  return { version: CALL_SAVE_VERSION, savedAt: now, ...core };
}

export function snapshotPileup(pileup) {
  if (!pileup) return null;
  const patients = (pileup.patients ?? []).map((p) => JSON.parse(JSON.stringify({
    id: p.id, name: p.name, status: p.status, notes: p.notes, readings: p.readings, active: p.active,
  })));
  return { unit: JSON.parse(JSON.stringify(pileup.unit ?? pileup.state ?? {})),
    units: pileup.units ? JSON.parse(JSON.stringify(pileup.units)) : null,
    patients: patients.map((p) => ({ ...p, unitId: (pileup.get?.(p.id)?.unitId ?? null) })) };
}

export function restorePileup(pileup, saved) {
  if (!pileup || !saved) return;
  Object.assign(pileup.unit ?? pileup.state ?? {}, saved.unit ?? {});
  if (saved.units && pileup.units) for (const su of saved.units) {
    const u = pileup.units.find((q) => q.id === su.id);
    if (u) Object.assign(u, su, { aboard: [...(su.aboard ?? [])] });
  }
  for (const sp of saved.patients ?? []) {
    const p = pileup.get?.(sp.id) ?? (pileup.patients ?? []).find((q) => q.id === sp.id);
    if (p) Object.assign(p, { status: sp.status, notes: [...(sp.notes ?? [])], readings: [...(sp.readings ?? [])], active: !!sp.active, ...(sp.unitId ? { unitId: sp.unitId } : {}) });
  }
}

/** Restore the slice call's phase/timing state and its log. */
export function restoreCallState(call, saved) {
  if (!call || !saved) return;
  const st = saved.state ?? saved;
  for (const k of ["phase", "t", "dispatchedAt", "arrivedAt", "routeNodes", "etaS", "distM", "dispatchAt"]) {
    if (k in st) call.state[k] = st[k];
  }
  if (Array.isArray(saved.log) && Array.isArray(call.log)) call.log.splice(0, call.log.length, ...saved.log);
}

/** Put the cot and stair chair state back in place. */
export function restoreCot(cot, saved) {
  if (!cot || !saved) return;
  for (const k of Object.keys(cot.state)) delete cot.state[k];
  Object.assign(cot.state, saved);
}

export function restoreStairChair(chair, chairCall, saved) {
  if (!chair || !saved) return;
  if (saved.chair) {
    for (const k of Object.keys(chair.state)) delete chair.state[k];
    Object.assign(chair.state, saved.chair);
  }
  if (chairCall && saved.call) Object.assign(chairCall.state, saved.call);
}

/** Restore an equipment kit's plain state object (extrication, fluids). */
export function restoreKitState(kit, saved) {
  if (!kit || !saved || !kit.state) return;
  for (const k of Object.keys(kit.state)) delete kit.state[k];
  Object.assign(kit.state, saved);
}
