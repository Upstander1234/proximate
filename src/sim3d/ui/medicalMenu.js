// medicalMenu.js: the medical menu, the layer between the held interaction ring
// (./interact.js) and the patient's own actions (../call/sceneUi.js).
//
// The ring lists whatever a provider offers it, and for the patient that was
// every action at once: fifteen pills around the crosshair, in whatever order the
// scene UI happened to declare them, and a fresh hold of the key for each one. A
// provider does not work a patient in that order. They look at how awake he is,
// then the airway, then the breathing, then the circulation, and they reach for a
// drug last, so that is how the patient's actions are grouped here, and after
// each one the menu comes back where it was: a run of assessment, or a chain of
// airway steps, is one hold and one slide per step rather than four hunts.
//
// Nothing in here does a step. It reorders the nodes the scene UI handed over and
// wraps each leaf's run so the menu reopens once the player's hands are free; the
// run it calls is the scene UI's own, once, unchanged, and it is still the scene
// UI that decides what a patient will take. A mask refused to somebody who is
// breathing well enough to fight it is refused there, in the patient's own terms,
// so grouping must not turn a refusal into a greyed-out pill or a hidden one.
//
// The ring itself is untouched for everything that is not the patient: a door, the
// kit, the cot, the console and the monitor all still hand it a flat list.

/**
 * The menu, in the order the work is done. A slot is either one action that sits
 * on the ring itself, or a group with the actions it holds, in their own order.
 * Keyed on the scene UI's action ids, so a group is data and not code.
 */
export const MEDICAL_MENU = [
  // Gloves go on before you touch anybody, and it is one press, so it stays on the
  // ring itself rather than costing a slide into a group of one.
  { loose: "gloves" },
  // The blood sugar sits with the exam, not with circulation: the reason anyone reaches for the
  // meter is the mental status in front of them, which is what the rest of this group is about.
  // It is not where the blood came from (that would be the cuff-under-circulation reasoning this
  // menu already rejects below).
  { id: "med_exam", label: "Responsiveness and exam", ids: ["rouse", "avpu", "look", "pupils", "skin", "fast", "gluc"] },
  // Open it, clear what is in it, then hold it open with a device.
  // In the order you would do them: open it by hand, roll them so it stays open and drains by
  // itself, suction what will not drain, then an adjunct to hold it without your hands.
  { id: "med_airway", label: "Airway", ids: ["airway", "roll", "suction", "adjunct"] },
  // Measure it, then treat it, escalating: the oximeter reads the oxygenation, the
  // cylinder raises it, the bag breathes for somebody who is not breathing enough.
  { id: "med_breathing", label: "Breathing", ids: ["ox", "listen", "oxygen", "bvm"] },
  // The cuff goes round the arm, then the bell into the crook of the elbow. SpO2
  // sits under breathing and the cuff under circulation because that is where each
  // belongs in the survey, not because of what the device looks like.
  { id: "med_circulation", label: "Circulation", ids: ["carotid", "cpr", "cuff", "steth", "iv", "io"] },
  // The detailed exam comes after the primary survey, which is where it sits in
  // the menu: once airway, breathing and circulation have each been looked at. It
  // is loose rather than a group, because it already opens into its own regions
  // and a group around one action costs a slide for nothing.
  { loose: "sweep" },
  { id: "med_meds", label: "Medications", ids: ["narcan"] },
];

/** The group a given action id sits in, or null if it sits on the ring itself. */
export function groupOf(id) {
  for (const slot of MEDICAL_MENU) if (!slot.loose && slot.ids.includes(id)) return slot.id;
  return null;
}

const val = (v, ctx) => (typeof v === "function" ? v(ctx) : v);

/**
 * Sort the patient's actions into the menu. `decorate(node, groupId)` is handed
 * every leaf and branch so a caller can wrap what running it leads to; it must
 * return a node, and by default it returns the one it was given.
 *
 * A group is never itself disabled, however little of it can be done right now:
 * a reason belongs on the action it is about, where the player reads it, and a
 * disabled branch cannot be opened to read anything.
 */
export function groupActions(actions, decorate = (node) => node) {
  const byId = new Map(actions.map((a) => [a.id, a]));
  const taken = new Set();
  const out = [];
  for (const slot of MEDICAL_MENU) {
    if (slot.loose) {
      const one = byId.get(slot.loose);
      if (one) { taken.add(slot.loose); out.push(decorate(one, null)); }
      continue;
    }
    const kids = slot.ids.map((id) => byId.get(id)).filter(Boolean);
    for (const k of kids) taken.add(k.id);
    if (!kids.length) continue;   // nothing in the kit for this group on this call
    out.push({ id: slot.id, label: slot.label, children: () => kids.map((k) => decorate(k, slot.id)) });
  }
  // An action this table has never heard of is still the player's to take, so it
  // goes on the ring itself rather than quietly disappearing.
  for (const a of actions) if (!taken.has(a.id)) out.push(decorate(a, null));
  return out;
}

// How long after an action before the menu comes back. Long enough that the pill
// does not flash back under the cursor in the same frame the player clicked it and
// that the action's own line reaches the feed first, short enough to read as at
// once. A gameplay setting: no anchor.
export const REOPEN_MS = 120;

/**
 * menu:  the interaction ring (./interact.js).
 * busy:  true while the player's hands are not their own: a first-person session
 *        has them, or the game is paused. The reopen waits on this, so the mask,
 *        an adjunct, the catheter, the cylinder and the naloxone device all keep
 *        the ring off the screen until they are done, and a reopen cannot come up
 *        over the pause menu.
 * open:  reopens the ring on whatever the crosshair is on now, with the options
 *        the ring's own open() takes. Returns whether anything opened.
 * now/raf: the clock and the frame loop, injectable so a check can drive them.
 */
export function createMedicalMenu({ menu, busy = () => false, open, signal,
  now = () => (globalThis.performance?.now?.() ?? Date.now()),
  raf = globalThis.requestAnimationFrame } = {}) {
  let pending = null;   // { group, path, at }: a reopen waiting for the hands to come free
  let built = false;    // the ring built last included this menu's own groups
  let looping = false;

  /** Wrap one node so that finishing it asks for the menu back, on that same entry. */
  function decorate(node, group, above = group ? [group] : []) {
    const out = { ...node };
    const path = [...above, node.id];
    if (node.run) out.run = (ctx) => { node.run(ctx); pending = { group, path, at: now() + REOPEN_MS }; pump(); };
    if (node.children) out.children = (ctx) => (val(node.children, ctx) ?? []).map((k) => decorate(k, group, path));
    return out;
  }

  function pump() {
    if (looping || !pending || typeof raf !== "function") return;
    looping = true;
    raf(() => { looping = false; tick(); pump(); });
  }

  /**
   * Is the menu owed back yet? Called every frame while one is pending, and by
   * the checks directly. The hands are the gate: an action that handed the player
   * into a session keeps the ring away until the session lets go, and an action
   * that was over the moment it ran brings it back on the next beat.
   */
  function tick(t = now()) {
    if (!pending) return false;
    // The player has the ring open again, or has taken it somewhere else: their
    // own hold wins, and the reopen is dropped rather than queued behind it.
    if (menu?.isOpen) { pending = null; return false; }
    if (t < pending.at || busy()) return false;
    const { path } = pending;
    pending = null;
    built = false;
    const opened = !!open?.({ at: path, held: false });
    // The crosshair moved off the patient while the hands were busy, so the ring
    // that came back belongs to something else. It goes away again: the player
    // asked for a medical menu, not for whatever they happen to be facing now.
    if (opened && !built) { menu?.close(); return false; }
    return opened;
  }

  signal?.addEventListener?.("abort", () => { pending = null; });

  return {
    /** The patient's actions, grouped, for the ring's patient provider. */
    group(actions) {
      const nodes = groupActions(actions, decorate);
      if (nodes.length) built = true;
      return nodes;
    },
    tick,
    /** For checks: whether a reopen is owed, and which group it would come back to. */
    get owed() { return pending ? (pending.group ?? "") : null; },
    cancel() { pending = null; },
    dispose() { pending = null; },
  };
}
