// storySlot.js: which save a 3D story plays (StoryMode3d.jsx). Pure, so the Node check can run it.
import { isLifeSave, newLifeGame } from "../life/lifeWorld.js";
import { setDifficulty } from "../../campaign/content/difficulty.js";
import { loadSave, newSaveId } from "../../saves.js";

/** The save to play and its slot id: a slot's own save, or a fresh life on the chosen path. */
export function openStory({ saveId = null, path = "university", difficulty = null } = {}, load = loadSave, newId = newSaveId) {
  const g = saveId ? load(saveId) : null;
  if (saveId && isLifeSave(g)) return { id: saveId, g, fresh: false };
  let fresh = newLifeGame({ path });
  if (difficulty) fresh = setDifficulty(fresh, difficulty);
  return { id: newId(), g: fresh, fresh: true };
}

