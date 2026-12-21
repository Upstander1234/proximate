import { useEffect, useRef, useState } from "react";
import { C, MONO } from "../theme.js";
import AnatomyFigure from "./AnatomyFigure.jsx";

const CATEGORIES = {
  general: { label: "General", shape: <><path d="M12 2v20M2 12h20" /><circle cx="12" cy="12" r="8" /></> },
  assess: { label: "Assess", shape: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5M8 10h5M10.5 7.5v5" /></> },
  airway: { label: "Airway", shape: <><path d="M12 3v5m0 0c-4 0-6 2-6 5v8m6-13c4 0 6 2 6 5v8M6 16h12" /><circle cx="12" cy="5" r="2" /></> },
  meds: { label: "Meds", shape: <><path d="m7 17 10-10a4 4 0 0 1 5 5L12 22a4 4 0 0 1-5-5ZM9 15l5 5" /><path d="M3 3v8m-3-4h6" /></> },
  iv: { label: "IV/IO", shape: <><path d="M8 3h8v3l2 2v13H6V8l2-2zM8 6h8M9 13h6m-3-3v6" /><path d="M12 19v-2" /></> },
  procedures: { label: "Procedures", shape: <><path d="M14 4 20 10M13 5l6 6M4 20l9-9M3 21l5-1-4-4z" /><circle cx="18" cy="6" r="4" /></> },
};

const TONE_COLORS = {
  ok: C.dim,
  warn: C.amber,
  bad: C.red,
  info: C.spo2,
  done: C.hr,
};

const REGION_LABELS = {
  head: "Head",
  neck: "Neck",
  torso: "Chest",
  abdo: "Abdomen",
  armR: "Right arm",
  armL: "Left arm",
  legR: "Right leg",
  legL: "Left leg",
};

function SectionTitle({ children }) {
  return (
    <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: ".14em", color: C.dim, borderBottom: `1px solid ${C.line}`, paddingBottom: 5, marginBottom: 7 }}>
      {children}
    </div>
  );
}

function Lines({ lines = [] }) {
  return lines.map((line, index) => (
    <div key={`${line.text}-${index}`} style={{ color: TONE_COLORS[line.tone] || C.text, fontSize: 11.5, lineHeight: 1.55 }}>
      {line.text}
    </div>
  ));
}

function Icon({ tab }) {
  const category = CATEGORIES[tab];
  if (!category) return null;
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {category.shape}
    </svg>
  );
}

export default function MedicalMenu({
  tabs = [],
  tab,
  onTab,
  renderActions,
  region,
  onPick,
  ivSites = [],
  regionState = {},
  overview = {},
  activity = [],
  quick = [],
}) {
  const [view, setView] = useState("front");
  const activityRef = useRef(null);
  const lastActivity = activity[activity.length - 1];

  useEffect(() => {
    const node = activityRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [activity.length, lastActivity?.t, lastActivity?.text]);

  const panelStyle = {
    background: "rgba(10,14,12,.84)",
    border: `1px solid ${C.line}`,
    borderRadius: 5,
    color: C.text,
    fontFamily: MONO,
    minWidth: 0,
  };
  const sectionStyle = { ...panelStyle, padding: "10px 12px", overflow: "hidden" };

  return (
    <section aria-label="Medical menu" style={{ ...panelStyle, width: "100%", overflow: "hidden" }}>
      <div style={{ background: C.amber, color: C.bg, fontSize: 11, fontWeight: 700, padding: "5px 9px", letterSpacing: ".04em" }}>
        MEDICAL MENU
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.1fr) minmax(220px,.9fr) minmax(0,1fr)", gap: 1, background: C.line }}>
        <div style={{ ...sectionStyle, border: 0, borderRadius: 0 }}>
          <SectionTitle>EXAMINE &amp; TREATMENT</SectionTitle>
          <div style={{ display: "flex", gap: 4, marginBottom: 8, flexWrap: "wrap" }}>
            {tabs.map((id) => {
              const label = CATEGORIES[id]?.label || id;
              return (
                <button key={id} type="button" title={label} aria-label={label} aria-pressed={tab === id}
                  onClick={() => onTab?.(id)}
                  style={{ display: "grid", placeItems: "center", width: 31, height: 29, padding: 0,
                    color: tab === id ? C.amber : C.dim, background: tab === id ? "#261C10" : "transparent",
                    border: `1px solid ${tab === id ? C.amber : C.line}`, borderRadius: 3, cursor: "pointer" }}>
                  <Icon tab={id} />
                </button>
              );
            })}
          </div>
          <div style={{ maxHeight: 280, overflowY: "auto", display: "flex", flexDirection: "column", gap: 4 }}>
            {renderActions?.(tab)}
          </div>
        </div>

        <div style={{ ...sectionStyle, border: 0, borderRadius: 0, display: "flex", flexDirection: "column", alignItems: "center" }}>
          <SectionTitle>PATIENT</SectionTitle>
          <div style={{ width: "100%", minHeight: 0 }}>
            <AnatomyFigure view={view} active={region} onPick={onPick} ivSites={ivSites}
              tints={regionState.tints || {}} treatedRegions={regionState.treatedRegions || []} height={430} />
          </div>
          <button type="button" onClick={() => setView((current) => current === "front" ? "back" : "front")}
            style={{ background: "transparent", border: `1px solid ${C.line}`, color: C.dim, fontFamily: MONO, fontSize: 9.5, padding: "3px 8px", cursor: "pointer", marginTop: 3 }}>
            Flip {view === "front" ? "Back" : "Front"}
          </button>
          <div style={{ width: "100%", background: "rgba(0,0,0,.32)", color: C.amber, textAlign: "center", fontSize: 10.5, padding: "5px 3px", marginTop: 6 }}>
            {REGION_LABELS[region] || region || "None"}
          </div>
        </div>

        <div style={{ ...sectionStyle, border: 0, borderRadius: 0, maxHeight: 360, overflowY: "auto" }}>
          <SectionTitle>OVERVIEW</SectionTitle>
          <Lines lines={overview.global} />
          <div style={{ fontSize: 10, color: C.amber, marginTop: 10, marginBottom: 3 }}>
            {REGION_LABELS[region] || region || "Selected region"}
          </div>
          <Lines lines={overview.region} />
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1, background: C.line, borderTop: `1px solid ${C.line}` }}>
        <div style={{ ...sectionStyle, border: 0, borderRadius: 0 }}>
          <SectionTitle>ACTIVITY LOG</SectionTitle>
          <div ref={activityRef} style={{ maxHeight: 145, overflowY: "auto" }}>
            {activity.map((entry, index) => (
              <div key={`${entry.t}-${index}`} style={{ display: "flex", gap: 8, fontSize: 10.5, lineHeight: 1.5 }}>
                <span style={{ color: C.dim, flex: "0 0 auto" }}>{entry.t}</span>
                <span>{entry.text}</span>
              </div>
            ))}
          </div>
        </div>
        <div style={{ ...sectionStyle, border: 0, borderRadius: 0 }}>
          <SectionTitle>QUICK VIEW</SectionTitle>
          <div style={{ maxHeight: 145, overflowY: "auto" }}>
            {quick.map((entry, index) => (
              <div key={`${entry.t}-${index}`} style={{ display: "flex", gap: 8, fontSize: 10.5, lineHeight: 1.5 }}>
                <span style={{ color: C.dim, flex: "0 0 auto" }}>{entry.t}</span>
                <span>{entry.text}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
