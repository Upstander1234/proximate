// gearKit.js: the usable field gear for a call, as pure state and rules. Each item has its own
// slot, is picked up from the vehicle or the station locker, carried, placed in the world and used
// from its own action, then returns to its own slot at call end. No Babylon, no DOM, no physiology
// writes, so Node can drive every item through a whole call.

export const GEAR_SOURCES = Object.freeze(["vehicle", "locker"]);

export const GEAR_ITEMS = Object.freeze([
  { id: "carComputer", name: "Car computer", slot: "cab_computer_1", sources: ["vehicle"], placeable: true, kind: "computer" },
  { id: "radio", name: "Handheld radio", slot: "radio_charger_1", sources: ["vehicle", "locker"], placeable: true, kind: "radio" },
  { id: "bodyCam", name: "Body camera", slot: "bodycam_dock_1", sources: ["vehicle", "locker"], placeable: false, kind: "camera" },
  { id: "dashCam", name: "Dash camera", slot: "dashcam_mount_1", sources: ["vehicle"], placeable: false, kind: "camera" },
  { id: "sceneLight", name: "Scene light", slot: "light_bracket_1", sources: ["vehicle"], placeable: true, kind: "light" },
  { id: "cone", name: "Traffic cone", slot: "cone_stack_1", sources: ["vehicle"], placeable: true, kind: "marker" },
  { id: "flare", name: "Road flare", slot: "flare_box_1", sources: ["vehicle"], placeable: true, kind: "marker" },
  { id: "barricade", name: "Barricade", slot: "barricade_rack_1", sources: ["vehicle"], placeable: true, kind: "marker" },
  { id: "sign", name: "Road sign", slot: "sign_rack_1", sources: ["vehicle"], placeable: true, kind: "marker" },
  { id: "evidenceKit", name: "Evidence kit", slot: "evidence_locker_1", sources: ["vehicle", "locker"], placeable: true, kind: "evidence" },
  { id: "firstAid", name: "First aid kit", slot: "firstaid_shelf_1", sources: ["vehicle", "locker"], placeable: true, kind: "medical" },
  { id: "aed", name: "AED", slot: "aed_mount_1", sources: ["vehicle", "locker"], placeable: true, kind: "medical" },
]);

const BY_ID = new Map(GEAR_ITEMS.map((g) => [g.id, g]));
export const GEAR_IDS = Object.freeze(GEAR_ITEMS.map((g) => g.id));
export const GEAR_CAMERAS = Object.freeze(["bodyCam", "dashCam"]);

/** Short canned status and report choices for the handheld radio. No model, no free text. */
export const RADIO_STATUSES = Object.freeze({
  onScene: { label: "On scene", sent: "{unit} is on scene.", outcome: 'Dispatch: "Copy, {unit} on scene."', partner: "They know we're here." },
  transporting: { label: "Transporting", sent: "{unit} is transporting one patient.", outcome: 'Dispatch: "Copy, {unit} transporting."' },
  available: { label: "Available", sent: "{unit} is clear and available.", outcome: 'Dispatch: "Copy, {unit} available."' },
  signOff: { label: "Sign off from scene", sent: "{unit} is clear of the scene, returning to service.", outcome: 'Dispatch: "Copy, {unit} clear of the scene."', partner: "Clear." },
});

export const RADIO_REPORTS = Object.freeze({
  patientFound: { label: "Patient found", sent: "{unit} has one patient, conscious and breathing.", outcome: 'Dispatch: "Copy, one patient."' },
  patientReport: { label: "Clear patient report", sent: "{unit} patient report: one patient, conscious and breathing, stable.", outcome: 'Dispatch: "Copy your report."', partner: "That is what they need to hear." },
  stable: { label: "Stable", sent: "{unit} reports the patient is stable.", outcome: 'Dispatch: "Copy, patient stable."' },
  requestTransport: { label: "Request transport", sent: "{unit} requests a transport unit.", outcome: 'Dispatch: "Copy, transport unit is on the way."' },
  resourceRequest: { label: "Request a resource with reason", sent: "{unit} requests an additional unit for a lift assist.", outcome: 'Dispatch: "Copy, additional unit for lift assist."', partner: "Good, ask early." },
});

const fill = (text, unit) => String(text).replace(/\{unit\}/g, unit || "MEDIC 1");

/** The car computer's call and unit board, built from the call state and unit rows passed in. */
export function computerBoard({ call = {}, units = [], unit = "MEDIC 1" } = {}) {
  const callLines = [];
  const c = call ?? {};
  callLines.push(`Unit: ${unit || "MEDIC 1"}`);
  callLines.push(`Call: ${c.address || c.title || c.complaint || "No active call"}`);
  if (c.complaint) callLines.push(`Complaint: ${c.complaint}`);
  callLines.push(`Phase: ${c.phase || "available"}`);
  if (c.elapsedS != null || c.time != null) callLines.push(`Time: ${Math.round(c.time ?? c.elapsedS)} s`);
  const rows = (Array.isArray(units) ? units : []).map((u) => {
    if (typeof u === "string") return { unit: u, status: "available" };
    return { unit: u?.unit || u?.id || "Unit", status: u?.status || u?.current || "unknown", detail: u?.detail || u?.label || "" };
  });
  if (!rows.length) rows.push({ unit: unit || "MEDIC 1", status: c.phase || "available", detail: "This unit" });
  const unitLines = rows.map((r) => `${r.unit}: ${r.status}${r.detail ? ` (${r.detail})` : ""}`);
  return { callLines, unitLines, units: rows };
}

/** All gear items with their metadata, for a panel or check. */
export function gearItems() {
  return GEAR_ITEMS.map((g) => ({ ...g, sources: [...g.sources] }));
}

/** The own slot for one item, or null. */
export function gearSlot(id) {
  return BY_ID.get(id)?.slot ?? null;
}

/** True when this item can be taken from that source. */
export function canPickFrom(id, source) {
  const g = BY_ID.get(id);
  return !!g && g.sources.includes(source);
}

/**
 * createGearKit({ unit, now }): one call's gear state.
 * Each item runs stowed -> carried -> placed (when placeable), back to stowed at call end.
 */
export function createGearKit({ unit = "MEDIC 1", now = () => 0 } = {}) {
  const rec = (id) => ({ where: "stowed", at: null, on: false, since: null, intervals: [], used: false, atPatient: false, source: null, state: { ...BY_ID.get(id) } });
  const items = Object.fromEntries(GEAR_IDS.map((id) => [id, rec(id)]));
  const st = {
    laneClosed: false, sceneMarked: false, sceneLightOn: false, evidenceCollected: false,
    firstAidAtPatient: false, aedAtPatient: false, radio: [], cameras: { bodyCam: [], dashCam: [] },
  };
  const item = (id) => items[id] ?? null;
  const log = (entry) => ({ ...entry, t: now() });

  function pickup(id, source = "vehicle") {
    const it = item(id);
    if (!it || !canPickFrom(id, source)) return { ok: false, id, reason: "That is not kept there." };
    if (it.where !== "stowed") return { ok: false, id, reason: `The ${it.state.name.toLowerCase()} is already out.` };
    it.where = "carried"; it.source = source; it.at = null;
    return { ok: true, id, where: "carried", action: "pickup", source,
      text: `You take the ${it.state.name.toLowerCase()} from the ${source}.` };
  }

  function recover(id) {
    const it = item(id);
    if (!it || it.where !== "placed") return { ok: false, id, reason: "There is nothing to pick up." };
    it.where = "carried"; it.at = null;
    return { ok: true, id, where: "carried", action: "recover", text: `You pick up the ${it.state.name.toLowerCase()}.` };
  }

  function place(id, at = null) {
    const it = item(id);
    if (!it) return { ok: false, id, reason: "There is no such item." };
    if (it.where !== "carried") return { ok: false, id, reason: `Take the ${it.state.name.toLowerCase()} out first.` };
    if (!it.state.placeable) return { ok: false, id, reason: `The ${it.state.name.toLowerCase()} is worn and cannot be set down.` };
    it.where = "placed";
    it.at = at && Number.isFinite(Number(at.x)) && Number.isFinite(Number(at.z))
      ? { x: Number(at.x), y: Number(at.y) || 0, z: Number(at.z), yaw: Number(at.yaw) || 0 } : null;
    return { ok: true, id, where: "placed", action: "place", at: it.at,
      text: `You set the ${it.state.name.toLowerCase()} down.` };
  }

  /** Toggle a camera and keep the running intervals on the call record. */
  function toggleCamera(id) {
    const it = item(id);
    if (!it || it.state.kind !== "camera") return { ok: false, id, reason: "That is not a camera." };
    if (it.where === "stowed") return { ok: false, id, reason: `Take the ${it.state.name.toLowerCase()} first.` };
    const t = now();
    if (!it.on) {
      it.on = true; it.since = t; it.intervals.push({ from: t, to: null });
    } else {
      it.on = false;
      const last = it.intervals[it.intervals.length - 1];
      if (last && last.to == null) last.to = t;
      it.since = null;
    }
    const name = it.state.name.toLowerCase();
    const text = it.on ? `The ${name} is running.` : `You switch the ${name} off.`;
    st.cameras[id].push(log({ id, on: it.on, t }));
    return { ok: true, id, action: "camera", on: it.on, text, record: { id, on: it.on } };
  }

  function radioUse({ kind = "status", choice = "onScene" } = {}) {
    const it = item("radio");
    if (!it || it.where === "stowed") return { ok: false, id: "radio", reason: "Take the radio first." };
    const table = kind === "report" ? RADIO_REPORTS : RADIO_STATUSES;
    const entry = table[choice];
    if (!entry) return { ok: false, id: "radio", reason: "That is not a radio choice." };
    const sent = fill(entry.sent, unit), outcome = fill(entry.outcome, unit);
    const partner = entry.partner ? ` Partner: "${entry.partner}"` : "";
    const rec = log({ kind, choice, sent, outcome, ...(entry.partner ? { partner: entry.partner } : {}) });
    st.radio.push(rec);
    return { ok: true, id: "radio", action: "radio", kind, choice, sent, outcome, partner: entry.partner ?? null,
      text: `You key the radio. "${sent}" ${outcome}${partner}`, record: rec };
  }

  function markerUse(id, mode) {
    const it = item(id);
    if (!it) return { ok: false, id, reason: "There is no such item." };
    if (it.where === "stowed") return { ok: false, id, reason: `Take the ${it.state.name.toLowerCase()} first.` };
    if (mode === "closeLane") {
      st.laneClosed = true;
      return { ok: true, id, action: "closeLane", text: `You use the ${it.state.name.toLowerCase()} to close the lane.` };
    }
    if (mode === "markScene") {
      st.sceneMarked = true;
      return { ok: true, id, action: "markScene", text: `You use the ${it.state.name.toLowerCase()} to mark the scene.` };
    }
    return { ok: false, id, reason: "That is not a way to use it." };
  }

  function use(id, opts = {}) {
    const it = item(id);
    if (!it) return { ok: false, id, reason: "There is no such item." };
    if (it.where === "stowed") return { ok: false, id, reason: `Take the ${it.state.name.toLowerCase()} first.` };
    const kind = it.state.kind;
    if (kind === "camera") return toggleCamera(id);
    if (kind === "radio") return radioUse(opts);
    if (kind === "computer") {
      const board = computerBoard({ call: opts.call, units: opts.units, unit });
      return { ok: true, id, action: "board", board, text: "The car computer shows the call and the unit board." };
    }
    if (kind === "marker") return markerUse(id, opts.mode || (id === "cone" || id === "flare" || id === "barricade" ? "closeLane" : "markScene"));
    if (kind === "light") {
      st.sceneLightOn = !st.sceneLightOn;
      it.on = st.sceneLightOn;
      return { ok: true, id, action: "light", on: st.sceneLightOn,
        text: st.sceneLightOn ? "You switch the scene light on." : "You switch the scene light off." };
    }
    if (kind === "evidence") {
      st.evidenceCollected = true; it.used = true;
      return { ok: true, id, action: "evidence", text: "You collect and bag the evidence." };
    }
    if (kind === "medical") {
      if (!opts.atPatient) return { ok: false, id, reason: `Take the ${it.state.name.toLowerCase()} to the patient first.` };
      it.used = true; it.atPatient = true;
      if (id === "aed") { st.aedAtPatient = true; return { ok: true, id, action: "atPatient", text: "You bring the AED to the patient and open it." }; }
      st.firstAidAtPatient = true;
      return { ok: true, id, action: "atPatient", text: "You bring the first aid kit to the patient and open it." };
    }
    return { ok: false, id, reason: "That item has no action." };
  }

  function closeCameraIfOn(it) {
    if (it.on) {
      it.on = false;
      const last = it.intervals[it.intervals.length - 1];
      if (last && last.to == null) last.to = now();
      it.since = null;
      st.cameras[it.state.id].push(log({ id: it.state.id, on: false, t: now() }));
    }
  }

  function stow(id, source = "vehicle") {
    const it = item(id);
    if (!it) return { ok: false, id, reason: "There is no such item." };
    if (it.where === "stowed") return { ok: false, id, reason: `The ${it.state.name.toLowerCase()} is already stowed.` };
    closeCameraIfOn(it);
    it.where = "stowed"; it.at = null; it.source = null;
    return { ok: true, id, action: "return", slot: it.state.slot, source,
      text: `You put the ${it.state.name.toLowerCase()} back in its slot.` };
  }

  /** At call end every item goes back to its own slot in the vehicle. Returns what moved. */
  function returnAll() {
    const out = [];
    for (const id of GEAR_IDS) {
      const it = items[id];
      if (it.where === "stowed") continue;
      const r = stow(id, "vehicle");
      if (r.ok) out.push({ id, slot: r.slot, text: r.text });
    }
    st.sceneLightOn = false;
    return out;
  }

  function summary() {
    const cameraRuns = {};
    for (const id of GEAR_CAMERAS) {
      const iv = items[id].intervals.map((x) => ({ ...x }));
      cameraRuns[id] = { ran: iv.length > 0, intervals: iv, on: items[id].on };
    }
    return {
      unit,
      laneClosed: st.laneClosed, sceneMarked: st.sceneMarked, sceneLightOn: st.sceneLightOn,
      evidenceCollected: st.evidenceCollected, firstAidAtPatient: st.firstAidAtPatient, aedAtPatient: st.aedAtPatient,
      cameras: cameraRuns, cameraToggles: { ...Object.fromEntries(Object.entries(st.cameras).map(([k, v]) => [k, v.map((x) => ({ ...x }))])) },
      radio: st.radio.map((r) => ({ ...r })),
      items: GEAR_IDS.map((id) => ({ id, name: items[id].state.name, slot: items[id].state.slot, where: items[id].where,
        at: items[id].at ? { ...items[id].at } : null, on: items[id].on, used: items[id].used, atPatient: items[id].atPatient })),
      returnedSlots: GEAR_IDS.map((id) => items[id].state.slot),
    };
  }

  return {
    pickup, recover, place, use, stow, returnAll, summary,
    get(id) { const it = items[id]; return it ? { ...it, at: it.at ? { ...it.at } : null, state: { ...it.state } } : null; },
    carried: () => GEAR_IDS.filter((id) => items[id].where === "carried"),
    placed: () => GEAR_IDS.filter((id) => items[id].where === "placed"),
    stowed: () => GEAR_IDS.filter((id) => items[id].where === "stowed"),
    camerasOn: () => GEAR_CAMERAS.filter((id) => items[id].on),
    get state() { return { laneClosed: st.laneClosed, sceneMarked: st.sceneMarked, sceneLightOn: st.sceneLightOn }; },
  };
}
