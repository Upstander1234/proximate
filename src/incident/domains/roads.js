// Closed roads. Anything can close one (a collapse, a fire, police at a scene) and names itself
// as the cause; the road opens again only when every cause is gone. Edge ids are the map's own.

export const roads = {
  name: "road",
  initial: () => ({ closed: {} }), // edge id -> causes
  facts: {
    closed(s, { edge, by }) {
      if (!edge || !by) throw new Error("road.closed needs an edge and a cause");
      const causes = (s.closed[edge] ??= []);
      if (causes.includes(by)) return false;
      causes.push(by);
      return true;
    },
    /** With no cause given, the road opens whatever had closed it. */
    opened(s, { edge, by }) {
      const causes = s.closed[edge];
      if (!causes) return false;
      const left = by == null ? [] : causes.filter((c) => c !== by);
      if (left.length === causes.length) return false;
      if (left.length) s.closed[edge] = left;
      else delete s.closed[edge];
      return true;
    },
  },
};

/** The edge ids nobody can drive, for route() in sim3d/traffic/traffic.js. */
export const closedEdges = (incident) => new Set(Object.keys(incident.read("road").closed));

/** A road segment's edge ids in both directions: a blocked street is usually both. */
export function bothWays(map, edgeId) {
  const e = map.edges.find((x) => x.id === edgeId);
  if (!e) return [];
  return [...new Set(map.edges.filter((x) => (x.from === e.from && x.to === e.to) || (x.from === e.to && x.to === e.from)).map((x) => x.id))];
}
