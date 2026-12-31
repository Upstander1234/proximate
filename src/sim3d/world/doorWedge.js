// doorWedge.js: a wood wedge from the trauma bag that holds an open door against its closer.
// Pure state and ring wording, so the door checks can run under Node; walkUp.js and buildWorld.js
// own the leaves and meshes.
export const WEDGE_ACTION = "wedge";

/** Which doors are wedged open, by the door leaf's own id. */
export function createDoorWedges() {
  const wedged = new Set();
  return {
    has(id) { return wedged.has(id); },
    /** Hold this leaf open. False when it is already wedged. */
    wedge(id) { if (!id || wedged.has(id)) return false; wedged.add(id); return true; },
    /** Pull the wedge free. The door stays where it is until someone shuts it. */
    free(id) { return wedged.delete(id); },
    /** A wedged door cannot be shut until its wedge is pulled free. */
    canClose(id) { return !wedged.has(id); },
    ids() { return [...wedged]; },
    clear() { wedged.clear(); },
  };
}

/** The ring entry for one door: wedge it open, or pull the wedge free again. */
export function wedgeEntry({ id, wedged = false, hasWedge = true, bag = "trauma bag" } = {}) {
  const base = `door_wedge_${id}`;
  if (wedged) return { id: `${base}_free`, label: "Pull the wedge free", action: "free" };
  return {
    id: base,
    label: "Wedge the door open",
    action: "wedge",
    ...(hasWedge ? {} : { disabled: true, reason: `The wedge is in the ${bag.toLowerCase()}.` }),
  };
}
