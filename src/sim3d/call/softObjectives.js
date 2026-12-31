// softObjectives.js: optional extras on a call that the review notices, like the soft
// objectives in Ready or Not. Each one is small and checkable from state the call already has:
// a medicine bottle found at the scene and handed over in the report, the ambulance left shut
// up, and somebody asked to look after a child or a pet at the scene. Nothing is shown while
// the player is working; the debrief lists the ones that applied as met or missed.
// Pure: no DOM, no renderer, no physiology.
const MEDS = /\b(medicine|medicines|medication|medications|bottle|bottles|pill|pills|prescription|tablets?|drugs?)\b/i;

export const SOFT_OBJECTIVES = [
  {
    id: "meds",
    label: () => "Bring the medicine bottles",
    applies: (s) => !!s.foundMeds,
    met: (s) => !!s.broughtMeds,
  },
  {
    id: "lock",
    label: () => "Lock up the ambulance",
    applies: (s) => s.vehicle === true,
    met: (s) => s.lockedUp === true,
  },
  {
    id: "care",
    label: (s) => `Find someone to look after the ${s.dependent === "child" ? "child" : "pet"}`,
    applies: (s) => !!s.dependent,
    met: (s) => s.caregiver === true,
  },
];

/** The objectives that apply to this call, each with whether it was met. */
export function evaluateSoftObjectives(state = {}) {
  return SOFT_OBJECTIVES.filter((o) => o.applies(state))
    .map((o) => ({ id: o.id, label: o.label(state), met: !!o.met(state) }));
}

/** Met and missed lines for the review, or "" when no objective applied. */
export function softObjectiveLines(list = []) {
  return list.map((o) => `${o.met ? "Met" : "Missed"}: ${o.label}`).join("\n");
}

/**
 * The soft-objective state from the call's own record:
 *   events        the call record (a scene:medications finding, a reassure/direct event)
 *   report        the handoff report the player gave (mentions of the bottle mean it reached the team)
 *   doorsClosed   true/false once the crew is out of the truck, null when there is no truck
 *   dependent     "child" or "pet" when the scene staging says one is there, else null
 */
export function softStateFrom({ events = [], report = "", doorsClosed = null, dependent = null } = {}) {
  const foundMeds = events.some((e) => e.kind === "finding" && e.what === "scene:medications");
  const caregiver = events.some((e) => (e.kind === "reassure" || e.kind === "direct") && e.who === "bystander");
  return {
    foundMeds,
    broughtMeds: foundMeds && MEDS.test(String(report ?? "")),
    vehicle: doorsClosed != null,
    lockedUp: doorsClosed === true,
    dependent: dependent || null,
    caregiver,
  };
}
