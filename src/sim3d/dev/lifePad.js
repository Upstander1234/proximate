// Dev page for Zero-To-Hero in 3D (/sim3d-life.html). It keeps the life in a real
// save slot (saves.js, renderMode "3d"), so the 2D game can open the same save, and
// runs a shift's calls in game/call3d.js on the same canvas.
//   /sim3d-life.html                 continue the newest 3D life save, or start one
//   /sim3d-life.html?save=<id>       play that save slot (a 2D Zero-To-Hero save too)
//   /sim3d-life.html?new=1&path=community   start a new life on that path
//   &timescale=60                    run the life clock faster (checks only)
import { startLife3d } from "../game/life3d.js";
import { startCall3d } from "../game/call3d.js";
import { closeCall, isLifeSave, callParams } from "../life/lifeWorld.js";
import { lifeLook } from "../life/lifeLook.js";
import { savedLook, DEFAULT_LOOK } from "../ui/customize.js";
import { listSaves, loadSave, newSaveId, writeSave, setSaveRenderMode, renderModeOf } from "../../saves.js";

const qs = new URLSearchParams(location.search);
const canvas = document.getElementById("c");

let id = qs.get("save");
if (!id && !qs.has("new")) id = listSaves().find((m) => renderModeOf(m) === "3d" && isLifeSave(loadSave(m.id)))?.id ?? null;
let g = id ? loadSave(id) : null;
if (!isLifeSave(g)) { id = newSaveId(); g = null; }
const keep = (state) => { g = state; writeSave(id, state, { name: "Zero-To-Hero (3D)" }); setSaveRenderMode(id, "3d"); };

async function life() {
  let handle = null;
  handle = await startLife3d({
    canvas, save: g, onSave: keep, devBridge: true,
    params: Object.fromEntries(qs),
    onLeave: () => location.assign("/"),
    // A page: the call takes the canvas; when the player leaves the call, the life resumes.
    onCall: (state, pending) => {
      keep(state);
      setTimeout(async () => {
        handle.dispose();
        const t0 = performance.now();
        const look = lifeLook(state, savedLook() ?? DEFAULT_LOOK); // the save's character, in the job's clothes
        const call = await startCall3d({ canvas, params: callParams(pending), devBridge: true, look,
          onLeave: () => {
            // The call closes with what it knows (here, where the player left it) and its own length;
            // the shift's QA review is written from these when the shift is over.
            const result = call.callResult?.() ?? null;
            call.dispose();
            keep(closeCall(g, { callHours: (performance.now() - t0) / 3.6e6, result }));
            life();
          } });
      }, 0);
    },
  });
}
await life();
