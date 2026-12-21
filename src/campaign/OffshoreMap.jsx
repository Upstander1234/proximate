// src/campaign/OffshoreMap.jsx
// Renders the offshore platform map: deck tabs, clickable module cards, and a
// "route here" action that highlights the response path from sickbay.
import { useState } from "react";
import { mapSvg, DECKS, NODES, responseTime, medevacMinutes, MED_KIT } from "./offshore.js";

const PANEL = { background: "#0f172a", border: "1px solid #1e293b", borderRadius: 8, padding: 12, color: "#e2e8f0", fontFamily: "system-ui, sans-serif" };
const TAB = { padding: "6px 12px", border: "1px solid #334155", background: "#0b1118", color: "#94a3b8", borderRadius: 6, cursor: "pointer", fontSize: 13 };
const TAB_ACTIVE = { ...TAB, background: "#1e293b", color: "#ffffff", borderColor: "#22d3ee" };
const CARD = { background: "#0f172a", border: "1px solid #334155", borderRadius: 8, padding: 12, marginTop: 12, color: "#e2e8f0", fontFamily: "system-ui, sans-serif" };
const BTN = { background: "#1e293b", border: "1px solid #334155", color: "#e2e8f0", padding: "6px 12px", borderRadius: 6, cursor: "pointer", fontSize: 13, marginRight: 8 };
const MAP_WRAP = { width: "100%", maxWidth: 760, height: 560, border: "1px solid #1e293b", borderRadius: 6, overflow: "auto" };

export default function OffshoreMap() {
  const [activeDeck, setActiveDeck] = useState("main");
  const [selectedId, setSelectedId] = useState(null);
  const [route, setRoute] = useState([]);

  const selected = NODES.find((n) => n.id === selectedId);
  const svg = mapSvg(null, { activeDeck, route, highlight: selectedId });

  const handleClick = (event) => {
    const target = event.target.closest("[data-module-id]");
    if (!target) return;
    setSelectedId(target.getAttribute("data-module-id"));
    setRoute([]);
  };

  const handleRouteHere = (id) => {
    const r = responseTime("medbay", id, {});
    setSelectedId(id);
    setRoute(r.ok ? r.path : []);
  };

  const clearMinutes = medevacMinutes({ weather: "clear" });

  return (
    <div style={PANEL}>
      <div style={{ marginBottom: 10, display: "flex", gap: 8, flexWrap: "wrap" }}>
        {DECKS.map((d) => (
          <button key={d.id} style={activeDeck === d.id ? TAB_ACTIVE : TAB} onClick={() => setActiveDeck(d.id)}>
            {d.name}
          </button>
        ))}
      </div>
      <div style={MAP_WRAP} onClick={handleClick}>
        <div dangerouslySetInnerHTML={{ __html: svg }} />
      </div>
      {selected && (
        <div style={CARD}>
          <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 4 }}>{selected.name}</div>
          <div style={{ fontSize: 12, color: "#94a3b8", marginBottom: 8 }}>
            {selected.deck} {selected.outdoor ? "outdoor" : "indoor"}{selected.hazards && selected.hazards.length ? ` hazards: ${selected.hazards.join(", ")}` : ""}
          </div>
          {selected.medical && (
            <div style={{ fontSize: 12, color: "#86efac", marginBottom: 8 }}>
              Kit: {MED_KIT.map((k) => `${k.qty}x ${k.name}`).join(", ")}
            </div>
          )}
          {selected.medical ? null : (
            <button style={BTN} onClick={() => handleRouteHere(selected.id)}>
              Route here from sickbay
            </button>
          )}
          {typeof clearMinutes === "number" && (
            <div style={{ fontSize: 12, color: "#22d3ee", marginTop: 8 }}>
              Medevac to mainland hospital (clear weather): about {Math.round(clearMinutes)} minutes
            </div>
          )}
          {route.length > 0 && (
            <div style={{ fontSize: 12, color: "#22d3ee", marginTop: 8 }}>
              Route: {route.join(" -> ")}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
