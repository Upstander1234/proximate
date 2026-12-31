// patrolFlows.js: a simple on-scene flow, with choices and outcomes, for every kind of call an
// officer can be sent to: traffic and pedestrian stops, welfare checks, suspicious activity, noise,
// domestic calls, missing people, alarms, theft, public assistance, crashes and crowds. Each flow
// has one or two short steps; the dispatcher picks an on-scene choice and the result is filed on
// the incident, said on the radio and, when it ends the call, closes it. A few choices give or
// need district trust, so community policing changes how people answer later.
// Every word and number is a game value [G], not a real department's procedure.
//
// attachPatrolFlows(dispatch, { shift, saved }) ->
//   { status(incidentId, t), choose(incidentId, choiceId, t), save(), dispose() }
import { SHIFT_LENGTH_S } from "./patrolDistricts.js";

const out = (text, disposition, radio, trust = 0) => ({ text, disposition, radio, trust });

export const PATROL_CALL_TYPES = [
  "trafficStop", "pedestrianStop", "welfareCheck", "suspicious", "noise", "domestic",
  "missingPerson", "alarm", "theft", "publicAssist", "mvc", "crowd",
];

export const PATROL_FLOWS = {
  trafficStop: {
    label: "Traffic stop",
    steps: [{
      id: "arrive", prompt: "You are at the driver's window. What do you do?",
      choices: [
        { id: "warn", label: "Give a warning", outcome: out("Warning given during the stop", "Completed", "Warning given. Clearing.") },
        { id: "cite", label: "Write a citation", outcome: out("Citation issued during the stop", "Citation issued", "Citation issued. Clearing.") },
        { id: "arrest", label: "Arrest the driver", outcome: out("Arrest made during the stop", "Arrest made", "One in custody. Transporting, then clearing.") },
        { id: "release", label: "Release the driver", outcome: out("No action taken, driver released", "Completed", "Released with no action. Clearing.") },
      ],
    }],
  },
  pedestrianStop: {
    label: "Pedestrian stop",
    steps: [{
      id: "arrive", prompt: "You are talking with the person on foot. What do you do?",
      choices: [
        { id: "warn", label: "Give a warning", outcome: out("Warning given on the pedestrian stop", "Completed", "Warning given. Clearing.") },
        { id: "cite", label: "Write a citation", outcome: out("Citation issued on the pedestrian stop", "Citation issued", "Citation issued. Clearing.") },
        { id: "arrest", label: "Arrest the person", outcome: out("Arrest made on the pedestrian stop", "Arrest made", "One in custody. Transporting, then clearing.") },
        { id: "release", label: "Release the person", outcome: out("No action taken, person released", "Completed", "Released with no action. Clearing.") },
      ],
    }],
  },
  welfareCheck: {
    label: "Welfare check",
    steps: [{
      id: "arrive", prompt: "You are at the address for a welfare check. What do you find?",
      choices: [
        { id: "ok", label: "Checked on, all is well", outcome: out("Checked on, all is well", "Completed", "Checked on, all is well. Clearing.") },
        { id: "noAnswer", label: "No answer, check the premises", outcome: out("No answer at the door, premises checked", "Completed", "No answer at the door. We checked the premises and are clearing.") },
        { id: "help", label: "They need medical help", outcome: out("Needs medical help, ambulance requested for them", "Completed", "They need medical help. We are asking for an ambulance to this address.") },
        { id: "gone", label: "Gone on arrival", outcome: out("Gone on arrival", "Gone on arrival", "Nobody at home. Clearing.") },
      ],
    }],
  },
  suspicious: {
    label: "Suspicious activity",
    steps: [{
      id: "arrive", prompt: "You arrive at the suspicious activity call. What comes of it?",
      choices: [
        { id: "gone", label: "Gone on arrival", outcome: out("Gone on arrival", "No person found", "Nobody matching that description here. Clearing.") },
        { id: "contact", label: "Stop and identify the person", outcome: out("Contact made, field interview completed", "Completed", "Contact made and identified. Clearing.") },
        { id: "arrest", label: "Arrest on an open warrant", outcome: out("Arrest made, one in custody", "Arrest made", "One in custody on an open warrant. Transporting, then clearing.") },
        { id: "unfounded", label: "Unfounded, nothing found", outcome: out("Unfounded, nothing found", "Unfounded", "Nothing to it. Clearing.") },
      ],
    }],
  },
  noise: {
    label: "Noise complaint",
    steps: [{
      id: "arrive", prompt: "You arrive at the noise complaint. What do you do?",
      choices: [
        { id: "talk", label: "Talk with them and ask for a quiet end", needsTrust: 50, outcome: out("Quiet on arrival, they agreed to turn it down", "Completed", "Had a word with them. They turned it down. Clearing.", 2) },
        { id: "warning", label: "Give a warning", outcome: out("Warning given", "Completed", "Warning given, they are turning it down. Clearing.") },
        { id: "citation", label: "Write a citation", outcome: out("Citation issued", "Citation issued", "Citation issued. Clearing.") },
        { id: "quiet", label: "Quiet on arrival", outcome: out("Quiet on arrival", "Completed", "Quiet on arrival. Clearing.") },
      ],
    }],
  },
  domestic: {
    label: "Domestic disturbance",
    steps: [{
      id: "arrive", prompt: "You arrive at the domestic call. How does it end?",
      choices: [
        { id: "separate", label: "Separate the parties", outcome: out("Parties separated", "Completed", "Parties separated for the night. Clearing.") },
        { id: "report", label: "Take a report, no arrest", outcome: out("Verbal only, report taken", "Report taken", "Verbal only. Report taken, no arrest. Clearing.") },
        { id: "arrest", label: "Arrest one person", outcome: out("Arrest made, one in custody", "Arrest made", "One under arrest. Transporting to the station, then clearing.") },
        { id: "gone", label: "Gone on arrival", outcome: out("Gone on arrival", "Gone on arrival", "Nobody there. Clearing.") },
      ],
    }],
  },
  missingPerson: {
    label: "Missing person",
    steps: [
      {
        id: "arrive", prompt: "You arrive to take the missing person report. How do you start?",
        choices: [
          { id: "near", label: "Search the near area on foot", note: "Officers start searching the near area on foot.", next: "search" },
          { id: "neighbors", label: "Ask neighbors and check usual places", note: "Officers ask neighbors and check the places the person goes.", next: "search" },
          { id: "broadcast", label: "Send the description to nearby units", note: "The description goes out to nearby units.", next: "search" },
        ],
      },
      {
        id: "search", prompt: "The search is under way. What is the result?",
        choices: [
          { id: "safe", label: "Found safe", outcome: out("Found safe", "Found safe", "Found them safe. Clearing.") },
          { id: "hurt", label: "Found, medical help requested", outcome: out("Found, medical help requested", "Found, medical help requested", "Found them. They need medical help, send an ambulance.") },
          { id: "notFound", label: "Not found after search", outcome: out("Not found after search", "Not found", "Searched the area. Not found. Follow-up will continue.") },
        ],
      },
    ],
  },
  alarm: {
    label: "Alarm activation",
    steps: [{
      id: "arrive", prompt: "You arrive at the alarm activation. What do you find?",
      choices: [
        { id: "falseAlarm", label: "False alarm, premises secure", outcome: out("False alarm, premises secure", "False alarm", "False alarm, the building is secure. Clearing.") },
        { id: "open", label: "Open door, check the building", outcome: out("Open door found, building checked", "Completed", "Found an open door. We checked the building and are clearing.") },
        { id: "burglary", label: "Break-in, one in custody", outcome: out("Break-in found, suspect arrested", "Arrest made", "Break-in in progress, one in custody. Clearing.") },
      ],
    }],
  },
  theft: {
    label: "Theft report",
    steps: [{
      id: "arrive", prompt: "You arrive at the theft report. What is the outcome?",
      choices: [
        { id: "report", label: "Take a report, no suspect", outcome: out("Report taken, no suspect", "Report taken", "Report taken, no suspect in the area. Clearing.") },
        { id: "gone", label: "Suspect gone on arrival", outcome: out("Suspect gone on arrival", "Report taken", "Suspect gone on arrival. Report taken. Clearing.") },
        { id: "detained", label: "Detain the suspect, recover property", outcome: out("Suspect detained, property recovered", "Arrest made", "Suspect detained and property recovered. Clearing.") },
        { id: "unfounded", label: "Unfounded, nothing taken", outcome: out("Unfounded, nothing taken", "Unfounded", "Nothing was taken. Clearing.") },
      ],
    }],
  },
  publicAssist: {
    label: "Public assistance",
    steps: [{
      id: "arrive", prompt: "You arrive at the public assistance call. What do you do?",
      choices: [
        { id: "assist", label: "Help them out", outcome: out("Assistance given", "Completed", "We helped them out. Clearing.") },
        { id: "refer", label: "Refer them to another agency", outcome: out("Referred to another agency", "Completed", "Referred them to the right office. Clearing.") },
        { id: "gone", label: "Gone on arrival", outcome: out("Gone on arrival", "Gone on arrival", "No one there when we arrived. Clearing.") },
      ],
    }],
  },
  mvc: {
    label: "Vehicle collision",
    steps: [
      {
        id: "arrive", prompt: "You arrive at the crash. What do you do first?",
        choices: [
          { id: "traffic", label: "Direct traffic and start the report", note: "Officers direct traffic around the crash and start the report.", next: "scene" },
          { id: "people", label: "Check on the people and call for medical help", note: "Officers check on the people in the cars and call for medical help if needed.", next: "scene" },
          { id: "block", label: "Close the block with cones", note: "Officers set cones and close the block around the crash.", next: "scene" },
        ],
      },
      {
        id: "scene", prompt: "The scene is under control. How does the crash call end?",
        choices: [
          { id: "report", label: "Take the crash report", outcome: out("Crash report taken", "Report taken", "Crash report taken. Clearing.") },
          { id: "cite", label: "Cite a driver", outcome: out("Citation issued to a driver", "Citation issued", "Citation issued to a driver. Clearing.") },
          { id: "clear", label: "Road cleared, vehicles moved", outcome: out("Road cleared, vehicles moved", "Completed", "Road is clear and traffic is moving again. Clearing.") },
          { id: "impaired", label: "Arrest a driver for impaired driving", outcome: out("One in custody for impaired driving", "Arrest made", "One in custody for impaired driving. Transporting, then clearing.") },
        ],
      },
    ],
  },
  crowd: {
    label: "Crowd disturbance",
    steps: [{
      id: "arrive", prompt: "You arrive at the crowd. How is it handled?",
      choices: [
        { id: "warn", label: "Give a warning, the crowd goes home", outcome: out("Crowd warned and gone home", "Crowd dispersed", "Warning given. The crowd is breaking up and leaving. We are clearing.", 1) },
        { id: "cordon", label: "Set a cordon, the crowd disperses", outcome: out("Crowd dispersed after a cordon", "Crowd dispersed", "Cordon set. The crowd is breaking up and leaving. We are clearing.") },
        { id: "calm", label: "Gathering stays calm, no action", outcome: out("Gathering stayed calm", "Completed", "It is a quiet gathering. No action taken. Clearing.") },
        { id: "escalate", label: "Crowd refuses to move, more units requested", outcome: out("Crowd escalated, more units requested", "Public order incident", "The crowd will not disperse. Send more units.") },
      ],
    }],
  },
};

export const FLOW_TYPES = Object.keys(PATROL_FLOWS);

/** Look up one choice in a flow and step, or null. */
export function findChoice(type, stepId, choiceId) {
  const flow = PATROL_FLOWS[type];
  const step = flow?.steps.find((s) => s.id === stepId);
  return step?.choices.find((c) => c.id === choiceId) ?? null;
}

/** Every final outcome in a flow, for checks and for the board. */
export function flowOutcomes(type) {
  const flow = PATROL_FLOWS[type];
  if (!flow) return [];
  const list = [];
  for (const step of flow.steps) for (const c of step.choices) if (c.outcome) list.push({ step: step.id, choice: c.id, ...c.outcome });
  return list;
}

const policeOnScene = (dispatch, inc) => inc.units.map((u) => dispatch.unit(u)).find((v) => v && v.agency === "police" && v.incident === inc.id && v.status === "onscene")
  ?? inc.units.map((u) => dispatch.unit(u)).find((v) => v && v.agency === "police" && v.incident === inc.id) ?? null;

/**
 * attachPatrolFlows: on-scene choices for every call type in PATROL_FLOWS.
 * status reads the current step and its choices; choose runs one choice.
 */
export function attachPatrolFlows(dispatch, { shift = null, saved = null } = {}) {
  const flows = new Map(); // incident id -> { incident, type, step, history }
  const history = saved?.history ? structuredClone(saved.history) : [];

  const entryFor = (inc) => {
    const flow = PATROL_FLOWS[inc.type];
    if (!flow) return null;
    let e = flows.get(inc.id);
    if (!e) {
      e = { incident: inc.id, type: inc.type, step: flow.steps[0].id, history: [] };
      flows.set(inc.id, e);
    }
    return e;
  };

  function status(incidentId, t = dispatch.time) {
    const inc = dispatch.incidentById(incidentId);
    if (!inc) return null;
    const e = entryFor(inc);
    if (!e) return null;
    const flow = PATROL_FLOWS[e.type];
    const step = flow.steps.find((s) => s.id === e.step) ?? flow.steps[0];
    const officer = policeOnScene(dispatch, inc);
    const onScene = !!officer && officer.status === "onscene";
    const districtId = shift?.districtFor?.(inc.address) ?? null;
    const district = shift?.districts?.find((d) => d.id === districtId) ?? null;
    const trust = districtId ? shift.trustOf(districtId) : 50;
    return {
      incident: inc.id, type: e.type, label: flow.label, open: !inc.disposition,
      step: { id: step.id, prompt: step.prompt },
      onScene, trust, districtId, districtName: district?.name ?? null,
      choices: step.choices.map((c) => {
        const blocked = !onScene ? "No officer is on scene yet."
          : c.needsTrust && trust < c.needsTrust ? `People here do not know the officers well enough yet. Raise trust in ${district?.name ?? "this district"} to ${c.needsTrust} first.` : null;
        return { id: c.id, label: c.label, available: !blocked, reason: blocked, needsTrust: c.needsTrust ?? null };
      }),
      history: e.history.map((h) => ({ ...h })),
      t,
    };
  }

  function choose(incidentId, choiceId, t = dispatch.time) {
    const inc = dispatch.incidentById(incidentId);
    if (!inc) return { ok: false, message: "No such incident." };
    if (inc.disposition) return { ok: false, message: "That call is already closed." };
    const e = entryFor(inc);
    if (!e) return { ok: false, message: "That call type has no patrol flow." };
    const flow = PATROL_FLOWS[e.type];
    const step = flow.steps.find((s) => s.id === e.step) ?? flow.steps[0];
    const choice = step.choices.find((c) => c.id === choiceId);
    if (!choice) return { ok: false, message: "That is not a choice on this step." };
    const officer = policeOnScene(dispatch, inc);
    if (!officer || officer.status !== "onscene") return { ok: false, message: "No officer is on scene yet." };
    const districtId = shift?.districtFor?.(inc.address) ?? null;
    const district = shift?.districts?.find((d) => d.id === districtId) ?? null;
    const trustBefore = districtId ? shift.trustOf(districtId) : 50;
    if (choice.needsTrust && trustBefore < choice.needsTrust) {
      return { ok: false, message: `People here do not know the officers well enough yet. Raise trust in ${district?.name ?? "this district"} to ${choice.needsTrust} first.` };
    }
    const who = officer.id;

    if (choice.next) {
      if (!flow.steps.some((s) => s.id === choice.next)) return { ok: false, message: "That step is missing from the flow." };
      e.step = choice.next;
      const text = choice.note ?? choice.label;
      dispatch.note(incidentId, text, { from: who, t });
      dispatch.radio({ from: who, kind: "info", incident: incidentId, text }, t);
      if (choice.trust && districtId) shift.addTrust(districtId, choice.trust, `${flow.label}: ${choice.label}`, t);
      const row = { t, step: step.id, choice: choiceId, text, done: false };
      e.history.push(row); history.push({ incident: incidentId, ...row });
      return { ok: true, done: false, incident: incidentId, text, step: e.step };
    }

    const o = choice.outcome;
    if (!o) return { ok: false, message: "That choice has no outcome." };
    if (o.trust && districtId) shift.addTrust(districtId, o.trust, `${flow.label}: ${choice.label}`, t);
    const trustAfter = districtId ? shift.trustOf(districtId) : trustBefore;
    dispatch.report(incidentId, { outcome: o.text }, { from: who, t });
    dispatch.radio({ from: who, kind: "report", incident: incidentId, text: o.radio }, t);
    dispatch.close(incidentId, o.disposition, t);
    const row = { t, step: step.id, choice: choiceId, text: o.text, done: true, disposition: o.disposition, radio: o.radio };
    e.history.push(row); history.push({ incident: incidentId, ...row });
    return { ok: true, done: true, incident: incidentId, text: o.text, disposition: o.disposition, radio: o.radio, trustAfter };
  }

  const statusAll = () => [...flows.values()].map((e) => status(e.incident));
  const save = () => structuredClone({ flows: [...flows.entries()], history });
  const dispose = () => flows.clear();

  if (saved?.flows) for (const [id, e] of saved.flows) flows.set(id, structuredClone(e));

  return { status, statusAll, choose, history: () => history.map((h) => ({ ...h })), save, dispose, SHIFT_LENGTH_S };
}
