// verifyStory3dSurfaces.mjs: story surfaces over the 3D city. The open week, week panel
// and town panel use 3D scenes over the city (transparent hub, 3D town map), the BP story gauge
// is drawn in 3D, and one named switch keeps screens without a 3D scene on the old 2D path.
//   node src/scripts/verifyStory3dSurfaces.mjs
import { readFileSync, existsSync } from "node:fs";
import { LEGACY_2D_STORY_SCREENS, forcedLegacy2dStory, usesLegacy2dStory } from "../sim3d/story/fallback.js";

let pass = 0, fail = 0;
const ok = (name, cond, info = "") => { if (cond) pass++; else { fail++; console.log(`FAIL ${name}${info ? ` (${info})` : ""}`); } };
const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

// The one named 2D fallback switch.
ok("one named 2D fallback switch exists in story/fallback.js", existsSync(new URL("../sim3d/story/fallback.js", import.meta.url))
  && LEGACY_2D_STORY_SCREENS instanceof Set && typeof forcedLegacy2dStory === "function" && typeof usesLegacy2dStory === "function");
ok("the lecture and pack panels have left the forced 2D fallback list", !forcedLegacy2dStory("lecture") && !forcedLegacy2dStory("news") && LEGACY_2D_STORY_SCREENS.size === 0);
ok("a screen with no 3D scene keeps the old 2D path", usesLegacy2dStory("anything-not-built", false));
ok("a screen with a 3D scene leaves the old path", !usesLegacy2dStory("hub", true) && !forcedLegacy2dStory("hub"));
ok("StoryScreens resolves every screen through the one switch", /usesLegacy2dStory\(key, !!found\)/.test(src("sim3d/story/StoryScreens.jsx"))
  && /from "\.\/fallback\.js"/.test(src("sim3d/story/StoryScreens.jsx"))
  && !/LEGACY_2D_STORY_SCREENS\s*=\s*new Set/.test(src("sim3d/story/StoryScreens.jsx")));

// 3D scenes over the city for the hub, week panel and town panel.
const hub = src("sim3d/story/scenes/Hub.jsx");
const life = src("campaign/LifeHub.jsx");
const story = src("sim3d/story/StoryScreens.jsx");
ok("hub, week and town are registered as 3D scenes over the city", /keys = \["hub", "schedule", "town"\]/.test(hub) && /Hub\.overCity = true/.test(hub));
ok("the hub scene draws the campaign's LifeHub over the city", /LifeHub /.test(hub) && /overCity/.test(hub) && /initialPanel=\{panel\}/.test(hub));
ok("LifeHub goes transparent over the city and skips its flat backdrop, shade and portrait", /overCity = false/.test(life)
  && /background: overCity \? "transparent"/.test(life) && /!overCity && roomArt/.test(life) && /!overCity && <div/.test(life));
// Content pack panels and the lecture player are 3D scenes over the city too.
const pack3d = src("sim3d/story/scenes/PackPanel3d.jsx");
const lecture3d = src("sim3d/story/scenes/Lecture3d.jsx");
ok("pack panels are 3D scenes over the city keyed from PACK_PANELS", /keys = Object\.keys\(PACK_PANELS\)/.test(pack3d)
  && /PACK_PANELS\[sceneKey\]/.test(pack3d) && /data-pack3d/.test(pack3d) && /PackPanel3d\.overCity = true/.test(pack3d));
ok("the lecture player is a 3D scene over the city with the first aid check", /keys = \["lecture"\]/.test(lecture3d)
  && /LecturePlayer/.test(lecture3d) && /FirstAidCheck/.test(lecture3d) && /data-lecture3d/.test(lecture3d) && /Lecture3d\.overCity = true/.test(lecture3d));
ok("LifeHub hands pack panels and the lecture to 3D over the city instead of drawing them flat", /PACK_PANELS\[panel\] && !overCity/.test(life)
  && /panel === "lecture" && !overCity/.test(life) && /export function FirstAidCheck/.test(life));
ok("the town panel draws metro and offshore as 3D dioramas over the city", /import MetroMap3d/.test(life) && /import OffshoreMap3d/.test(life)
  && /tab === "metro" && \(overCity/.test(life) && /<MetroMap3d metro=\{null\} onClose=/.test(life) && /tab === "offshore" && \(overCity \? <OffshoreMap3d/.test(life));
const metro3d = src("sim3d/story/MetroMap3d.jsx");
const offshore3d = src("sim3d/story/OffshoreMap3d.jsx");
ok("the metro 3D diorama keeps generated places, search, layers and building details", /generateMetro/.test(metro3d) && /geocode/.test(metro3d)
  && /layers/.test(metro3d) && /Building details/.test(metro3d) && /data-metromap-3d/.test(metro3d));
ok("the offshore 3D diorama keeps decks, places, response routes, medevac time and sickbay kit", /DECKS/.test(offshore3d) && /NODES/.test(offshore3d)
  && /MED_KIT/.test(offshore3d) && /responseTime\("medbay", id, \{\}\)/.test(offshore3d) && /medevacMinutes\(\{ weather: "clear" \}\)/.test(offshore3d)
  && /data-offshoremap-3d/.test(offshore3d));
ok("StoryScreens keeps the 3D providers around scenes, including VN and CPR views", /<VnViewContext\.Provider value=\{vn\}>[\s\S]*<CprViewContext\.Provider value=\{CPR_VIEWS\}>[\s\S]*createElement\(scene/.test(story));
ok("starting a chapter shift commits the save before leaving the screen", /commit: \(next\) => \{ setG\(next\); onState\(next\); \}/.test(story)
  && /commit\(startShift3d\(g, jobId\)\); close\(\);/.test(hub));
ok("screens opened from inside the week hub still swap to their 3D scenes", /openPanel: onPanel/.test(story)
  && /onPanel=\{onPanel\}/.test(hub) && /next !== "hub" && next !== "schedule" && next !== "town"/.test(hub));

// The town panel's map is a modeled 3D diorama, not the flat SVG.
const town3d = src("sim3d/story/scenes/TownMap3d.jsx");
ok("the town panel swaps to the 3D map when it is over the city", /overCity\n\s*\? <TownMap3d/.test(life) && /<TownMap g=/.test(life));
ok("the 3D town map loads the modeled town map in Babylon", /storyScene\("town_map"\)/.test(town3d) && /LoadAssetContainerAsync/.test(town3d)
  && /StoryCam/.test(town3d) && /data-townmap-3d/.test(town3d));
ok("the 3D town map keeps travel modes, fares, risky parking and blocked reasons", /modesFor\(g, firstDest\.id\)/.test(town3d)
  && /Risky parking/.test(town3d) && /Skip the fare/.test(town3d) && /travelBlock\(g, id/.test(town3d) && /onPick\(pin\.id\)/.test(town3d));

// The campus map overlay uses the modeled campus diorama, with the old image only as fallback.
const campus = src("components/CampusMapOverlay.jsx");
const diorama = src("sim3d/story/MapDiorama.jsx");
ok("the campus map overlay draws the modeled 3D campus diorama", /import MapDiorama/.test(campus) && /<MapDiorama place="campus_map"/.test(campus)
  && /broken\s*\n\s*\? <img src=\{BACKGROUNDS\.campusMap\}/.test(campus));
ok("the map diorama loads the named story map with its StoryCam viewpoint", /storyScene\(place\)/.test(diorama)
  && /LoadAssetContainerAsync\(source\.url, scene\)/.test(diorama) && /source\.cam/.test(diorama) && /data-map-diorama/.test(diorama));

// The phone app store is a 3D handset screen too.
const phone = src("sim3d/story/scenes/Phone.jsx");
ok("the store key opens the 3D handset on the store screen", /keys = \["phone", "apps", "store"\]/.test(phone)
  && /sceneKey === "apps" \|\| sceneKey === "store" \? "store" : "home"/.test(phone));

// The manual BP gauge is a 3D dial in the room; the flat SVG is only the interaction's needle.
const bp = src("sim3d/story/minigame/BpStory3d.jsx");
const gauge = src("sim3d/story/minigame/bpGauge3d.js");
ok("the BP story builds a 3D gauge on the room's scene camera", /createBpGauge3d\(stage\.current\.scene, stage\.current\.camera\)/.test(bp)
  && /gauge\.current\?\.set\(reading\.pressure\)/.test(bp));
ok("the flat BP gauge is hidden from view", /data-bp-gauge="1" aria-hidden="true" style=\{\{ display: "none" \}\}/.test(bp));
ok("the 3D gauge has a dial, ticks and a needle that turns with the reading", /CreateCylinder\("bpGaugeFace"/.test(gauge)
  && /bpTick/.test(gauge) && /bpNeedle/.test(gauge) && /pivot\.rotation\.z = -\(p - 150\) \* DEG/.test(gauge));
ok("vnStage exposes its scene and camera for story minigame meshes", /get scene\(\) \{ return scene; \}/.test(src("sim3d/story/vn/vnStage.js"))
  && /get camera\(\) \{ return camera; \}/.test(src("sim3d/story/vn/vnStage.js")));

// The equipment picture on a 2D procedure screen is a 3D model, not a flat photo.
const card = src("components/EquipmentCard.jsx");
const eq3d = src("sim3d/story/equipmentCard3d.js");
ok("the equipment card renders a 3D canvas with the old photo only as fallback", /data-equipment-3d/.test(card)
  && /createEquipmentStage\(canvasRef\.current, name\)/.test(card) && /fallback/.test(card) && /MINIGAME_IMAGES/.test(card));
ok("the 3D equipment card models all nine minigame equipment types", /EQUIPMENT_3D_KEYS = \["syringe", "stethoscope", "glucometer", "bpcuff", "bvm", "laryngoscope", "ivcath", "aed", "oximeter"\]/.test(eq3d)
  && ["syringe", "stethoscope", "glucometer", "bpcuff", "bvm", "laryngoscope", "ivcath", "aed", "oximeter"].every((k) => new RegExp(`case \\"${k}\\"`).test(eq3d)));

// No protected physiology is imported by any new or changed story surface.
const changed = ["sim3d/story/fallback.js", "sim3d/story/scenes/Hub.jsx", "sim3d/story/scenes/TownMap3d.jsx",
  "sim3d/story/minigame/bpGauge3d.js", "sim3d/story/minigame/BpStory3d.jsx", "sim3d/story/StoryScreens.jsx",
  "sim3d/story/scenes/Phone.jsx", "sim3d/story/vn/vnStage.js", "campaign/LifeHub.jsx",
  "components/EquipmentCard.jsx", "sim3d/story/equipmentCard3d.js",
  "components/CampusMapOverlay.jsx", "sim3d/story/MapDiorama.jsx",
  "sim3d/story/scenes/PackPanel3d.jsx", "sim3d/story/scenes/Lecture3d.jsx",
  "sim3d/story/MetroMap3d.jsx", "sim3d/story/OffshoreMap3d.jsx", "campaign/metro/diorama.js"];
const forbidden = /from\s+["'][^"']*(physio\/|physiology|ecg\.js|twelveLead|data\/drugs|data\/procedures)/;
ok("new and changed story surfaces import no protected physiology", changed.every((f) => !forbidden.test(src(f))));

console.log(`verifyStory3dSurfaces: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
