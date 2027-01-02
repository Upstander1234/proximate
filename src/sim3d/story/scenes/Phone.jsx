// Phone.jsx: the story phone as a 3D screen. The handset is held up in the player's own hand over
// the city (../phone3d.js) and its screen is the 2D game's phone on the same save: same apps, same
// rules. P or Esc puts it away (Esc and Backspace go back to the home screen first).
import { useEffect, useRef, useState } from "react";
import PhoneUI from "../../../campaign/PhoneUI.jsx";
import { createHandset, SCREEN_PX } from "../phone3d.js";
import { lifeLook } from "../../life/lifeLook.js";
import { savedLook, DEFAULT_LOOK } from "../../ui/customize.js";
import { bareHex } from "../../people/handsOn.js";

// "apps" is the city's "Manage phone apps": the same phone, opened on the store.
// eslint-disable-next-line react-refresh/only-export-components -- the scene registry reads it (index.js)
export const keys = ["phone", "apps", "store"];

const PAD = 24; // a click this close to the phone is not a click away from it

export default function Phone3d({ g, setG, close, sceneKey }) {
  const host = useRef(null);
  const face = useRef(null);
  const box = useRef(null);
  const [flat, setFlat] = useState(false); // no 3D to be had: the phone, without the hand
  const [skin] = useState(() => bareHex(lifeLook(g, savedLook() ?? DEFAULT_LOOK).skin));

  useEffect(() => {
    if (flat || !host.current) return undefined;
    const canvas = document.createElement("canvas"); // a new one each time: a disposed engine keeps its canvas
    canvas.style.cssText = "width:100%;height:100%;display:block;outline:none";
    host.current.appendChild(canvas);
    let handset = null;
    try {
      handset = createHandset(canvas, { skin, onScreen: (matrix, rect) => {
        box.current = rect;
        if (face.current) { face.current.style.transform = matrix; face.current.style.visibility = "visible"; }
      } });
    } catch { canvas.remove(); queueMicrotask(() => setFlat(true)); return undefined; }
    return () => { handset.dispose(); canvas.remove(); };
  }, [flat, skin]);

  const away = (e) => {
    if (face.current?.contains(e.target)) return;
    const r = box.current;
    if (r && e.clientX > r.left - PAD && e.clientX < r.right + PAD && e.clientY > r.top - PAD && e.clientY < r.bottom + PAD) return;
    close();
  };
  const fine = typeof matchMedia === "function" && matchMedia("(pointer: fine)").matches;

  return (
    <div data-phone3d="" onClick={away} style={{ position: "fixed", inset: 0, overflow: "hidden", background: "rgba(4,8,12,0.45)" }}>
      <div ref={host} style={{ position: "absolute", inset: 0 }} />
      <div ref={face} data-phone3d-screen="" style={flat
        ? { position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)", height: "min(86vh, 700px)", aspectRatio: `${SCREEN_PX.w} / ${SCREEN_PX.h}`, maxWidth: "94vw" }
        : { position: "absolute", left: 0, top: 0, width: SCREEN_PX.w, height: SCREEN_PX.h, transformOrigin: "0 0", visibility: "hidden" }}>
        <PhoneUI g={g} set={setG} onClose={close} initialScreen={sceneKey === "apps" || sceneKey === "store" ? "store" : "home"} bare />
      </div>
      {fine ? (
        <div style={{ position: "absolute", right: 14, bottom: 12, font: "600 13px system-ui, sans-serif", color: "#e8f2f5",
          background: "#0f1c24d9", borderRadius: 8, padding: "6px 10px", pointerEvents: "none" }}>
          P or Esc puts the phone away
        </div>
      ) : null}
    </div>
  );
}
// The city stays on screen behind (StoryScreens leaves its backdrop clear).
Phone3d.overCity = true;
