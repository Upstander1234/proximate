// shared.js: the call state the host sends to the guest in co-op (sim3d/coop/seat.js).
// Pure (no Babylon, no DOM), so src/scripts/verifyCoopShared.mjs runs it under Node with fake parts.
//
// Before this, the guest saw the host's truck, body pose and patient presentation, and nothing of
// the call itself: the guest's own call clock dispatched and arrived on its own, the care state
// (what was given, what was done, devices, doses, on-scene time) stayed on the host, the patient's
// position never moved, and the host's call feed never reached the guest.
//
// Host side: createShareHub(parts) wraps parts.call.log's push so every feed line is kept, then
// next(now) returns the snapshot to send or null when it is not time yet.
// Guest side: applyShare(parts, snap) puts the host's call phase and times, care state, patient
// position and live vitals on the guest's copies, and queues the new feed lines on the guest's own
// call.log (the scene feed shows them the same way it shows local ones).
//
// What travels, and nothing else:
//   call      { phase, dispatchedAt, arrivedAt }            sliceCall.js state
//   care      { t, onSceneAt, given, done, devices, doses } patientRuntime.js state (doses cut to id, at, amount)
//   position  patientRt.position                            "supine", "leftLateral", ...
//   vitals    the plain values of patientRt.vitals          hr, sbp, dbp, spo2, rhythm, ...
//   feed      new call.log lines [{ t, text }] since the last snapshot, minus the two lines the
//             guest's own call runtime writes ("Dispatched: ...", "On scene at ...")
//
// The guest still does not treat the patient, so the host's `state` is the only writer; applyShare
// replaces the guest's copies rather than merging, so a removed device or a taken-back dose goes
// away on the guest too. The guest's physiology runtime is not stepped (seat.js turns update off),
// so nothing on the guest reads these copies back into the engine.
export const SHARE_MIN_MS = 250;    // fastest a changed snapshot goes out while the pose stream runs every 80 ms
export const SHARE_HEARTBEAT_MS = 1000; // unchanged calls still send this often, for live vitals
export const FEED_MAX = 24;         // feed lines per snapshot
export const FEED_KEEP = 60;        // lines held while no snapshot is going out
export const VITALS_MAX = 48;       // plain fields copied from the host's vitals

const OWN_LINE = /^(Dispatched: |On scene at )/;
const DOSE_FIELDS = ["id", "at", "amount"];

const plain = (o) => (o && typeof o === "object" ? { ...o } : {});
const isPrimitive = (v) => v == null || typeof v === "string" || typeof v === "boolean" || (typeof v === "number" && Number.isFinite(v));

/** Plain values of a vitals object: numbers, strings, booleans and nulls, never nested state. */
export function plainVitals(v, max = VITALS_MAX) {
  const out = {};
  if (!v || typeof v !== "object") return out;
  let n = 0;
  for (const k of Object.keys(v)) {
    if (!isPrimitive(v[k])) continue;
    out[k] = v[k];
    if (++n >= max) break;
  }
  return out;
}

/** A dose record cut to what the guest's UI reads: which, when, how much. */
export const doseOf = (d) => {
  const out = {};
  if (!d || typeof d !== "object") return out;
  for (const k of DOSE_FIELDS) if (isPrimitive(d[k]) && d[k] !== undefined) out[k] = d[k];
  return out;
};

/** Pack a host call into the snapshot that goes to the guest. `feed` is the new lines to add. */
export function shareOf(parts, feed = []) {
  const { call, patientRt } = parts || {};
  const cs = call?.state, ps = patientRt?.state;
  return {
    call: cs ? { phase: cs.phase ?? "available", dispatchedAt: cs.dispatchedAt ?? null, arrivedAt: cs.arrivedAt ?? null } : null,
    care: ps ? {
      t: Number.isFinite(ps.t) ? ps.t : 0,
      onSceneAt: ps.onSceneAt ?? null,
      given: plain(ps.given),
      done: plain(ps.done),
      devices: plain(ps.devices),
      doses: Array.isArray(ps.doses) ? ps.doses.map(doseOf) : [],
    } : null,
    position: typeof patientRt?.position === "string" ? patientRt.position : null,
    vitals: plainVitals(patientRt?.vitals),
    feed: (Array.isArray(feed) ? feed : []).slice(0, FEED_MAX).map((e) => ({ t: Number(e.t) || 0, text: String(e.text) })),
  };
}

/** A guest runtime's vitals getter now answers with the host's synced vitals object. */
export function syncVitals(patientRt, vitals) {
  if (!patientRt || !vitals || typeof vitals !== "object") return false;
  try {
    Object.defineProperty(patientRt, "vitals", { configurable: true, enumerable: true, get: () => vitals });
    return true;
  } catch { return false; }
}

/**
 * Host side. Wraps parts.call.log.push to keep every line the call writes (scene notes, dispatch
 * and arrival, transport, patrol, the player's own findings), minus the dispatch and arrival lines
 * the guest writes itself. next(now) hands back the snapshot to send, or null.
 */
export function createShareHub(parts) {
  let rev = 0, lastKey = "", lastAt = -Infinity, pending = [], wrapped = false;
  const log = parts?.call?.log;
  if (log && typeof log.push === "function") {
    const push = log.push.bind(log);
    log.push = (...entries) => {
      for (const e of entries) {
        if (e && typeof e.text === "string" && !OWN_LINE.test(e.text)) pending.push({ t: Number(e.t) || 0, text: e.text });
      }
      if (pending.length > FEED_KEEP) pending.splice(0, pending.length - FEED_KEEP);
      return push(...entries);
    };
    wrapped = true;
  }
  return {
    get rev() { return rev; },
    get pending() { return pending.length; },
    get wrapped() { return wrapped; },
    /**
     * The snapshot to send at `now` (ms), or null. A snapshot goes out when the packed state
     * changed, at most every SHARE_MIN_MS, and every SHARE_HEARTBEAT_MS whether or not it changed.
     */
    next(now) {
      const waited = now - lastAt;
      const due = waited >= SHARE_HEARTBEAT_MS;
      if (!due && waited < SHARE_MIN_MS) return null;
      const feed = pending.slice(0, FEED_MAX);
      const snap = shareOf(parts, feed);
      const key = JSON.stringify(snap);
      if (!due && key === lastKey) return null;
      pending.splice(0, feed.length);
      lastKey = key; lastAt = now; rev += 1;
      return { ...snap, rev };
    },
  };
}

/**
 * Guest side: put one host snapshot on the guest's copies. Call with parts
 * { call, patientRt }. Returns true when the snapshot was applied, false for a non-object.
 */
export function applyShare(parts, snap) {
  if (!snap || typeof snap !== "object") return false;
  const { call, patientRt } = parts || {};
  const cs = call?.state;

  // The call's own clock and phase. dispatchNow and arriveNow are the runtime's only doors, and
  // both do nothing when the phase is already past them, so the guest's own timer firing first
  // is harmless: the times are then lined up with the host's.
  if (cs && snap.call && typeof snap.call === "object") {
    const want = snap.call;
    if (want.phase === "enroute" || want.phase === "onScene") {
      if (cs.phase === "available") call.dispatchNow?.(want.dispatchedAt ?? cs.t ?? want.dispatchedAt ?? 0);
      if (want.dispatchedAt != null && cs.dispatchedAt !== want.dispatchedAt) cs.dispatchedAt = want.dispatchedAt;
      if (want.phase === "onScene") {
        if (cs.phase === "enroute") call.arriveNow?.(want.arrivedAt ?? cs.t ?? 0);
        if (want.arrivedAt != null && cs.arrivedAt !== want.arrivedAt) cs.arrivedAt = want.arrivedAt;
      }
    }
  }

  const ps = patientRt?.state;
  if (ps && snap.care && typeof snap.care === "object") {
    const c = snap.care;
    if (Number.isFinite(c.t)) ps.t = c.t;
    ps.onSceneAt = c.onSceneAt ?? null;
    ps.given = plain(c.given);
    ps.done = plain(c.done);
    ps.devices = plain(c.devices);
    ps.doses = Array.isArray(c.doses) ? c.doses.map(doseOf) : [];
  }

  if (patientRt) {
    if (typeof snap.position === "string" && snap.position !== patientRt.position) patientRt.setPosition?.(snap.position, 1);
    if (snap.vitals && typeof snap.vitals === "object") syncVitals(patientRt, snap.vitals);
  }

  const log = call?.log;
  if (log && typeof log.push === "function" && Array.isArray(snap.feed)) {
    for (const e of snap.feed) if (e && typeof e.text === "string" && !OWN_LINE.test(e.text)) log.push({ t: Number(e.t) || 0, text: e.text });
  }
  return true;
}
