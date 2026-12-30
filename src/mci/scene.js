// scene.js: the triage tags and transport order of a multi-patient scenario as written. The
// authored roster names each patient's priority by colour role (red, yellow, green, black); this
// maps those roles to START tags and orders them the way the resource board orders an incident.
// Pure data in, plain rows out: the shift screen uses it for its after-action lines.
import { TAGS, TAG_KEYS, isTag, tagFromColor, tagShort } from "./triage.js";
import { transportOrder } from "./order.js";

/**
 * A multi-patient scenario's casualty board, or null when it has fewer than two patients.
 * scen: a SCEN entry. Returns { title, total, byTag, untagged, order, lines }.
 */
export function sceneBoard(scen, { title = null } = {}) {
  const list = Array.isArray(scen?.patients) ? scen.patients : null;
  if (!list || list.length < 2) return null;
  const casualties = list.map((p, i) => ({
    id: p.id ?? `p${i + 1}`, label: p.name ?? `Patient ${i + 1}`,
    tag: tagFromColor(p.role), taggedAt: i, // the authored roster order breaks ties; no clock exists yet
  }));
  const order = transportOrder(casualties);
  const byTag = Object.fromEntries(TAG_KEYS.map((k) => [k, order.filter((e) => e.tag === k).length]));
  const untagged = order.filter((e) => !e.tag).length;
  const tagText = [...TAG_KEYS.filter((k) => byTag[k]).map((k) => `${byTag[k]} ${TAGS[k].label}`), ...(untagged ? [`${untagged} not tagged`] : [])].join(", ");
  const orderText = order.map((e, i) => `${i + 1}. ${e.label} (${isTag(e.tag) ? tagShort(e.tag) : "not tagged"})`).join(", ");
  const lines = [
    `${order.length} casualties at the scene: ${tagText}.`,
    `Transport order: ${orderText}.`,
  ];
  return { title, total: order.length, byTag, untagged, order: order.map((e) => ({ id: e.id, label: e.label, tag: e.tag, rank: e.rank })), lines };
}

/** Add the scene board to a finished call's result when its scenario has more than one patient. */
export function withSceneBoard(result, scen) {
  if (!result) return result;
  const board = sceneBoard(scen, { title: result.title ?? null });
  return board ? { ...result, mci: board } : result;
}
