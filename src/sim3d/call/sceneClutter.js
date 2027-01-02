// sceneClutter.js: clutter and furniture that blocks the cot or stair chair on a 3D call. Pure
// state and rules, no Babylon, no DOM, no physiology. The pieces come from the call's own
// staging, place and room data; moving one is a short action with a visible result, and a heavy
// piece needs the partner called over first.

const labelOf = {
  boxes: "boxes in the path",
  chair: "a chair in the path",
  sofa: "a sofa wedged across the path",
  bed: "a bed too close to the wall",
};
const actionOf = {
  boxes: "Clear the boxes",
  chair: "Shift the chair",
  sofa: "Shift the sofa",
  bed: "Pull the bed out from the wall",
};
const moveTextOf = {
  boxes: "You clear the boxes out of the path.",
  chair: "You shift the chair out of the way.",
  sofa: "You and your partner shift the sofa out of the way.",
  bed: "You and your partner pull the bed away from the wall.",
};

/**
 * The cluttered path this call supports, or an empty list. At most two pieces.
 * `walkUp` adds the boxes already drawn at the head of the stair; `staging.blockedWay` is the
 * scenario's own blocked way; place and room data choose the rest.
 */
export function clutterFor({ placeId = null, room = "", staging = {}, walkUp = false } = {}) {
  const out = [];
  if (walkUp) {
    out.push({ id: "stairs_boxes", kind: "boxes", where: "stairs", heavy: false, needsTwo: false });
  }
  if (staging.blockedWay === true) {
    out.push({ id: "sofa_angle", kind: "sofa", where: "path", heavy: true, needsTwo: true });
  }
  if (!out.length || staging.blockedWay === true) {
    const p = String(placeId ?? "");
    if (["restaurant", "office", "store"].includes(p)) out.push({ id: "chair_path", kind: "chair", where: "path", heavy: false, needsTwo: false });
    else if (p === "careHome") out.push({ id: "sofa_path", kind: "sofa", where: "path", heavy: true, needsTwo: true });
    else if (room === "bedroom" && !walkUp) out.push({ id: "bed_wall", kind: "bed", where: "path", heavy: true, needsTwo: true });
    else if (["house"].includes(p) || (!p && !walkUp && room === "living")) out.push({ id: "sofa_path", kind: "sofa", where: "path", heavy: true, needsTwo: true });
    else if (p === "loadingDock") out.push({ id: "boxes_path", kind: "boxes", where: "path", heavy: false, needsTwo: false });
  }
  const seen = new Set(), list = [];
  for (const q of out) {
    if (seen.has(q.id)) continue;
    seen.add(q.id);
    list.push({ ...q, label: labelOf[q.kind], actionLabel: actionOf[q.kind], blockR: q.kind === "sofa" || q.kind === "bed" ? 0.75 : 0.45 });
    if (list.length === 2) break;
  }
  return list;
}

/** Does a cot or chair pose hit one active clutter piece? */
export function poseHitsItem(pose = {}, item = {}) {
  if (!item || item.cleared) return false;
  const dx = (item.x ?? 0) - (pose.x ?? 0), dz = (item.z ?? 0) - (pose.z ?? 0);
  const sin = Math.sin(pose.yaw ?? 0), cos = Math.cos(pose.yaw ?? 0);
  const along = dx * sin + dz * cos;
  const side = dx * cos - dz * sin;
  return Math.abs(along) <= (pose.halfLen ?? 1.05) + (item.blockR ?? 0.45)
    && Math.abs(side) <= (pose.halfWid ?? 0.36) + (item.blockR ?? 0.45);
}

/**
 * createSceneClutter({ items, partnerName, now, note, record })
 * Each piece starts blocking. discover() records the blocked path; move() clears it after the
 * short action. Heavy pieces require callPartner() first.
 */
export function createSceneClutter({ items = [], partnerName = "partner", note = () => {}, record = () => {} } = {}) {
  const state = {
    items: items.map((q) => ({ ...q, cleared: false, discovered: false, helperCalled: false, blockedNoted: false })),
    finalized: null,
  };
  const find = (id) => state.items.find((q) => q.id === id) ?? null;
  const refuse = (text) => { note(text); return { ok: false, text }; };

  function discover(id = null) {
    const list = id ? [find(id)].filter(Boolean) : state.items;
    for (const q of list) {
      if (q.discovered || q.cleared) continue;
      q.discovered = true;
      const text = `The path is blocked by ${q.label}.`;
      note(text);
      record("sceneClutter", { action: "blocked", id: q.id, kind: q.kind, text, heavy: !!q.heavy });
    }
    return list.length > 0;
  }

  function callPartner(id) {
    const q = find(id);
    if (!q) return refuse("There is nothing there to shift.");
    if (q.cleared) return refuse("That is already out of the way.");
    if (!q.needsTwo) return refuse("You can move that on your own.");
    if (q.helperCalled) return refuse(`${partnerName} is already on the way.`);
    q.helperCalled = true;
    const text = `You call ${partnerName} over to help shift ${q.label}.`;
    note(text);
    record("sceneClutter", { action: "partnerCalled", id: q.id, kind: q.kind, text });
    return { ok: true, action: "partnerCalled", id: q.id, text };
  }

  function move(id, { partner = false } = {}) {
    const q = find(id);
    if (!q) return refuse("There is nothing there to shift.");
    if (q.cleared) return refuse("That is already out of the way.");
    if (q.needsTwo && !q.helperCalled && !partner) return refuse(`It will take two people. Call ${partnerName} over first.`);
    if (!q.discovered) discover(id);
    q.cleared = true;
    const text = moveTextOf[q.kind] ?? `You move ${q.label} out of the way.`;
    note(text);
    record("sceneClutter", { action: "moved", id: q.id, kind: q.kind, text, heavy: !!q.heavy, twoPerson: !!q.needsTwo, partner: !!q.needsTwo });
    return { ok: true, action: "moved", id: q.id, item: q, text };
  }

  function blocks(pose) {
    return state.items.find((q) => poseHitsItem(pose, q)) ?? null;
  }

  function touchBlocked(id) {
    const q = find(id);
    if (!q || q.discovered) return;
    q.blockedNoted = true;
    discover(id);
  }

  function review() {
    const list = state.items;
    return {
      blocked: list.map((q) => q.id),
      moved: list.filter((q) => q.cleared).map((q) => q.id),
      left: list.filter((q) => !q.cleared).map((q) => q.id),
    };
  }

  function finalize() {
    if (state.finalized) return state.finalized;
    const left = state.items.filter((q) => !q.cleared);
    if (left.length) {
      const text = `Left blocking the path: ${left.map((q) => q.label).join(", ")}.`;
      record("sceneClutter", { action: "leftBlocked", items: left.map((q) => q.id), text });
    }
    state.finalized = review();
    return state.finalized;
  }

  return { state, items: state.items, discover, callPartner, move, blocks, touchBlocked, review, finalize };
}
