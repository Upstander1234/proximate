// transport.js: what happens after the scene. The phases from loading the patient
// to clearing the hospital, the arrival at the bay, the handoff report and the
// debrief (proposal phase 4). Pure logic: no renderer, no DOM, no physiology.
//
// Two rules hold this file together:
//   - the report can only contain what somebody measured, gave or saw, so nothing
//     here may read a patient or call physio();
//   - the debrief recounts the call, it does not grade it.

const PHASES = ["scene", "loading", "transporting", "atHospital", "handoff", "cleared"];

const fmt = (sec) => {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** A building's world position: its node plus its offset, with the map's y sign. */
function placeOf(map, id) {
  const b = (map.buildings ?? []).find((x) => x.id === id);
  if (!b) throw new Error(`no such building on the map: ${id}`);
  const n = map.nodes.find((x) => x.id === b.node);
  if (!n) throw new Error(`building ${id} points at a missing node: ${b.node}`);
  const at = (o) => ({ x: n.x + (o?.dx ?? 0), y: n.y - (o?.dy ?? 0) });
  const p = at(b.offset);
  return { id: b.id, name: b.name, x: p.x, y: p.y,
    // The apron the ambulance stops on. Without one, the building's own position
    // stands in, which for a big hospital is somewhere inside the building.
    bay: b.bay ? at(b.bay) : p,
    designations: b.designations ?? null, capabilities: b.capabilities ?? [] };
}

/**
 * Carry a road route the last stretch into the bay. A route on the road graph ends
 * at a junction node, and a hospital sits off that node by its own offset (60 m at
 * Valley General), so a driver following the route alone stops in the street.
 *
 * The driveway is a curve, not a corner: it leaves along the road's own direction
 * and eases around to the bay, the way a real apron does. A straight line joined at
 * a hard angle made the ambulance swing 10 m wide at the last turn, because no
 * truck with a 7 m body can take a corner that was drawn with none.
 * Takes and returns the polyline shape tripPolyline produces: { pts, len, ... }.
 */
export function extendToBay(poly, x, y, { step = 4, stopShort = 8 } = {}) {
  const pts = poly.pts.map((p) => ({ ...p }));
  const from = pts[pts.length - 1];
  const prev = pts[pts.length - 2] ?? from;
  const span = Math.hypot(x - from.x, y - from.y);
  const gap = span - stopShort;
  if (!(gap > step)) return { ...poly, pts };

  // End point, pulled `stopShort` back along the approach.
  const ex = from.x + ((x - from.x) / span) * gap, ey = from.y + ((y - from.y) / span) * gap;
  // Control point: out along the road's own heading, so the curve starts straight.
  const dl = Math.hypot(from.x - prev.x, from.y - prev.y) || 1;
  const hx = (from.x - prev.x) / dl, hy = (from.y - prev.y) / dl;
  const reach = Math.min(0.6 * gap, 25);
  const cx = from.x + hx * reach, cy = from.y + hy * reach;

  const at = (t) => ({
    x: (1 - t) * (1 - t) * from.x + 2 * (1 - t) * t * cx + t * t * ex,
    y: (1 - t) * (1 - t) * from.y + 2 * (1 - t) * t * cy + t * t * ey,
  });
  let s = from.s, px = from.x, py = from.y;
  const steps = Math.max(2, Math.ceil(gap / step) * 2);
  for (let i = 1; i <= steps; i++) {
    const p = at(i / steps);
    s += Math.hypot(p.x - px, p.y - py);
    pts.push({ x: p.x, y: p.y, s });
    px = p.x; py = p.y;
  }
  return { ...poly, pts, len: s };
}

export function createTransport({ map, hospitalId = "slice-hospital", bayRadius = 25, log = [], now = () => 0 } = {}) {
  const hospital = placeOf(map, hospitalId);
  const state = {
    phase: "scene", loadedAt: null, departedAt: null, arrivedAt: null,
    handoffAt: null, clearedAt: null, patientAboard: false,
  };
  let report = null;
  const note = (t, text) => { log.push({ t: t ?? now(), text }); };
  const at = (phase) => state.phase === phase;

  return {
    state, hospital, phases: PHASES,
    get report() { return report; },

    loadPatient(t) {
      if (!at("scene")) return false;
      state.phase = "loading"; state.patientAboard = true; state.loadedAt = t;
      note(t, "Patient loaded.");
      return true;
    },

    depart(t) {
      if (!at("loading")) return false;
      state.phase = "transporting"; state.departedAt = t;
      note(t, `Transporting to ${hospital.name}.`);
      return true;
    },

    /** amb is { x, y, vx, vy }: x and y are the Babylon x and z the map maps onto. */
    update(dt, t, amb) {
      if (!amb) return;
      const speed = Math.hypot(amb.vx ?? 0, amb.vy ?? 0);
      // Whoever drives, the transport starts when the loaded truck pulls away.
      // [G] 2 m/s is a walking-pace roll, more than the truck settles on its springs.
      if (at("loading") && speed > 2) this.depart(t);
      if (!at("transporting")) return;
      const d = Math.hypot(amb.x - hospital.bay.x, amb.y - hospital.bay.y);
      if (d < bayRadius && speed < 0.5) {
        state.phase = "atHospital"; state.arrivedAt = t;
        note(t, `At the bay at ${hospital.name}. Transport ${fmt(t - state.departedAt)}.`);
      }
    },

    giveHandoff(t, text) {
      if (!at("atHospital")) return false;
      state.phase = "handoff"; state.handoffAt = t; report = text ?? null;
      note(t, "Handoff given to the receiving team.");
      return true;
    },

    clear(t) {
      if (!at("handoff")) return false;
      state.phase = "cleared"; state.clearedAt = t;
      note(t, "Clear of the hospital.");
      return true;
    },

    times() {
      const d = (a, b) => (a == null || b == null ? null : b - a);
      return {
        // Patient aboard to wheels rolling. Not the whole time on scene: the
        // call's own clock holds that, and the debrief prints these names.
        "loaded to rolling": d(state.loadedAt, state.departedAt),
        transport: d(state.departedAt, state.arrivedAt),
        atBay: d(state.arrivedAt, state.handoffAt),
        total: d(state.loadedAt, state.clearedAt),
      };
    },
  };
}

/**
 * The handoff report. It is built from the observation record, the doses and the
 * player's own findings, and from nothing else: there is deliberately no way in
 * here to reach the patient or the engine, because a report can only say what
 * somebody actually found.
 */
export function buildHandoff({ observed = {}, doses = [], findings = [], hospital = null, age = null, sex = null, chiefComplaint = "" } = {}) {
  const lines = [];
  const who = age != null && sex ? `${age} year old ${sex}` : "Adult patient";
  lines.push(chiefComplaint ? `${who}, ${chiefComplaint}.` : `${who}.`);

  const latest = new Map();
  for (const f of [...findings].sort((a, b) => (a.t ?? 0) - (b.t ?? 0))) latest.set(f.what, f);
  for (const f of [...latest.values()].reverse()) lines.push(`Findings: ${f.text}`);

  const keys = Object.keys(observed);
  if (!keys.length) lines.push("Vitals: none measured.");
  else {
    lines.push("Vitals:");
    for (const k of keys) {
      const o = observed[k];
      lines.push(`  ${k} ${o.value}, taken ${Math.round(o.ageSec)} s ago${o.stale ? " STALE" : ""}`);
    }
  }

  if (!doses.length) lines.push("Treatment: none given.");
  else {
    lines.push("Treatment:");
    for (const d of doses) lines.push(`  ${d.id}${d.amount != null ? ` ${d.amount} mg` : ""} at ${fmt(d.t ?? 0)}`);
  }

  if (hospital?.name) {
    const lvl = hospital.designations?.traumaLevel;
    lines.push(`Receiving: ${hospital.name}${lvl ? `, trauma level ${lvl}` : ""}.`);
  }
  return { lines, text: lines.join("\n") };
}

/**
 * The debrief: what happened, in order, with the call's own clock. It reports and
 * does not judge; any scoring belongs somewhere the player can argue with it.
 */
export function buildDebrief({ events = [], times = {}, handoff = null } = {}) {
  const counts = { attach: 0, dose: 0, finding: 0, refusal: 0 };
  for (const e of events) if (counts[e.kind] !== undefined) counts[e.kind] += 1;

  const detail = (e) => (e.kind === "finding" ? e.text : e.kind === "phase" ? e.phase : e.id ?? "");
  const lines = [...events].sort((a, b) => (a.t ?? 0) - (b.t ?? 0))
    .map((e) => `${fmt(e.t ?? 0)} ${e.kind} ${detail(e)}`.trimEnd());

  for (const [name, v] of Object.entries(times)) if (v != null) lines.push(`${name} ${fmt(v)}`);
  // A6: a refusal is the call's own outcome, so it is recounted here with the capacity assessment
  // that stood at the time, not left as one line among the findings. Still only a recount: nothing
  // here says whether refusing was right, the same rule the rest of this file follows.
  const refusals = events.filter((e) => e.kind === "refusal");
  const last = refusals[refusals.length - 1];
  if (last) {
    lines.push(`Refusal: ${last.id ?? "patient refused care"} at ${fmt(last.t ?? 0)}.`);
    lines.push(last.capacity
      ? "Capacity: awake, not sedated, oxygenated, able to engage."
      : `Capacity: NOT established (${(last.blockers ?? []).join("; ") || "unknown"}).`);
    if (refusals.length > 1) lines.push(`Changed ${refusals.length - 1} time${refusals.length > 2 ? "s" : ""} after that.`);
  }
  lines.push(handoff ? "Handoff given." : "No handoff recorded.");
  return { lines, text: lines.join("\n"), counts };
}
