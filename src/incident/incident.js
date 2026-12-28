// incident.js: the one state that the world, medical and agency sides of an incident share.
// Plain data and plain functions: no Babylon, no DOM, no React and no physiology, so it runs in
// either game, in a test, in a save file or in a mod.
//
// A system never reaches into another system. It posts a fact ("road.closed") and whoever cares
// reads the state or subscribes. A domain is one file in ./domains that owns one slice of the
// state and the facts that change it: a new system (fire, damage, hospitals) adds its own domain
// file and one line in domains/index.js, and edits nothing here.
//
// The patient's medical state stays in the physiology engine. A casualty here is only who they
// are and where they are; never copy a vital sign into this state.
import { DOMAINS } from "./domains/index.js";

export const INCIDENT_VERSION = 1;

/**
 * createIncident({ domains, saved }) -> { post, on, read, snapshot, log }.
 * saved: an earlier snapshot(); one from another version is ignored.
 */
export function createIncident({ domains = DOMAINS, saved = null } = {}) {
  const from = saved?.version === INCIDENT_VERSION ? structuredClone(saved) : null;
  const byName = new Map(domains.map((d) => [d.name, d]));
  const data = Object.fromEntries(domains.map((d) => [d.name, from?.data?.[d.name] ?? d.initial()]));
  const log = from?.log ?? [];
  let seq = from?.seq ?? 0;
  const listeners = new Set();
  const pending = [];
  let delivering = false;

  const api = {
    log,
    /**
     * State a fact: type is "<domain>.<fact>", t the sim time. Returns true if it changed the
     * state. A fact that changes nothing is not logged and tells nobody, so a system may state
     * the same fact every frame, and two systems that answer each other come to rest.
     */
    post(type, fact = {}, t = 0) {
      const dot = type.indexOf(".");
      const domain = byName.get(type.slice(0, dot));
      const apply = domain?.facts[type.slice(dot + 1)];
      if (!apply) throw new Error(`unknown incident fact: ${type}`);
      const copy = structuredClone(fact);
      if (!apply(data[domain.name], copy)) return false;
      const entry = { seq: ++seq, t, type, fact: copy };
      log.push(entry);
      pending.push(entry);
      // A fact posted by a listener waits its turn, so everybody hears facts in the order stated.
      if (delivering) return true;
      delivering = true;
      try {
        while (pending.length) {
          const e = pending.shift();
          for (const l of [...listeners]) if (e.type === l.type || e.type.startsWith(`${l.type}.`)) l.fn(e, api);
        }
      } finally { delivering = false; }
      return true;
    },

    /** Hear every fact of a domain ("road") or of one type ("road.closed"). Returns the undo. */
    on(type, fn) {
      const l = { type, fn };
      listeners.add(l);
      return () => listeners.delete(l);
    },

    /** One domain's slice of the state. Read it; change it only by posting a fact. */
    read(name) {
      if (!byName.has(name)) throw new Error(`unknown incident domain: ${name}`);
      return data[name];
    },

    /** Everything, as plain JSON-safe data: for a save, a co-op guest or a mod. */
    snapshot: () => structuredClone({ version: INCIDENT_VERSION, seq, log, data }),
  };
  return api;
}
