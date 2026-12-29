// Zero-To-Hero's character screen in 3D: name, pronouns and the body you will walk the city in, seen on
// yourself in your bedroom (story/characterStage.js). It writes what the 2D screen writes, plus the 3D
// look (avatar.look3d), so the city does not ask a second time.
import { useCallback, useEffect, useRef, useState } from "react";
import { createCharacterStage } from "../characterStage.js";
import { characterAvatar } from "../../life/lifeLook.js";
import { BUILDS, HAIR, HAIR_COLORS, SKIN, SHAPES, EYES, DEFAULT_LOOK, savedLook, saveLook } from "../../ui/customize.js";
import { newAvatar, familyForBody } from "../../../avatar/index.js";
import { starterWardrobe } from "../../../campaign/clothing.js";
import { drawNameByGender } from "../../../names.js";

export const keys = ["campaignCustomize"]; // eslint-disable-line react-refresh/only-export-components

const PRONOUNS = [["he", "he/him", "Male"], ["she", "she/her", "Female"], ["they", "they/them", "Non-binary"]];
const GENDER_TAG = { Male: "male", Female: "female", "Non-binary": "nonbinary" };
const INK = "#E8E6DD", RULE = "#3b423a", VIS = "#D4EE3C";
const button = { background: "#171a15", color: INK, border: `1px solid ${RULE}`, borderRadius: 4, font: "600 14px system-ui, sans-serif",
  padding: "8px 12px", minHeight: 38, cursor: "pointer" };
const field = { ...button, cursor: "text", flex: 1, minWidth: 0, font: "15px system-ui, sans-serif" };
const narrowQuery = "(max-width: 760px) and (orientation: portrait)";

function Row({ label, children }) {
  return (
    <div style={{ marginTop: 14 }}>
      <div style={{ font: "600 12px system-ui, sans-serif", letterSpacing: ".08em", color: "#9C9E93", marginBottom: 6 }}>{label}</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>{children}</div>
    </div>
  );
}

function Chips({ label, list, value, onPick, swatch }) {
  return (
    <Row label={label}>
      {list.map(([v, name]) => (
        <button key={v} type="button" aria-pressed={value === v} aria-label={swatch ? `${label} ${name}` : undefined} title={name} onClick={() => onPick(v)}
          style={swatch
            ? { width: 32, height: 32, borderRadius: 4, cursor: "pointer", background: swatch(v), border: `2px solid ${value === v ? VIS : "transparent"}`, outline: "1px solid #0006", outlineOffset: -3 }
            : { ...button, borderColor: value === v ? VIS : RULE }}>
          {swatch ? null : name}
        </button>
      ))}
    </Row>
  );
}

export default function Character({ g, setG }) {
  const canvasRef = useRef(null);
  const stage = useRef(null);
  const [ready, setReady] = useState(false);
  const [look, setLook] = useState(() => ({ ...DEFAULT_LOOK, ...(g.avatar?.look3d ?? savedLook() ?? {}) }));
  const [view, setView] = useState("body");

  useEffect(() => {
    let made = null, gone = false;
    try { made = createCharacterStage(canvasRef.current); } catch (e) { console.warn("3D character screen:", e); return undefined; }
    stage.current = made;
    made.ready.finally(() => { if (!gone) setReady(true); });
    return () => { gone = true; stage.current = null; made.dispose(); };
  }, []);
  useEffect(() => { stage.current?.setLook(look); }, [look]);
  useEffect(() => { stage.current?.view(view); }, [view]);

  const [narrow, setNarrow] = useState(() => !!globalThis.matchMedia?.(narrowQuery).matches);
  useEffect(() => {
    const m = globalThis.matchMedia?.(narrowQuery);
    const on = () => setNarrow(!!m?.matches);
    m?.addEventListener?.("change", on);
    return () => m?.removeEventListener?.("change", on);
  }, []);

  const set = useCallback((part) => setLook((l) => ({ ...l, ...part })), []);
  const first = g.playerFirst ?? "", last = g.playerLast ?? "";
  const canConfirm = !!(first.trim() && last.trim() && g.playerPronouns);
  const randomName = () => setG((s) => {
    const parts = drawNameByGender(GENDER_TAG[s.playerGender] ?? null).name.split(" ");
    return { ...s, playerFirst: parts[0], playerLast: parts.slice(1).join(" ") || parts[0] };
  });
  const confirm = () => {
    if (!canConfirm) return;
    saveLook(look);
    setG((s) => ({ ...s, playerFirst: first.trim(), playerLast: last.trim(),
      avatar: characterAvatar(s.avatar ?? newAvatar(), look, { familyForBody, starterWardrobe }), phase: "campaignWelcome" }));
  };

  return (
    <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: narrow ? "column" : "row", color: INK }}>
      <div style={{ position: "relative", flex: narrow ? "none" : 1, height: narrow ? "46%" : "100%", minWidth: 0 }}>
        <canvas ref={canvasRef} style={{ width: "100%", height: "100%", display: "block", outline: "none", touchAction: "none",
          opacity: ready ? 1 : 0, transition: "opacity 0.4s" }} />
        {!ready ? <div role="status" style={{ position: "absolute", left: 0, right: 0, top: "48%", textAlign: "center", font: "14px system-ui, sans-serif" }}>Loading your room...</div> : null}
        <button type="button" onClick={() => setG((s) => ({ ...s, phase: "lifePathPick" }))} style={{ ...button, position: "absolute", left: 12, top: 12 }}>Back</button>
        <div style={{ position: "absolute", left: 12, right: 12, bottom: 12, display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
          <button type="button" aria-pressed={view === "body"} onClick={() => setView("body")} style={{ ...button, borderColor: view === "body" ? VIS : RULE }}>Full body</button>
          <button type="button" aria-pressed={view === "face"} onClick={() => setView("face")} style={{ ...button, borderColor: view === "face" ? VIS : RULE }}>Face</button>
          <button type="button" onClick={() => stage.current?.turn()} style={button}>Turn around</button>
        </div>
      </div>
      <div style={{ width: narrow ? "100%" : "min(400px, 40%)", flex: narrow ? 1 : "none", minHeight: 0, overflowY: "auto", background: "#10130f",
        borderLeft: narrow ? "none" : `1px solid ${RULE}`, padding: "18px 20px 24px", boxSizing: "border-box" }}>
        <div style={{ font: "700 24px system-ui, sans-serif" }}>Who are you?</div>
        <div style={{ font: "14px/1.55 system-ui, sans-serif", color: "#A9AB9F", marginTop: 6 }}>
          Move-in day is close and the boxes are half packed. Nobody in Northwood knows you yet.
        </div>
        <Row label="NAME">
          <input aria-label="First name" placeholder="First" maxLength={24} value={first} onChange={(e) => setG((s) => ({ ...s, playerFirst: e.target.value }))} style={field} />
          <input aria-label="Last name" placeholder="Last" maxLength={24} value={last} onChange={(e) => setG((s) => ({ ...s, playerLast: e.target.value }))} style={field} />
          <button type="button" onClick={randomName} style={button}>Random</button>
        </Row>
        <Chips label="PRONOUNS" list={PRONOUNS} value={g.playerPronouns}
          onPick={(k) => setG((s) => ({ ...s, playerPronouns: k, playerGender: PRONOUNS.find((p) => p[0] === k)[2] }))} />
        <Chips label="BODY" list={BUILDS} value={look.body} onPick={(body) => set({ body })} />
        <Row label="SHAPE">
          {[["height", "Height", 0.94, 1.06], ...SHAPES.map(([k, name]) => [k, name, -1, 1])].map(([k, name, min, max]) => (
            <label key={k} style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", font: "14px system-ui, sans-serif" }}>
              <span style={{ width: 76, color: "#A9AB9F" }}>{name}</span>
              <input type="range" min={min} max={max} step={(max - min) / 40} value={k === "height" ? look.height : look.shapes[k] ?? 0}
                onChange={(e) => { const v = Number(e.target.value); set(k === "height" ? { height: v } : { shapes: { ...look.shapes, [k]: v } }); }}
                style={{ flex: 1, accentColor: VIS }} />
            </label>
          ))}
        </Row>
        <Chips label="SKIN" list={SKIN.map((v, i) => [v, `tone ${i + 1}`])} value={look.skin} onPick={(skin) => set({ skin })} swatch={(v) => (v === "#FFFFFF" ? "#F6E0D2" : v)} />
        <Chips label="HAIR" list={HAIR} value={look.hair} onPick={(hair) => set({ hair })} />
        <Chips label="HAIR COLOR" list={HAIR_COLORS.map((v, i) => [v, `color ${i + 1}`])} value={look.hairColor} onPick={(hairColor) => set({ hairColor })} swatch={(v) => v} />
        <Chips label="EYE COLOR" list={EYES.map((v, i) => [v, `color ${i + 1}`])} value={look.eyes} onPick={(eyes) => set({ eyes })} swatch={(v) => v} />
        <button type="button" disabled={!canConfirm} onClick={confirm}
          style={{ ...button, width: "100%", marginTop: 22, minHeight: 46, background: canConfirm ? VIS : "#171a15", color: canConfirm ? "#14170f" : "#6d7268",
            borderColor: canConfirm ? VIS : RULE, cursor: canConfirm ? "pointer" : "default" }}>
          This is me
        </button>
        {!canConfirm ? <div style={{ font: "13px system-ui, sans-serif", color: "#9C9E93", marginTop: 8 }}>Pick a name and pronouns to continue.</div> : null}
      </div>
    </div>
  );
}
