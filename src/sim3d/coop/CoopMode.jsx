// CoopMode: two players, one 3D call. One hosts and picks up the call, the other joins as the
// partner. Both go through the same relay and room code as the 2D co-op (../../coop.js,
// server/coopServer.mjs). The pairing is coop/session.js, the in-call half is coop/seat.js.
import { useEffect, useRef, useState } from "react";
import { startCall3d } from "../game/call3d.js";
import { PLAYABLE, loadScenario } from "../call/scenario3d.js";
import { savedPartnerId } from "../../call/partnerRoster.js";
import { randomRoomCode } from "../../coop.js";
import { openCustomizer, savedLook } from "../ui/customize.js";
import { createCoopSession } from "./session.js";

const KEY = "proximate_coop";
const saved = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } };
// The page served by `npm run dev` on the host's computer: the relay is on that same computer.
const defaultUrl = () => import.meta.env.VITE_COOP_RELAY_URL || `ws://${location.hostname || "localhost"}:8787`;

const field = "px-home-card w-full p-3 text-[16px] text-[#E8E6DD] bg-transparent";

export default function CoopMode({ onBack }) {
  const [name, setName] = useState(() => saved().name ?? "");
  const [url, setUrl] = useState(() => saved().url ?? defaultUrl());
  const [room, setRoom] = useState("");
  const [session, setSession] = useState(null);
  const [call, setCall] = useState(null); // the call to run: { params, patientName }
  const [note, setNote] = useState("");
  const [, redraw] = useState(0);
  const inCall = useRef(null);            // what the host tells a guest who asks: the running call
  useEffect(() => { inCall.current = call; }, [call]);

  useEffect(() => {
    if (!session) return;
    const offChange = session.onChange(() => {
      redraw((n) => n + 1);
      // The guest has nothing to play without the host.
      if (session.role === "guest" && !session.peer && inCall.current) { inCall.current = null; setCall(null); setNote("The host left."); session.seek(true); }
    });
    const offMessage = session.onMessage((msg) => {
      if (session.role === "host" && msg.k === "hello" && inCall.current) session.send("call", inCall.current);
      if (session.role === "guest" && msg.k === "call" && !inCall.current) {
        const next = { params: msg.params, patientName: msg.patientName };
        inCall.current = next; setNote(""); setCall(next);
      }
      if (session.role === "guest" && msg.k === "end") { inCall.current = null; setCall(null); setNote("The call is over. Waiting for the host to start another."); session.seek(true); }
    });
    return () => { offChange(); offMessage(); };
  }, [session]);
  useEffect(() => () => session?.close(), [session]);

  function connect(role) {
    const code = (room || (role === "host" ? randomRoomCode() : "")).trim().toUpperCase();
    if (!code) { setNote("Type the room code your host gave you."); return; }
    try { localStorage.setItem(KEY, JSON.stringify({ name, url })); } catch { /* storage unavailable */ }
    setRoom(code); setNote("");
    setSession(createCoopSession({ url: url.trim(), room: code, name: name.trim() || "Partner", role }));
  }
  const leave = () => { setSession(null); setCall(null); };

  function start() {
    const scen = PLAYABLE[Math.floor(Math.random() * PLAYABLE.length)];
    const patientName = loadScenario(scen).name;
    const params = { scen, seed: String(Math.floor(Math.random() * 1e6)), partner: savedPartnerId() };
    const next = { params, patientName };
    inCall.current = next; setCall(next);
    session.send("call", next);
  }

  if (call && session) {
    return <CoopCall key={call.params.seed} session={session} call={call} onLeave={() => {
      inCall.current = null; setCall(null);
      if (session.role === "host") session.send("end");
      else leave();
    }} />;
  }

  const host = session?.role === "host";
  const problem = session?.status === "error"
    ? "Could not reach the relay. Run npm run coop-server on the host's computer and check the address. A secure (https) page needs a wss:// address."
    : session?.status === "full" ? "That room already has two players." : "";
  return (
    <div className="px-home min-h-screen w-full px-6 sm:px-12 py-8">
      <div className="max-w-xl">
        <button onClick={() => (session ? leave() : onBack())} className="px-home-link mb-6">Back</button>
        <h1 className="px-study-head mb-4">Co-op: two players, one call</h1>
        {!session ? (
          <>
            <p className="text-[15px] leading-relaxed text-[#A9AB9F] mb-4">
              One of you hosts, the other joins as the partner. Both use the same relay address and room code.
              On the same Wi-Fi, the host runs <code>npm run dev</code> and <code>npm run coop-server</code>, and
              the partner opens the host's network address.
            </p>
            <div className="flex flex-col gap-3">
              <input className={field} value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" aria-label="Your name" maxLength={24} />
              <input className={field} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="ws://address:8787" aria-label="Relay address" />
              <input className={field} value={room} onChange={(e) => setRoom(e.target.value.toUpperCase())} placeholder="Room code (leave empty to make one)" aria-label="Room code" />
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <button className="px-cta px-cta-go" onClick={() => connect("host")}>Host</button>
              <button className="px-cta" onClick={() => connect("guest")}>Join as partner</button>
            </div>
          </>
        ) : (
          <>
            <div className="px-home-card p-4">
              <div className="font-semibold text-[#E8E6DD]">Room {session.room}</div>
              <div className="text-[14px] text-[#A9AB9F] mt-1">
                {session.status === "connecting" ? "Connecting..."
                  : session.peer ? `${session.peer.name} is here.`
                  : problem ? "Not connected."
                  : host ? "Waiting for your partner to join with this room code." : "Looking for the host..."}
              </div>
            </div>
            {host && session.peer ? <button className="px-cta px-cta-go mt-4" onClick={start}>Start the call</button> : null}
            {!host && session.peer ? <p className="px-tag mt-4">Waiting for the host to start.</p> : null}
          </>
        )}
        {problem || note ? <p className="mt-4 text-[14px] text-[#E8B4A0]" role="status">{problem || note}</p> : null}
      </div>
    </div>
  );
}

function CoopCall({ session, call, onLeave }) {
  const canvasRef = useRef(null), hudRef = useRef(null), leaveRef = useRef(onLeave);
  const [error, setError] = useState(null);
  const [ready, setReady] = useState(false);
  useEffect(() => { leaveRef.current = onLeave; }, [onLeave]);

  useEffect(() => {
    let disposed = false, handle = null;
    const guest = session.role === "guest";
    // The guest's call never tones out by itself: it goes when the host's does.
    const params = guest ? { ...call.params, dispatch: "1e9" } : call.params;
    (savedLook() ? Promise.resolve() : openCustomizer())
      .then(() => (disposed ? null : startCall3d({
        params, canvas: canvasRef.current, hud: hudRef.current,
        coop: { session, role: session.role, patientName: call.patientName },
        // Called from inside the call's own frame, so the call is thrown away on the next tick.
        onLeave: () => { const h = handle; handle = null; setTimeout(() => { h?.dispose(); leaveRef.current(); }, 0); },
      })))
      .then((h) => {
        if (!h) return;
        if (disposed) h.dispose();
        else { handle = h; setReady(true); }
      })
      .catch((e) => { if (!disposed) setError(e.message ?? String(e)); });
    return () => { disposed = true; handle?.dispose(); };
  }, [session, call]);

  return (
    <div style={{ position: "fixed", inset: 0, background: "#0E100E" }}>
      <canvas ref={canvasRef} style={{ width: "100%", height: "100%", display: "block", outline: "none" }} />
      <div ref={hudRef} data-call-hud="" style={{ position: "fixed", left: 12, bottom: 12, color: "#E8E6DD", font: "500 12px/1.4 'IBM Plex Mono', ui-monospace, monospace", background: "#0E100Ecc", borderRadius: 3, padding: "6px 10px", pointerEvents: "none", display: "none" }} />
      {ready ? (
        <div style={{ position: "fixed", left: "50%", top: "50%", width: 6, height: 6, margin: -3, borderRadius: 3, background: "#fffc", boxShadow: "0 0 0 1px #0008", pointerEvents: "none" }} />
      ) : (
        <div style={{ position: "fixed", left: 12, bottom: 40, color: "#E8E6DD", font: "500 12px/1.4 'IBM Plex Mono', ui-monospace, monospace", background: "#0E100Ecc", borderRadius: 3, padding: "6px 10px" }}>
          {error ? `3D failed to start: ${error}` : "Loading the scene..."}
        </div>
      )}
      {error ? (
        <button type="button" onClick={() => leaveRef.current()} style={{ position: "fixed", left: "50%", top: "50%", transform: "translate(-50%, -50%)", padding: "10px 18px", font: "15px system-ui, sans-serif", color: "#e8f2f5", background: "#1c2a33", border: "1px solid #3b5562", borderRadius: 8, cursor: "pointer" }}>Back</button>
      ) : null}
    </div>
  );
}
