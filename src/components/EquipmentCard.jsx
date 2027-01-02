import { useEffect, useRef, useState } from "react";
import { MINIGAME_IMAGES, MINIGAME_IMAGE_ALT } from "../assets.js";
import { C } from "../theme.js";
import { createEquipmentStage } from "../sim3d/story/equipmentCard3d.js";

// A small 3D model of the real piece of equipment a procedure uses, on a light card.
// Purely visual: it sits above the interactive area and changes no behavior. If 3D
// cannot start, the old photo is shown; if that fails too, the card hides itself.
export default function EquipmentCard({ name, caption }) {
  const src = MINIGAME_IMAGES[name];
  const canvasRef = useRef(null);
  const [fallback, setFallback] = useState(false);
  const usable = !!src && !fallback;

  useEffect(() => {
    if (!usable || !canvasRef.current) return undefined;
    let made = null, gone = false;
    try {
      made = createEquipmentStage(canvasRef.current, name);
    } catch (e) {
      console.warn("3D equipment card:", e);
      queueMicrotask(() => { if (!gone) setFallback(true); });
      return () => { gone = true; };
    }
    return () => { gone = true; made?.dispose(); };
  }, [name, usable]);

  if (!src) return null;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
      <div style={{ background: "#E9ECEF", borderRadius: 6, height: 76, width: 96, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, overflow: "hidden" }}>
        {usable ? (
          <canvas ref={canvasRef} data-equipment-3d={name} aria-label={MINIGAME_IMAGE_ALT[name] || ""}
            style={{ width: "100%", height: "100%", display: "block", outline: "none" }} />
        ) : (
          <img src={src} alt={MINIGAME_IMAGE_ALT[name] || ""} loading="lazy"
            style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
            onError={(e) => { e.currentTarget.parentElement.parentElement.style.display = "none"; }} />
        )}
      </div>
      {caption && <div style={{ fontSize: 11, color: C.faint, lineHeight: 1.4 }}>{caption}</div>}
    </div>
  );
}
