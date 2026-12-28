// What the current story screen has reported about itself, for the 3D room to subscribe to.
export function createVnStore() {
  const entries = new Map();
  const listeners = new Set();
  let save = null, snapshot = { entries: [], save };
  const emit = () => { snapshot = { entries: [...entries.values()], save }; for (const l of listeners) l(); };
  return {
    report(id, entry) { entries.set(id, entry); emit(); },
    remove(id) { if (entries.delete(id)) emit(); },
    setSave(next) { if (next !== save) { save = next; emit(); } },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    get: () => snapshot,
  };
}
