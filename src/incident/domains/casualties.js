// The people an incident has hurt: where each one is and which hospital they are headed to.
// Their medical state is the physiology engine's, not this file's (see incident.js).

export const casualties = {
  name: "casualty",
  initial: () => ({ byId: {} }),
  facts: {
    /** at: the building id where they were found. scen: the scenario key, where there is one. */
    found(s, { id, at = null, scen = null }) {
      if (!id) throw new Error("casualty.found needs an id");
      if (s.byId[id]) return false;
      s.byId[id] = { id, at, scen, unit: null, hospital: null, delivered: false };
      return true;
    },
    aboard(s, { id, unit }) { return change(s, id, { unit }); },
    bound(s, { id, hospital }) { return change(s, id, { hospital }); },
    delivered(s, { id }) { return change(s, id, { delivered: true, unit: null }); },
  },
};

function change(s, id, fields) {
  const c = s.byId[id];
  if (!c) throw new Error(`no such casualty: ${id}`);
  if (Object.entries(fields).every(([k, v]) => c[k] === v)) return false;
  Object.assign(c, fields);
  return true;
}

/** Who is on the way to a hospital and not there yet: the demand it is about to see. */
export const inbound = (incident, hospital) =>
  Object.values(incident.read("casualty").byId).filter((c) => c.hospital === hospital && !c.delivered);
