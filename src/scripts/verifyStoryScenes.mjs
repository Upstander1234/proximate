// Every listed story scene has its GLB, a StoryCam node, and a matching 2D reference screen.
import fs from "node:fs";
import { STORY_SCENES, storyScene } from "../sim3d/life/storyScenes.js";
let pass = 0, fail = 0;
const check = (n, ok) => { ok ? pass++ : (fail++, console.log("FAIL", n)); };
for (const [id, file] of Object.entries(STORY_SCENES)) {
  const p = `public/models/story/${file}`;
  check(`${id}: model exists`, fs.existsSync(p));
  const buf = fs.existsSync(p) ? fs.readFileSync(p) : Buffer.alloc(0);
  check(`${id}: is a GLB`, buf.slice(0, 4).toString() === "glTF");
  check(`${id}: has a StoryCam node`, buf.includes("StoryCam"));
  check(`${id}: 2D reference screen exists`, fs.existsSync(`public/assets/backgrounds/life/${id}.jpg`));
  check(`${id}: storyScene resolves`, storyScene(id)?.url.endsWith(`models/story/${file}`));
}
check("unknown place gives null", storyScene("nowhere") === null);
console.log(`verifyStoryScenes: ${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
