// dispatch.js: what the communications center knows: the phone calls, the CAD incident records,
// which unit is on which incident, and the radio log. Unit status itself is the "unit" domain's;
// this file only keeps what an incident has been told about it. No patient state is kept here.
//
// `truth` is what is really happening behind a call. It drives the caller and the crews, and no
// dispatcher view may read it (see dispatch/core/dispatch.js).
//
// Every fact carries its own sim time `t`. Post through dispatch/core, not by hand.

/** How far along a unit that is still on an incident has got, and the incident status that means. */
const RANK = { requested: 1, assigned: 1, dispatched: 2, enroute: 3, onscene: 4, patientContact: 5, transporting: 6, atHospital: 7 };
const AT_RANK = [null, "assigned", "dispatched", "responding", "onscene", "patientContact", "transporting", "atHospital"];
/** Statuses that let go of the unit: it can be given another incident (or none). */
export const RELEASED = ["clear", "available", "unavailable"];
/** The first time an incident reaches each of these is stamped on its record. */
const STAMP = { dispatched: "dispatched", enroute: "responding", onscene: "onscene", patientContact: "patientContact", transporting: "transporting", atHospital: "atHospital" };

export const dispatch = {
  name: "dispatch",
  initial: () => ({ roster: {}, calls: {}, truth: {}, incidents: {}, assigned: {}, radio: [] }),
  facts: {
    /** A unit on the books: { id, callsign, agency, kind, level, home, personnel, equipment }. */
    unit(s, { unit }) {
      if (!unit?.id) throw new Error("dispatch.unit needs a unit with an id");
      if (s.roster[unit.id]) return false;
      s.roster[unit.id] = unit;
      return true;
    },

    // ---- Phone calls ----
    ring(s, { call, phone = null, ali = null, truth = null, t }) {
      if (!call) throw new Error("dispatch.ring needs a call id");
      if (s.calls[call]) return false;
      s.calls[call] = { id: call, phone, ali, state: "ringing", ringingAt: t, answeredAt: null, endedAt: null, endedBy: null, incident: null, reported: {}, lines: [] };
      if (truth) s.truth[call] = truth;
      return true;
    },
    answer(s, { call, t }) {
      const c = need(s.calls, call, "call");
      if (c.state !== "ringing" && c.state !== "held") return false;
      c.state = "active";
      c.answeredAt ??= t;
      return true;
    },
    hold(s, { call }) {
      const c = need(s.calls, call, "call");
      if (c.state !== "active") return false;
      c.state = "held";
      return true;
    },
    end(s, { call, by = "dispatcher", t }) {
      const c = need(s.calls, call, "call");
      if (c.state === "ended") return false;
      c.state = "ended"; c.endedAt = t; c.endedBy = by;
      return true;
    },
    /** One line of the conversation. who: "caller" | "dispatcher". */
    line(s, { call, who, text, t }) {
      need(s.calls, call, "call").lines.push({ who, text, t });
      return true;
    },
    /** What the call taker has established on a call: { field: value }. */
    heard(s, { call, fields, t }) {
      return merge(need(s.calls, call, "call").reported, fields, "caller", t);
    },

    // ---- Incidents ----
    open(s, { id, t }) {
      if (!id) throw new Error("dispatch.open needs an id");
      if (s.incidents[id]) return false;
      s.incidents[id] = {
        id, status: "pending", priority: null, type: null, address: null, patients: null,
        calls: [], units: [], unitStatus: {}, reported: {}, notes: [], destination: null, disposition: null,
        responseMode: null, timers: {},
        times: { created: t },
      };
      return true;
    },
    link(s, { incident, call }) {
      const inc = need(s.incidents, incident, "incident"), c = need(s.calls, call, "call");
      if (c.incident === incident) return false;
      if (c.incident) s.incidents[c.incident].calls = s.incidents[c.incident].calls.filter((x) => x !== call);
      c.incident = incident;
      inc.calls.push(call);
      return true;
    },
    /** New information on an incident. from: "caller", "dispatcher" or a unit id. */
    report(s, { incident, fields, from = "caller", t }) {
      const inc = need(s.incidents, incident, "incident");
      if (!merge(inc.reported, fields, from, t)) return false;
      for (const k of ["type", "priority", "address", "patients"]) if (k in fields) inc[k] = fields[k];
      return true;
    },
    note(s, { incident, text, from = "dispatcher", t }) {
      need(s.incidents, incident, "incident").notes.push({ text, from, t });
      return true;
    },
    assign(s, { incident, unit }) {
      const inc = need(s.incidents, incident, "incident");
      need(s.roster, unit, "unit");
      if (s.assigned[unit] === incident) return false;
      s.assigned[unit] = incident;
      if (!inc.units.includes(unit)) inc.units.push(unit);
      inc.unitStatus[unit] = "assigned";
      inc.times.assigned ??= inc.times.created;
      settle(s, inc);
      return true;
    },
    release(s, { incident, unit, t }) {
      const inc = need(s.incidents, incident, "incident");
      if (s.assigned[unit] !== incident) return false;
      delete s.assigned[unit];
      // A unit taken off before it was ever sent was never part of the response.
      if (inc.unitStatus[unit] === "assigned") { inc.units = inc.units.filter((u) => u !== unit); delete inc.unitStatus[unit]; }
      settle(s, inc, t);
      return true;
    },
    unitStatus(s, { incident, unit, status, t }) {
      const inc = need(s.incidents, incident, "incident");
      if (s.assigned[unit] !== incident || inc.unitStatus[unit] === status) return false;
      inc.unitStatus[unit] = status;
      if (STAMP[status]) inc.times[STAMP[status]] ??= t;
      if (RELEASED.includes(status)) delete s.assigned[unit];
      settle(s, inc, t);
      return true;
    },
    destination(s, { incident, hospital }) {
      const inc = need(s.incidents, incident, "incident");
      if (inc.destination === hospital) return false;
      inc.destination = hospital;
      return true;
    },
    /** How the call's units respond: "auto" (by priority), "lights" or "quiet". */
    response(s, { incident, mode }) {
      const inc = need(s.incidents, incident, "incident");
      if (!["auto", "lights", "quiet"].includes(mode)) throw new Error(`unknown response mode: ${mode}`);
      const next = mode === "auto" ? null : mode;
      if (inc.responseMode === next) return false;
      inc.responseMode = next;
      return true;
    },
    /** A status timer flagged a unit on this incident: once per unit, status and start time. */
    timer(s, { incident, unit, status, limitS, since }) {
      const inc = need(s.incidents, incident, "incident");
      inc.timers ??= {};
      const key = `${unit}:${status}:${since}`;
      if (inc.timers[key]) return false;
      inc.timers[key] = { unit, status, limitS, since };
      return true;
    },
    /** The dispatcher ends an incident: a cancel, a refusal, a duplicate. */
    close(s, { incident, disposition, t }) {
      const inc = need(s.incidents, incident, "incident");
      if (inc.disposition) return false;
      inc.disposition = disposition;
      for (const u of inc.units) if (s.assigned[u] === incident) delete s.assigned[u];
      settle(s, inc, t);
      return true;
    },

    // ---- Radio ----
    radio(s, { id, from, to = "dispatch", unit = null, incident = null, kind = "info", text, info = null, t }) {
      if (s.radio.some((r) => r.id === id)) return false;
      s.radio.push({ id, from, to, unit, incident, kind, text, info, t });
      return true;
    },
  },
};

function need(table, id, what) {
  const x = table[id];
  if (!x) throw new Error(`no such ${what}: ${id}`);
  return x;
}

function merge(reported, fields, from, t) {
  let changed = false;
  for (const [k, value] of Object.entries(fields ?? {})) {
    if (value === undefined || JSON.stringify(reported[k]?.value) === JSON.stringify(value)) continue;
    reported[k] = { value, from, t };
    changed = true;
  }
  return changed;
}

/** The incident status, from the units still on it. */
function settle(s, inc, t = null) {
  if (inc.disposition) { inc.status = "closed"; inc.times.closed ??= t; return; }
  const rank = Math.max(0, ...inc.units.filter((u) => s.assigned[u] === inc.id).map((u) => RANK[inc.unitStatus[u]] ?? 0));
  if (rank) inc.status = AT_RANK[rank];
  else if (inc.times.dispatched != null) { inc.status = "cleared"; inc.times.cleared ??= t; }
  else inc.status = "pending";
}
