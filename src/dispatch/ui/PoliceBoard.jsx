// PoliceBoard.jsx: the police status board over the dispatch console (wishlist W191). It reads the
// patrol shift (beats, trust, handover, shift clock and summary), on-duty officers, vehicle checks,
// open police calls with their on-scene choices, crowd public order actions, ongoing stops,
// pursuit supervisor controls and community contacts. Errors show inside the board.
// Laid out as one column on a phone.
import { useState } from "react";
import "./police.css";
import { clockText, elapsed } from "./view.js";
import { CHECK_ITEMS, blankCheck } from "../police/vehicleCheck.js";
import { CONTACTS } from "../police/community.js";
import { ORDER_ACTIONS } from "../police/publicOrder.js";
import { POLICE_TYPES } from "../police/patrolTypes.js";

const POLICE_CALL_TYPES = new Set([...POLICE_TYPES, "mvc"]);
const money = (n) => String(n ?? 0);

export default function PoliceBoard({ view, shift, refresh, onPick, onClose }) {
  const { dispatch, shiftBoard, vehicleChecks, community, publicOrder, flows, stops, pursuits } = shift;
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [note, setNote] = useState("");
  const [checks, setChecks] = useState({});
  const [stopKind, setStopKind] = useState("vehicle");
  const [stopUnit, setStopUnit] = useState("");

  const t = dispatch.time;
  const run = (fn, okText = "") => {
    try { const r = fn(); setErr(""); if (okText) setMsg(okText); return r; }
    catch (e) { setErr(e.message ?? String(e)); return null; }
    finally { refresh(); }
  };

  const clock = shiftBoard.clock(t);
  const summary = shiftBoard.summary(t);
  const handover = shiftBoard.handoverPack;
  const districts = shiftBoard.districts;
  const officers = shiftBoard.officers(t).filter((o) => o.onDuty);
  const policeUnits = view.units.filter((u) => u.agency === "police");
  const freePolice = policeUnits.filter((u) => !u.incident && (u.status === "available" || u.status === "clear"));
  const calls = view.incidents.filter((i) => i.open && POLICE_CALL_TYPES.has(i.type));
  const activeStops = (stops?.list?.() ?? []).filter((s) => !s.closed);
  const openPursuits = view.incidents.filter((i) => i.open && i.type === "pursuit");
  const radio = view.radio.slice(-8).reverse();

  const doContact = (districtId, contactId) => {
    const r = run(() => {
      const res = community.contact(districtId, contactId, t);
      if (!res.ok) throw new Error(res.error ?? "That contact could not be made.");
      return res;
    });
    if (r) setMsg(r.text);
  };

  const runCheck = (unitId) => {
    const items = checks[unitId] ?? blankCheck();
    const r = run(() => {
      const res = vehicleChecks.check(unitId, items, t);
      if (!res.ok) throw new Error(res.error ?? "That check could not be run.");
      return res;
    });
    if (r) setMsg(r.text);
  };

  const doFlow = (incidentId, choiceId) => {
    const r = run(() => {
      const res = flows.choose(incidentId, choiceId, t);
      if (!res.ok) throw new Error(res.message ?? "That choice is not available.");
      return res;
    });
    if (r) setMsg(r.text);
  };

  const doOrder = (incidentId, action) => {
    const r = run(() => {
      const res = publicOrder.action(incidentId, action, t);
      if (!res.ok) throw new Error(res.message ?? "That crowd action is not available.");
      return res;
    });
    if (r) setMsg(r.text);
  };

  const startStop = () => {
    const unit = stopUnit || freePolice[0]?.id;
    if (!unit) { setErr("No free patrol unit for a stop."); return; }
    run(() => {
      const id = stops.start(unit, t, { kind: stopKind });
      if (!id) throw new Error("That patrol unit cannot start a stop now.");
      return id;
    }, `${stopKind === "vehicle" ? "Traffic" : "Pedestrian"} stop started.`);
  };

  const pursuitAct = (incidentId, fn) => {
    run(() => {
      const ok = fn(incidentId, t);
      if (!ok) throw new Error("That pursuit decision is no longer open.");
      return ok;
    });
  };

  const endShift = () => {
    run(() => {
      const h = shiftBoard.handover(t);
      return h;
    }, "Shift handed over.");
  };

  const addNote = (e) => {
    e.preventDefault();
    if (!note.trim()) return;
    run(() => {
      const n = shiftBoard.setNote(note.trim(), t);
      if (!n) throw new Error("Write a note without a long dash.");
      return n;
    });
    setNote("");
    setMsg("Note saved for the handover.");
  };

  return (
    <div className="dx-pb-overlay" role="dialog" aria-modal="false" aria-label="Police status board">
      <div className="dx-pb-card">
        <header className="dx-pb-head">
          <span className="dx-title">Police status board</span>
          <span className="dx-pb-clock" aria-label="Shift clock">
            {clock.label} <b className="dx-mono">{clockText(view.startHour, view.t)}</b>
            <span className="dx-dim"> {elapsed(clock.remainingS)} left</span>
          </span>
          <span className="dx-grow" />
          <button type="button" className="dx-btn" onClick={onClose}>Close</button>
        </header>

        <div className="dx-pb-body">
          <p className="dx-pb-status" role="status">{err ? <span className="dx-hot">{err}</span> : msg ? <span className="dx-lime">{msg}</span> : ""}</p>

          <section className="dx-pb-sec" aria-label="Shift">
            <h3>Shift: {clock.label}</h3>
            <div className="dx-pb-line">
              <span>Handled {money(summary.handled)}</span>
              <span>Closed {money(summary.closed)}</span>
              <span>Open calls {money(summary.openCalls)}</span>
              <span>Ongoing stops {money(summary.stopsOpen)}</span>
              <span>Officers on duty {money(summary.employees)}</span>
            </div>
            <div className="dx-pb-line">
              <button type="button" className="dx-btn dx-go" onClick={endShift}>End shift and hand over</button>
              <form className="dx-pb-inline" onSubmit={addNote}>
                <input className="dx-field" value={note} aria-label="Shift note" placeholder="Note for the next officer" onChange={(e) => setNote(e.target.value)} />
                <button type="submit" className="dx-btn" disabled={!note.trim()}>Add note</button>
              </form>
            </div>
            {handover ? (
              <div className="dx-pb-note">
                <b>Handover at {clockText(view.startHour, handover.at, false)}:</b> {handover.fromShift} to {handover.toShift}. Passed on {handover.openCalls.length} open call{handover.openCalls.length === 1 ? "" : "s"}, {handover.ongoingStops.length} ongoing stop{handover.ongoingStops.length === 1 ? "" : "s"} and {handover.notes.length} note{handover.notes.length === 1 ? "" : "s"}.
                {handover.notes.length ? <ul className="dx-pb-list">{handover.notes.map((n, i) => <li key={i}>{n.text}</li>)}</ul> : null}
              </div>
            ) : null}
            {shiftBoard.notes.length ? (
              <div className="dx-pb-note"><b>Notes passed on:</b>
                <ul className="dx-pb-list">{shiftBoard.notes.map((n, i) => <li key={i}>{n.text}</li>)}</ul>
              </div>
            ) : null}
            {Object.keys(summary.byOutcome ?? {}).length ? (
              <div className="dx-pb-note"><b>Outcomes this shift:</b> {Object.entries(summary.byOutcome).map(([k, v]) => `${k} ${v}`).join(", ")}</div>
            ) : null}
          </section>

          <div className="dx-pb-grid">
            <section className="dx-pb-sec" aria-label="Districts and beats">
              <h3>Districts and beats</h3>
              {districts.map((d) => (
                <div key={d.id} className="dx-pb-row">
                  <div className="dx-pb-line">
                    <b>{d.beatName}</b><span>{d.name}</span>
                    <span className={d.trust >= 65 ? "dx-lime" : d.trust < 35 ? "dx-hot" : "dx-dim"}>Trust {d.trust} of 100</span>
                  </div>
                  <div className="dx-pb-line dx-pb-actions">
                    {CONTACTS.map((c) => (
                      <button type="button" key={c.id} className="dx-btn" title={c.text} onClick={() => doContact(d.id, c.id)}>{c.label}</button>
                    ))}
                  </div>
                </div>
              ))}
            </section>

            <section className="dx-pb-sec" aria-label="Officers on duty">
              <h3>Officers on duty ({officers.length})</h3>
              {!officers.length ? <p className="dx-dim">No patrol officers on duty.</p> : null}
              {officers.map((o) => {
                const box = checks[o.id] ?? blankCheck();
                const latest = vehicleChecks.status(o.id);
                return (
                  <div key={o.id} className="dx-pb-row">
                    <div className="dx-pb-line">
                      <b className="dx-mono">{o.callsign}</b><span>{o.beatName}, {o.districtName}</span>
                      <span className="dx-dim">{o.label}{o.incident ? `, ${o.incident}` : ""}</span>
                    </div>
                    <div className="dx-pb-line dx-pb-checks">
                      {CHECK_ITEMS.map((it) => (
                        <label key={it.id} className="dx-dim">
                          <input type="checkbox" checked={box[it.id] !== false}
                            onChange={(e) => setChecks((all) => ({ ...all, [o.id]: { ...box, [it.id]: e.target.checked } }))} /> {it.label}
                        </label>
                      ))}
                      <button type="button" className="dx-btn" onClick={() => runCheck(o.id)}>Run vehicle check</button>
                    </div>
                    {latest ? <div className={latest.passed ? "dx-lime" : "dx-hot"}>{latest.passed ? "Passed" : "Failed"}: {latest.text}</div> : null}
                  </div>
                );
              })}
            </section>

            <section className="dx-pb-sec" aria-label="Open calls">
              <h3>Open police calls ({calls.length})</h3>
              {!calls.length ? <p className="dx-dim">No open police calls.</p> : null}
              {calls.map((i) => {
                const st = flows?.status?.(i.id, t);
                const crowd = publicOrder?.status?.(i.id);
                return (
                  <div key={i.id} className="dx-pb-row">
                    <button type="button" className="dx-pb-link" onClick={() => onPick?.(i.id)}>
                      <b className="dx-mono">{i.id}</b> {i.typeLabel}, {i.addressName || "location not set"}
                    </button>
                    <div className="dx-pb-line dx-dim">
                      <span>P{ i.priority } {i.statusLabel}</span>
                      {st ? <span>{st.onScene ? "Officer on scene" : "No officer on scene yet"}</span> : null}
                      {st?.districtName ? <span>{st.districtName}, trust {st.trust}</span> : null}
                    </div>
                    {st && st.open ? (
                      <>
                        <div className="dx-pb-prompt">{st.step.prompt}</div>
                        <div className="dx-pb-line dx-pb-actions">
                          {st.choices.map((c) => (
                            <button type="button" key={c.id} className="dx-btn" disabled={!c.available} title={c.reason ?? undefined}
                              onClick={() => doFlow(i.id, c.id)}>{c.label}</button>
                          ))}
                        </div>
                      </>
                    ) : null}
                    {i.type === "crowd" ? (
                      <div className="dx-pb-line dx-pb-actions">
                        {Object.entries(ORDER_ACTIONS).map(([id, a]) => (
                          <button type="button" key={id} className="dx-btn" disabled={!!crowd?.resolved} onClick={() => doOrder(i.id, id)}>{a.label}</button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </section>

            <section className="dx-pb-sec" aria-label="Stops and pursuits">
              <h3>Stops and pursuits</h3>
              <div className="dx-pb-line">
                <select className="dx-field dx-pb-pick" aria-label="Patrol unit for the stop" value={stopUnit} onChange={(e) => setStopUnit(e.target.value)}>
                  {!freePolice.length ? <option value="">No free patrol unit</option> : null}
                  {freePolice.map((u) => <option key={u.id} value={u.id}>{u.callsign}</option>)}
                </select>
                <select className="dx-field dx-pb-pick" aria-label="Kind of stop" value={stopKind} onChange={(e) => setStopKind(e.target.value)}>
                  <option value="vehicle">Traffic stop</option>
                  <option value="pedestrian">Pedestrian stop</option>
                </select>
                <button type="button" className="dx-btn dx-go" disabled={!freePolice.length} onClick={startStop}>Start stop</button>
              </div>
              {!activeStops.length ? <p className="dx-dim">No ongoing stops.</p> : null}
              {activeStops.map((s) => (
                <div key={s.incident} className="dx-pb-row">
                  <div className="dx-pb-line">
                    <b className="dx-mono">{s.unit}</b><span>{s.kind === "vehicle" ? "Traffic stop" : "Pedestrian stop"}</span>
                    <span className="dx-dim">{s.phase}, {s.reason}</span>
                  </div>
                </div>
              ))}
              {openPursuits.map((i) => {
                const ps = pursuits?.status?.(i.id);
                const live = ps && ps.endedAt == null;
                return (
                  <div key={i.id} className="dx-pb-row">
                    <div className="dx-pb-line">
                      <b className="dx-mono">{i.id}</b><span>Pursuit</span>
                      <span className="dx-dim">{ps?.policyReview ?? i.statusLabel}{ps ? `, ${ps.speedMph} mph` : ""}</span>
                    </div>
                    {live ? (
                      <div className="dx-pb-line dx-pb-actions">
                        <button type="button" className="dx-btn dx-go" onClick={() => pursuitAct(i.id, pursuits.approve)}>Approve pursuit</button>
                        <button type="button" className="dx-btn" onClick={() => pursuitAct(i.id, pursuits.deny)}>Deny</button>
                        <button type="button" className="dx-btn" onClick={() => pursuitAct(i.id, pursuits.terminate)}>Terminate</button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </section>
          </div>

          <section className="dx-pb-sec" aria-label="Recent radio log">
            <h3>Recent log</h3>
            {!radio.length ? <p className="dx-dim">Nothing logged yet.</p> : null}
            {radio.map((r) => (
              <div key={r.id} className="dx-pb-log">
                <span className="dx-mono dx-dim">{clockText(view.startHour, r.t)}</span> {r.text}
              </div>
            ))}
          </section>
        </div>
      </div>
    </div>
  );
}
