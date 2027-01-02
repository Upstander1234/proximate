// lastLook.js: the walk round the scene before the crew leaves. Loose gear (bags and the monitor
// still set down), any loose sharps, and the patient's own keys, glasses and phone are easy to
// leave behind. Pure list and rule, no Babylon, no DOM, no physiology, so
// src/scripts/verifyLastLook.mjs checks it in Node.
//
// Gear that is still on the ground when the crew leaves goes on the call record as equipment left
// behind, using the kit bags' own names and where-state (equipment/kitBag.js). Personal items that
// were collected travel with the patient to the hospital; the call result carries them. Nothing
// here changes the patient or any condition.

/** The patient's personal items the last look is for. */
export const PERSONAL_ITEMS = Object.freeze([
  { id: "keys", label: "Keys" },
  { id: "glasses", label: "Glasses" },
  { id: "phone", label: "Phone" },
]);
export const PERSONAL_IDS = Object.freeze(PERSONAL_ITEMS.map((p) => p.id));

export const SHARPS_ITEM = Object.freeze({ id: "sharps", label: "Loose sharps" });

/**
 * What is out at the scene for the last look, in order: loose gear, sharps, the patient's things.
 *   gear:    [{ id, label }] bags (or other kit) still down at the scene
 *   monitor: true when the monitor was set down and not picked up
 *   sharps:  true when a used needle or sharp is out on scene
 *   personal: personal item ids that came with the patient, default all three
 *   litter:  opened pack wrappers left on scene ([{ id, label }])
 */
export function lastLookList({ gear = [], monitor = false, sharps = false, personal = PERSONAL_IDS, litter = [] } = {}) {
  const items = [];
  for (const g of gear ?? []) {
    if (!g?.id) continue;
    items.push({ id: `gear:${g.id}`, kind: "gear", ref: g.id, label: g.label ?? g.id,
      collect: `Pick up the ${String(g.label ?? g.id).toLowerCase()}` });
  }
  if (monitor) items.push({ id: "gear:monitor", kind: "gear", ref: "monitor", label: "Monitor",
    collect: "Pick up the monitor" });
  if (sharps) items.push({ id: SHARPS_ITEM.id, kind: "sharp", ref: SHARPS_ITEM.id, label: SHARPS_ITEM.label,
    collect: "Put the loose sharps in the sharps container" });
  for (const w of litter ?? []) {
    if (!w?.id) continue;
    items.push({ id: w.id, kind: "litter", ref: w.id, label: w.label ?? "wrapper",
      collect: `Pick up the ${String(w.label ?? "wrapper").toLowerCase()}` });
  }
  for (const p of PERSONAL_ITEMS) {
    if (!(personal ?? []).includes(p.id)) continue;
    items.push({ id: `personal:${p.id}`, kind: "personal", ref: p.id, label: p.label,
      collect: `Take the patient's ${p.label.toLowerCase()}` });
  }
  return items;
}

/** What the call record and the review read from a last look. Pure. */
export function lastLookSummary(list = [], collected = new Set()) {
  const items = (list ?? []).map((i) => ({ ...i, collected: collected instanceof Set ? collected.has(i.id) : !!collected?.[i.id] }));
  const by = (kind, want) => items.filter((i) => i.kind === kind && i.collected === want);
  const leftGear = by("gear", false).map((i) => i.ref);
  const leftSharps = by("sharp", false).map((i) => i.ref);
  const leftPersonal = by("personal", false).map((i) => i.ref);
  const carriedPersonal = by("personal", true).map((i) => i.ref);
  const leftLitter = by("litter", false).map((i) => i.ref);
  const gearNames = by("gear", false).map((i) => i.label);
  return { items, leftGear, leftSharps, leftPersonal, carriedPersonal, leftLitter, gearNames,
    clean: leftGear.length === 0 && leftSharps.length === 0 && leftPersonal.length === 0 && leftLitter.length === 0 };
}

/**
 * createLastLook({ now, note, record })
 * setPresent(list) says what is out right now. collect(id) picks one thing up. walk(list) is the
 * quick last look: it takes everything that is out, in order. assess() reports what is left.
 */
export function createLastLook({ now = () => 0, note = () => {}, record = () => {} } = {}) {
  let present = [];
  const collected = new Set();
  const history = [];

  function setPresent(list = []) {
    present = (list ?? []).filter((i) => i?.id);
    return present.length;
  }

  function all() {
    return lastLookSummary(present, collected).items;
  }

  function collect(id, { quiet = false } = {}) {
    const item = present.find((i) => i.id === id);
    if (!item) return { ok: false, text: "There is nothing like that to pick up." };
    if (collected.has(id)) return { ok: false, text: `You already have the ${item.label.toLowerCase()}.` };
    collected.add(id);
    const at = now();
    history.push({ at, id, kind: item.kind, ref: item.ref });
    const text = item.kind === "gear" ? `You pick up the ${item.label.toLowerCase()}.`
      : item.kind === "sharp" ? "You pick up the loose sharps and put them in the sharps container."
        : item.kind === "litter" ? `You pick up the used ${item.label.toLowerCase()} and put it in the trash.`
          : `You take the patient's ${item.label.toLowerCase()}.`;
    if (!quiet) note(text);
    record("lastLook", { item: item.id, itemKind: item.kind, ref: item.ref, text });
    if (item.kind === "personal") record("belongings", { item: item.ref, label: item.label, withPatient: true, text });
    return { ok: true, id, kind: item.kind, ref: item.ref, text };
  }

  /** The quick walk round: take everything that is still out. */
  function walk(list = null) {
    if (list) setPresent(list);
    const left = present.filter((i) => !collected.has(i.id));
    if (!present.length) return { ok: false, text: "There is nothing out at the scene to collect." };
    if (!left.length) return { ok: false, text: "Everything out at the scene is already collected." };
    const took = [];
    for (const item of left) {
      const r = collect(item.id, { quiet: true });
      if (r.ok) took.push(r);
    }
    const names = left.map((i) => i.label.toLowerCase());
    const text = `You walk the scene one last time and collect: ${names.join(", ")}.`;
    note(text);
    record("lastLook", { action: "walk", items: took.map((t) => t.id), text });
    return { ok: true, action: "walk", items: took, text };
  }

  /** What is still out, for the review and the call result. */
  function assess(extra = null) {
    if (extra) setPresent(extra);
    return lastLookSummary(present, collected);
  }

  /** Personal items collected on this call, by id, for the trip with the patient. */
  function carriedPersonal() {
    return present.filter((i) => i.kind === "personal" && collected.has(i.id)).map((i) => i.ref);
  }

  return { setPresent, all, collect, walk, assess, carriedPersonal,
    get present() { return present.map((i) => ({ ...i, collected: collected.has(i.id) })); },
    get history() { return history.map((h) => ({ ...h })); } };
}
