// sceneWork.js: the jobs around the patient on a 3D call scene. Pure state and rules, no Babylon
// and no DOM, so src/scripts/verifySceneWork.mjs checks every action in Node.
//
// The road work goes through the incident's own road state (../../incident/domains/roads.js):
// closing an edge posts road.closed with a scene cause, and roadBlockView.js draws the rows.
// Crowd control only decides how each bystander answers the order; crowd.js and reactions.js
// still move them and pose them. Nothing here reads or changes the patient.

export const SCENE_CAUSES = Object.freeze({ traffic: "scene:traffic", roadblock: "scene:roadblock" });
export const PERIMETER_RADIUS_M = 6;
export const CROWD_RADIUS_M = 5;

/** The actions the scene ring offers, in order. */
export const SCENE_ACTIONS = Object.freeze([
  { id: "perimeter", label: "Set up a perimeter" },
  { id: "divertTraffic", label: "Divert traffic around the block" },
  { id: "roadblock", label: "Set a roadblock on the street" },
  { id: "crowdBack", label: "Keep the crowd back" },
  { id: "crowdMove", label: "Move the crowd back from the patient" },
  { id: "witness", label: "Ask a witness what they saw" },
  { id: "evacuate", label: "Have the building evacuated" },
  { id: "shelter", label: "Have the building sheltered in place" },
  { id: "escortIn", label: "Escort another ambulance in" },
  { id: "escortOut", label: "Escort the ambulance out" },
  { id: "accessRoute", label: "Point out the access route" },
  { id: "reopenRoad", label: "Reopen the road" },
]);

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const trim = (s) => String(s ?? "").replace(/\s+/g, " ").trim();

/**
 * How one bystander answers an order to keep back, from the behaviour they already have:
 * temper from people/reactions.js, service trust and risk tolerance from people/npcLives.js.
 * Returns "move", "argue", "refuse" or "help"; "none" when they are not near the scene.
 */
export function crowdResponse({ temper = "watcher", wary = false, trust = 0.5, risk = 0.5, distance = 0, radius = CROWD_RADIUS_M } = {}) {
  if (!(distance <= radius)) return "none";
  if (temper === "minder") return "help";
  if (wary || trust < 0.25 || risk < 0.2) return "refuse";
  if (trust < 0.45) return "argue";
  return "move";
}

const RESPONSE_LINES = {
  move: "steps back away from the scene",
  argue: "argues for a moment, then stays where they are",
  refuse: "refuses to move",
  help: "helps wave the others back",
  none: "",
};

export function crowdResponseLine(response, who = "A bystander") {
  const line = RESPONSE_LINES[response] ?? "";
  return line ? `${who} ${line}.` : "";
}

/**
 * createSceneWork({ incident, edges, now, note, record })
 * incident: the call's incident. edges: directed edge ids of the street the scene fronts.
 * note(text): a line for the call feed. record(kind, extra): the call's own record.
 * Every successful action notes its result and records it for the handoff and review.
 */
export function createSceneWork({ incident = null, edges = [], now = () => 0, note = () => {}, record = () => {} } = {}) {
  const roadEdges = [...new Set(edges.filter(Boolean))];
  const state = {
    perimeter: false,
    traffic: "none",       // "none" | "divert" | "roadblock"
    crowdOrder: null,      // "back" | "move" | null
    crowdResponses: [],
    witnesses: [],
    buildingOrder: null,   // "evacuate" | "shelter" | null
    escorts: [],           // "in" | "out"
    accessRoute: false,
    reopened: false,
  };
  const history = [];

  const postRoad = (op, by) => {
    let changed = 0;
    for (const edge of roadEdges) {
      if (incident?.post(op, { edge, by }, now())) changed++;
    }
    return changed;
  };
  const done = (action, text, extra = {}) => {
    const at = now();
    history.push({ at, action, text, ...extra });
    note(text);
    record("sceneWork", { action, text, ...extra });
    return { ok: true, action, text, ...extra };
  };
  const refuse = (text) => {
    note(text);
    return { ok: false, text };
  };

  function setPerimeter(on = true) {
    const want = !!on;
    if (state.perimeter === want) return refuse(want ? "The perimeter is already set." : "There is no perimeter up.");
    state.perimeter = want;
    return done("perimeter", want
      ? `You set up a perimeter ${PERIMETER_RADIUS_M} meters around the scene.`
      : "You take the perimeter down.", { on: want, radiusM: PERIMETER_RADIUS_M });
  }

  function closeStreet(kind) {
    if (!roadEdges.length) return refuse("There is no road at this scene to close.");
    if (!incident) return refuse("There is no incident to hold the road closed.");
    const cause = SCENE_CAUSES[kind];
    const other = kind === "traffic" ? SCENE_CAUSES.roadblock : SCENE_CAUSES.traffic;
    for (const edge of roadEdges) incident.post("road.opened", { edge, by: other }, now());
    postRoad("road.closed", cause);
    state.traffic = kind;
    state.reopened = false;
    return done(kind === "traffic" ? "divertTraffic" : "roadblock",
      kind === "traffic"
        ? "You cone off the block and divert traffic around the scene."
        : "Barricades close the block to traffic.", { cause, edges: roadEdges, kind });
  }
  const divertTraffic = () => closeStreet("traffic");
  const setRoadblock = () => closeStreet("roadblock");

  function reopenRoad() {
    if (!roadEdges.length) return refuse("There is no road at this scene to reopen.");
    if (!incident) return refuse("There is no incident holding the road.");
    const closed = Object.keys(incident.read("road").closed ?? {});
    const held = roadEdges.filter((edge) => (incident.read("road").closed[edge] ?? []).some((c) => c === SCENE_CAUSES.traffic || c === SCENE_CAUSES.roadblock));
    if (!held.length) return refuse("The road is not closed by the scene.");
    for (const edge of roadEdges) {
      incident.post("road.opened", { edge, by: SCENE_CAUSES.traffic }, now());
      incident.post("road.opened", { edge, by: SCENE_CAUSES.roadblock }, now());
    }
    state.traffic = "none";
    state.reopened = true;
    return done("reopenRoad", "You reopen the road and clear the scene block.", {
      edges: held, stillClosed: closed.filter((e) => roadEdges.includes(e) && (incident.read("road").closed[e] ?? []).length > 0),
    });
  }

  /** Give the crowd one order. people: [{ id, temper, wary, trust, risk, distance }]. */
  function orderCrowd(people = [], mode = "back") {
    if (!people.length) return refuse("There is nobody near the scene to move.");
    const responses = [];
    const counts = { move: 0, argue: 0, refuse: 0, help: 0, none: 0 };
    for (const p of people) {
      const response = crowdResponse(p);
      counts[response] = (counts[response] ?? 0) + 1;
      responses.push({ id: p.id ?? null, response, line: crowdResponseLine(response, p.who ?? "A bystander") });
    }
    const near = responses.filter((r) => r.response !== "none");
    if (!near.length) return refuse("There is nobody close enough to hear the order.");
    state.crowdOrder = mode === "move" ? "move" : "back";
    state.crowdResponses = responses;
    const parts = ["move", "argue", "refuse", "help"].filter((k) => counts[k]).map((k) => `${counts[k]} ${k === "move" ? "move back" : k === "help" ? "help" : k === "argue" ? "argue" : "refuse"}`);
    const text = `You tell the crowd to ${mode === "move" ? "move back from the patient" : "keep back"}: ${parts.join(", ")}.`;
    return done(mode === "move" ? "crowdMove" : "crowdBack", text, { mode: state.crowdOrder, responses: near });
  }

  function interviewWitness({ who = "witness", sighting = "" } = {}) {
    const w = trim(who) || "witness";
    const s = trim(sighting);
    if (!s) return refuse("They have nothing clear to add.");
    if (state.witnesses.some((x) => x.who === w && x.sighting === s)) return refuse(`The ${w} already told you that.`);
    const entry = { who: w, sighting: s, at: now() };
    state.witnesses.push(entry);
    return done("witness", `You ask the ${w} what they saw. ${cap(w)}: "${s}"`, entry);
  }

  function orderBuilding(kind = "evacuate", { people = 0 } = {}) {
    const k = kind === "shelter" ? "shelter" : "evacuate";
    if (state.buildingOrder === k) return refuse(k === "evacuate" ? "The building is already being evacuated." : "The building is already sheltered in place.");
    state.buildingOrder = k;
    const count = Math.max(0, Number(people) || 0);
    const who = count ? ` The ${count} ${count === 1 ? "person" : "people"} inside are told.` : "";
    const text = k === "evacuate"
      ? `The order goes out to evacuate the building.${who}`
      : `The order goes out to shelter in place.${who}`;
    return done(k, text, { order: k, people: count });
  }

  function escort(dir = "in") {
    const d = dir === "out" ? "out" : "in";
    state.escorts.push(d);
    return done(d === "in" ? "escortIn" : "escortOut",
      d === "in" ? "You point out the route and walk the other ambulance in." : "You walk the ambulance out through the block and point it on its way.",
      { direction: d, count: state.escorts.length });
  }

  function pointAccessRoute() {
    if (state.accessRoute) return refuse("You have already pointed out the access route.");
    state.accessRoute = true;
    return done("accessRoute", "You point out the access route to the crew and mark the way in from the street.", { open: true });
  }

  return {
    state, history,
    setPerimeter, divertTraffic, setRoadblock, reopenRoad,
    orderCrowd, interviewWitness, orderBuilding, escort, pointAccessRoute,
    get actions() { return SCENE_ACTIONS; },
  };
}
