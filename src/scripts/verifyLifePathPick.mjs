// The first choice of Zero-To-Hero (sim3d/story): one paper per life path, saying what the rules say,
// and picking one leads to the character screen with the right unit.
import assert from "node:assert/strict";
import { PATHS } from "../campaign/life.js";
import { chooseLifePath, beginReflection, answerReflection, beginOpenWeek } from "../campaign/zthStart.js";
import { REFLECTION_PROMPTS } from "../campaign/core.js";
import { PAPERS, paperText } from "../sim3d/story/lifePathPapers.js";

assert.deepEqual(PAPERS.map((p) => p.id), Object.keys(PATHS), "one paper per path, in order");
for (const p of PAPERS) {
  const text = paperText(p);
  for (const line of [...PATHS[p.id].pros, ...PATHS[p.id].cons]) assert.ok(text.includes(line), `${p.id} is missing "${line}"`);
  assert.ok(!/[\u2013\u2014]/.test(text), `${p.id} has a dash that player text must not`);
  assert.ok(!/undefined|NaN/.test(text), `${p.id} has a missing value`);
  const next = chooseLifePath({ phase: "lifePathPick", money: 10 }, p.id);
  assert.equal(next.phase, "campaignCustomize");
  assert.equal(next.lifePath, p.id);
  assert.equal(next.money, 10);
  assert.equal(next.myVeh.kind, p.id === "community" ? "volunteer" : "none");
}
// The questions: four answers from 10 each, then the open week on the chosen path.
let g = beginReflection(chooseLifePath({ money: 0 }, "community"));
assert.equal(g.phase, "campaignReflection");
for (const prompt of REFLECTION_PROMPTS) {
  assert.equal(g.reflectionStep, prompt.id);
  g = answerReflection(g, prompt.options[0]);
}
assert.equal(g.phase, "campaignStatsReveal");
assert.equal(g.fitness + g.confidence + g.knowledge + g.ambition, 40 + 4 * 6);
assert.equal(beginReflection(g).fitness, 10, "going through again does not stack");
const week = beginOpenWeek(g);
assert.equal(week.phase, "lifeDifficulty");
assert.equal(week.life.path, "community");
assert.equal(week.money, PATHS.community.startMoney);
console.log("verifyLifePathPick: ok");
