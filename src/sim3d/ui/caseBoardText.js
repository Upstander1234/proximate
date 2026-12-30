// caseBoardText.js: what the station call board says, as plain data and words, so the text
// can be checked in Node without Babylon (ui/caseBoard.js draws it on the board mesh).
// Condition display names come in through nameOf, because the condition table reaches the
// physiology engine and this file must stay free of it.

export const PAPER = "#F3F4EF", INK = "#1B1F24", BLUE = "#1D4E9E", RED = "#B4282D", PENCIL = "#6B7076";

/** Break text into lines of at most maxChars where it can; the last allowed line takes the rest. */
export function wrapBoardText(text, maxChars = 36, maxLines = 3) {
  const words = String(text ?? "").trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const word of words) {
    const lastLine = lines.length >= maxLines - 1;
    if (!line) line = word;
    else if (lastLine || line.length + 1 + word.length <= maxChars) line += ` ${word}`;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * What the board in the room says. next is the call about to be dispatched: a loaded scenario
 * ({ key, S: { title } }), a built case ({ custom }), or null while nothing is up yet.
 * A picked or drawn call shows its own title, never "drawn at random", which is kept only
 * for an empty or unnamed next call.
 */
export function boardLines(next, nameOf = (k) => String(k)) {
  const head = [["CALL BOARD", RED, 72]];
  if (!next) return [...head, ["Next call: nothing up yet.", INK, 56], ["Build one, or draw one at random.", PENCIL, 44]];
  if (next.custom) {
    const { conditions, age, gender, burn } = next.custom;
    const shown = conditions.slice(0, 4).map((k) => [nameOf(k) + (k === "thermalBurn" ? `, ${burn}%` : ""), BLUE, 50]);
    if (conditions.length > shown.length) shown.push([`and ${conditions.length - shown.length} more`, BLUE, 40]);
    return [...head, [`Next call: ${age} ${gender === "male" ? "M" : gender === "female" ? "F" : "patient"}`, INK, 56], ...shown];
  }
  const title = next.title ?? next.S?.title ?? (typeof next === "string" ? next : null);
  if (title) {
    const lines = wrapBoardText(title, 36, 3);
    return [...head, ["Next call:", PENCIL, 40], ...lines.map((t) => [t, INK, lines.length > 1 ? 44 : 50])];
  }
  if (next.key) return [...head, [`Next call: ${next.key}`, INK, 56]];
  return [...head, ["Next call: drawn at random.", INK, 56]];
}
