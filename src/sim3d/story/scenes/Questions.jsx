// The last of character creation, in your bedroom the night before you move: four questions about
// yourself, what they add up to, and how hard the world will be on you. The camera turns to what each
// is about (story/roomStage.js). The rules are the 2D screens' own (campaign/zthStart.js).
import { useEffect, useRef, useState } from "react";
import { createRoomStage } from "../roomStage.js";
import { beginReflection, answerReflection, beginOpenWeek } from "../../../campaign/zthStart.js";
import { REFLECTION_PROMPTS, shuffled } from "../../../campaign/core.js";
import { DIFFICULTIES, setDifficulty } from "../../../campaign/content/difficulty.js";

export const keys = ["campaignWelcome", "campaignReflection", "campaignStatsReveal", "lifeDifficulty"]; // eslint-disable-line react-refresh/only-export-components

const INK = "#E8E6DD", RULE = "#3b423a", VIS = "#D4EE3C", DIM = "#A9AB9F";
const choice = { background: "#171a15", color: INK, border: `1px solid ${RULE}`, borderRadius: 4, font: "500 15px/1.45 system-ui, sans-serif",
  padding: "11px 14px", minHeight: 44, cursor: "pointer", textAlign: "left" };
const go = { ...choice, background: VIS, color: "#14170f", borderColor: VIS, font: "700 15px system-ui, sans-serif", textAlign: "center", marginTop: 14, width: "100%" };
const grid = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(270px, 1fr))", gap: 8, marginTop: 12 };
const small = { font: "600 12px system-ui, sans-serif", letterSpacing: ".08em", color: "#9C9E93" };
const big = { font: "700 20px/1.35 system-ui, sans-serif", marginTop: 4 };

const viewFor = (g) => (g.phase === "campaignReflection" ? g.reflectionStep
  : g.phase === "campaignStatsReveal" ? "result" : g.phase === "lifeDifficulty" ? "difficulty" : "room");

export default function Questions({ g, setG }) {
  const canvasRef = useRef(null);
  const stage = useRef(null);
  const panelRef = useRef(null);
  const [ready, setReady] = useState(false);
  const view = viewFor(g);
  const firstView = useRef(view);

  useEffect(() => {
    let made = null, gone = false;
    try { made = createRoomStage(canvasRef.current, firstView.current); } catch (e) { console.warn("3D bedroom:", e); return undefined; }
    stage.current = made;
    made.ready.finally(() => { if (!gone) setReady(true); });
    return () => { gone = true; stage.current = null; made.dispose(); };
  }, []);
  useEffect(() => { stage.current?.view(view); }, [view]);
  // A new question starts at the top of the panel.
  useEffect(() => { panelRef.current?.scrollTo?.(0, 0); }, [view]);

  const index = Math.max(0, REFLECTION_PROMPTS.findIndex((p) => p.id === g.reflectionStep));
  const prompt = REFLECTION_PROMPTS[index];
  const options = shuffled(prompt.options, `${g.saveId}:${prompt.id}`);

  // Keys 1 to 4 answer.
  useEffect(() => {
    if (g.phase !== "campaignReflection") return undefined;
    const onKey = (e) => {
      const n = ["Digit1", "Digit2", "Digit3", "Digit4"].indexOf(e.code);
      const p = REFLECTION_PROMPTS.find((x) => x.id === g.reflectionStep);
      if (n < 0 || e.repeat || !p) return;
      e.preventDefault();
      const opt = shuffled(p.options, `${g.saveId}:${p.id}`)[n];
      if (opt) setG((s) => (s.reflectionStep === p.id ? answerReflection(s, opt) : s));
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [g.phase, g.reflectionStep, g.saveId, setG]);

  let content;
  if (g.phase === "campaignReflection") {
    content = (
      <>
        <div style={small}>ABOUT YOU, {index + 1} OF {REFLECTION_PROMPTS.length}</div>
        <div style={big}>{prompt.scene}</div>
        <div style={grid}>
          {options.map((o, i) => (
            <button key={o.label} type="button" style={choice} onClick={() => setG((s) => (s.reflectionStep === prompt.id ? answerReflection(s, o) : s))}>
              <span style={{ color: VIS, marginRight: 8 }}>{i + 1}</span>{o.label}
              {o.flavor ? <div style={{ fontSize: 13, color: DIM, marginTop: 4 }}>{o.flavor}</div> : null}
            </button>
          ))}
        </div>
      </>
    );
  } else if (g.phase === "campaignStatsReveal") {
    content = (
      <>
        <div style={big}>You look around the room one more time, a little more sure of who you are.</div>
        <div style={grid}>
          {[["Fitness", g.fitness], ["Confidence", g.confidence], ["Knowledge", g.knowledge], ["Ambition", g.ambition]].map(([label, value]) => (
            <div key={label} style={{ ...choice, cursor: "default", display: "flex", justifyContent: "space-between" }}>
              <span>{label}</span><strong style={{ color: VIS }}>{value}</strong>
            </div>
          ))}
        </div>
        <button type="button" style={go} onClick={() => setG((s) => beginOpenWeek(s))}>Continue</button>
      </>
    );
  } else if (g.phase === "lifeDifficulty") {
    content = (
      <>
        <div style={big}>How hard is the world on you?</div>
        <div style={{ font: "14px system-ui, sans-serif", color: DIM, marginTop: 4 }}>This cannot be changed once the first day passes.</div>
        <div style={grid}>
          {Object.values(DIFFICULTIES).map((d) => (
            <button key={d.id} type="button" style={choice} onClick={() => setG((s) => ({ ...setDifficulty(s, d.id), phase: "life" }))}>
              <strong>{d.name}</strong>
              <div style={{ fontSize: 13, color: DIM, marginTop: 4 }}>{d.desc}</div>
            </button>
          ))}
        </div>
      </>
    );
  } else {
    content = (
      <>
        <div style={big}>Last night at home{g.playerFirst ? `, ${g.playerFirst}` : ""}.</div>
        <div style={{ font: "15px/1.55 system-ui, sans-serif", color: DIM, marginTop: 6 }}>
          Tomorrow you move to Northwood. Before you sleep, four questions about who you have been so far.
        </div>
        <button type="button" style={go} onClick={() => setG((s) => beginReflection(s))}>Continue</button>
      </>
    );
  }

  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", color: INK }}>
      <canvas ref={canvasRef} style={{ width: "100%", height: "100%", display: "block", outline: "none",
        opacity: ready ? 1 : 0, transition: "opacity 0.4s" }} />
      {g.phase === "campaignWelcome" ? (
        <button type="button" onClick={() => setG((s) => ({ ...s, phase: "campaignCustomize" }))}
          style={{ ...choice, position: "absolute", left: 12, top: 12, textAlign: "center" }}>Back</button>
      ) : null}
      <div ref={panelRef} style={{ position: "absolute", left: "50%", bottom: 12, transform: "translateX(-50%)", width: "min(760px, calc(100% - 24px))",
        maxHeight: "min(66%, 520px)", overflowY: "auto", background: "#0E100Eee", border: `1px solid ${RULE}`, borderRadius: 6,
        padding: "16px 18px 18px", boxSizing: "border-box" }}>
        {content}
      </div>
    </div>
  );
}
