// Every responding unit of every agency, and what it is doing.

export const AGENCIES = ["ems", "fire", "police"];
export const UNIT_STATUSES = ["requested", "enroute", "onscene", "transporting", "atHospital", "clear", "unavailable"];

export const units = {
  name: "unit",
  initial: () => ({ byId: {} }),
  facts: {
    /** at: a building id on the map, where the unit is going or is. Kept when left out. */
    status(s, { id, agency, status, at }) {
      const was = s.byId[id];
      const who = agency ?? was?.agency;
      if (!id || !AGENCIES.includes(who)) throw new Error(`unit.status needs an id and an agency: ${id} ${who}`);
      if (!UNIT_STATUSES.includes(status)) throw new Error(`unknown unit status: ${status}`);
      const where = at === undefined ? was?.at ?? null : at;
      if (was && was.status === status && was.agency === who && was.at === where) return false;
      s.byId[id] = { id, agency: who, status, at: where };
      return true;
    },
  },
};

/** The units matching every given field, e.g. unitsOf(incident, { agency: "police" }). */
export const unitsOf = (incident, match = {}) =>
  Object.values(incident.read("unit").byId).filter((u) => Object.entries(match).every(([k, v]) => u[k] === v));
