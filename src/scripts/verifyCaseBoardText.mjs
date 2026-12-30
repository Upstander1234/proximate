// verifyCaseBoardText.mjs: what the station call board says (src/sim3d/ui/caseBoardText.js).
// Pure node, no Babylon: the board module itself draws the same lines on a mesh.
//   node src/scripts/verifyCaseBoardText.mjs
import { PAPER, INK, BLUE, RED, PENCIL, wrapBoardText, boardLines } from "../sim3d/ui/caseBoardText.js";

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : "  " + detail}`); };
const eq = (name, got, want) => check(name, got === want, `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

const palette = [PAPER, INK, BLUE, RED, PENCIL];
check("the palette is whole hex colors", palette.every((c) => /^#[0-9A-F]{6}$/i.test(c)));

// Word wrapping for the board face.
eq("empty text wraps to no lines", wrapBoardText("").length, 0);
eq("missing text wraps to no lines", wrapBoardText(null).length + wrapBoardText(undefined).length, 0);
eq("a short title stays on one line", wrapBoardText("Chest pain", 36, 3).join("|"), "Chest pain");
const odTitle = "Male, 20s. Unresponsive, shallow breathing, pinpoint pupils.";
const wrapped = wrapBoardText(odTitle, 36, 3);
check("a long title wraps onto more than one line", wrapped.length > 1, JSON.stringify(wrapped));
eq("wrapping keeps every word in order", wrapped.join(" "), odTitle);
check("every line but the last is within the column", wrapped.slice(0, -1).every((l) => l.length <= 36), JSON.stringify(wrapped));
{
  const words = Array.from({ length: 24 }, (_, i) => `word${i}`).join(" ");
  const lines = wrapBoardText(words, 10, 2);
  eq("wrapping stops at maxLines", lines.length, 2);
  eq("the last allowed line takes the rest", lines[1], Array.from({ length: 24 }, (_, i) => `word${i}`).slice(lines[0].split(" ").length).join(" "));
}
eq("one very long word is kept whole", wrapBoardText("abcdefghijklmnop", 4, 3).join("|"), "abcdefghijklmnop");

// Every line is [text, color, size] with real values.
const wellFormed = (lines) => lines.every((l) => Array.isArray(l) && l.length === 3 && typeof l[0] === "string" && l[0].trim().length > 0
  && palette.includes(l[1]) && typeof l[2] === "number" && l[2] >= 30 && l[2] <= 80);
const texts = (lines) => lines.map((l) => l[0]);

// Nothing up yet.
{
  const lines = boardLines(null);
  check("the board is headed CALL BOARD", lines[0][0] === "CALL BOARD");
  check("an empty board says nothing is up yet", texts(lines).some((t) => t.includes("Next call: nothing up yet.")));
  check("an empty board says it can be built or drawn", texts(lines).some((t) => t.includes("Build one, or draw one at random.")));
  check("an empty board is well formed", wellFormed(lines));
}

// A drawn or picked call shows its own title, not "drawn at random" (the old bug).
{
  const lines = boardLines({ key: "od", S: { title: odTitle } });
  check("a loaded call shows Next call", texts(lines).includes("Next call:"));
  check("a loaded call shows its title", texts(lines).includes(wrapped[0]));
  check("a loaded call never says drawn at random", !texts(lines).some((t) => t.toLowerCase().includes("drawn at random")));
  eq("the board title keeps every word", texts(lines).slice(2).join(" "), odTitle);
  check("a loaded call is well formed", wellFormed(lines));
  const again = boardLines({ key: "od", S: { title: odTitle } });
  eq("the same call draws the same board", texts(again).join("|"), texts(lines).join("|"));
}
check("a title passed directly is shown", texts(boardLines({ title: "Chest pain" })).includes("Chest pain"));
check("a string next call is shown", texts(boardLines("Chest pain")).includes("Chest pain"));
{
  const lines = boardLines({ key: "od" });
  check("a key with no title shows the key", texts(lines).includes("Next call: od"));
  check("a key with no title never says drawn at random", !texts(lines).some((t) => t.includes("drawn at random")));
}
{
  const lines = boardLines({});
  check("an unnamed next call keeps the old random line", texts(lines).includes("Next call: drawn at random."));
  check("an unnamed next call is well formed", wellFormed(lines));
}

// A built case shows the age and gender line and its condition names.
const nameOf = (k) => ({ opioidOD: "Opioid overdose", thermalBurn: "Thermal burn", fever: "Fever", nausea: "Nausea", cough: "Cough", rash: "Rash", wheeze: "Wheeze" }[k] ?? k);
{
  const lines = boardLines({ custom: { conditions: ["opioidOD"], age: 40, gender: "female" } }, nameOf);
  check("a built case says female", texts(lines).includes("Next call: 40 F"));
  check("a built case names its condition", texts(lines).includes("Opioid overdose"));
  check("a built case is well formed", wellFormed(lines));
}
check("a male built case says M", texts(boardLines({ custom: { conditions: ["fever"], age: 61, gender: "male" } }, nameOf)).includes("Next call: 61 M"));
check("an other-gender built case says patient", texts(boardLines({ custom: { conditions: ["fever"], age: 30, gender: "other" } }, nameOf)).includes("Next call: 30 patient"));
{
  const lines = boardLines({ custom: { conditions: ["thermalBurn"], age: 25, gender: "female", burn: 18 } }, nameOf);
  check("a burn case shows its burned area", texts(lines).includes("Thermal burn, 18%"));
}
{
  const lines = boardLines({ custom: { conditions: ["opioidOD", "fever", "nausea", "cough", "rash", "wheeze"], age: 50, gender: "male" } }, nameOf);
  check("a built case shows the first four conditions", ["Opioid overdose", "Fever", "Nausea", "Cough"].every((n) => texts(lines).includes(n)));
  check("a built case counts the rest", texts(lines).includes("and 2 more"));
  check("a built case does not list the fifth condition", !texts(lines).includes("Rash"));
  check("the burn percent is only added for a burn", !texts(lines).some((t) => t.includes("%")));
}
{
  const lines = boardLines({ custom: { conditions: ["opioidOD"], age: 40, gender: "female" } });
  check("without a name table the condition key is shown", texts(lines).includes("opioidOD"));
}

// Player-facing words stay plain.
const allText = [...texts(boardLines(null)), ...texts(boardLines({ key: "od", S: { title: odTitle } })),
  ...texts(boardLines({ custom: { conditions: ["opioidOD"], age: 40, gender: "female" } }, nameOf))].join(" ");
check("board text has no em dash", !allText.includes("\u2014"));
check("board text has no double spaces", !/\s{2,}/.test(allText));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
