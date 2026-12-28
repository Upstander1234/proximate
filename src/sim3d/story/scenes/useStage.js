// useStage.js: one rideStage for as long as a vehicle screen is up. `build(stage, pick)` sets the room
// out and returns { update(props) }, which is called again whenever the props change.
import { useEffect, useRef, useState } from "react";
import { createStage } from "./rideStage.js";

export function useStage(build, props, onPick) {
  const hostRef = useRef(null);
  const pickRef = useRef(onPick);
  const [room, setRoom] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => { pickRef.current = onPick; });
  useEffect(() => {
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;outline:none;touch-action:none";
    hostRef.current.appendChild(canvas);
    let stage = null, gone = false;
    const fail = (e) => { if (!gone) setError(e?.message ?? String(e)); };
    (async () => {
      stage = createStage(canvas);
      stage.onPick = (id) => pickRef.current?.(id);
      const built = await build(stage);
      if (!gone) setRoom(built);
    })().catch(fail);
    return () => { gone = true; setRoom(null); stage?.dispose(); canvas.remove(); };
  }, [build]);
  useEffect(() => { room?.update(props); }, [room, props]);
  return { hostRef, ready: !!room, error };
}
