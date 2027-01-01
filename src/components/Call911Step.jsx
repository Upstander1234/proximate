// Call911Step.jsx: the 911 call step in the diner cardiac arrest (story mode).
// Dial 9-1-1, give the dispatcher the one thing that matters, then put the
// phone on speaker. No timer, no failure: wrong answers get a plain correction.
import { useState } from "react";
import { C } from "../theme.js";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"];

export default function Call911Step({ onDone }) {
  const [dial, setDial] = useState("");
  const [stage, setStage] = useState("dial");   // dial -> report -> speaker -> done
  const [note, setNote] = useState("");

  const press = (k) => {
    if (stage !== "dial") return;
    if (dial.length >= 3) return;
    const next = dial + k;
    setDial(next);
    if (next.length === 3) {
      if (next === "911") { setStage("report"); setNote("911. What is your emergency?"); }
      else { setNote("That is not 911. Clear it and dial again."); setDial(""); }
    }
  };
  const report = (ok) => {
    if (!ok) { setNote("Say what you see: he collapsed and is not breathing."); return; }
    setStage("speaker");
    setNote("Dispatch is sending the ambulance. Put the phone on speaker.");
  };

  return (
    <div style={{ position: "fixed", inset: 0, background: "#000C", zIndex: 220, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ background: C.panel || "#141A1F", border: `1px solid ${C.line}`, borderRadius: 8, padding: 20, width: "min(420px,92vw)", color: C.text }}>
        <div style={{ fontSize: 14, color: C.amber, marginBottom: 10 }}>Call 911</div>
        <div style={{ fontFamily: "ui-monospace,monospace", fontSize: 22, padding: "10px 12px", borderRadius: 6, background: "#0B0F12", border: `1px solid ${C.line}`, marginBottom: 10 }}>
          {stage === "dial" ? (dial || "___") : "911"}
        </div>
        {stage === "dial" && (
          <>
            <div style={{ fontSize: 13, color: C.dim, marginBottom: 10 }}>Dial 911.</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
              {KEYS.map((k) => (
                <button key={k} type="button" onClick={() => press(k)}
                  style={{ padding: "12px 0", borderRadius: 6, border: `1px solid ${C.line}`, background: "#1A242B", color: C.text, fontSize: 16, cursor: "pointer" }}>{k}</button>
              ))}
            </div>
            {note && <div style={{ fontSize: 12, color: note.startsWith("That is not") ? C.red : C.dim, marginTop: 10 }}>{note}</div>}
          </>
        )}
        {stage === "report" && (
          <>
            <div style={{ fontSize: 14, marginBottom: 10 }}>{note}</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <button type="button" onClick={() => report(true)} style={{ ...BTN }}>A man collapsed and is not breathing</button>
              <button type="button" onClick={() => report(false)} style={{ ...BTN }}>He fainted, he will be fine</button>
              <button type="button" onClick={() => report(false)} style={{ ...BTN }}>I do not know</button>
            </div>
          </>
        )}
        {stage === "speaker" && (
          <>
            <div style={{ fontSize: 14, marginBottom: 10 }}>{note}</div>
            <button type="button" onClick={onDone} style={{ ...BTN, width: "100%" }}>Put it on speaker</button>
          </>
        )}
      </div>
    </div>
  );
}

const BTN = { padding: "10px 12px", borderRadius: 6, border: `1px solid ${C.line}`, background: "#1A242B", color: C.text, fontSize: 14, cursor: "pointer", textAlign: "left" };
