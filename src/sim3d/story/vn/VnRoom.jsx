// VnRoom: what a visual-novel screen shows behind its dialogue box in the 3D story (components/vnView.js).
// `fallback` (a plain dark fill) stays up until the room is drawn, and for good if 3D cannot start.
// `headAt` is where heads sit, as a fraction of the view from its top, for a screen with a bar up there.
import { useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { VnViewContext } from "../../../components/vnView.js";
import { storyScene } from "../../life/storyScenes.js";
import { createVnStage } from "./vnStage.js";
import { castFor } from "./cast.js";

export default function VnRoom({ bg, fallback = null, headAt }) {
  const { store } = useContext(VnViewContext);
  const { entries, save } = useSyncExternalStore(store.subscribe, store.get);
  const id = /\/([a-z0-9_]+)\.(?:jpg|png|webp)/.exec(bg ?? "")?.[1] ?? null;
  const place = storyScene(id) ? id : null;
  const canvas = useRef(null), stage = useRef(null);
  const [shown, setShown] = useState(null);
  const [broken, setBroken] = useState(false);
  const usable = !!place && !broken;

  useEffect(() => {
    if (!usable) return undefined;
    let made = null;
    try { made = createVnStage(canvas.current, { onReady: setShown, onFail: () => setBroken(true) }); }
    catch (e) { console.warn("story scene:", e); queueMicrotask(() => setBroken(true)); return undefined; }
    stage.current = made;
    return () => { stage.current = null; made.dispose(); };
  }, [usable]);
  const cast = JSON.stringify(castFor(entries, save));
  useEffect(() => { stage.current?.setCast(JSON.parse(cast)); }, [cast, usable]);
  useEffect(() => { stage.current?.setHeadAt(headAt); }, [headAt, usable]);
  useEffect(() => { if (place) stage.current?.setRoom(place); }, [place, usable]);

  if (!usable) return fallback;
  return (<>
    {shown === place ? null : fallback}
    <canvas ref={canvas} data-vn-3d="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block",
      opacity: shown === place ? 1 : 0 }} />
  </>);
}
