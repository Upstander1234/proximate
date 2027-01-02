// PeoplePanel.jsx: the open week's own view for relationships. Each reserved
// role has its own card, state and gate, and the current partner's morale is
// shown with the same value the HUD and the call use.
import { C, MONO } from "../theme.js";
import { peopleView, partnerMoraleOf, partnerMoraleLabel } from "./relationships3d.js";
import { compassView } from "./storyDepth.js";

const glass = { background: "rgba(11,15,18,0.92)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 8 };
const HUB_DIM = "#B4C2CA";
const HUB_FAINT = "#8FA0AA";

export default function PeoplePanel({ g, onClose }) {
  const rows = peopleView(g);
  const morale = partnerMoraleOf(g);
  const compass = compassView(g);
  const bar = (v) => {
    const n = Math.max(0, Math.min(100, Math.round(v)));
    const color = n < 35 ? "#e0a23c" : "#7fd7a8";
    return <div style={{ width: 90, height: 6, borderRadius: 3, background: "rgba(255,255,255,0.15)" }}>
      <div style={{ width: `${n}%`, height: 6, borderRadius: 3, background: color }} />
    </div>;
  };
  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 34, background: "rgba(5,8,10,0.94)", overflow: "auto", padding: "32px", color: C.text }}>
      <div style={{ maxWidth: 920, margin: "0 auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <h2 style={{ fontSize: 22, fontWeight: 600, margin: 0 }}>People</h2>
          <button onClick={onClose} style={{ ...glass, color: C.text, padding: "6px 14px", cursor: "pointer" }}>Close</button>
        </div>
        <div style={{ ...glass, padding: "10px 14px", margin: "12px 0 16px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
          <strong>Partner morale</strong>
          {bar(morale)}
          <span style={{ fontFamily: MONO, color: morale < 35 ? C.amber : C.hr }}>{morale} ({partnerMoraleLabel(morale)})</span>
          <span style={{ fontSize: 12, color: HUB_DIM }}>Moves with how you treat your partner on shift and on calls.</span>
        </div>
        <div style={{ ...glass, padding: "10px 14px", margin: "0 0 16px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }} data-compass="">
          <strong>Moral compass</strong>
          {compass.axes.map((a) => (
            <span key={a.id} style={{ fontSize: 12, color: HUB_FAINT }}>
              {a.axisLabel}: <span style={{ color: C.text }}>{a.label}</span> ({a.value >= 0 ? "+" : ""}{a.value})
            </span>
          ))}
        </div>
        <div style={{ fontSize: 12, color: HUB_DIM, marginBottom: 10 }}>
          The work crews and classmates you have not met yet are listed too. Each one is met on their own shift or course.
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 10 }}>
          {rows.map((r) => (
            <div key={r.id} style={{ ...glass, padding: "12px 14px", opacity: r.met ? 1 : 0.62 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <strong style={{ fontSize: 14 }}>{r.name}</strong>
                <span style={{ fontFamily: MONO, fontSize: 10, color: r.met ? C.hr : HUB_FAINT }}>{r.met ? r.tier : "Not met"}</span>
              </div>
              <div style={{ fontSize: 12, color: HUB_DIM, margin: "2px 0 8px" }}>{r.role}</div>
              {r.met ? (
                <>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
                    <span style={{ color: HUB_FAINT, minWidth: 58 }}>Friendship</span>
                    <span style={{ color: C.text }}>{r.friendship}</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, marginTop: 5 }}>
                    <span style={{ color: HUB_FAINT, minWidth: 58 }}>Morale</span>
                    {bar(r.morale)}
                    <span style={{ fontFamily: MONO, fontSize: 10 }}>{r.morale}</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, marginTop: 5 }}>
                    <span style={{ color: HUB_FAINT, minWidth: 58 }}>Trust</span>
                    {bar(r.trust)}
                    <span style={{ fontFamily: MONO, fontSize: 10 }}>{r.trust}</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, marginTop: 5 }}>
                    <span style={{ color: HUB_FAINT, minWidth: 58 }}>Respect</span>
                    {bar(r.respect)}
                    <span style={{ fontFamily: MONO, fontSize: 10 }}>{r.respect}</span>
                  </div>
                  <div style={{ fontSize: 11, color: HUB_FAINT, marginTop: 7 }}>
                    {r.lastMoment ? `Last moment: ${r.lastMoment.replace(/_/g, " ")}` : "No moments yet"}
                  </div>
                </>
              ) : (
                <div style={{ fontSize: 12, color: HUB_FAINT }}>{r.meet || "Meet them on shift"}</div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
