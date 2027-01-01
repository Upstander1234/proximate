// verifyStoryStaging.mjs: the diner collapse, flyer and first aid course are staged in 3D with
// props, named people in fixed looks, line actions, and story minigames on the 3D rooms. Source
// and pure-data checks only (no DOM, no Babylon, no protected physiology).
import { readFileSync } from "node:fs";
import { BEAT_STAGING, beatPlan, BEAT_ACTIONS } from "../sim3d/story/beat/staging.js";
import { BEAT3D, BEAT3D_IDS } from "../sim3d/story/beat/beats.js";
import { STORY_SCENES } from "../sim3d/life/storyScenes.js";
import { CAST_LOOKS, fixedLookFor, npcLookFor } from "../sim3d/story/vn/castLooks.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${ok ? "" : "  " + info}`); };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

check("the three opening scenes are staged beats", ["diner_collapse", "flyer", "firstaid_course"].every((id) => BEAT3D_IDS.has(id)) && BEAT3D_IDS.size === 3);
check("the diner, apartment and rec center are modeled rooms", ["diner", "apartment", "rec_center"].every((id) => !!STORY_SCENES[id])
  && BEAT3D.diner_collapse.place === "diner" && BEAT3D.flyer.place === "apartment" && BEAT3D.firstaid_course.place === "rec_center");
for (const id of ["diner_collapse", "flyer", "firstaid_course"]) {
  const b = BEAT_STAGING[id];
  check(`${id} has real props`, Array.isArray(b.props) && b.props.length >= 2);
  check(`${id} has cast or a prop-only room`, Array.isArray(b.cast) && (b.cast.length > 0 || id === "flyer"));
}
const diner = BEAT_STAGING.diner_collapse;
check("diner names Sal, the collapsed man and Dana", ["sal", "collapsed_man", "dana"].every((id) => diner.cast.some((c) => c.id === id)));
check("diner actions follow the lines", beatPlan("diner_collapse", 0).cast.find((c) => c.key === "collapsed_man").action === "sit"
  && beatPlan("diner_collapse", 1).cast.find((c) => c.key === "collapsed_man").action === "lying"
  && beatPlan("diner_collapse", 3).cast.find((c) => c.key === "dana").action === "kneel"
  && beatPlan("diner_collapse", 4).cast.find((c) => c.key === "dana").action === "compress");
check("flyer shows the door flyer and note props", beatPlan("flyer", 0).props.some((p) => /flyer/i.test(p))
  && beatPlan("flyer", 1).props.some((p) => /note/i.test(p)));
const course = BEAT_STAGING.firstaid_course;
check("first aid course names Dana and students on the mat", ["dana", "student", "student_two"].every((id) => course.cast.some((c) => c.id === id))
  && course.props.some((p) => /manikin/i.test(p)) && course.props.some((p) => /mat/i.test(p)));
check("every staged action is supported", Object.values(BEAT_STAGING).every((b) => b.cast.every((c) => BEAT_ACTIONS.includes(c.action))
  && b.lines.every((l) => Object.values(l.actions ?? {}).every((a) => BEAT_ACTIONS.includes(a)))));

check("every named cast member has a fixed own look", Object.keys(CAST_LOOKS).length >= 17
  && Object.keys(CAST_LOOKS).every((k) => { const l = fixedLookFor({ key: k }); return l && l.body && l.hair && l.outfit && l.skin && l.eyes; }));
check("Dana, Sal and Bea look the same every time", ["dana", "sal", "bea"].every((k) => JSON.stringify(fixedLookFor({ name: k })) === JSON.stringify(fixedLookFor({ key: k }))));
check("named cast looks differ from one another", new Set(["dana", "sal", "bea", "priya", "marcus", "dana"].map((k) => JSON.stringify(fixedLookFor({ key: k })))).size >= 5);
check("the 3D NPC look for Dana is fixed too", npcLookFor("dana")?.hairStyle === "Hair_Pony" && npcLookFor("dana")?.role === "ems");

const cast = read("../sim3d/story/vn/cast.js");
const stage = read("../sim3d/story/vn/vnStage.js");
const beat = read("../sim3d/story/beat/StoryBeat3d.jsx");
const hub = read("../campaign/LifeHub.jsx");
const cpr = read("../sim3d/story/cpr/CprChest3d.jsx");
const mini = read("../components/CprMinigame.jsx");
const bp = read("../sim3d/story/minigame/BpStory3d.jsx");
check("cast.js asks fixedLookFor before the name hash", /fixedLookFor/.test(cast) && /if \(fixed\) return fixed/.test(cast));
check("vnStage stages actions and looks", /actionPose/.test(stage) && /fixedLookFor/.test(stage)
  && /kneelPose/.test(stage) && /patientPose/.test(stage) && /basePose\("sit"\)/.test(stage) && /basePose\("walk"/.test(stage)
  && /setStaging/.test(stage));
check("StoryBeat3d uses the staging plan and keeps skip and fallback", /beatPlan/.test(beat) && /setStaging/.test(beat) && /!shown \? fallback/.test(beat) && /Skip/.test(beat));
check("LifeHub stages the first aid course through StoryBeat3d", /FirstAidCheck[\s\S]*beatId="firstaid_course"[\s\S]*StoryBeat3d/.test(hub)
  || /StoryBeat3d beatId="firstaid_course"/.test(hub));
check("LifeHub uses the 3D BP minigame in the 3D story and keeps the 2D one as fallback", /BpStory3d open onResolve=\{onBp\}/.test(hub) && /<BpMinigame open kind="bp" pat=\{BEA_PAT\}/.test(hub));
check("story compressions run full screen over the 3D view", /data-cpr-hud=\{full \? "3d" : "2d"\}/.test(mini) && /full\b/.test(cpr) && /position: "absolute", inset: 0/.test(cpr));
check("the first aid course uses the Rec Center and fixed NPC looks", /room: "rec_center"/.test(cpr) && /npcLookFor/.test(cpr) && !/randomLook/.test(cpr));
check("the BP story uses the calls' manual BP interaction", /createManualBpHands/.test(bp) && /bpGaugeSvg/.test(bp) && /setRoom\("apartment"\)/.test(bp));
check("new modules import no protected physiology", [read("../sim3d/story/vn/castLooks.js"), read("../sim3d/story/beat/staging.js"), bp]
  .every((src) => !/from\s+["'][^"']*(physio\/|physiology|ecg\.js|twelveLead|data\/drugs|data\/procedures)/.test(src)));

console.log(`verifyStoryStaging: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
