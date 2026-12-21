// Response-screen dispatch update box. Renders nothing when there is no update.
export default function DispatchUpdate({ updates, panel, line, accent, font }) {
  if (!updates || updates.length === 0) return null;
  return (
    <div className="p-4 rounded mt-6" style={{ background: panel, border: `1px solid ${line}` }}>
      <div style={{ fontFamily: font, fontSize: 10, letterSpacing: ".18em", color: accent, marginBottom: 10 }}>DISPATCH UPDATE</div>
      {updates.map((u, i) => <div key={i} style={{ fontSize: 14, lineHeight: 1.75 }}>{u}</div>)}
    </div>
  );
}
