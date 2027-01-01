// verifyStoryBeat3d.mjs: the opening story beats are staged as 3D scenes with a skip and a
// fallback to the old 2D event panel. Source and pure-data checks only (no DOM, no Babylon).
//   node src/scripts/verifyStoryBeat3d.mjs
import { readFileSync } from "node:fs";
import { BEAT3D, BEAT3D_IDS } from "../sim3d/story/beat/beats.js";
import { STORY_SCENES } from "../sim3d/life/storyScenes.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${ok ? "" : "  " + info}`); };

check("the diner collapse, flyer and first aid course are the three staged 3D beats",
  BEAT3D_IDS.has("diner_collapse") && BEAT3D_IDS.has("flyer") && BEAT3D_IDS.has("firstaid_course") && BEAT3D_IDS.size === 3,
  [...BEAT3D_IDS].join(","));
check("each beat names a room the 3D story scenes already model", Object.values(BEAT3D).every((b) => !!STORY_SCENES?.[b.place]),
  JSON.stringify(BEAT3D));
const useDiner = BEAT3D.diner_collapse?.place === "diner";
const useApt = BEAT3D.flyer?.place === "apartment" || BEAT3D.flyer?.place === "home";
const useCourse = BEAT3D.firstaid_course?.place === "rec_center";
check("the beats use the modeled diner, apartment and rec center rooms", useDiner && useApt && useCourse, JSON.stringify(BEAT3D));

const beat = readFileSync(new URL("../sim3d/story/beat/StoryBeat3d.jsx", import.meta.url), "utf8");
const hub = readFileSync(new URL("../campaign/LifeHub.jsx", import.meta.url), "utf8");
check("the beat uses the existing 3D stage, room and people code", /createVnStage/.test(beat) && /setRoom\(beat\.place\)/.test(beat)
  && /castFor/.test(beat) && /setCast/.test(beat));
check("the old 2D panel is the fallback until 3D is ready or if it fails", /!shown \? fallback/.test(beat)
  && /onFail:/.test(beat) && /setFailed/.test(beat) && /onReady:/.test(beat) && /setReady/.test(beat));
check("the 3D beat has a Skip button", /Skip/.test(beat) && /onSkip/.test(beat) && /button/.test(beat));
check("LifeHub stages the two beats in 3D and hides the duplicate 2D room view", /StoryBeat3d/.test(hub) && /BEAT3D_IDS\.has\(scene\.id\)/.test(hub)
  && /BEAT3D_IDS\.has\(shown\.id\)/.test(hub) && /!beat3d/.test(hub) && /onSkip=/.test(hub));
check("the story beat module imports no protected physiology file", !/physio|physiology|ecg|twelveLead/.test(readFileSync(new URL("../sim3d/story/beat/StoryBeat3d.jsx", import.meta.url), "utf8")));

console.log(`verifyStoryBeat3d: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
