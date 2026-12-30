// The people an incident has hurt: where each one is, their START triage tag (../../mci/triage.js)
// and which hospital they are headed to. Their medical state is the physiology engine's, not this
// file's (see incident.js). Every fact carries its own sim time `t` when one is known.

import { isTag } from "../../mci/triage.js";

/** Where an untriaged or waiting casualty can be: at the scene, or in one of the incident's areas. */
export const PLACEMENTS = ["scene", "collection", "treatment", "transport"];

export const casualties = {
  name: "casualty",
  initial: () => ({ byId: {} }),
  facts: {
    /** found: { id, at: building id, scen: scenario key, incident: incident id, label: scene description, name }. */
    found(s, { id, at = null, scen = null, incident = null, label = null, name = null }) {
      if (!id) throw new Error("casualty.found needs an id");
      if (s.byId[id]) return false;
      s.byId[id] = {
        id, at, scen, incident, label, name, unit: null, hospital: null, delivered: false,
        tag: null, taggedAt: null, taggedBy: null, tagReason: null, tagCriteria: null, triageHistory: [],
        placement: "scene", placedAt: null, placedBy: null, identifiedAt: null, identifiedBy: null,
        reunifiedAt: null, reunifiedWith: null, reunifiedBy: null, aboardAt: null, boundAt: null, deliveredAt: null,
        deliveredBy: null,
      };
      return true;
    },
    /**
     * triaged: { id, tag, by, criteria, reason, t }. A tag again with a different category is a
     * retag and is kept in triageHistory; the same tag again changes nothing.
     */
    triaged(s, { id, tag, by = "triage", criteria = null, reason = null, t = 0 }) {
      const c = need(s, id);
      if (!isTag(tag)) throw new Error(`unknown triage tag: ${tag}`);
      if (c.tag === tag) return false;
      // A casualty saved before tags existed has no history list yet.
      (c.triageHistory ??= []).push({ from: c.tag ?? null, to: tag, at: t, by, reason: reason ?? null });
      c.tag = tag; c.taggedAt = t; c.taggedBy = by; c.tagReason = reason ?? null;
      if (criteria) c.tagCriteria = { ...criteria };
      return true;
    },
    /** placed: where the casualty is waiting: scene, collection, treatment or transport. */
    placed(s, { id, area, by = null, t = 0 }) {
      const c = need(s, id);
      if (!PLACEMENTS.includes(area)) throw new Error(`unknown casualty placement: ${area}`);
      if (c.placement === area) return false;
      c.placement = area; c.placedAt = t; c.placedBy = by;
      return true;
    },
    /** identified: a name is put to the casualty. */
    identified(s, { id, name, by = null, t = 0 }) {
      const c = need(s, id);
      const clean = String(name ?? "").trim();
      if (!clean) throw new Error("casualty.identified needs a name");
      if (c.name === clean) return false;
      c.name = clean; c.identifiedAt = t; c.identifiedBy = by;
      return true;
    },
    /** reunified: the casualty is back with family or the person who was looking for them. */
    reunified(s, { id, with: person = null, by = null, t = 0 }) {
      const c = need(s, id);
      if (c.reunifiedAt != null) return false;
      c.reunifiedAt = t; c.reunifiedWith = person; c.reunifiedBy = by;
      return true;
    },
    /** aboard: on a unit, no longer waiting. t (optional) stamps aboardAt for the loading order. */
    aboard(s, { id, unit, t = null }) {
      const c = need(s, id);
      if (c.unit === unit) return false;
      c.unit = unit;
      if (t != null && c.aboardAt == null) c.aboardAt = t;
      return true;
    },
    /** bound: the hospital this casualty is going to. */
    bound(s, { id, hospital, t = null }) {
      const c = need(s, id);
      if (c.hospital === hospital) return false;
      c.hospital = hospital;
      if (t != null && c.boundAt == null) c.boundAt = t;
      return true;
    },
    /** delivered: handed over at the hospital. t (optional) stamps deliveredAt. */
    delivered(s, { id, t = null }) {
      const c = need(s, id);
      if (c.delivered) return false;
      // Remember the unit that carried them so the staging plan does not offer it again.
      c.deliveredBy = c.unit ?? c.deliveredBy ?? null;
      c.delivered = true; c.unit = null;
      if (t != null) c.deliveredAt = t;
      return true;
    },
  },
};

function need(s, id) {
  const c = s.byId[id];
  if (!c) throw new Error(`no such casualty: ${id}`);
  return c;
}

/** Who is on the way to a hospital and not there yet: the demand it is about to see. */
export const inbound = (incident, hospital) =>
  Object.values(incident.read("casualty").byId).filter((c) => c.hospital === hospital && !c.delivered);
