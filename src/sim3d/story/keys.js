// keys.js: which story screen a Zero-To-Hero state is showing, and when it may be left for the
// 3D city. Pure (no React, no DOM), so it can be checked in Node and reused by other shells.
import { dueInterrupt } from "../../campaign/storyEvents.js";

/** Menu screens of the 2D game. Reaching one from a story screen means leaving the story. */
export const EXIT_PHASES = new Set(["boot", "title", "storyTitle", "saves", "namesave", "loading", "gmodePick",
  "coopSetup", "faq", "tut", "credits"]);

/** The open week: the only part of the story the 3D city plays by itself. */
export const isOpenWeek = (g) => g?.phase === "life" || (g?.phase === "campaignArrivalPrompt" && !!g.life && !g.lifeShiftReady);

/** A story event due now that has a hands-on choice (only the story screen has the minigames). */
export const handsOnDue = (g) => !!(isOpenWeek(g) && g.life && dueInterrupt(g)?.choices?.some((c) => c.minigame));

/** The key a 3D scene registers for: the phase, or in the open week the panel that is open. */
export const screenKey = (g, panel) => (isOpenWeek(g) ? panel || "hub" : g?.phase || "hub");

/** Where a saved story picks up (the same rule as the 2D Story Mode "Continue"). */
export function resumePhase(g) {
  if (g.phase === "shiftSummary") return "shiftSummary";
  if (g.life) return "life";
  return /^(campaign|lifePath|lifeDifficulty|disclaimer)/.test(g.phase || "") ? g.phase : "station";
}
