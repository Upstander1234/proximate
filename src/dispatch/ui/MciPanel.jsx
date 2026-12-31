// MciPanel.jsx: the dispatcher's major incident desk (wishlist W197). Declare a mass casualty
// incident, set up command and the incident areas, read the resource board and objectives, watch
// the loading order, track missing people, demobilize and read the after-action report.
// A view over the MCI controller (../../mci/controller.js); errors are shown inside the desk.
import { useState } from "react";
import "./mci.css";
import { TAGS, TAG_KEYS, TAG_CSS } from "../../mci/triage.js";
import { AREA_KINDS, AREAS } from "../../mci/areas.js";
import { ROLES, ROLE_KEYS, AGENCIES, AGENCY_KEYS, COMMAND_MODES } from "../../mci/roles.js";
import { boardLines } from "../../mci/board.js";
import { clockText } from "./view.js";
import MciCasualties from "./MciCasualties.jsx";

const OBJ_LABEL = { met: "Met", open: "Open", missed: "Missed", na: "N/A" };

function TagChips({ counts }) {
  return (
    <div className="dx-mci-chips">
      {TAG_KEYS.map((k) => (
        <span key={k} className="dx-mci-count" style={{ background: TAG_CSS[k], color: k === "delayed" ? "#1B1D1B" : "#fff" }}>
          {TAGS[k].label} {counts.byTag[k]}
        </span>
      ))}
      <span className="dx-mci-count dx-mci-count-off">Not tagged {counts.untriaged}</span>
      <span className="dx-dim">of {counts.total}</span>
    </div>
  );
}

export default function MciPanel({ view, mci, incidentId, onPick, refresh, onClose }) {
  const [err, setErr] = useState("");
  const [areaPick, setAreaPick] = useState({});
  const run = (fn) => { try { fn(); setErr(""); } catch (e) { setErr(e.message ?? String(e)); } refresh(); };

  const incident = incidentId ? view.incidents.find((i) => i.id === incidentId) ?? null : null;
  const declaredIds = mci.declaredIncidents();
  const choices = [...new Set([...view.incidents.filter((i) => i.open).map((i) => i.id), ...declaredIds])];
  const state = incidentId ? mci.plan(incidentId) : null;
  const board = state ? mci.board(incidentId) : null;
  const report = state && board.demobilized ? mci.afterAction(incidentId) : null;
  const locations = incident && !state ? mci.locations(incidentId) : [];
  const units = incident ? view.units.filter((u) => u.incident === incident.id || u.status === "available") : [];
  const incidentText = (i) => `${i.typeLabel}, ${i.addressName}${i.open ? "" : " (closed)"}`;
  const pickIncident = (cid) => { setErr(""); setAreaPick({}); onPick(cid); };

  return (
    <div className="dx-mci-overlay" role="dialog" aria-modal="false" aria-label="Major incident desk">
      <div className="dx-mci-card">
        <header className="dx-mci-head">
          <span className="dx-title">Major incident desk</span>
          {choices.length ? (
            <select className="dx-field dx-mci-pick" aria-label="Incident" value={incidentId ?? ""}
              onChange={(e) => { if (e.target.value) pickIncident(e.target.value); }}>
              {!incidentId ? <option value="">Pick an incident</option> : null}
              {choices.map((cid) => {
                const i = view.incidents.find((x) => x.id === cid);
                return <option key={cid} value={cid}>{cid}{i ? ` ${incidentText(i)}` : ""}{declaredIds.includes(cid) ? " [MCI]" : ""}</option>;
              })}
            </select>
          ) : null}
          <span className="dx-note" role="status">{err}</span>
          <span className="dx-grow" />
          <button type="button" className="dx-btn" onClick={onClose}>Close<kbd>Esc</kbd></button>
        </header>
        <div className="dx-mci-body">
          {!incident ? (
            <div className="dx-mci-empty">
              <p className="dx-dim">
                {choices.length
                  ? "Pick an open incident to run it as a mass casualty incident, or pick one already declared."
                  : "No open incident. Take a call and open an incident on the board first."}
              </p>
              {choices.length ? (
                <div className="dx-line">
                  {choices.map((cid) => (
                    <button type="button" key={cid} className="dx-btn" onClick={() => pickIncident(cid)}>
                      {cid}{declaredIds.includes(cid) ? " [MCI]" : ""}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : !state ? (
            <div className="dx-mci-empty">
              <p><b>{incident.id}</b> {incidentText(incident)}. {incident.statusLabel}.</p>
              <p className="dx-dim">
                Declaring a mass casualty incident opens a resource board for it: a START triage tag for every casualty,
                command roles, a casualty collection point and the other incident areas, ambulance staging and loading
                order, spread across hospitals, missing people, objectives and an after-action report.
              </p>
              <button type="button" className="dx-btn dx-go" onClick={() => run(() => mci.declare(incident.id))}>Declare mass casualty incident</button>
            </div>
          ) : (
            <>
              <div className="dx-mci-summary">
                <div className="dx-line">
                  <b>{incident.id}</b><span>{incident.typeLabel}, {incident.addressName}</span>
                  {board.demobilized
                    ? <span className="dx-lime">Demobilized {clockText(view.startHour, board.demobilizedAt, false)}</span>
                    : <span className="dx-lime">Declared {clockText(view.startHour, board.declaredAt, false)}</span>}
                  {incident.open ? null : <span className="dx-dim">Incident {incident.statusLabel.toLowerCase()}</span>}
                </div>
                <TagChips counts={board.counts} />
                <pre className="dx-mci-lines">{boardLines(board).join("\n")}</pre>
              </div>
              <div className="dx-mci-grid">
                <div className="dx-mci-col">
                  <section className="dx-mci-sec" aria-label="Objectives">
                    <h3>Objectives</h3>
                    <ul className="dx-mci-objs">
                      {board.objectives.map((o) => (
                        <li key={o.id}>
                          <span className={`dx-mci-obj dx-mci-obj-${o.status}`}>{OBJ_LABEL[o.status] ?? o.status}</span>
                          <span>{o.text}{o.detail ? <span className="dx-dim">: {o.detail}</span> : null}</span>
                        </li>
                      ))}
                    </ul>
                  </section>

                  <section className="dx-mci-sec" aria-label="Command">
                    <h3>Command</h3>
                    <div className="dx-line" role="group" aria-label="Command mode">
                      {Object.entries(COMMAND_MODES).map(([mode, label]) => (
                        <button type="button" key={mode} className={`dx-btn ${board.command.mode === mode ? "dx-on" : ""}`} aria-pressed={board.command.mode === mode}
                          onClick={() => run(() => mci.setCommand(incident.id, {
                            mode,
                            agencies: mode === "unified"
                              ? (board.command.agencies.length >= 2 ? board.command.agencies : ["ems", "fire"])
                              : board.command.agencies,
                          }))}>{label}</button>
                      ))}
                    </div>
                    {board.command.mode === "unified" ? (
                      <div className="dx-line" role="group" aria-label="Agencies in unified command">
                        <span className="dx-dim">Agencies:</span>
                        {AGENCY_KEYS.map((a) => {
                          const on = board.command.agencies.includes(a);
                          return (
                            <button type="button" key={a} className={`dx-btn ${on ? "dx-on" : ""}`} aria-pressed={on}
                              onClick={() => run(() => mci.setCommand(incident.id, {
                                mode: "unified",
                                agencies: on ? board.command.agencies.filter((x) => x !== a) : [...board.command.agencies, a],
                              }))}>{AGENCIES[a]}</button>
                          );
                        })}
                      </div>
                    ) : null}
                    {ROLE_KEYS.map((r) => {
                      const held = board.command.roles[r];
                      return (
                        <div key={r} className="dx-line dx-mci-role">
                          <label htmlFor={`mci-role-${r}`}>{ROLES[r].label}</label>
                          <select id={`mci-role-${r}`} className="dx-field" value={held?.unit ?? ""}
                            onChange={(e) => run(() => (e.target.value ? mci.setRole(incident.id, r, { unit: e.target.value }) : mci.clearRole(incident.id, r)))}>
                            <option value="">Not assigned</option>
                            {held?.unit && !units.some((u) => u.id === held.unit) ? <option value={held.unit}>{held.name ?? held.unit}</option> : null}
                            {units.map((u) => (
                              <option key={u.id} value={u.id}>{u.callsign ?? u.id}{u.incident === incident.id ? "" : " (free)"}</option>
                            ))}
                          </select>
                        </div>
                      );
                    })}
                  </section>

                  <section className="dx-mci-sec" aria-label="Incident areas">
                    <h3>Incident areas</h3>
                    <p className="dx-dim">Set the casualty collection point, treatment area, transport area and ambulance staging on the map.</p>
                    {AREA_KINDS.map((k) => {
                      const a = board.areas[k];
                      return (
                        <div key={k} className="dx-mci-area">
                          <div>
                            <b>{AREAS[k].label}</b>{" "}
                            {a
                              ? <span className="dx-lime">{a.label || "Set"}{a.t != null ? ` (${clockText(view.startHour, a.t, false)})` : ""}</span>
                              : <span className="dx-dim">Not set</span>}
                          </div>
                          <div className="dx-dim dx-mci-hint">{AREAS[k].note}</div>
                          <div className="dx-line">
                            <select className="dx-field" aria-label={`Place for the ${AREAS[k].label.toLowerCase()}`} value={areaPick[k] ?? ""}
                              onChange={(e) => setAreaPick((p) => ({ ...p, [k]: e.target.value }))}>
                              <option value="">Pick a place</option>
                              {locations.map((l, i) => <option key={l.key} value={String(i)}>{l.label}</option>)}
                            </select>
                            <button type="button" className="dx-btn" disabled={areaPick[k] == null || areaPick[k] === ""}
                              onClick={() => { const l = locations[Number(areaPick[k])]; if (l) run(() => mci.setArea(incident.id, k, { x: l.x, y: l.y, label: l.label })); }}>Set</button>
                            {a ? <button type="button" className="dx-btn" onClick={() => run(() => mci.clearArea(incident.id, k))}>Clear</button> : null}
                          </div>
                        </div>
                      );
                    })}
                  </section>
                </div>

                <div className="dx-mci-col">
                  <MciCasualties board={board} mci={mci} incidentId={incident.id} run={run} />

                  <section className="dx-mci-sec" aria-label="Demobilization">
                    <h3>Demobilization</h3>
                    {board.demobilized ? (
                      <p className="dx-dim">
                        Demobilized at {clockText(view.startHour, board.demobilizedAt, false)} by {board.plan?.demobilizedBy ?? "dispatch"}. The after-action report is final.
                      </p>
                    ) : (
                      <p className="dx-dim">
                        Demobilizing records the end time and settles every objective in the after-action report.{" "}
                        <button type="button" className="dx-btn" onClick={() => run(() => mci.demobilize(incident.id))}>Demobilize incident</button>
                      </p>
                    )}
                  </section>

                  {report ? (
                    <section className="dx-mci-sec" aria-label="After-action report">
                      <h3>After-action report</h3>
                      <pre className="dx-mci-report">{report.text}</pre>
                    </section>
                  ) : null}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
