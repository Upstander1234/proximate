// saveFiles.js: bringing a save file into the 3D start menu (StartMenu3d.jsx). The file format and
// the writing are the 2D game's own (saves.js); this adds the question before an import replaces a
// save, and says what happened. No DOM, so the Node check can run it.
import { importSaveText, listSaves, loadSave } from "../../saves.js";
import { isLifeState } from "./frontDoor.js";

/** The stored save an import of this text would overwrite, or null. */
export function saveReplacedBy(text, metas = listSaves()) {
  try {
    const parsed = JSON.parse(text);
    if (parsed?.kind !== "proximate-save" || !parsed.meta?.id) return null;
    return metas.find((m) => m.id === parsed.meta.id) ?? null;
  } catch { return null; }
}

/**
 * Import a save file's text. `ask(question)` is put before a save is replaced.
 * Returns the line to show the player, or null when they chose to keep what they had.
 */
export function importSaveFile(text, ask = () => true) {
  const old = saveReplacedBy(text);
  if (old && !ask(`"${old.name || "Zero-To-Hero"}" is already here. Replace it with the one in the file?`)) return null;
  const id = importSaveText(text);
  if (!id) return "That file could not be imported. It is not a Proximate save, or this browser is out of space.";
  const g = loadSave(id);
  // Story Mode lists stories only; a 2D career or practice save is kept, but not shown here.
  return isLifeState(g) || g?.learningMode === "zth" ? "Save imported."
    : "Save imported. It is not a Zero-To-Hero story, so it is not listed here.";
}
