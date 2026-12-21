import { useContext } from "react";
import { C, MONO } from "../theme.js";
import { measuredChips } from "../displayRules.js";
import { MeasuredContext } from "./measuredContext.js";

// Every interactive procedure mini-game (IV/IO, laryngoscopy/ETT, cric, SGA)
// used to be a fully opaque black modal with zero patient information —
// while fiddling with angle/depth sliders, a player had no way to check
// whether the patient they're working on is even still stable, directly
// contradicting the "Procedure Gameplay" spec's own worked example ("While
// performing the IV, the player may... Monitor SpO2... Watch the ECG...
// Reassess the patient") and its explicit intubation guidance ("Failure...
// may result in Hypoxemia" — which the player needs to be able to SEE
// developing, not just be told about after the fact).
//
// Only MEASURED readings are shown (the same g.vitals record the vitals panel
// reads): dashes until something was measured, marked when stale.
//
// Chip is hoisted to module scope (not declared inside the component body) —
// a component defined during render is a real react-hooks/static-components
// lint catch, the same class of fix SettingsOverlay.jsx's own hoisted Row
// already established for this project.
function Chip({ label, value, alarm, stale }) {
  return (
    <div style={{ flex: 1, textAlign: "center", padding: "4px 2px", borderRadius: 6,
      background: alarm ? "#2A1414" : "#10151A", border: `1px solid ${alarm ? C.red : C.line}` }}>
      <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: ".04em", color: alarm ? C.red : C.faint }}>{label}</div>
      <div style={{ fontSize: 13, fontWeight: 700, color: alarm ? C.red : stale ? C.dim : C.text }}>{value}</div>
      {stale && <div style={{ fontFamily: MONO, fontSize: 9, color: C.amber }}>STALE</div>}
    </div>
  );
}

export default function MinigameVitalsStrip() {
  const m = useContext(MeasuredContext);
  return (
    <div style={{ display: "flex", gap: 5, marginBottom: 12 }}>
      {measuredChips(m?.vitals, m?.t ?? 0).map((c) => (
        <Chip key={c.key} label={c.label} value={c.value} alarm={c.alarm} stale={c.stale} />
      ))}
    </div>
  );
}
