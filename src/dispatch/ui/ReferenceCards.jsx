// ReferenceCards.jsx: the read-only protocol and drug cards panel for the Dispatch Center desk.
// Built from the stored protocol and drug entries only. Opened on purpose, closed with Escape or
// one tap on Close. No clinical text is added or changed here.
import { useEffect, useMemo, useState } from "react";
import { DRUGS } from "../../data/drugs.js";
import { PROTOCOLS, PROTOCOL_ORDER } from "../../protocols/index.js";
import { protocolCards, drugCards, findCards } from "../../sim3d/reference/cards.js";

export default function ReferenceCards({ onClose }) {
  const all = useMemo(() => [...protocolCards(PROTOCOLS, PROTOCOL_ORDER), ...drugCards(DRUGS)], []);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(all[0]?.id ?? null);
  const shown = findCards(all, query);
  const card = shown.find((c) => c.id === selected) ?? shown[0] ?? null;

  useEffect(() => {
    const down = (e) => { if (e.code === "Escape") { e.preventDefault(); onClose?.(); } };
    addEventListener("keydown", down, true);
    return () => removeEventListener("keydown", down, true);
  }, [onClose]);

  return (
    <div className="dx-root" style={{ position: "fixed", inset: 0, zIndex: 60, background: "#050807d8", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div className="dx-plate" style={{ width: "min(760px, 94vw)", maxHeight: "88vh", overflow: "auto", padding: "20px 22px", boxSizing: "border-box" }}>
        <div className="dx-title">Protocol and drug cards</div>
        <div className="dx-dim" style={{ margin: "6px 0 10px", fontSize: 12.5 }}>
          Read-only reference built from the protocol and drug files. It does not open by itself and nothing in a call needs it.
        </div>
        <input className="dx-field" type="search" placeholder="Search name, route or text" value={query}
          onChange={(e) => { setQuery(e.target.value); }} style={{ width: "100%", boxSizing: "border-box", marginBottom: 10 }} />
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, margin: "8px 0 12px" }}>
          {shown.map((c) => (
            <button type="button" key={`${c.kind}:${c.id}`} className={`dx-btn ${card && card.id === c.id && card.kind === c.kind ? "dx-on" : ""}`}
              onClick={() => setSelected(c.id)}>
              {c.kind === "protocol" ? "Protocol" : "Drug"}: {c.name}
            </button>
          ))}
          {!shown.length ? <span className="dx-dim">No cards match.</span> : null}
        </div>
        {card ? (
          <div>
            <div style={{ fontWeight: 600, fontSize: 15, paddingBottom: 6 }}>{card.name}</div>
            {[["Type", card.kind === "protocol" ? "Protocol" : "Drug"], ["Route", card.route], ["Dose", card.dose],
              ["Indications", card.indications], ["Contraindications", card.contraindications]].map(([k, v]) => (
              <div key={k} style={{ display: "flex", gap: 10, padding: "4px 0", borderBottom: "1px solid #ffffff14" }}>
                <div className="dx-dim" style={{ flex: "0 0 132px", fontSize: 12 }}>{k}</div>
                <div style={{ flex: 1, fontSize: 13 }}>{v}</div>
              </div>
            ))}
            {(card.steps ?? []).map((s) => (
              <div key={s.id} style={{ display: "flex", gap: 10, padding: "4px 0", borderBottom: "1px solid #ffffff14" }}>
                <div className="dx-dim" style={{ flex: "0 0 132px", fontSize: 12 }}>Step {s.id}</div>
                <div style={{ flex: 1, fontSize: 13 }}>{s.task} ({s.from}): {s.note}</div>
              </div>
            ))}
          </div>
        ) : <div className="dx-dim">No card selected.</div>}
        <button type="button" className="dx-btn dx-go" style={{ marginTop: 12 }} onClick={onClose}>Close</button>
      </div>
    </div>
  );
}
