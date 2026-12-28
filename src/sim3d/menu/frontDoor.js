// frontDoor.js: the 3D start menu's logic (StartMenu3d.jsx), kept apart from its React so the
// Node check (scripts/verifyStartMenu3d.mjs) can run it. Nothing here loads Babylon.
import { listSaves, loadSave, renderModeOf } from "../../saves.js";
import { LOCATIONS } from "../../campaign/life.js";

// Shared with the 2D game (App.jsx keeps the same key), so the notice is accepted once per browser.
export const DISCLAIMER_KEY = "proximate_disclaimer_seen";
export const seenDisclaimer = () => { try { return !!localStorage.getItem(DISCLAIMER_KEY); } catch { return false; } };

/** A save the 3D life can open: Zero-To-Hero once the open week has started (the same test as lifeWorld.isLifeSave). */
export const isLifeState = (g) => !!g?.life?.location && LOCATIONS[g.life.location] != null;

/**
 * The save slots for the Story Mode screen: lives in the open week (3D-played first, then newest),
 * stories still in their opening chapters (`chapters`), and how many saves are not in the open week.
 */
export function storySlots(metas = listSaves(), load = loadSave) {
  const lives = [], chapters = [];
  let early = 0;
  for (const m of metas) {
    const g = load(m.id);
    if (isLifeState(g)) lives.push({ id: m.id, name: m.name || "Zero-To-Hero", updatedAt: m.updatedAt ?? 0, mode: renderModeOf(m), day: g.life?.day ?? 1, path: g.lifePath });
    else if (g?.learningMode === "zth" || m.gmode === "career") {
      early++;
      if (g?.learningMode === "zth") chapters.push({ id: m.id, name: m.name || "Zero-To-Hero", updatedAt: m.updatedAt ?? 0 });
    }
  }
  lives.sort((a, b) => (b.mode === "3d") - (a.mode === "3d") || b.updatedAt - a.updatedAt);
  chapters.sort((a, b) => b.updatedAt - a.updatedAt);
  return { lives, chapters, early };
}

