// verifyCh1Coaching.mjs: Chapter 1's 2D coaching cards return in 3D PATROL calls, and the senior
// crew member's scripted takeover line is said at takeover (sim3d/ui/ch1Cards.js,
// sim3d/call/patrolCall.js, sim3d/game/call3d.js). Pure node with a small DOM stub.
import { readFileSync } from "node:fs";
import { CH1_CARDS, CH1_CARD_COUNT, ch1CardAt, createCh1Cards } from "../sim3d/ui/ch1Cards.js";
import { TUTORIAL_STEPS } from "../tutorialSteps.js";
import { PATROL_SENIOR, createPatrolResponse, patrolTakeoverLine } from "../sim3d/call/patrolCall.js";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) pass++; else { fail++; console.log(`FAIL ${name}${extra ? `  ${extra}` : ""}`); } };
const EM = /\u2014/;

// -- Cards adapted from 2D ---------------------------------------------------------------
ok("there are coaching cards for the 3D Chapter 1 calls", CH1_CARD_COUNT >= 2 && CH1_CARDS.length === CH1_CARD_COUNT);
for (const c of CH1_CARDS) {
  ok(`${c.id}: comes from a real 2D card`, c.sources.length > 0 && c.sources.every((t) => TUTORIAL_STEPS.some((s) => s.target === t)));
  ok(`${c.id}: has adapted 3D wording with no em dash`, c.caption.trim().length > 20 && !EM.test(c.caption) && !EM.test(c.title));
  ok(`${c.id}: keeps its 2D source text for reference`, c.from2d.every((t) => t.trim().length > 0));
}
ok("the cards cover assess first, actions taking time and one action at a time",
  CH1_CARDS.some((c) => /Assess/i.test(c.caption + c.title)) && CH1_CARDS.some((c) => /real time/i.test(c.caption)) && CH1_CARDS.some((c) => /busy/i.test(c.caption) && /second one|one action/i.test(c.caption)));
ok("the 3D wording uses Q for the action ring rather than the 2D word Tap", CH1_CARDS.some((c) => /Q/.test(c.caption)) && !CH1_CARDS.some((c) => /Tap an action/.test(c.caption)));
ok("no card past the end is returned", ch1CardAt(-1) === null && ch1CardAt(CH1_CARD_COUNT) === null && ch1CardAt(0) === CH1_CARDS[0]);

// -- DOM overlay: placement, dismiss and hiding ------------------------------------------
function stubDoc() {
  const make = (tag) => {
    const listeners = new Map();
    return {
      tagName: tag.toUpperCase(), dataset: {}, style: {}, children: [], textContent: "", type: "", className: "", attributes: {},
      setAttribute(k, v) { this.attributes[k] = v; },
      append(...nodes) { this.children.push(...nodes); },
      addEventListener(type, fn) { listeners.set(type, fn); },
      removeEventListener(type) { listeners.delete(type); },
      click() { listeners.get("click")?.(); },
      remove() { this.removed = true; },
    };
  };
  return { createElement: make };
}
{
  const doc = stubDoc(), parent = doc.createElement("body");
  const cards = createCh1Cards({ parent, doc });
  const root = cards.root;
  const all = (n) => [n, ...n.children.flatMap(all)];
  const parts = all(root);
  ok("the card layer is added to the page and starts hidden", parent.children.includes(root) && root.style.display === "none");
  ok("the layer sits at the top-left, not centered over the patient or the ring", /left:8px/.test(root.style.cssText) && /top:8px/.test(root.style.cssText)
    && !/translate\(-50%/.test(root.style.cssText) && /width:min\(300px,calc\(100vw - 16px\)\)/.test(root.style.cssText) && /max-height:26vh/.test(root.style.cssText));
  ok("its z-index stays below the action ring", Number((root.style.cssText.match(/z-index:(\d+)/) ?? [])[1]) < 20);
  ok("it has Skip and Next buttons and they take pointer input", parts.some((c) => c.dataset.ch1Skip === "1") && parts.some((c) => c.dataset.ch1Next === "1")
    && /pointer-events:auto/.test(root.style.cssText));
  cards.update({ show: true, busy: false });
  ok("on scene it shows the first card", cards.visible && root.style.display === "block" && root.dataset.ch1Card === CH1_CARDS[0].id);
  cards.update({ show: true, busy: true });
  ok("the action ring or a panel hides the card", !cards.visible && root.style.display === "none");
  cards.update({ show: true, busy: false });
  ok("leaving the ring shows the same card again", cards.visible && root.dataset.ch1Card === CH1_CARDS[0].id);
  const nextBtn = parts.find((c) => c.dataset.ch1Next === "1");
  nextBtn.click();
  ok("Next moves to the second card", cards.index === 1 && root.dataset.ch1Card === CH1_CARDS[1].id);
  ok("the last card is labelled Got it", (() => { cards.advance(); return /Got it/.test(nextBtn.textContent); })());
  cards.advance();
  ok("finishing the cards hides the layer", !cards.visible && root.style.display === "none");
  cards.dispose();
  ok("disposing removes the layer", root.removed === true);
}
{
  const doc = stubDoc(), parent = doc.createElement("body");
  const cards = createCh1Cards({ parent, doc });
  cards.update({ show: true, busy: false });
  (function all(n) { return [n, ...n.children.flatMap(all)]; })(cards.root).find((c) => c.dataset.ch1Skip === "1").click();
  ok("Skip dismisses the cards for the rest of the call", cards.skipped && !cards.visible && cards.root.style.display === "none");
  cards.update({ show: false, busy: false });
  cards.update({ show: true, busy: false });
  ok("a skipped set stays dismissed", !cards.visible);
  cards.dispose();
}

// -- Scripted senior crew takeover line --------------------------------------------------
{
  const line = patrolTakeoverLine();
  ok("the senior crew member has a name", PATROL_SENIOR.length > 0 && line.includes(PATROL_SENIOR));
  ok("the takeover line matches the 2D ending's actions", /arrives/i.test(line) && /takes over the patient/i.test(line) && /manage bystanders/i.test(line)
    && /Thanks for the good work/i.test(line) && /Call over/i.test(line));
  ok("the senior crew member speaks a scripted line in quotes", /"[^"]+"/.test(line));
  ok("the takeover line has no em dash", !EM.test(line));
  ok("another senior name can be given", patrolTakeoverLine("Jordan").includes("Jordan") && !patrolTakeoverLine("Jordan").includes("Pat arrives"));

  const log = [];
  const r = createPatrolResponse({ log, emsDelayS: 60, senior: "Pat" });
  let here = false, rolled = 0, parked = false;
  const hooks = { onScene: () => here, etaS: () => 10, roll: () => { rolled++; }, arrived: () => parked };
  r.update(0, hooks); here = true; r.update(1, hooks);
  ok("dispatch starts the response once the volunteer is on scene", /County EMS is responding/.test(log.at(-1).text));
  r.update(60, hooks);
  ok("the county unit rolls", rolled === 1 && r.state.phase === "rolling");
  parked = true; r.update(70, hooks);
  ok("the senior line plays exactly at takeover", r.state.phase === "takeover" && log.at(-1).t === 70 && log.at(-1).text.includes("Pat") && /takes over the patient/.test(log.at(-1).text));
  ok("the call is not over before the takeover line's pause", r.state.phase === "takeover");
  const defaultLine = createPatrolResponse({ log: [], emsDelayS: 60 });
  ok("the default senior is Pat", /^Pat /.test(patrolTakeoverLine(defaultLine.state.senior)));
}
{
  const call3d = readFileSync(new URL("../sim3d/game/call3d.js", import.meta.url), "utf8");
  ok("the 3D PATROL call creates the coaching cards", /const ch1Cards = call && PATROL && !BYSTANDER \? createCh1Cards\(\) : null;/.test(call3d));
  ok("cards show on scene and hide when the ring, pause, board, talk, transport or hands are busy",
    /ch1Cards\?\.update\(\{/.test(call3d) && /show: !!call && call\.state\.phase === "onScene"/.test(call3d)
    && /busy: pause\.open \|\| !!board\?\.open \|\| menu\.isOpen \|\| !!talk\?\.open \|\| !!transportUi\?\.screen \|\| fineWork\(\)/.test(call3d));
  ok("the cards are disposed with the call", /\(\) => ch1Cards\?\.dispose\(\)/.test(call3d));
  const app = readFileSync(new URL("../App.jsx", import.meta.url), "utf8");
  const loop = readFileSync(new URL("../call/gameLoop.js", import.meta.url), "utf8");
  ok("the 2D version still has its named takeover line, which the 3D line mirrors", app.includes("tickGame") && /ch1CallEnding\.by/.test(loop) && /takes over, and tells you to manage bystanders/.test(loop));
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
