// storySlot.js: which save a 3D story plays (StoryMode3d.jsx). Pure, so the Node check can run it.
import { isLifeSave, newLifeGame } from "../life/lifeWorld.js";
import { setDifficulty } from "../../campaign/content/difficulty.js";
import { loadSave, newSaveId } from "../../saves.js";
import { zthStart } from "../../campaign/zthStart.js";
import { genCandidatePool, genHospitalStaff } from "../../fleet.js";
import { resumePhase } from "../story/keys.js";

/**
 * The Zero-To-Hero identity the 2D game keys a story on (learningMode, gmode, saveId, the PATROL
 * unit...), filled in where a save lacks it, without touching anything the save already has. A life
 * started on the 3D dev page before this existed has none of it, so the 2D game could not list it.
 */
export function asStory(g, id, name = "Zero-To-Hero") {
  if (g.learningMode === "zth" && g.saveId) return g;
  const z = zthStart({});
  // Only what is missing: a life that has moved on (a level earned, a unit changed) keeps its own.
  const defaults = { gmode: z.gmode, level: z.level, department: z.department, myVeh: z.myVeh, mode: z.mode,
    scopeOff: z.scopeOff, scopeOverride: z.scopeOverride, arrivalPromptSeen: true, ch1Done: 1 };
  const kept = Object.fromEntries(Object.entries(g).filter(([, v]) => v !== undefined));
  return { ...defaults, ...kept, learningMode: "zth", saveId: g.saveId || id, saveName: g.saveName || name };
}

/**
 * The save to play and its slot id: a slot's own save, or a new story. A new story starts at the
 * opening chapters (`opening`), or straight in the open week on the chosen path.
 */
export function openStory({ saveId = null, path = "university", difficulty = null, opening = false } = {}, load = loadSave, newId = newSaveId) {
  const g = saveId ? load(saveId) : null;
  if (saveId && isLifeSave(g)) { const st = asStory(g, saveId); return { id: saveId, g: { ...st, phase: resumePhase(st) }, fresh: false, adopted: st !== g }; }
  // A story still in its opening chapters picks up where it was.
  if (saveId && g?.learningMode === "zth") return { id: saveId, g: { ...g, saveId, phase: resumePhase(g) }, fresh: false };
  const id = newId();
  if (opening) {
    return { id, fresh: true, g: zthStart({ saveId: id, saveName: "Zero-To-Hero", playerFirst: "", playerLast: "",
      candidatePool: genCandidatePool(), hospitalStaff: genHospitalStaff() }) };
  }
  // The same start the 2D game's New Story makes (App.jsx), then straight into the open week.
  // The 2D game enters the open week with the opening chapters behind it (arrivalPromptSeen, ch1Done).
  let fresh = { ...zthStart({ ...newLifeGame({ path }), saveId: id, saveName: "Zero-To-Hero",
    candidatePool: genCandidatePool(), hospitalStaff: genHospitalStaff() }), phase: "life", arrivalPromptSeen: true, ch1Done: 1 };
  if (difficulty) fresh = setDifficulty(fresh, difficulty);
  return { id, g: fresh, fresh: true };
}

