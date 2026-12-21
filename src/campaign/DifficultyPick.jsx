import { C, MONO, SPACE, RADIUS, FONT_SIZE } from "../theme.js";

const glass = {
  background: "rgba(11,15,18,0.72)",
  backdropFilter: "blur(6px)",
  border: "1px solid rgba(255,255,255,0.12)",
  borderRadius: RADIUS.md,
};

export default function DifficultyPick({ onPick, value }) {
  const difficulties = [
    { id: "easy", name: "Easy", desc: "Lower costs, higher income, fewer events, lenient deadlines, slower fatigue." },
    { id: "normal", name: "Normal", desc: "Standard costs, income, event frequency, and consequences." },
    { id: "hard", name: "Hard", desc: "Higher costs, lower income, more events, strict enforcement, faster fatigue." },
    { id: "brutal", name: "Brutal", desc: "Punishing costs, minimal income, relentless events, zero tolerance, exhaustion." },
  ];

  const handlePick = (id) => {
    if (onPick) onPick(id);
  };

  return (
    <div style={{ position: "relative", height: "100vh", minHeight: 560, overflow: "hidden", color: C.text, background: C.bg }}>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: SPACE.xl }}>
        <div style={{ ...glass, width: "min(720px, 100%)", padding: SPACE.xl, textAlign: "center" }}>
          <h1 style={{ fontSize: FONT_SIZE.display, fontWeight: 600, margin: "0 0 8px", fontFamily: MONO }}>Choose Difficulty</h1>
          <p style={{ fontSize: FONT_SIZE.base, color: "#B4C2CA", margin: "0 0 32px", maxWidth: 560, marginLeft: "auto", marginRight: "auto" }}>
            This sets how the world treats you. It cannot be changed once the first day passes.
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: SPACE.md }}>
            {difficulties.map((d) => (
              <button
                key={d.id}
                onClick={() => handlePick(d.id)}
                disabled={value === d.id}
                style={{
                  ...glass,
                  padding: SPACE.lg,
                  textAlign: "left",
                  cursor: value === d.id ? "default" : "pointer",
                  opacity: value === d.id ? 0.6 : 1,
                  border: value === d.id ? `2px solid ${C.hr}` : "1px solid rgba(255,255,255,0.12)",
                  transition: "border 0.15s, opacity 0.15s",
                }}
              >
                <div style={{ fontSize: FONT_SIZE.lg, fontWeight: 600, marginBottom: SPACE.xs }}>{d.name}</div>
                <div style={{ fontSize: FONT_SIZE.sm, color: "#B4C2CA", lineHeight: 1.5 }}>{d.desc}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}