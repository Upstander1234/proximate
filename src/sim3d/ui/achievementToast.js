// achievementToast.js: says which achievements were just earned, over whatever is on screen.
import { ensureLook, INK } from "./look.js";

const SHOWN_MS = 7000;

export function showAchievements(names, doc = document) {
  if (!names?.length) return;
  ensureLook(doc);
  const box = doc.createElement("div");
  box.dataset.achievementToast = "1";
  box.className = "px-glass";
  box.setAttribute("role", "status");
  box.style.cssText = "position:fixed;left:50%;top:64px;transform:translateX(-50%);z-index:120;padding:10px 16px;pointer-events:none;text-align:center";
  for (const name of names) {
    const line = doc.createElement("div");
    line.textContent = `Achievement unlocked: ${name}`;
    line.style.color = INK.vis;
    box.append(line);
  }
  doc.body.append(box);
  setTimeout(() => box.remove(), SHOWN_MS);
  doc.dispatchEvent?.(new CustomEvent("proximate:achievements")); // the station board redraws
}
