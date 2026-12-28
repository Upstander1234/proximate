// verifyTouchControls.mjs: which touch buttons show when, and the stick's math (sim3d/ui/touchMap.js).
import { touchLayout, stickValue, STICK_DEAD } from "../sim3d/ui/touchMap.js";

let pass = 0, fail = 0;
const check = (name, ok) => { if (ok) pass++; else { fail++; console.log("FAIL", name); } };
const ids = (ctx) => touchLayout(ctx).buttons.map((b) => b.id);

check("a panel takes the screen", ids({ blocked: true, onFoot: true }).length === 0 && !touchLayout({ blocked: true }).stick);
check("the menu takes the screen", ids({ ring: true, onFoot: true }).length === 0 && !touchLayout({ ring: true }).stick);
check("walking has a stick and Use", touchLayout({ onFoot: true }).stick && ids({ onFoot: true }).includes("use"));
check("holding the cot offers letting go of it, by the key the keyboard uses",
  touchLayout({ onFoot: true, holdingCot: true }).buttons.find((b) => b.id === "letgo")?.code === "KeyE" && !ids({ onFoot: true }).includes("letgo"));
check("seated can get out", touchLayout({}).buttons.find((b) => b.id === "door").label === "Get out");
check("cuff buttons only with a cuff on", ids({ onFoot: true, cuff: true }).includes("pump") && !ids({ onFoot: true }).includes("pump"));
check("squeeze only with the mask on", ids({ onFoot: true, bag: true }).includes("squeeze") && !ids({ onFoot: true }).includes("squeeze"));
check("radio only when it can be keyed", ids({ radio: true }).includes("radio") && !ids({}).includes("radio"));
check("talk is held, on the key the keyboard holds", (() => {
  const b = touchLayout({ onFoot: true, talk: true }).buttons.find((x) => x.id === "talk");
  return b?.hold === true && b.code === "KeyV" && !ids({ onFoot: true }).includes("talk");
})());
check("talk gives way to the cuff, which uses the same key", !ids({ onFoot: true, talk: true, cuff: true }).includes("talk"));
for (const s of ["naloxone", "bvm", "adjunct", "suction", "oxygen", "fingerstick"]) {
  const l = touchLayout({ session: s, onFoot: true });
  const got = l.buttons.map((b) => b.id);
  check(`${s}: hands, a way out, no walking`, got.includes("grip") && got.includes("putdown") && !l.stick && l.look);
  check(`${s}: ids are unique`, new Set(got).size === got.length);
  check(`${s}: no em dashes`, l.buttons.every((b) => !b.label.includes("\u2014")));
}

const rest = stickValue(56 * STICK_DEAD * 0.5, 0, 56);
check("a resting thumb does not walk", rest.x === 0 && rest.y === 0);
const far = stickValue(500, 0, 56);
check("past the rim is full, not more", Math.abs(far.x - 1) < 1e-9 && far.y === 0);
const half = stickValue(0, -28, 56);
check("half way up is half", half.x === 0 && Math.abs(half.y + 0.5) < 1e-9);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
