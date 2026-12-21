import { eventById } from "./storyEvents.js";

// Returns true when the hub chrome should be visible (no story scene, or story scene with no event)
// Returns false when a real story event scene is open
export function hubChromeVisible(scene) {
  if (scene == null) return true;
  const ev = eventById(scene.id);
  if (!ev) return true;
  return false;
}