// The people at an incident who are not patients of it: who the crew have dealt with, and how often
// each thing has happened between them. What that leaves a person feeling, and remembering after the
// incident is over, is sim3d/people/memory.js; this is only what happened here.

export const people = {
  name: "person",
  initial: () => ({ byId: {} }),
  facts: {
    /** The crew came within speaking distance of somebody. role: "caller", "passerby", ... */
    met(s, { id, role = "passerby", at = null }) {
      if (!id) throw new Error("person.met needs an id");
      if (s.byId[id]) return false;
      s.byId[id] = { id, role, at, deeds: {} };
      return true;
    },
    /** n: how many times this deed has happened to them in this incident, so restating it adds nothing. */
    treated(s, { id, deed, n = 1 }) {
      const p = s.byId[id];
      if (!p) throw new Error(`no such person: ${id}`);
      if (!(n > (p.deeds[deed] ?? 0))) return false;
      p.deeds[deed] = n;
      return true;
    },
  },
};

export const peopleOf = (incident, { role } = {}) =>
  Object.values(incident.read("person").byId).filter((p) => !role || p.role === role);
