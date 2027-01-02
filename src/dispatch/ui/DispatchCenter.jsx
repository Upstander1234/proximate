// DispatchCenter.jsx: the playable communications center, opened from the start menu. A 3D room
// (room3d.js) with the dispatcher's workstation over it: phone and interview, incident records,
// the live map, the unit roster and the radio, all on one dispatch shift (../session.js).
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import "./dispatch.css";
import { createDispatchSession } from "../session.js";
import { loadShift, keepShift, dropShift } from "../store.js";
import { createSettings } from "../../sim3d/ui/settings.js";
import MapPanel from "./MapPanel.jsx";
import { prepareMap } from "./mapView.js";
import { viewOf, clockText } from "./view.js";
import { createRinger } from "./ringer.js";
import { CallQueue, CallTalk, IncidentList, IncidentRecord, UnitRoster, RadioPanel } from "./panels.jsx";
import { planDeskCall3d, deskOutcomePatch, deskOutcomeText } from "../deskCall3d.js";

const DeskCall3d = lazy(() => import("./DeskCall3d.jsx"));
import MciPanel from "./MciPanel.jsx";
import ReferenceCards from "./ReferenceCards.jsx";
import FireCommandPanel from "./FireCommandPanel.jsx";
import PoliceBoard from "./PoliceBoard.jsx";

const SPEEDS = [0, 1, 4];
const KEEP_EVERY_MS = 5000; // how often a running shift is saved

/** The building nearest a phone ping, as a suggestion the dispatcher still has to confirm. */
function nearestAddress(dispatch, ali) {
  if (!ali) return null;
  let best = null, bd = Math.max(150, ali.accuracyM * 2);
  for (const b of dispatch.map.buildings) {
    if (!b.pos || !b.name) continue;
    const d = Math.hypot(b.pos.x - ali.x, b.pos.y - ali.y);
    if (d < bd) { bd = d; best = b.id; }
  }
  return best ? dispatch.placeOf(best) : null;
}

export default function DispatchCenter({ onExit }) {
  const canvas = useRef(null), room = useRef(null), painters = useRef(null), sim = useRef({ t: 0, last: 0, speed: 1, painted: 0 });
  const input = useRef(null), form = useRef(null), seatedRef = useRef(false), viewRef = useRef(null);
  const [saved] = useState(loadShift);
  const [choice, setChoice] = useState(saved ? null : "new"); // "new" | "resume" | null until picked
  const [shift, setShift] = useState(null);
  const [view, setView] = useState(null);
  const [seated, setSeated] = useState(false);
  const [selected, setSelected] = useState(null);
  const [focus, setFocus] = useState(null);
  const [speed, setSpeed] = useState(1);
  const [note, setNote] = useState("");
  const [desk3d, setDesk3d] = useState(null); // { incidentId, plan } while a desk call is open in 3D
  const desk3dRef = useRef(false);
  const [mciOpen, setMciOpen] = useState(false); // the major incident desk (MciPanel.jsx) is up
  const mciOpenRef = useRef(false); // read by the key handler below
  const [cmdOpen, setCmdOpen] = useState(false); // the fireground command board (FireCommandPanel.jsx) is up
  const cmdOpenRef = useRef(false);
  const [policeOpen, setPoliceOpen] = useState(false); // the police status board (PoliceBoard.jsx) is up
  const policeOpenRef = useRef(false);
  const showMci = (open) => { mciOpenRef.current = open; setMciOpen(open); };
  const showCmd = (open) => {
    cmdOpenRef.current = open; setCmdOpen(open);
    if (open) { mciOpenRef.current = false; setMciOpen(false); policeOpenRef.current = false; setPoliceOpen(false); }
  };
  const showPolice = (open) => {
    policeOpenRef.current = open; setPoliceOpen(open);
    if (open) { mciOpenRef.current = false; setMciOpen(false); cmdOpenRef.current = false; setCmdOpen(false); }
  };
  const [roomError, setRoomError] = useState("");
  const [refOpen, setRefOpen] = useState(false); // the read-only protocol and drug cards panel

  // One shift for as long as the screen is up. Building the city takes a moment, so it waits a tick.
  // It is saved as it goes, when the tab is closed and on the way out.
  useEffect(() => {
    if (!choice) return;
    let session = null, every = null;
    const keep = () => { if (session && !keepShift(session)) setNote("This browser could not save the shift."); };
    const id = setTimeout(() => {
      try {
        session = createDispatchSession({ saved: choice === "resume" ? saved : null });
        if (choice === "resume") {
          // Paused, so nothing moves before the player is ready.
          sim.current.t = session.dispatch.time; sim.current.speed = 0;
          setSpeed(0); setNote("Shift resumed and paused.");
        }
      } catch (e) {
        console.warn(`dispatch: could not resume: ${e.message}`);
        dropShift(); setNote("The saved shift could not be opened, so this is a new one.");
        session = createDispatchSession();
      }
      setShift(session);
      every = setInterval(keep, KEEP_EVERY_MS);
    }, 30);
    addEventListener("pagehide", keep);
    return () => { clearTimeout(id); clearInterval(every); removeEventListener("pagehide", keep); keep(); session?.dispose(); };
  }, [choice, saved]);

  const read = (dispatch) => {
    const v = viewOf(dispatch);
    v.startHour = dispatch.hourAt(0);
    v.weather = dispatch.weather;
    v.nameOf = (b) => dispatch.placeOf(b)?.name ?? b ?? "";
    viewRef.current = v;
    setView(v);
    return v;
  };

  useEffect(() => {
    if (!shift) return;
    const ringer = createRinger(), settings = createSettings(), s = sim.current;
    const alarm = { ctx: null, next: 0 };
    const soundMayday = (fire, now) => {
      if (!fire) { alarm.next = 0; return; }
      if (!alarm.ctx) {
        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) alarm.ctx = new AC();
        } catch { alarm.ctx = null; }
      }
      if (!alarm.ctx || now < alarm.next) return;
      alarm.next = now + 1100;
      try {
        if (alarm.ctx.state === "suspended") alarm.ctx.resume().catch(() => {});
        const t0 = alarm.ctx.currentTime;
        for (let i = 0; i < 2; i++) {
          const o = alarm.ctx.createOscillator(), g = alarm.ctx.createGain();
          o.type = "square"; o.frequency.value = i ? 620 : 880;
          g.gain.setValueAtTime(0.0001, t0 + i * 0.4);
          g.gain.exponentialRampToValueAtTime(0.08, t0 + i * 0.4 + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.4 + 0.32);
          o.connect(g); g.connect(alarm.ctx.destination);
          o.start(t0 + i * 0.4); o.stop(t0 + i * 0.4 + 0.34);
        }
      } catch { /* audio is optional */ }
    };
    s.last = performance.now();
    const tick = () => {
      const now = performance.now();
      s.t += Math.min(1, (now - s.last) / 1000) * s.speed; s.last = now;
      if (!desk3dRef.current) shift.step(s.t);
      const v = read(shift.dispatch);
      ringer.tick(s.speed > 0 && v.live.some((c) => c.state === "ringing"), settings.get().masterVolume);
      soundMayday(shift.fireground?.fireAlarm?.(), now);
      if (!seatedRef.current && room.current && now - s.painted > 450) { s.painted = now; room.current.paint(painters.current.paint(v)); }
    };
    const id = setInterval(tick, 200);
    tick();
    return () => { clearInterval(id); ringer.dispose(); try { alarm.ctx?.close?.(); } catch { /* ignore */ } };
  }, [shift]);

  useEffect(() => { sim.current.speed = speed; }, [speed]);

  // Dev builds only: the browser check (tools/browser/verifyDispatchSlice.mjs) reads the shift and runs it faster.
  useEffect(() => {
    if (!import.meta.env.DEV || !shift) return;
    window.__dispatch = { shift, speed: setSpeed };
    return () => { delete window.__dispatch; };
  }, [shift]);

  useEffect(() => {
    if (!shift) return;
    let gone = false, made = null;
    Promise.all([import("./room3d.js"), import("./screens.js")])
      .then(([r, s]) => {
        painters.current = s.createScreenPainters(shift.dispatch.map, shift.dispatch.hourAt(0));
        return r.createDispatchRoom(canvas.current, { onPick: () => setSeated(true) });
      })
      .then((h) => {
        if (gone) { h.dispose(); return; }
        made = room.current = h;
        h.setRunning(!seatedRef.current);
      })
      // Without the room (no WebGL) the workstation still runs.
      .catch((e) => { if (!gone) { setRoomError(e.message ?? String(e)); setSeated(true); } });
    return () => { gone = true; made?.dispose(); room.current = null; };
  }, [shift]);

  useEffect(() => {
    seatedRef.current = seated;
    const r = room.current;
    if (!r) return;
    if (!seated && viewRef.current) { r.faceFront(); r.paint(painters.current.paint(viewRef.current)); }
    r.setRunning(!seated);
  }, [seated]);

  const prepared = useMemo(() => (shift ? prepareMap(shift.dispatch.map) : null), [shift]);

  // What the panels are about: the picked thing, else the line being talked on, else the oldest.
  const picked = view && selected ? selected : null;
  const call = view ? view.calls.find((c) => picked?.kind === "call" && c.id === picked.id)
    ?? view.live.find((c) => c.state === "active") ?? view.live[0] ?? null : null;
  const incident = view ? view.incidents.find((i) => (picked?.kind === "incident" ? i.id === picked.id : i.id === call?.incident)) ?? null : null;

  /** Run a change on the core, show what it refused, and redraw at once. */
  const act = (fn) => {
    try { fn(); setNote(""); } catch (e) { setNote(e.message ?? String(e)); }
    read(shift.dispatch);
  };
  const look = (p, key) => { if (p && p.x != null) setFocus({ x: p.x, y: p.y, key: `${key} ${performance.now()}` }); };
  const select = (sel) => {
    if (sel.kind === "facility") { const f = prepared.facilities.find((x) => x.id === sel.id); setNote(f?.name ?? ""); return; }
    setSelected(sel);
    if (sel.kind === "incident") look(viewRef.current.incidents.find((i) => i.id === sel.id), sel.id);
    if (sel.kind === "unit") look(viewRef.current.units.find((u) => u.id === sel.id), sel.id);
  };
  const answer = (id) => {
    act(() => {
      const d = shift.dispatch;
      for (const c of d.calls({ open: true })) if (c.state === "active" && c.id !== id) d.hold(c.id);
      d.answer(id);
    });
    setSelected({ kind: "call", id }); setSeated(true);
    look(viewRef.current.calls.find((c) => c.id === id)?.ali, id);
    setTimeout(() => input.current?.focus(), 0);
  };

  const callBack = (old) => {
    let id = null;
    act(() => {
      const d = shift.dispatch;
      for (const c of d.calls({ open: true })) if (c.state === "active") d.hold(c.id);
      id = shift.caller.callBack(old);
      if (!id) throw new Error("No answer on the call back.");
    });
    if (id) { setSelected({ kind: "call", id }); setTimeout(() => input.current?.focus(), 0); }
  };

  // The next caller waiting in the callback queue (caller/callbacks.js), in its own order.
  const callBackNext = () => {
    let id = null;
    act(() => {
      id = shift.caller.callBackNext();
      if (!id) throw new Error("No answer on the call back. The number stays queued for another try.");
    });
    if (id) { setSelected({ kind: "call", id }); setTimeout(() => input.current?.focus(), 0); }
  };

  const take3d = (id) => {
    if (!shift) return;
    try {
      const d = shift.dispatch;
      const plan = planDeskCall3d(d.incidentById(id), { scen: d.truth(id)?.scen ?? null, hour: d.hour });
      desk3dRef.current = true;
      setDesk3d({ incidentId: id, plan });
    } catch (e) { setNote(e.message ?? String(e)); }
  };
  const finish3d = (result) => {
    const open = desk3d;
    desk3dRef.current = false;
    setDesk3d(null);
    if (!open || !shift) return;
    try {
      const d = shift.dispatch, patch = deskOutcomePatch(result);
      d.note(open.incidentId, patch.note ?? deskOutcomeText(null));
      if (patch.close) d.close(open.incidentId, patch.close);
    } catch (e) { setNote(e.message ?? String(e)); }
    read(shift.dispatch);
  };

  const keys = useRef({});
  useEffect(() => { keys.current = { call, incident, answer, act, showMci, showCmd, showPolice }; });
  useEffect(() => {
    if (!shift) return;
    const down = (e) => {
      const k = keys.current, v = viewRef.current;
      if (!v || desk3dRef.current) return;
      // The major incident desk has the keyboard while it is up; Esc closes it.
      if (mciOpenRef.current) {
        if (e.code === "Escape") { k.showMci(false); e.preventDefault(); }
        return;
      }
      if (cmdOpenRef.current) {
        if (e.code === "Escape") { k.showCmd(false); e.preventDefault(); }
        return;
      }
      if (policeOpenRef.current) {
        if (e.code === "Escape") { k.showPolice(false); e.preventDefault(); }
        return;
      }
      if (e.code === "F2") {
        const next = v.live.filter((c) => c.state === "ringing").sort((a, b) => a.ringingAt - b.ringingAt)[0] ?? v.live.find((c) => c.state === "held");
        if (next) k.answer(next.id);
      } else if (e.code === "F4") {
        const on = v.live.find((c) => c.state === "active");
        if (on) k.act(() => shift.dispatch.hold(on.id));
      } else if (e.code === "F8") { if (seatedRef.current) form.current?.requestSubmit(); }
      else if (e.code === "F9") { if (seatedRef.current && k.incident) k.act(() => shift.dispatch.send(k.incident.id)); }
      else if (e.code === "Escape") {
        if (document.activeElement?.matches?.("input, select, textarea")) document.activeElement.blur();
        else setSeated((s) => !s);
      } else if (e.code === "Tab" && !seatedRef.current) setSeated(true);
      else return;
      e.preventDefault();
    };
    addEventListener("keydown", down);
    return () => removeEventListener("keydown", down);
  }, [shift]);

  const ringing = view?.live.filter((c) => c.state === "ringing") ?? [];
  const pending = view?.incidents.filter((i) => i.waiting && i.open).length ?? 0;
  const maydayAlarm = view && shift ? shift.fireground?.fireAlarm?.() ?? null : null;
  const waitingBack = shift?.caller?.callbacks && view ? shift.caller.callbacks(view.t) : [];

  return (
    <div className="dx-root">
      <canvas ref={canvas} className="dx-canvas" aria-label="Dispatch center, 3D view" />
      {!choice ? (
        <div className="dx-hud">
          <div className="dx-plate dx-line">
            <span>A shift is saved at <span className="dx-mono">{clockText(saved.core?.startHour ?? 14, saved.core?.now ?? 0)}</span>.</span>
            <button type="button" className="dx-btn dx-go" onClick={() => setChoice("resume")}>Resume shift</button>
            <button type="button" className="dx-btn" onClick={() => setChoice("new")}>New shift</button>
            <button type="button" className="dx-btn" onClick={onExit}>Leave</button>
          </div>
        </div>
      ) : null}
      {choice && !view ? <div className="dx-hud"><div className="dx-plate">Opening the communications center...</div></div> : null}
      {view && !seated ? (
        <div className="dx-hud">
          {ringing.length ? <button type="button" className="dx-btn dx-go" onClick={() => answer(ringing[0].id)}>Line ringing, answer<kbd>F2</kbd></button> : null}
          <div className="dx-plate dx-line">
            <span className="dx-mono">{clockText(view.startHour, view.t)}</span>
            <span className="dx-dim">Drag to look around. Click a screen or press Tab to work the console.</span>
            <button type="button" className="dx-btn" onClick={() => setSeated(true)}>Work the console</button>
            <button type="button" className="dx-btn" onClick={onExit}>Leave</button>
          </div>
        </div>
      ) : null}
      {view && seated ? (
        <div className="dx-console">
          <header className="dx-top">
            <span className="dx-title">Northwood Emergency Communications</span>
            <span className="dx-clock">{clockText(view.startHour, view.t)}</span>
            <span className="dx-dim">{view.weather[0].toUpperCase() + view.weather.slice(1)}</span>
            <span className={ringing.length ? "dx-hot" : "dx-dim"}>{ringing.length} ringing</span>
            <span className={pending ? "dx-hot" : "dx-dim"}>{pending} waiting for a unit</span>
            {maydayAlarm ? <span className="dx-hot" role="alert">Mayday {maydayAlarm.callsign} {maydayAlarm.location}</span> : null}
            {waitingBack.length ? <button type="button" className="dx-btn" title={waitingBack.map((c) => `${c.phone}: ${c.why || "hung up"}`).join("\n")} onClick={callBackNext}>Call back next ({waitingBack.length})</button> : null}
            <span className="dx-note" role="status">{note}</span>
            <span className="dx-grow" />
            <span className="dx-line" role="group" aria-label="Time">
              {SPEEDS.map((v) => <button type="button" key={v} className={`dx-btn ${speed === v ? "dx-on" : ""}`} aria-pressed={speed === v} onClick={() => setSpeed(v)}>{v === 0 ? "Pause" : `${v}x`}</button>)}
            </span>
            <button type="button" className="dx-btn" onClick={() => showCmd(true)}>Fire command</button>
            <button type="button" className="dx-btn" onClick={() => showPolice(true)}>Police status</button>
            <button type="button" className="dx-btn" onClick={() => showMci(true)}>Major incident</button>
            <button type="button" className="dx-btn" onClick={() => setRefOpen(true)}>Reference cards</button>
            {!roomError ? <button type="button" className="dx-btn" onClick={() => setSeated(false)}>Look around<kbd>Esc</kbd></button> : null}
            <button type="button" className="dx-btn" onClick={onExit}>Leave</button>
          </header>
          {mciOpen ? (
            <MciPanel key={incident?.id ?? "none"} view={view} mci={shift.mci} incidentId={incident?.id ?? null}
              onPick={(id) => setSelected({ kind: "incident", id })} refresh={() => read(shift.dispatch)} onClose={() => showMci(false)} />
          ) : null}
          {cmdOpen ? (
            <FireCommandPanel key={incident?.id ?? "none"} view={view} fireground={shift.fireground} incidentId={incident?.id ?? null}
              onPick={(id) => setSelected({ kind: "incident", id })} refresh={() => read(shift.dispatch)} onClose={() => showCmd(false)} />
          ) : null}
          {policeOpen ? (
            <PoliceBoard view={view} shift={shift} refresh={() => read(shift.dispatch)}
              onPick={(id) => setSelected({ kind: "incident", id })} onClose={() => showPolice(false)} />
          ) : null}
          {refOpen ? <ReferenceCards onClose={() => setRefOpen(false)} /> : null}
          <div className="dx-grid">
            <div className="dx-col">
              <CallQueue view={view} call={call} onSelect={select} act={act} dispatch={shift.dispatch} answer={answer} />
              <CallTalk call={call} dispatch={shift.dispatch} caller={shift.caller} act={act} inputRef={input} onLocate={() => look(call?.ali, call?.id)} onCallBack={callBack} />
            </div>
            <div className="dx-col">
              <div className="dx-sec dx-map-sec" style={{ flex: "3 1 0" }}>
                <MapPanel prepared={prepared} units={view.units} incidents={view.incidents.filter((i) => i.open)} phones={view.phones}
                  selected={picked ?? (incident ? { kind: "incident", id: incident.id } : null)} onSelect={select} focus={focus} />
              </div>
              <div className="dx-radio" style={{ flex: "1 1 0", minHeight: 150, display: "flex", flexDirection: "column" }}>
                <RadioPanel view={view} incident={incident} selected={picked} crews={shift.crews} act={act} />
              </div>
            </div>
            <div className="dx-col">
              <IncidentList view={view} incident={incident} onSelect={select} />
              <IncidentRecord view={view} incident={incident} call={call} nearest={nearestAddress(shift.dispatch, call?.ali)} dispatch={shift.dispatch} act={act} formRef={form} onSelect={select} onCallBack={callBack} air={shift.air} fireground={shift.fireground} pursuits={shift.pursuits} crews={shift.crews} onTake3d={take3d} />
              <UnitRoster view={view} selected={picked} onSelect={select} dispatch={shift.dispatch} act={act} fireground={shift.fireground} stops={shift.stops} crews={shift.crews} />
            </div>
          </div>
        </div>
      ) : null}
      {desk3d ? (
        <Suspense fallback={<div className="dx-hud"><div className="dx-plate">Opening the call in 3D...</div></div>}>
          <DeskCall3d plan={desk3d.plan} onDone={finish3d} />
        </Suspense>
      ) : null}
    </div>
  );
}
