// Hub.jsx: the open week, the week panel and the town panel over the live 3D city.
// The campaign's own LifeHub draws its UI over the city with no painted backdrop or
// portrait; the city itself stays visible behind it. The campaign's rules are unchanged.
import { useCallback, useState } from "react";
import LifeHub from "../../../campaign/LifeHub.jsx";
import { VnViewContext } from "../../../components/vnView.js";
import { startShift3d } from "../../life/lifeWorld.js";
import { createVnStore } from "../vn/store.js";

// eslint-disable-next-line react-refresh/only-export-components -- the scene registry reads it (index.js)
export const keys = ["hub", "schedule", "town"];

export default function Hub({ g, setG, commit, close, sceneKey, openPanel }) {
  const [vn] = useState(() => ({ View: () => null, store: createVnStore() }));
  const panel = sceneKey === "schedule" ? "schedule" : sceneKey === "town" ? "town" : null;
  const startShift = (jobId) => { commit(startShift3d(g, jobId)); close(); };
  // Week and town stay in this hub; any other panel with a 3D scene hands off to StoryScreens.
  const onPanel = useCallback((next) => {
    if (next && next !== "hub" && next !== "schedule" && next !== "town") openPanel?.(next);
  }, [openPanel]);
  return (
    <VnViewContext.Provider value={vn}>
      <div data-hub3d="" style={{ position: "absolute", inset: 0 }}>
        <LifeHub g={g} setG={setG} initialPanel={panel} overCity onPanel={onPanel}
          onStartCallShift={startShift} onRunCall={close} />
      </div>
    </VnViewContext.Provider>
  );
}
// The city stays on screen behind (StoryScreens leaves its backdrop clear).
Hub.overCity = true;
