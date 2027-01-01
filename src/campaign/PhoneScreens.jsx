import { C, MONO } from "../theme.js";
import {
  contactRole, crewThread, callNotes, mailItems, videoItems, fitnessData, backupData, cameraShots, savedPlaces,
} from "./phoneContent.js";
import { phoneOf } from "./content/phone.js";

const card = { padding: "12px", background: "rgba(255,255,255,0.05)", borderRadius: 10, border: "1px solid rgba(255,255,255,0.1)" };
const title = { fontWeight: 600, fontSize: 14, color: "#fff", marginBottom: 8 };
const dim = { fontFamily: MONO, fontSize: 10, color: C.dim };

function Art({ spec, width = "100%", height = 96 }) {
  const [a, b] = spec.sky;
  return (
    <svg viewBox="0 0 160 96" width={width} height={height} style={{ display: "block", borderRadius: 8, border: "1px solid rgba(255,255,255,0.12)" }} aria-label={spec.title}>
      <defs>
        <linearGradient id={`sky-${spec.id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient>
      </defs>
      <rect width="160" height="96" fill={`url(#sky-${spec.id})`} />
      <rect y="68" width="160" height="28" fill={spec.ground} />
      {spec.motif === "sun" && <circle cx="118" cy="28" r="15" fill="#fff0b8" opacity="0.85" />}
      {spec.motif === "night" && <><circle cx="122" cy="20" r="9" fill="#f3e7b0" /><circle cx="35" cy="22" r="1.5" fill="#fff" /><circle cx="70" cy="14" r="1.2" fill="#fff" /><circle cx="98" cy="30" r="1.4" fill="#fff" /></>}
      {spec.motif === "tree" && <><rect x="44" y="44" width="7" height="30" fill="#5b402c" /><circle cx="47" cy="38" r="18" fill="#3f7d4a" /><circle cx="70" cy="46" r="13" fill="#4b8f57" /></>}
      {spec.motif === "blocks" && <><rect x="16" y="30" width="34" height="38" fill="#d9cbb8" /><rect x="24" y="40" width="9" height="10" fill="#5e7184" /><rect x="62" y="20" width="42" height="48" fill="#b9c4cf" /><rect x="72" y="32" width="10" height="12" fill="#4d6074" /><rect x="88" y="32" width="10" height="12" fill="#4d6074" /></>}
      {spec.motif === "building" && <><rect x="42" y="24" width="76" height="44" fill="#dfe6ea" /><rect x="36" y="19" width="88" height="8" fill="#3d5c73" /><rect x="56" y="38" width="14" height="14" fill="#6f92a8" /><rect x="90" y="38" width="14" height="14" fill="#6f92a8" /><rect x="74" y="52" width="12" height="16" fill="#49657a" /></>}
      {spec.motif === "truck" && <><rect x="30" y="42" width="86" height="24" fill="#eef1f2" /><rect x="43" y="37" width="60" height="7" fill="#d9483b" /><rect x="112" y="47" width="24" height="19" fill="#dce2e6" /><rect x="118" y="50" width="9" height="7" fill="#60839b" /><circle cx="48" cy="67" r="7" fill="#1f2328" /><circle cx="121" cy="67" r="7" fill="#1f2328" /></>}
      {spec.motif === "pulse" && <polyline points="8,56 42,56 52,34 64,70 76,46 86,56 152,56" fill="none" stroke="#ffffff" strokeWidth="4" opacity="0.9" />}
      {spec.motif === "clipboard" && <><rect x="52" y="20" width="56" height="54" rx="4" fill="#f5f1e8" /><rect x="68" y="15" width="24" height="10" rx="3" fill="#4a6073" /><line x1="64" y1="38" x2="96" y2="38" stroke="#6b7d8c" strokeWidth="3" /><line x1="64" y1="50" x2="90" y2="50" stroke="#6b7d8c" strokeWidth="3" /></>}
      {spec.motif === "road" && <><polygon points="58,96 102,96 86,55 74,55" fill="#30363d" /><line x1="80" y1="60" x2="80" y2="92" stroke="#f1d06a" strokeWidth="3" strokeDasharray="6 5" /></>}
    </svg>
  );
}

function formatDay(day) { return `Day ${day}`; }

export function CrewThread({ g }) {
  const thread = crewThread(g);
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ fontWeight: 600, fontSize: 15, color: "#fff", marginBottom: 8 }}>Crew thread</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
        {thread.map((m) => (
          <div key={m.id} style={{ ...card, padding: "10px 12px", background: m.role === "You" ? "rgba(77,124,255,0.18)" : "rgba(255,255,255,0.05)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 3 }}>
              <strong style={{ color: "#fff", fontSize: 12 }}>{m.from} <span style={{ ...dim, fontWeight: 400 }}>· {m.role}</span></strong>
              <span style={dim}>{String(Math.floor(m.hour)).padStart(2, "0")}:{String(Math.floor((m.hour % 1) * 60)).padStart(2, "0")}</span>
            </div>
            <div style={{ color: "#fff", fontSize: 12, lineHeight: 1.4 }}>{m.text}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PhoneScreen({ g }) {
  const phone = phoneOf(g);
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "auto", padding: "12px 16px" }}>
      <div style={{ fontWeight: 600, fontSize: 16, color: "#fff", marginBottom: 8 }}>Contacts</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 18 }}>
        {phone.contacts.map((contact) => (
          <div key={contact.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", ...card, padding: "10px 12px" }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: 13, color: "#fff" }}>{contact.name}</div>
              <div style={dim}>{contactRole(contact)} · closeness {contact.closeness}</div>
            </div>
            <div style={{ ...dim, color: C.faint }}>Day {contact.lastContactDay}</div>
          </div>
        ))}
      </div>
      <div style={{ fontWeight: 600, fontSize: 16, color: "#fff", marginBottom: 8 }}>Recent calls</div>
      {crewThread(g).slice(0, 3).map((m) => (
        <div key={m.id} style={{ ...card, padding: "10px 12px", marginBottom: 6 }}>
          <div style={{ color: "#fff", fontSize: 12, fontWeight: 600 }}>{m.from} <span style={dim}>{m.role}</span></div>
          <div style={{ ...dim, marginTop: 3 }}>{formatDay(m.day)} · {String(Math.floor(m.hour)).padStart(2, "0")}:{String(Math.floor((m.hour % 1) * 60)).padStart(2, "0")}</div>
        </div>
      ))}
    </div>
  );
}

export function MailScreen({ g }) {
  const items = mailItems(g);
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "auto", padding: "12px 16px", gap: 8 }}>
      {items.map((m, i) => (
        <div key={i} style={card}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
            <span style={{ fontWeight: 600, fontSize: 12, color: C.hr }}>{m.kind.toUpperCase()}</span>
            <span style={dim}>Day {m.day}</span>
          </div>
          <div style={{ fontWeight: 600, fontSize: 13, color: "#fff", marginBottom: 4 }}>{m.subject}</div>
          <div style={{ color: "#fff", fontSize: 12, lineHeight: 1.4 }}>{m.text}</div>
        </div>
      ))}
    </div>
  );
}

export function VideoScreen({ g }) {
  const videos = videoItems(g);
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "auto", padding: "12px 16px", gap: 10 }}>
      <div style={title}>Training videos</div>
      {videos.map((v) => (
        <div key={v.id} style={{ ...card, display: "flex", gap: 10, alignItems: "center" }}>
          <div style={{ width: 104, flexShrink: 0 }}><Art spec={{ id: v.id, title: v.title, sky: [v.color, "#dbe7f0"], ground: "#3d4650", motif: v.motif }} height={68} /></div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 600, fontSize: 13, color: "#fff" }}>{v.title}</div>
            <div style={dim}>{v.channel} · {v.minutes} min</div>
            <div style={{ height: 4, background: "rgba(255,255,255,0.15)", borderRadius: 2, marginTop: 6 }}>
              <div style={{ width: `${Math.round(v.progress * 100)}%`, height: "100%", background: C.hr, borderRadius: 2 }} />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function NotesScreen({ g }) {
  const notes = callNotes(g);
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "auto", padding: "12px 16px", gap: 8 }}>
      <div style={title}>Call notes</div>
      {notes.map((n) => (
        <div key={n.id} style={card}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
            <span style={{ fontWeight: 600, fontSize: 13, color: "#fff" }}>{n.title}</span>
            <span style={{ ...dim, color: C.hr }}>{n.tag}</span>
          </div>
          <div style={{ ...dim, marginBottom: 4 }}>Day {n.day} · {String(Math.floor(n.hour)).padStart(2, "0")}:{String(Math.floor((n.hour % 1) * 60)).padStart(2, "0")}</div>
          <div style={{ color: "#fff", fontSize: 12, lineHeight: 1.45 }}>{n.body}</div>
        </div>
      ))}
    </div>
  );
}

export function BackupScreen({ g }) {
  const b = backupData(g);
  const pct = Math.min(100, Math.round((b.usedMb / b.totalMb) * 100));
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "auto", padding: "12px 16px", gap: 10 }}>
      <div style={card}>
        <div style={title}>Phone backup</div>
        <div style={{ ...dim, marginBottom: 8 }}>Last backup: Day {b.lastDay}</div>
        <div style={{ height: 8, background: "rgba(255,255,255,0.15)", borderRadius: 4, overflow: "hidden" }}>
          <div style={{ width: `${pct}%`, height: "100%", background: C.hr }} />
        </div>
        <div style={{ ...dim, marginTop: 6 }}>{b.usedMb} / {b.totalMb} MB stored</div>
      </div>
      {b.items.map((item) => (
        <div key={item.label} style={{ ...card, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div><div style={{ color: "#fff", fontSize: 13, fontWeight: 600 }}>{item.label}</div><div style={dim}>{item.detail}</div></div>
          <div style={dim}>{item.sizeMb} MB</div>
        </div>
      ))}
    </div>
  );
}

export function FitnessScreen({ g }) {
  const f = fitnessData(g);
  const max = Math.max(...f.weekly, 1);
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "auto", padding: "12px 16px", gap: 10 }}>
      <div style={{ display: "flex", gap: 8 }}>
        {[[f.steps.toLocaleString(), "steps"], [`${f.activeMinutes}`, "active min"], [`${f.streak}`, "day streak"]].map(([value, label]) => (
          <div key={label} style={{ ...card, flex: 1, textAlign: "center", padding: "10px 6px" }}>
            <div style={{ fontWeight: 700, fontSize: 17, color: "#fff" }}>{value}</div>
            <div style={dim}>{label}</div>
          </div>
        ))}
      </div>
      <div style={card}>
        <div style={title}>This week</div>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 72 }}>
          {f.weekly.map((v, i) => (
            <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
              <div style={{ width: "100%", height: Math.max(4, Math.round((v / max) * 56)), background: i === 6 ? C.hr : "rgba(127,215,168,0.55)", borderRadius: 3 }} />
              <span style={{ ...dim, fontSize: 8 }}>{["M", "T", "W", "T", "F", "S", "S"][i]}</span>
            </div>
          ))}
        </div>
      </div>
      <div style={{ ...card, display: "flex", justifyContent: "space-between" }}>
        <span style={{ color: "#fff", fontSize: 13 }}>Readiness</span><strong style={{ color: C.hr, fontFamily: MONO }}>{f.readiness}%</strong>
      </div>
    </div>
  );
}

export function CameraScreen({ g }) {
  const shots = cameraShots(g);
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "auto", padding: "12px 16px" }}>
      <div style={title}>Camera roll</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        {shots.map((s) => (
          <div key={s.id}>
            <Art spec={s} height={84} />
            <div style={{ ...dim, marginTop: 4 }}>{s.title}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function MapsScreen({ g, onOpenPanel }) {
  const places = savedPlaces(g);
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "auto", padding: "12px 16px" }}>
      <div style={title}>Northwood map</div>
      <svg viewBox="0 0 200 120" width="100%" height="130" style={{ display: "block", borderRadius: 8, background: "#dfe7dc", border: "1px solid rgba(255,255,255,0.15)", marginBottom: 12 }} aria-label="Saved places map">
        <rect width="200" height="120" fill="#dfe7dc" />
        <path d="M0 32 H200 M0 76 H200 M48 0 V120 M106 0 V120 M158 0 V120" stroke="#ffffff" strokeWidth="5" />
        <path d="M0 54 H200 M78 0 V120" stroke="#b7c7b3" strokeWidth="2" strokeDasharray="4 4" />
        {places.map((p) => (
          <g key={p.id}>
            <circle cx={p.x * 200} cy={p.y * 120} r={p.here ? 6 : 4} fill={p.here ? "#d9483b" : "#2f6f6b"} stroke="#fff" strokeWidth="1.5" />
            <text x={p.x * 200 + 8} y={p.y * 120 + 3} fontSize="6" fill="#23313a">{p.name}</text>
          </g>
        ))}
      </svg>
      <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 12 }}>
        {places.map((p) => (
          <div key={p.id} style={{ ...card, padding: "9px 12px", display: "flex", justifyContent: "space-between" }}>
            <span style={{ color: "#fff", fontSize: 13 }}>{p.name}</span>
            <span style={{ ...dim, color: p.here ? C.hr : C.dim }}>{p.here ? "You are here" : "Saved"}</span>
          </div>
        ))}
      </div>
      <button type="button" onClick={() => onOpenPanel?.("town")} style={{ padding: "12px", borderRadius: 10, fontSize: 13, fontWeight: 600, fontFamily: MONO, cursor: "pointer", background: C.blue, color: "#fff", border: "none" }}>Open town map</button>
    </div>
  );
}
