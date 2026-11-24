import { MINIGAME_IMAGES, MINIGAME_IMAGE_ALT } from "../assets.js";
import { C } from "../theme.js";

// A small photo of the real piece of equipment a procedure uses, on a light
// card so photos with white backgrounds and transparent cut-outs both read.
// Purely visual: it sits above the interactive area and changes no behavior.
// If the image fails to load the card hides itself.
export default function EquipmentCard({ name, caption }) {
  const src = MINIGAME_IMAGES[name];
  if (!src) return null;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
      <div style={{ background: "#E9ECEF", borderRadius: 6, height: 76, width: 96, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, overflow: "hidden" }}>
        <img src={src} alt={MINIGAME_IMAGE_ALT[name] || ""} loading="lazy"
          style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
          onError={(e) => { e.currentTarget.parentElement.parentElement.style.display = "none"; }} />
      </div>
      {caption && <div style={{ fontSize: 11, color: C.faint, lineHeight: 1.4 }}>{caption}</div>}
    </div>
  );
}
