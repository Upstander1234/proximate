// Plays one or more lectures (education/lectures.js): slides, then the quiz with explanations, then (roleplay
// lectures) a patient interview. Calls onDone({ score, quizRight, quizTotal, keysAsked, keysTotal }) at the end, score
// 0..1. Used by the study tab's Lectures section and by Zero-To-Hero class sessions (campaign/LifeHub.jsx).
import { useMemo, useState } from "react";
import { C, MONO } from "../theme.js";
import { roleplayCases } from "./lectures.js";

const box = { background: "rgba(11,15,18,0.92)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 8, padding: "20px 24px" };
const btn = { background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.15)", borderRadius: 6, color: C.text, padding: "10px 14px", cursor: "pointer", textAlign: "left", fontSize: 14 };
const ASK_LIMIT = 15; // questions you get in an interview

function Roleplay({ lecture, pickCase, onDone }) {
  const cases = roleplayCases(lecture.roleplay?.set);
  const c = cases[pickCase % Math.max(1, cases.length)];
  const [asked, setAsked] = useState([]);   // [sectionIndex, qaIndex]
  const [open, setOpen] = useState(0);
  if (!c) return null;
  const keysTotal = c.sections.reduce((n, s) => n + s.qa.filter((q) => q.key).length, 0);
  const keysAsked = asked.filter(([s, i]) => c.sections[s].qa[i].key).length;
  const left = ASK_LIMIT - asked.length;
  const last = asked.at(-1);
  return (
    <div>
      <div style={{ fontSize: 13, color: C.dim, marginBottom: 8 }}>
        Your patient: <b style={{ color: C.text }}>{c.name}</b>, {c.age}. {c.visit}. Questions left: <b style={{ color: left < 4 ? C.amber : C.text }}>{left}</b>
      </div>
      {last && <div style={{ ...box, padding: "12px 16px", marginBottom: 12 }}>
        <div style={{ fontSize: 13, color: C.hr }}>You: {c.sections[last[0]].qa[last[1]].q}</div>
        <div style={{ fontSize: 15, marginTop: 4 }}>{c.name.split(" ")[0]}: {c.sections[last[0]].qa[last[1]].a}</div>
      </div>}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
        {c.sections.map((s, i) => <button key={i} onClick={() => setOpen(i)} style={{ ...btn, padding: "4px 10px", fontSize: 12, background: open === i ? "rgba(255,255,255,0.16)" : btn.background }}>{s.title}</button>)}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 260, overflow: "auto" }}>
        {c.sections[open].qa.map((qa, i) => {
          const done = asked.some(([s, k]) => s === open && k === i);
          return <button key={i} disabled={done || left <= 0} onClick={() => setAsked([...asked, [open, i]])} style={{ ...btn, opacity: done ? 0.45 : 1 }}>{qa.q}</button>;
        })}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 12 }}>
        <span style={{ fontFamily: MONO, fontSize: 11, color: C.faint }}>Key history questions asked: {keysAsked}</span>
        <button onClick={() => onDone({ keysAsked, keysTotal: Math.min(keysTotal, ASK_LIMIT) })} style={{ ...btn, background: C.blue, color: "#fff" }}>
          {left <= 0 ? "Finish the interview" : "End the interview"}
        </button>
      </div>
    </div>
  );
}

export default function LecturePlayer({ lectures, onDone, onClose, caseSeed = 0, speaker }) {
  // the flat list of steps: every slide, every quiz question, the roleplay, the summary
  const steps = useMemo(() => {
    const s = [];
    lectures.forEach((l, li) => {
      l.slides.forEach((sl, i) => s.push({ kind: "slide", li, sl, n: i + 1, of: l.slides.length }));
      if (l.kind === "roleplay") s.push({ kind: "roleplay", li });
      l.quiz.forEach((q, i) => s.push({ kind: "quiz", li, q, n: i + 1, of: l.quiz.length }));
    });
    s.push({ kind: "end" });
    return s;
  }, [lectures]);
  const [at, setAt] = useState(0);
  const [pick, setPick] = useState(null);
  const [right, setRight] = useState(0);
  const [rp, setRp] = useState(null);
  const step = steps[at];
  const quizTotal = steps.filter((x) => x.kind === "quiz").length;
  const next = () => { setPick(null); setAt(at + 1); };
  const score = () => {
    const parts = [];
    if (quizTotal) parts.push(right / quizTotal);
    if (rp) parts.push(Math.min(1, rp.keysAsked / Math.max(1, rp.keysTotal)));
    return parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : 1;
  };
  const L = step.li != null ? lectures[step.li] : null;
  return (
    <div data-testid="lecture" style={{ ...box, maxWidth: 880, margin: "0 auto", color: C.text }}>
      {L && <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: ".16em", color: C.amber, marginBottom: 6 }}>
        {L.category.toUpperCase()} · {L.title.toUpperCase()}{speaker ? ` · ${speaker.toUpperCase()}` : ""}</div>}
      {step.kind === "slide" && <>
        <div style={{ fontSize: 22, fontWeight: 600, marginBottom: 12 }}>{step.sl.title}</div>
        <ul style={{ margin: 0, paddingLeft: 20, lineHeight: 1.65, fontSize: 15 }}>{step.sl.points.map((p, i) => <li key={i} style={{ marginBottom: 6 }}>{p}</li>)}</ul>
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 16 }}>
          <span style={{ fontFamily: MONO, fontSize: 11, color: C.faint }}>Slide {step.n} of {step.of}</span>
          <div style={{ display: "flex", gap: 8 }}>
            {at > 0 && steps[at - 1].kind === "slide" && <button onClick={() => setAt(at - 1)} style={btn}>◂ Back</button>}
            <button onClick={next} style={{ ...btn, background: C.blue, color: "#fff" }}>Next ▸</button>
          </div>
        </div>
      </>}
      {step.kind === "quiz" && <>
        <div style={{ fontFamily: MONO, fontSize: 11, color: C.faint, marginBottom: 6 }}>Check your understanding · {step.n} of {step.of}</div>
        <div style={{ fontSize: 17, marginBottom: 12 }}>{step.q.q}</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {step.q.choices.map((c, i) => {
            const shown = pick != null, good = i === step.q.answer;
            return <button key={i} disabled={shown} onClick={() => { setPick(i); if (good) setRight(right + 1); }}
              style={{ ...btn, borderColor: shown && good ? C.hr : shown && i === pick ? C.red : btn.border }}>{c}</button>;
          })}
        </div>
        {pick != null && <div style={{ marginTop: 12, fontSize: 14, color: pick === step.q.answer ? C.hr : C.amber }}>
          {pick === step.q.answer ? "Correct. " : "Not quite. "}<span style={{ color: C.dim }}>{step.q.why}</span>
          <div style={{ textAlign: "right", marginTop: 10 }}><button onClick={next} style={{ ...btn, background: C.blue, color: "#fff" }}>Next ▸</button></div>
        </div>}
      </>}
      {step.kind === "roleplay" && <Roleplay lecture={L} pickCase={caseSeed} onDone={(r) => { setRp(r); next(); }} />}
      {step.kind === "end" && <>
        <div style={{ fontSize: 20, fontWeight: 600, marginBottom: 8 }}>Class is over</div>
        {quizTotal > 0 && <div style={{ fontSize: 15 }}>Quiz: {right} of {quizTotal} correct.</div>}
        {rp && <div style={{ fontSize: 15 }}>Interview: you asked {rp.keysAsked} of the key history questions.</div>}
        <div style={{ marginTop: 10, color: C.dim, fontSize: 14 }}>Key takeaways</div>
        <ul style={{ margin: "4px 0 0", paddingLeft: 20, fontSize: 14, lineHeight: 1.6 }}>{lectures.flatMap((l) => l.keyTakeaways).map((t, i) => <li key={i}>{t}</li>)}</ul>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16 }}>
          {onClose && <button onClick={onClose} style={btn}>Close</button>}
          <button onClick={() => onDone({ score: score(), quizRight: right, quizTotal, ...(rp || {}) })} style={{ ...btn, background: C.blue, color: "#fff" }}>Done ▸</button>
        </div>
      </>}
    </div>
  );
}
