// The dispatch core's public names. The event API and the data shapes are documented at the top
// of ./dispatch.js and in ../../incident/domains/dispatch.js.
export { createDispatch } from "./dispatch.js";
export { buildRoster, CORE_STATIONS } from "./roster.js";
export { assignRoles, rolesOf } from "./crewRoles.js";
export { INCIDENT_TYPES, PRIORITIES, UNIT_KINDS, UNIT_STATUS_LABELS, INCIDENT_STATUS_LABELS, NEED_LABELS } from "./types.js";
