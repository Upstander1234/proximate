// roles.js: the command and medical roles a major incident fills, and unified command.
// Plain data and rules; the "mci" incident domain stores what is set.

export const COMMAND_MODES = { single: "Single command", unified: "Unified command" };
export const AGENCIES = { ems: "EMS", fire: "Fire", police: "Police" };
export const AGENCY_KEYS = ["ems", "fire", "police"];

export const ROLES = {
  incidentCommander: { label: "Incident commander", group: "command" },
  medicalBranch: { label: "Medical branch director", group: "medical" },
  triage: { label: "Triage officer", group: "medical" },
  treatment: { label: "Treatment officer", group: "medical" },
  transport: { label: "Transport officer", group: "medical" },
  staging: { label: "Staging officer", group: "support" },
  liaison: { label: "Liaison officer", group: "support" },
  safety: { label: "Safety officer", group: "support" },
};
export const ROLE_KEYS = Object.keys(ROLES);
/** The three medical roles every mass casualty incident works through. [G] */
export const MEDICAL_ROLES = ["triage", "treatment", "transport"];

export const isRole = (r) => typeof r === "string" && ROLE_KEYS.includes(r);

/**
 * What command still lacks. Single command needs an incident commander; unified command needs
 * two agencies or more, who command jointly. Both need the triage, treatment and transport roles.
 */
export function commandGaps(plan) {
  const gaps = [];
  const roles = plan?.roles ?? {};
  if (plan?.command === "unified") {
    if ((plan.agencies?.length ?? 0) < 2) gaps.push("unified command needs two agencies");
  } else if (!roles.incidentCommander) gaps.push("incident commander");
  for (const r of MEDICAL_ROLES) if (!roles[r]) gaps.push(ROLES[r].label.toLowerCase());
  return gaps;
}

/** Command is set up when nothing is missing. */
export const commandReady = (plan) => !!plan && commandGaps(plan).length === 0;
