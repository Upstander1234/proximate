// Zero-To-Hero's own title screen, drawn like a life-sim visual novel's main menu: a painted town scene fills the
// screen, the logo and a vertical menu sit on the left, and the most recent story's character stands on the right.
import { useState } from "react";
import { C, MONO } from "../theme.js";
import { avatarSrc } from "../avatar/index.js";
import { useAvatarVersion } from "../avatar/useAvatarVersion.js";
import { listSaves, loadSave, renderModeOf } from "../saves.js";
import { displayDay, dayName } from "./life.js";
import { publicUrl } from "../publicUrl.js";

const BG = publicUrl("/assets/backgrounds/life/park.jpg");
const LEVEL = { layperson: "Layperson", emr: "EMR", emt: "EMT", aemt: "AEMT", paramedic: "Paramedic" };

// Every saved Zero-To-Hero story, newest first, with enough of its state to draw a card.
function storySaves() {
  const out = [];
  for (const meta of listSaves()) {
    const st = loadSave(meta.id);
    if (st?.learningMode === "zth") out.push({ meta, st });
  }
  return out;
}

function storyLine(st) {
  const who = `${st.playerFirst || ""} ${st.playerLast || ""}`.trim() || "Unnamed";
  const when = st.life ? `${dayName(st.life.day)}, day ${displayDay(st.life.day)}` : "Prologue";
  return { who, when, level: LEVEL[st.level] || "Layperson" };
}

// onContinue3d (optional): hand a story to the 3D game. Offered for a story in its open week (the part
// the 3D city plays); the prologue and chapters are 2D for now.
export default function StoryTitle({ onNew, onContinue, onContinue3d = null, onBack }) {
  useAvatarVersion();
  const [stories] = useState(storySaves);
  const [loading, setLoading] = useState(false);
  const latest = stories[0];
  const portrait = latest?.st?.avatar ? avatarSrc(latest.st.avatar, { expression: "happy" }) : null;

  const item = (label, onClick, { primary, disabled, sub } = {}) => (
    <button key={label} disabled={disabled} onClick={onClick} className="story-item"
      style={{ display: "block", width: "100%", textAlign: "left", background: "none", border: "none",
        padding: "10px 0 10px 18px", cursor: disabled ? "default" : "pointer",
        borderLeft: `3px solid ${primary ? C.amber : "transparent"}`, opacity: disabled ? 0.35 : 1 }}>
      <div style={{ fontSize: primary ? 26 : 21, fontWeight: 700, color: primary ? C.amber : "#F3EDE2",
        letterSpacing: ".02em", textShadow: "0 2px 10px rgba(0,0,0,.7)" }}>{label}</div>
      {sub && <div style={{ fontFamily: MONO, fontSize: 10.5, color: "#C9BFA8", letterSpacing: ".1em", marginTop: 2 }}>{sub}</div>}
    </button>
  );

  return (
    <div style={{ position: "relative", minHeight: "calc(100dvh - 48px)", borderRadius: 8, overflow: "hidden",
      backgroundImage: `url(${BG})`, backgroundSize: "cover", backgroundPosition: "center" }}>
      <style>{`.story-item:not(:disabled):hover{border-left-color:${C.amber}!important;background:linear-gradient(90deg,rgba(255,180,80,.14),transparent)!important}
        @keyframes storyIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}`}</style>
      <div style={{ position: "absolute", inset: 0,
        background: "linear-gradient(90deg, rgba(8,10,14,.92) 0%, rgba(8,10,14,.7) 38%, rgba(8,10,14,.1) 70%, rgba(8,10,14,.35) 100%)" }} />
      {portrait && <img src={portrait} alt="" style={{ position: "absolute", right: "6%", bottom: 0, height: "88%",
        maxWidth: "45%", objectFit: "contain", objectPosition: "bottom", filter: "drop-shadow(0 10px 30px rgba(0,0,0,.6))",
        animation: "storyIn .8s ease both" }} />}

      <div style={{ position: "relative", padding: "56px 48px", maxWidth: 440, animation: "storyIn .6s ease both" }}>
        <div style={{ fontFamily: MONO, fontSize: 11, letterSpacing: ".34em", color: "#C9BFA8" }}>PROXIMATE · STORY MODE</div>
        <div style={{ fontSize: 54, fontWeight: 800, lineHeight: 0.95, marginTop: 10, color: "#F3EDE2",
          textShadow: "0 4px 24px rgba(0,0,0,.8)" }}>ZERO<span style={{ color: C.amber }}>·</span>TO<span style={{ color: C.amber }}>·</span><br />HERO</div>
        <div style={{ fontSize: 14, color: "#D8CFBE", marginTop: 14, lineHeight: 1.6, fontStyle: "italic" }}>
          One small town. Rent due Sunday. A radio that never stops.<br />Work your way from bystander to paramedic.</div>

        <div style={{ marginTop: 40 }}>
          {latest
            ? item("Continue", () => { setLoading(true); onContinue(latest.meta.id); }, { primary: true,
              sub: (() => { const l = storyLine(latest.st); return `${l.who.toUpperCase()} · ${l.level.toUpperCase()} · ${l.when.toUpperCase()}`; })() })
            : null}
          {latest && onContinue3d && latest.st.life?.location
            ? item("Continue in 3D", () => { setLoading(true); onContinue3d(latest.meta.id); },
              { sub: renderModeOf(latest.meta) === "3d" ? "LAST PLAYED IN 3D" : "THE SAME STORY, IN THE 3D CITY" })
            : null}
          {item("New Story", onNew, { primary: !latest })}
          {stories.length > 1 && <div style={{ marginTop: 18, marginBottom: 6, fontFamily: MONO, fontSize: 10,
            letterSpacing: ".22em", color: "#9C9384", paddingLeft: 18 }}>OTHER STORIES</div>}
          {stories.slice(1, 5).map(({ meta, st }) => {
            const l = storyLine(st);
            return item(l.who, () => { setLoading(true); onContinue(meta.id); }, { sub: `${l.level.toUpperCase()} · ${l.when.toUpperCase()}` });
          })}
          <div style={{ height: 18 }} />
          {item("Back", onBack, { disabled: loading })}
        </div>
      </div>
    </div>
  );
}
