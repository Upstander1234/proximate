// FireCommandPanel.jsx: the fireground command and accountability board for one incident.
// A view over the fireground controller (../fireground/index.js and command.js): zones, sectors,
// staging and check-in, crew jobs, PAR, Mayday and rapid intervention, evacuation and withdrawal,
// rehab, safety officer, command transfer, the command board and the after-call report.
import { useState } from "react";
import "./firecommand.css";
import { ZONES, ZONE_KEYS, JOBS, JOB_KEYS, MAYDAY_TYPES, SECTOR_STATUSES, SECTOR_STATUS_LABELS, durText } from "../fireground/command.js";
import { clockText } from "./view.js";

const PAR_LABEL = { accounted: "Accounted for", pending: "Awaiting PAR", missing: "Not accounted for" };

export default function FireCommandPanel({ view, fireground, incidentId, onPick, refresh, onClose }) {
  const [err, setErr] = useState("");
  const [pickedId, setPickedId] = useState(incidentId ?? "");
  const [newSector, setNewSector] = useState("");
  const [mdUnit, setMdUnit] = useState("");
  const [mdLoc, setMdLoc] = useState("");
  const [mdType, setMdType] = useState(MAYDAY_TYPES[0]);
  const [hazard, setHazard] = useState("");
  const [hazardSector, setHazardSector] = useState("");
  const [stopReason, setStopReason] = useState("");
  const [ritPick, setRitPick] = useState("");
  const [transferPick, setTransferPick] = useState("");
  const [takePick, setTakePick] = useState("");

  const run = (fn) => {
    try {
      const r = fn();
      if (r && r.ok === false) setErr(r.reason ?? "That action was refused.");
      else setErr("");
      return r;
    } catch (e) { setErr(e.message ?? String(e)); return null; } finally { refresh(); }
  };

  const declared = fireground.commandIncidents();
  const choices = [...new Set([...view.incidents.filter((i) => i.open).map((i) => i.id), ...declared])];
  const cid = pickedId && choices.includes(pickedId) ? pickedId : incidentId && choices.includes(incidentId) ? incidentId : "";
  const incident = cid ? view.incidents.find((i) => i.id === cid) ?? null : null;
  const board = cid ? fireground.command(cid) : null;
  const onScene = board ? board.crews.filter((r) => r.checkIn === "checked-in") : [];
  const staged = board ? board.crews.filter((r) => r.checkIn === "staged") : [];
  const others = board ? board.crews.filter((r) => r.checkIn === "checked-in" && r.unit !== board.commander?.unit) : [];

  const pick = (id) => {
    setErr(""); setPickedId(id); setMdUnit(""); setRitPick(""); setTransferPick(""); setTakePick("");
    if (id) onPick?.(id);
  };

  return (
    <div className="dx-fc-overlay" role="dialog" aria-modal="false" aria-label="Fireground command board">
      <div className="dx-fc-card">
        <header className="dx-fc-head">
          <span className="dx-title">Fireground command</span>
          {choices.length ? (
            <select className="dx-field dx-fc-pick" aria-label="Incident" value={cid} onChange={(e) => pick(e.target.value)}>
              <option value="">Pick an incident</option>
              {choices.map((id) => {
                const i = view.incidents.find((x) => x.id === id);
                return <option key={id} value={id}>{id}{i ? ` ${i.typeLabel}, ${i.addressName}` : ""}{declared.includes(id) ? " [command]" : ""}</option>;
              })}
            </select>
          ) : null}
          {board?.mayday.active ? <span className="dx-fc-mayday" role="alert">MAYDAY {board.mayday.callsign} {board.mayday.location}</span> : null}
          <span className="dx-note" role="status">{err}</span>
          <span className="dx-grow" />
          <button type="button" className="dx-btn" onClick={onClose}>Close<kbd>Esc</kbd></button>
        </header>
        <div className="dx-fc-body">
          {!cid ? (
            <div className="dx-fc-empty">
              <p className="dx-dim">
                {choices.length
                  ? "Pick an open incident to set up fireground command and accountability."
                  : "No open incident. Take a call and open an incident on the board first."}
              </p>
              {choices.length ? (
                <div className="dx-line">
                  {choices.map((id) => <button type="button" key={id} className="dx-btn" onClick={() => pick(id)}>{id}</button>)}
                </div>
              ) : null}
            </div>
          ) : board ? (
            <>
              <div className="dx-fc-summary">
                <div className="dx-line">
                  <b>{cid}</b><span>{incident ? `${incident.typeLabel}, ${incident.addressName}` : "Fireground"}</span>
                  {incident && !incident.open ? <span className="dx-dim">Incident {incident.statusLabel.toLowerCase()}</span> : null}
                  <span className="dx-lime">Commander: {board.commander ? `${board.commander.callsign}${board.commander.name ? ` (${board.commander.name})` : ""}` : "not set"}</span>
                </div>
                <div className="dx-fc-chips">
                  <span className="dx-fc-chip dx-fc-chip-on">On scene {board.staging.onScene}</span>
                  <span className="dx-fc-chip">Staged {board.staging.staged}</span>
                  <span className={`dx-fc-chip ${board.notAccountedCount ? "dx-fc-chip-bad" : "dx-fc-chip-ok"}`}>Not accounted for {board.notAccountedCount}</span>
                  <span className={`dx-fc-chip ${board.par.active ? "dx-fc-chip-warn" : ""}`}>PAR {board.par.active ? "open" : "closed"}</span>
                  <span className="dx-fc-chip">Rehab {board.rehab.members.length}</span>
                  {board.mayday.active ? <span className="dx-fc-chip dx-fc-chip-bad">Mayday active</span> : null}
                  {board.evacuation.active ? <span className="dx-fc-chip dx-fc-chip-bad">Evacuation {board.evacuation.phase}</span> : null}
                  {board.safety.stopWork.active ? <span className="dx-fc-chip dx-fc-chip-bad">Work stopped</span> : null}
                </div>
              </div>

              <div className="dx-fc-grid">
                <div className="dx-fc-col">
                  <section className="dx-fc-sec" aria-label="Zones">
                    <h3>Zones</h3>
                    <div className="dx-fc-row">
                      {ZONE_KEYS.map((k) => (
                        <button type="button" key={k} className={`dx-btn ${board.zones[k].marked ? "dx-on" : ""}`} aria-pressed={board.zones[k].marked}
                          onClick={() => run(() => fireground.zone(cid, k, !board.zones[k].marked))}>{ZONES[k].label}{board.zones[k].marked ? " marked" : ""}</button>
                      ))}
                    </div>
                    <p className="dx-dim dx-fc-hint">{ZONE_KEYS.map((k) => `${ZONES[k].label}: ${board.zones[k].marked ? "marked" : "not marked"}`).join(". ")}.</p>
                  </section>

                  <section className="dx-fc-sec" aria-label="Sectors">
                    <h3>Sectors</h3>
                    <div className="dx-fc-list">
                      {board.sectors.map((s) => (
                        <div key={s.id} className="dx-fc-sector">
                          <div className="dx-line">
                            <b>{s.name}</b>
                            <span className="dx-dim">{s.kind === "rehab" ? "Rehab" : s.kind === "division" ? `Floor ${s.floor}` : s.kind === "side" ? "Side" : "Sector"}</span>
                            <span className="dx-fc-badge">{SECTOR_STATUS_LABELS[s.status]}</span>
                            {s.leaderCallsign ? <span>{s.leaderCallsign}</span> : <span className="dx-dim">No leader</span>}
                          </div>
                          <div className="dx-fc-row">
                            <select className="dx-field dx-fc-mini" aria-label={`${s.name} leader`} value={s.leader ?? ""}
                              onChange={(e) => run(() => fireground.sectorLeader(cid, s.id, e.target.value || null))}>
                              <option value="">No leader</option>
                              {onScene.map((r) => <option key={r.unit} value={r.unit}>{r.callsign}</option>)}
                              {s.leader && !onScene.some((r) => r.unit === s.leader) ? <option value={s.leader}>{s.leaderCallsign ?? s.leader}</option> : null}
                            </select>
                            <select className="dx-field dx-fc-mini" aria-label={`${s.name} status`} value={s.status}
                              onChange={(e) => run(() => fireground.sectorStatus(cid, s.id, e.target.value))}>
                              {SECTOR_STATUSES.map((st) => <option key={st} value={st}>{SECTOR_STATUS_LABELS[st]}</option>)}
                            </select>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="dx-fc-row">
                      <input className="dx-field dx-fc-mini" aria-label="New sector name" placeholder="New sector name" value={newSector} onChange={(e) => setNewSector(e.target.value)} />
                      <button type="button" className="dx-btn" onClick={() => { const r = run(() => fireground.addSector(cid, { name: newSector })); if (r?.ok) setNewSector(""); }}>Add sector</button>
                    </div>
                  </section>

                  <section className="dx-fc-sec" aria-label="Staging and check-in">
                    <h3>Staging and check-in</h3>
                    <div className="dx-fc-row">
                      <span className="dx-fc-chip dx-fc-chip-on">On scene {board.staging.onScene}</span>
                      <span className="dx-fc-chip">Staged {board.staging.staged}</span>
                      <span className={`dx-fc-chip ${board.notAccountedCount ? "dx-fc-chip-bad" : "dx-fc-chip-ok"}`}>Not accounted for {board.notAccountedCount}</span>
                    </div>
                    {staged.length ? (
                      <div className="dx-fc-list">
                        {staged.map((r) => (
                          <div key={r.unit} className="dx-fc-row">
                            <b>{r.callsign}</b><span className="dx-dim">{r.names.join(", ")}</span>
                            <span className="dx-fc-badge">Staged</span>
                            <button type="button" className="dx-btn dx-go" onClick={() => run(() => fireground.checkIn(cid, r.unit))}>Check in</button>
                          </div>
                        ))}
                      </div>
                    ) : <p className="dx-dim dx-fc-hint">No units staged. Fire units reporting on scene join staging here.</p>}
                    {!board.commander && onScene.length ? (
                      <div className="dx-fc-row">
                        <select className="dx-field dx-fc-mini" aria-label="Officer taking command" value={takePick} onChange={(e) => setTakePick(e.target.value)}>
                          <option value="">Pick an officer</option>
                          {onScene.map((r) => <option key={r.unit} value={r.unit}>{r.callsign}</option>)}
                        </select>
                        <button type="button" className="dx-btn" onClick={() => run(() => fireground.takeCommand(cid, takePick))}>Take command</button>
                      </div>
                    ) : null}
                  </section>

                  <section className="dx-fc-sec" aria-label="Crews and assignments">
                    <h3>Crews and assignments</h3>
                    {board.crews.length ? (
                      <div className="dx-fc-list">
                        {board.crews.map((r) => (
                          <div key={r.unit} className="dx-fc-crew">
                            <div className="dx-line">
                              <b>{r.callsign}</b>
                              <span className="dx-fc-badge">{r.checkInLabel}</span>
                              <span className={`dx-fc-badge ${r.par === "missing" ? "dx-fc-badge-bad" : r.par === "pending" ? "dx-fc-badge-warn" : ""}`}>{PAR_LABEL[r.par] ?? r.par}</span>
                              {r.mayday ? <span className="dx-fc-badge dx-fc-badge-bad">Mayday</span> : null}
                              {r.rit ? <span className="dx-fc-badge">RIT</span> : null}
                              {r.withdrawnAt != null ? <span className="dx-fc-badge">Withdrawn</span> : null}
                            </div>
                            <div className="dx-dim dx-fc-hint">{r.names.join(", ")}{r.names.length ? ". " : ""}{r.activity}{r.sectorName ? `, ${r.sectorName}` : ""}.</div>
                            <div className="dx-fc-row">
                              {r.checkIn === "staged" ? (
                                <button type="button" className="dx-btn dx-go" onClick={() => run(() => fireground.checkIn(cid, r.unit))}>Check in</button>
                              ) : (
                                <>
                                  <select className="dx-field dx-fc-mini" aria-label={`${r.callsign} job`} value={r.job ?? ""}
                                    onChange={(e) => run(() => fireground.assignCrew(cid, r.unit, e.target.value || null, r.sector))}>
                                    <option value="">No job</option>
                                    {JOB_KEYS.map((j) => <option key={j} value={j}>{JOBS[j].label}</option>)}
                                  </select>
                                  <select className="dx-field dx-fc-mini" aria-label={`${r.callsign} sector`} value={r.sector ?? ""} disabled={!r.job}
                                    onChange={(e) => run(() => fireground.assignCrew(cid, r.unit, r.job, e.target.value || null))}>
                                    <option value="">No sector</option>
                                    {board.sectors.filter((s) => s.kind !== "rehab").map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                                  </select>
                                  {board.rehab.established && r.rehabState !== "in" && r.rehabState !== "ready" && !r.mayday ? (
                                    <button type="button" className="dx-btn" onClick={() => run(() => fireground.sendToRehab(cid, r.unit))}>Rehab</button>
                                  ) : null}
                                  {board.evacuation.active && r.withdrawnAt == null ? (
                                    <button type="button" className="dx-btn" onClick={() => run(() => fireground.withdrawCrew(cid, r.unit))}>Withdraw</button>
                                  ) : null}
                                  {r.par !== "accounted" ? (
                                    <button type="button" className={`dx-btn ${board.evacuation.active ? "" : "dx-go"}`} onClick={() => run(() => fireground.parBack(cid, r.unit))}>PAR back</button>
                                  ) : null}
                                </>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : <p className="dx-dim dx-fc-hint">No crews on the incident yet. Dispatch fire units and let them report on scene.</p>}
                    <div className="dx-fc-row dx-fc-hint">
                      {board.jobs.map((j) => <span key={j.key} className="dx-dim">{j.label}: {j.crews.join(", ") || "none"}</span>)}
                    </div>
                  </section>
                </div>

                <div className="dx-fc-col">
                  <section className="dx-fc-sec" aria-label="Accountability and PAR">
                    <h3>Accountability and PAR</h3>
                    <div className="dx-line">
                      <button type="button" className="dx-btn dx-go" disabled={board.par.active || !onScene.length} onClick={() => run(() => fireground.requestPar(cid))}>Request PAR</button>
                      <span className="dx-dim">
                        {board.par.active
                          ? `Open. Due ${board.par.dueAt != null ? clockText(view.startHour, view.t + Math.max(0, board.par.dueAt - board.now), false) : ""} (${board.par.dueS}s).`
                          : board.par.completedAt != null ? `Last complete at ${clockText(view.startHour, view.t - Math.max(0, board.now - board.par.completedAt), false)}.` : "No PAR yet."}
                        {" "}Timer every {durText(board.par.timerS)}.
                      </span>
                    </div>
                    <div className="dx-fc-row">
                      <span className="dx-fc-chip dx-fc-chip-ok">Accounted {board.par.accounted}</span>
                      <span className="dx-fc-chip">Awaiting {board.par.pending}</span>
                      <span className={`dx-fc-chip ${board.par.notAccountedCount ? "dx-fc-chip-bad" : "dx-fc-chip-ok"}`}>Not accounted for {board.par.notAccountedCount}</span>
                    </div>
                    <p className={`dx-fc-hint ${board.par.notAccountedCount ? "dx-hot" : "dx-dim"}`}>
                      Not accounted for: {board.par.notAccounted.map((n) => n.callsign).join(", ") || "none"}.
                    </p>
                  </section>

                  <section className="dx-fc-sec" aria-label="Mayday and rapid intervention">
                    <h3>Mayday and rapid intervention</h3>
                    {board.mayday.active ? (
                      <div className="dx-fc-list">
                        <div className="dx-line">
                          <span className="dx-fc-mayday">MAYDAY</span>
                          <b>{board.mayday.callsign}</b>
                          <span>{board.mayday.location}</span>
                          <span className="dx-dim">{board.mayday.type}</span>
                        </div>
                        <div className="dx-dim dx-fc-hint">
                          Raised at {clockText(view.startHour, view.t - Math.max(0, board.now - board.mayday.at), false)}.
                          Alarm sounds until the Mayday is cleared.
                          {board.mayday.ritCallsign ? ` RIT: ${board.mayday.ritCallsign}.` : " No rapid intervention crew assigned."}
                          {board.mayday.ritDispatchedAt != null && board.mayday.rescuedAt == null ? " Rapid intervention crew sent." : ""}
                          {board.mayday.rescuedAt != null ? ` Rescued at ${clockText(view.startHour, view.t - Math.max(0, board.now - board.mayday.rescuedAt), false)}, time to rescue ${durText(board.mayday.rescueS)}. ${board.mayday.resolution}.` : ""}
                          {board.mayday.clearedAt != null ? " Cleared." : ""}
                        </div>
                        {board.mayday.ritDispatchedAt == null ? (
                          <div className="dx-fc-row">
                            <select className="dx-field dx-fc-mini" aria-label="Rapid intervention crew" value={ritPick} onChange={(e) => setRitPick(e.target.value)}>
                              <option value="">Pick a crew</option>
                              {onScene.filter((r) => r.unit !== board.mayday.unit).map((r) => <option key={r.unit} value={r.unit}>{r.callsign}</option>)}
                            </select>
                            <button type="button" className="dx-btn" onClick={() => run(() => fireground.assignRit(cid, ritPick))}>Assign RIT</button>
                            <button type="button" className="dx-btn dx-go" disabled={!board.mayday.rit} onClick={() => run(() => fireground.sendRit(cid))}>Send RIT</button>
                          </div>
                        ) : null}
                        <div className="dx-fc-row">
                          <button type="button" className="dx-btn dx-go" disabled={board.mayday.rescuedAt == null} onClick={() => run(() => fireground.clearMayday(cid))}>Clear Mayday</button>
                          {board.mayday.rescuedAt == null ? <span className="dx-dim dx-fc-hint">Clear needs the rapid intervention crew to complete the rescue.</span> : null}
                        </div>
                      </div>
                    ) : (
                      <div className="dx-fc-list">
                        <div className="dx-fc-row">
                          <select className="dx-field dx-fc-mini" aria-label="Mayday crew" value={mdUnit} onChange={(e) => setMdUnit(e.target.value)}>
                            <option value="">Crew in distress</option>
                            {onScene.map((r) => <option key={r.unit} value={r.unit}>{r.callsign}</option>)}
                          </select>
                          <input className="dx-field dx-fc-mini" aria-label="Mayday location" placeholder="Location" value={mdLoc} onChange={(e) => setMdLoc(e.target.value)} />
                          <select className="dx-field dx-fc-mini" aria-label="Mayday type" value={mdType} onChange={(e) => setMdType(e.target.value)}>
                            {MAYDAY_TYPES.map((x) => <option key={x} value={x}>{x}</option>)}
                          </select>
                          <button type="button" className="dx-btn dx-go" onClick={() => run(() => fireground.raiseMayday(cid, mdUnit, { location: mdLoc, type: mdType }))}>Raise Mayday</button>
                        </div>
                        {board.mayday.at != null ? (
                          <div className="dx-dim dx-fc-hint">
                            Last Mayday: {board.mayday.callsign}, {board.mayday.location}, {board.mayday.type}. Time to rescue {board.mayday.rescueS != null ? durText(board.mayday.rescueS) : "not resolved"}.
                          </div>
                        ) : null}
                      </div>
                    )}
                  </section>

                  <section className="dx-fc-sec" aria-label="Evacuation and withdrawal">
                    <h3>Evacuation and withdrawal</h3>
                    <div className="dx-fc-row">
                      <button type="button" className="dx-btn dx-go" disabled={board.evacuation.active || !onScene.length} onClick={() => run(() => fireground.signalEvacuation(cid))}>Signal evacuation</button>
                      {board.evacuation.active ? (
                        <span className="dx-hot dx-fc-hint">Evacuation signal active, phase {board.evacuation.phase}. Withdraw all crews, then PAR.</span>
                      ) : board.evacuation.completedAt != null ? (
                        <span className="dx-lime dx-fc-hint">Evacuation complete at {clockText(view.startHour, view.t - Math.max(0, board.now - board.evacuation.completedAt), false)}.</span>
                      ) : <span className="dx-dim dx-fc-hint">The whole scene hears the signal. Crews withdraw, then PAR back.</span>}
                    </div>
                    {board.evacuation.active ? (
                      <div className="dx-fc-list">
                        {onScene.map((r) => (
                          <div key={r.unit} className="dx-fc-row">
                            <b>{r.callsign}</b>
                            <span className={r.withdrawnAt != null ? "dx-lime" : "dx-hot"}>{r.withdrawnAt != null ? "Withdrawn" : "Still in the zone"}</span>
                            {r.withdrawnAt == null ? <button type="button" className="dx-btn" onClick={() => run(() => fireground.withdrawCrew(cid, r.unit))}>Withdraw</button> : null}
                            {r.withdrawnAt != null && r.par !== "accounted" ? <button type="button" className="dx-btn dx-go" onClick={() => run(() => fireground.parBack(cid, r.unit))}>PAR back</button> : null}
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </section>

                  <section className="dx-fc-sec" aria-label="Rehab">
                    <h3>Rehab</h3>
                    {board.rehab.established ? (
                      <>
                        <p className="dx-dim dx-fc-hint">Rehab sector open. Rotation {durText(board.rehab.rotationS)}. Crews release after their rotation.</p>
                        <div className="dx-fc-list">
                          {board.rehab.members.length ? board.rehab.members.map((m) => (
                            <div key={m.unit} className="dx-fc-row">
                              <b>{m.callsign}</b>
                              <span className={m.rehabState === "ready" ? "dx-lime" : "dx-dim"}>{m.rehabState === "ready" ? "Ready to return" : `In rehab ${durText(m.elapsedS)}`}</span>
                              <span className="dx-dim dx-fc-hint">Rotations {m.rehabCycles}</span>
                              <button type="button" className="dx-btn" disabled={m.rehabState !== "ready"} onClick={() => run(() => fireground.releaseRehab(cid, m.unit))}>Release</button>
                            </div>
                          )) : <p className="dx-dim dx-fc-hint">No crews in rehab.</p>}
                        </div>
                      </>
                    ) : <button type="button" className="dx-btn dx-go" onClick={() => run(() => fireground.establishRehab(cid))}>Open rehab sector</button>}
                  </section>

                  <section className="dx-fc-sec" aria-label="Safety officer">
                    <h3>Safety officer</h3>
                    <div className="dx-fc-row">
                      <select className="dx-field dx-fc-mini" aria-label="Safety officer" value={board.safety.officer?.unit ?? ""}
                        onChange={(e) => run(() => fireground.setSafetyOfficer(cid, e.target.value || null))}>
                        <option value="">No safety officer</option>
                        {onScene.map((r) => <option key={r.unit} value={r.unit}>{r.callsign}</option>)}
                      </select>
                      {board.safety.officer ? <span className="dx-lime dx-fc-hint">{board.safety.officer.callsign} is safety officer. Open hazards {board.safety.openHazards}.</span> : <span className="dx-dim dx-fc-hint">Assign a safety officer to flag hazards and stop unsafe work.</span>}
                    </div>
                    {board.safety.officer ? (
                      <>
                        <div className="dx-fc-row">
                          <input className="dx-field dx-fc-mini" aria-label="Hazard" placeholder="Hazard" value={hazard} onChange={(e) => setHazard(e.target.value)} />
                          <select className="dx-field dx-fc-mini" aria-label="Hazard sector" value={hazardSector} onChange={(e) => setHazardSector(e.target.value)}>
                            <option value="">No sector</option>
                            {board.sectors.filter((s) => s.kind !== "rehab").map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                          </select>
                          <button type="button" className="dx-btn" onClick={() => { const r = run(() => fireground.flagHazard(cid, hazard, { sector: hazardSector || null })); if (r?.ok) setHazard(""); }}>Flag hazard</button>
                        </div>
                        {board.safety.hazards.length ? (
                          <div className="dx-fc-list">
                            {board.safety.hazards.map((h) => (
                              <div key={h.id} className="dx-fc-row">
                                <b>{h.id}</b><span>{h.text}</span>
                                {h.sectorName ? <span className="dx-dim">{h.sectorName}</span> : null}
                                {h.clearedAt != null ? <span className="dx-lime">Cleared</span> : <button type="button" className="dx-btn" onClick={() => run(() => fireground.clearHazard(cid, h.id))}>Clear</button>}
                              </div>
                            ))}
                          </div>
                        ) : <p className="dx-dim dx-fc-hint">No hazards flagged.</p>}
                        {board.safety.stopWork.active ? (
                          <div className="dx-fc-row">
                            <span className="dx-hot">Work stopped: {board.safety.stopWork.reason}</span>
                            <button type="button" className="dx-btn dx-go" onClick={() => run(() => fireground.resumeWork(cid))}>Resume work</button>
                          </div>
                        ) : (
                          <div className="dx-fc-row">
                            <input className="dx-field dx-fc-mini" aria-label="Stop work reason" placeholder="Reason to stop work" value={stopReason} onChange={(e) => setStopReason(e.target.value)} />
                            <button type="button" className="dx-btn" onClick={() => { const r = run(() => fireground.stopWork(cid, stopReason)); if (r?.ok) setStopReason(""); }}>Stop work</button>
                          </div>
                        )}
                      </>
                    ) : null}
                  </section>

                  <section className="dx-fc-sec" aria-label="Command transfer">
                    <h3>Command transfer</h3>
                    <div className="dx-line">
                      <span>Commander:</span>
                      <b>{board.commander ? `${board.commander.callsign}${board.commander.name ? ` (${board.commander.name})` : ""}` : "not set"}</b>
                    </div>
                    {board.commander ? (
                      <div className="dx-fc-row">
                        <select className="dx-field dx-fc-mini" aria-label="Incoming commander" value={transferPick} onChange={(e) => setTransferPick(e.target.value)}>
                          <option value="">Incoming commander</option>
                          {others.map((r) => <option key={r.unit} value={r.unit}>{r.callsign}</option>)}
                        </select>
                        <button type="button" className="dx-btn dx-go" onClick={() => run(() => fireground.transferCommand(cid, transferPick))}>Transfer command</button>
                      </div>
                    ) : null}
                    {board.transferText ? <p className="dx-dim dx-fc-hint">Transfer brief: {board.transferText}</p> : null}
                    {board.transfers.length ? (
                      <div className="dx-fc-list">
                        {board.transfers.slice().reverse().map((x, i) => (
                          <div key={`${x.at}-${i}`} className="dx-fc-row dx-fc-hint">
                            <span className="dx-lime">{x.from.callsign} to {x.to.callsign} at {clockText(view.startHour, view.t - Math.max(0, board.now - x.at), false)}.</span>
                            <span className="dx-dim">{x.text}</span>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </section>

                  <section className="dx-fc-sec" aria-label="After-call report">
                    <h3>After-call report</h3>
                    <pre className="dx-fc-report">{board.report.text}</pre>
                  </section>
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
