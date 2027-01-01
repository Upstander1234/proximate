// panels.jsx: the panels of the dispatcher's workstation. Each one draws the view (view.js) and
// asks for changes through `act`, which calls the dispatch core and shows what it refused.
import { Fragment, useEffect, useRef, useState } from "react";
import { INCIDENT_TYPES, PRIORITIES, NEED_LABELS } from "../core/types.js";
import { PRIORITY_COLORS, UNIT_COLORS } from "./mapView.js";
import { RESPONSE_LABELS, responseText } from "../core/response.js";
import { describeStatus } from "../../hospital/status.js";
import { busyFirst, clockText, elapsed, reportedText } from "./view.js";
import { itemsFor } from "../fireground/inspections.js";
import { ADDRESS_PROMPTS } from "../caller/addressConfirm.js";

const Section = ({ title, right, grow = 1, basis = 0, children }) => (
  <section className="dx-sec" style={{ flex: `${grow} ${grow ? 1 : 0} ${basis === 0 && !grow ? "auto" : basis}` }} aria-label={title}>
    <h2 className="dx-h"><span>{title}</span><span>{right}</span></h2>
    <div className="dx-body">{children}</div>
  </section>
);

/** Keeps a scrolling log on its newest line unless the reader has scrolled up. */
function useStickToEnd(count) {
  const end = useRef(null);
  useEffect(() => {
    const box = end.current?.closest(".dx-body");
    if (box && box.scrollHeight - box.scrollTop - box.clientHeight < 90) box.scrollTop = box.scrollHeight;
  }, [count]);
  return end;
}

export function CallQueue({ view, call, onSelect, act, dispatch, answer }) {
  return (
    <Section title="Phone lines" right={`${view.live.length} open`} grow={0}>
      <div style={{ maxHeight: 148, overflow: "auto" }}>
        {!view.live.length ? <p className="dx-pad dx-dim">All lines quiet.</p> : null}
        {view.live.map((c) => (
          <div key={c.id} className={`dx-row ${call?.id === c.id ? "dx-sel" : ""} ${c.state === "ringing" ? "dx-ringing" : ""}`} style={{ gridTemplateColumns: "34px minmax(0,1fr) auto auto" }}>
            <button type="button" className="dx-btn" onClick={() => onSelect({ kind: "call", id: c.id })}>{c.id}</button>
            <span className="dx-mono">{c.phone ?? "No number"}<br /><span className={c.state === "ringing" ? "dx-hot" : "dx-dim"}>{c.state === "ringing" ? "Ringing" : c.state === "held" ? "On hold" : "Talking"}{c.incident ? `, ${c.incident}` : ""}</span></span>
            <span className="dx-mono dx-dim">{elapsed(view.t - c.ringingAt)}</span>
            <span className="dx-line">
              {c.state === "ringing" || c.state === "held" ? <button type="button" className="dx-btn dx-go" onClick={() => answer(c.id)}>Answer</button> : null}
              {c.state === "active" ? <button type="button" className="dx-btn" onClick={() => act(() => dispatch.hold(c.id))}>Hold</button> : null}
              {c.state !== "ringing" ? <button type="button" className="dx-btn" onClick={() => act(() => dispatch.hangUp(c.id))}>End</button> : null}
            </span>
          </div>
        ))}
      </div>
    </Section>
  );
}

export function CallTalk({ call, dispatch, caller, act, inputRef, onLocate, onCallBack }) {
  const [say, setSay] = useState("");
  const [hints, setHints] = useState(false); // the interview is free text; hints are opt-in
  const end = useStickToEnd(call?.lines.length ?? 0);
  const talking = call?.state === "active";
  const ask = (words) => { if (talking && words.trim()) act(() => { caller.say(call.id, words.trim()); setSay(""); }); };
  return (
    <>
      <Section title={call ? `Call ${call.id}` : "Call"} right={call?.ali ? <button type="button" className="dx-btn" onClick={onLocate}>{call.ali.accuracyM ? `Phone ping, about ${Math.round(call.ali.accuracyM)} m` : "Landline location"}</button> : null}>
        {!call ? <p className="dx-pad dx-dim">Answer a line to start the interview.</p> : (
          <div className="dx-pad dx-talk" aria-live="polite">
            {!call.lines.length ? <p className="dx-dim">{call.state === "ringing" ? "Ringing." : call.state === "active" ? "The line is open. Start the interview." : "Nothing was said."}</p> : null}
            {call.lines.map((l, i) => (
              <p key={i} className={l.who === "caller" ? "" : "dx-dim"}><b className={l.who === "caller" ? "dx-lime" : ""}>{l.who === "caller" ? "CALLER" : "YOU"}</b>{l.text}</p>
            ))}
            {call.state === "ended" ? (
              <div className="dx-line">
                <span className="dx-hot">{call.endedBy === "dispatcher" ? "Call ended." : call.endedBy === "caller" ? "The caller hung up." : "The line dropped."}</span>
                <button type="button" className="dx-btn" onClick={() => onCallBack(call.id)}>Call back</button>
              </div>
            ) : null}
            <div ref={end} />
          </div>
        )}
      </Section>
      {call && Object.keys(call.reported).length ? (
        <Section title="Established" grow={0}>
          <dl className="dx-pad dx-form" style={{ maxHeight: 120, overflow: "auto", margin: 0 }}>
            {Object.entries(call.reported).map(([k, v]) => {
              const [label, value] = reportedText(dispatch, k, v.value);
              return [<dt key={`k${k}`} className="dx-dim">{label}</dt>, <dd key={`v${k}`} style={{ margin: 0 }}>{value}</dd>];
            })}
          </dl>
        </Section>
      ) : null}
      <div className="dx-sec dx-pad" style={{ flex: "0 0 auto", gap: 6 }}>
        {talking ? (
          <div className="dx-chips">
            {Object.entries(ADDRESS_PROMPTS).map(([kind, prompt]) => (
              <button type="button" key={kind} className="dx-btn" onClick={() => ask(prompt)}>{prompt}</button>
            ))}
          </div>
        ) : null}
        {talking && hints ? (
          <div className="dx-chips" style={{ maxHeight: 108, overflow: "auto" }}>
            {caller.suggestions(call.id, { hints: true }).map((q) => <button type="button" key={q} className="dx-btn" onClick={() => ask(q)}>{q}</button>)}
          </div>
        ) : null}
        <form className="dx-line" style={{ flexWrap: "nowrap" }} onSubmit={(e) => { e.preventDefault(); ask(say); }}>
          <input ref={inputRef} className="dx-field" value={say} disabled={!talking} aria-label="Say to the caller"
            placeholder={talking ? "Ask or tell the caller, then Enter" : "No caller on the line"} onChange={(e) => setSay(e.target.value)} />
          <button type="submit" className="dx-btn" disabled={!talking || !say.trim()}>Say</button>
          <button type="button" className={`dx-btn ${hints ? "dx-on" : ""}`} aria-pressed={hints} title="Suggested questions" onClick={() => setHints((h) => !h)}>Hints</button>
        </form>
      </div>
    </>
  );
}

export function IncidentList({ view, incident, onSelect }) {
  const [all, setAll] = useState(false);
  const list = view.incidents.filter((i) => all || i.open);
  return (
    <Section title="Incidents" basis={0} grow={2}
      right={<button type="button" className={`dx-btn ${all ? "dx-on" : ""}`} onClick={() => setAll((a) => !a)}>{all ? "All" : "Open"} {list.length}</button>}>
      {!list.length ? <p className="dx-pad dx-dim">No incidents.</p> : null}
      {list.map((i) => (
        <button type="button" key={i.id} className={`dx-row ${incident?.id === i.id ? "dx-sel" : ""}`} style={{ gridTemplateColumns: "4px minmax(0,1fr) auto" }}
          onClick={() => onSelect({ kind: "incident", id: i.id })}>
          <span className="dx-bar" style={{ background: PRIORITY_COLORS[i.priority] }} />
          <span><b className="dx-mono">{i.id}</b> P{i.priority} {i.typeLabel}</span>
          <span className={i.waiting ? "dx-hot" : "dx-lime"}>{i.statusLabel}</span>
          <span className="dx-dim">{i.addressName || "Location not established"}</span>
          <span className="dx-mono dx-dim">{elapsed(view.t - i.times.created)}</span>
        </button>
      ))}
    </Section>
  );
}

/** The fields the dispatcher sets: for a call with no incident yet, or to change one. */
function IncidentForm({ dispatch, incident, call, nearest, formRef, act, onMade }) {
  const [draft, setDraft] = useState({});
  const [query, setQuery] = useState(null);
  const source = incident ? incident.reported : call?.reported ?? {};
  const value = (k) => (k in draft ? draft[k] : source[k]?.value ?? "");
  const set = (k, v) => setDraft((d) => ({ ...d, [k]: v }));
  const address = value("address");
  const found = query && query.length > 1 ? dispatch.findAddress(query, 6) : [];
  const submit = (e) => {
    e.preventDefault();
    const fields = {};
    for (const k of ["address", "type", "priority", "patients", "complaint"]) {
      const v = value(k);
      if (v === "") continue;
      fields[k] = k === "priority" || k === "patients" ? Number(v) : v;
    }
    act(() => {
      const id = incident ? (dispatch.report(incident.id, fields), incident.id) : dispatch.create(call?.id ?? null, fields);
      setDraft({}); setQuery(null); onMade(id);
    });
  };
  return (
    <form ref={formRef} className="dx-pad dx-form" onSubmit={submit}>
      <label htmlFor="dx-address">Address</label>
      <input id="dx-address" className="dx-field" autoComplete="off" placeholder="Search street or place"
        value={query ?? (address ? dispatch.placeOf(address)?.name ?? address : "")}
        onChange={(e) => { setQuery(e.target.value); if (!e.target.value) set("address", ""); }} />
      {found.length || (nearest && !address) ? (
        <>
          <span />
          <div className="dx-chips">
            {found.map((p) => <button type="button" key={p.id} className="dx-btn" onClick={() => { set("address", p.id); setQuery(null); }}>{p.name}</button>)}
            {!found.length && nearest ? <button type="button" className="dx-btn" onClick={() => set("address", nearest.id)} title="Confirm with the caller first">Nearest to phone ping: {nearest.name}</button> : null}
          </div>
        </>
      ) : null}
      <label htmlFor="dx-type">Type</label>
      <select id="dx-type" className="dx-field" value={value("type")}
        onChange={(e) => setDraft((d) => ({ ...d, type: e.target.value, priority: INCIDENT_TYPES[e.target.value]?.priority ?? "" }))}>
        <option value="">Choose a type</option>
        {Object.entries(INCIDENT_TYPES).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}
      </select>
      <label htmlFor="dx-priority">Priority</label>
      <select id="dx-priority" className="dx-field" value={value("priority") || (incident?.priority ?? "")} onChange={(e) => set("priority", e.target.value)}>
        <option value="">By type</option>
        {Object.entries(PRIORITIES).map(([k, p]) => <option key={k} value={k}>{p.label}, {p.note.toLowerCase()}</option>)}
      </select>
      <label htmlFor="dx-patients">Patients</label>
      <input id="dx-patients" className="dx-field" type="number" min="0" max="50" value={value("patients")} onChange={(e) => set("patients", e.target.value)} />
      <label htmlFor="dx-complaint">Complaint</label>
      <input id="dx-complaint" className="dx-field" value={value("complaint")} onChange={(e) => set("complaint", e.target.value)} />
      <span />
      <div><button type="submit" className="dx-btn dx-go">{incident ? "Update record" : "Create incident"}<kbd>F8</kbd></button></div>
    </form>
  );
}

/** The dispatcher may send any free unit, recommended or not. */
function AnyUnit({ view, onAssign }) {
  return (
    <select className="dx-field" style={{ marginTop: 6 }} value="" aria-label="Assign any free unit" onChange={(e) => e.target.value && onAssign(e.target.value)}>
      <option value="">Assign another unit...</option>
      {view.units.filter((u) => !u.incident && (u.status === "available" || u.status === "clear")).map((u) => <option key={u.id} value={u.id}>{u.callsign}</option>)}
    </select>
  );
}

const CLOSE_AS = ["Completed", "Cancelled by caller", "Duplicate", "No patient found", "Patient refused"];

/** Supervisor decisions for a pursuit: approve, deny or terminate. */
function PursuitControls({ incidentId, pursuits, act }) {
  const st = pursuits.status(incidentId);
  if (!st || st.endedAt != null) return <p className="dx-pad dx-dim" style={{ margin: 0 }}>Pursuit ended: {st?.policyReview ?? "closed"}.</p>;
  const run = (fn) => act(() => { if (!fn(incidentId, undefined)) throw new Error("That pursuit decision is no longer open."); });
  return (
    <div className="dx-pad" style={{ borderTop: "1px solid #263244" }}>
      <div className="dx-dim">Pursuit: {st.policyReview}, {st.speedMph} mph, {st.distanceM} m.</div>
      <div className="dx-line" style={{ flexWrap: "wrap", marginTop: 4 }}>
        {!st.approved ? <button type="button" className="dx-btn dx-go" onClick={() => run(pursuits.approve)}>Approve pursuit</button> : null}
        {!st.approved ? <button type="button" className="dx-btn" onClick={() => run(pursuits.deny)}>Deny</button> : null}
        <button type="button" className="dx-btn" onClick={() => run(pursuits.terminate)}>Terminate</button>
      </div>
    </div>
  );
}

/** Landing zone work for an air medical call: pick, prepare, light, secure, talk down. */
function AirLz({ incidentId, air, act }) {
  const lz = air.lzFor(incidentId);
  const zones = air.zones(incidentId);
  const step = (fn) => act(() => { if (!fn()) throw new Error("That landing zone step is not ready."); });
  const button = (label, fn) => <button type="button" className="dx-btn" onClick={() => step(() => fn(incidentId))}>{label}</button>;
  return (
    <div className="dx-pad" style={{ borderTop: "1px solid #263244" }}>
      <div className="dx-dim">Landing zone: {lz?.zone ? `${lz.zone.name}, ${lz.stage}` : "none selected"}</div>
      <div className="dx-line" style={{ flexWrap: "wrap", marginTop: 4 }}>
        {!lz?.zone ? <button type="button" className="dx-btn" disabled={!zones.length} title={zones.length ? "Pick the nearest suitable open ground" : "No suitable landing zone near the scene"} onClick={() => step(() => air.pickZone(incidentId))}>Pick landing zone</button> : null}
        {lz?.stage === "picked" ? button("Prepare", air.prepareLz) : null}
        {lz?.stage === "prepared" ? button("Light", air.lightLz) : null}
        {lz?.stage === "lit" ? button("Secure", air.secureLz) : null}
        {lz?.stage === "secured" ? button("Talk down", air.talkDown) : null}
        {lz?.stage === "cleared" ? <span className="dx-lime">Cleared to land</span> : null}
      </div>
    </div>
  );
}

/** Manual apparatus work for the fire apparatus on scene at this incident. */
function ApparatusOps({ incident, fireground, act }) {
  const list = fireground?.status(incident.id).apparatus ?? [];
  if (!list.length) return null;
  const run = (unit, fn) => act(() => { const r = fn(unit); if (!r?.ok) throw new Error(r?.reason ?? "That apparatus action cannot be done now."); });
  return (
    <div className="dx-pad" style={{ borderTop: "1px solid #263244" }}>
      <div className="dx-dim">Apparatus on scene</div>
      {list.map((a) => {
        const w = a;
        return (
          <div key={a.unit} className="dx-line" style={{ flexWrap: "wrap", alignItems: "center" }}>
            <b className="dx-mono">{a.unit}</b><span className="dx-dim">{a.role}</span>
            <span className="dx-dim">Tank {w.tankL} of {w.tankMaxL} L{w.lps ? `, ${w.lps} L/s` : ""}</span>
            {w.lines.some((l) => l.gpm > 0) ? (
              <>
                {w.pumpOn
                  ? <button type="button" className="dx-btn" onClick={() => run(a.unit, fireground.disengagePump)}>Pump off</button>
                  : <button type="button" className="dx-btn" onClick={() => run(a.unit, fireground.engagePump)}>Engage pump</button>}
                {w.lines.map((l, i) => (
                  <Fragment key={l.name}>
                    {!l.deployed && !l.deploying ? <button type="button" className="dx-btn" onClick={() => run(a.unit, (u) => fireground.deployHose(u, i))}>Stretch {l.name}</button> : null}
                    {l.deploying ? <span className="dx-dim">{l.name} stretching</span> : null}
                    {l.deployed && !l.open ? <button type="button" className="dx-btn" onClick={() => run(a.unit, (u) => fireground.openLine(u, i))}>Open {l.name}</button> : null}
                    {l.open ? <button type="button" className="dx-btn dx-on" onClick={() => run(a.unit, (u) => fireground.closeLine(u, i))}>Shut {l.name}</button> : null}
                  </Fragment>
                ))}
              </>
            ) : null}
            {w.supply.charged ? <span className="dx-lime">Supply charged</span>
              : w.supply.charging ? <span className="dx-dim">Supply charging</span>
              : <button type="button" className="dx-btn" onClick={() => run(a.unit, fireground.connectSupply)}>Connect hydrant</button>}
            {w.ladder.available ? (w.ladder.raised ? <button type="button" className="dx-btn dx-on" onClick={() => run(a.unit, fireground.lowerLadder)}>Lower aerial</button>
              : w.ladder.raising ? <span className="dx-dim">Aerial raising</span>
              : <button type="button" className="dx-btn" onClick={() => run(a.unit, fireground.raiseLadder)}>Raise aerial</button>) : null}
            {w.hazmat.available ? (
              <>
                {!w.hazmat.suitDone && !w.hazmat.donning ? <button type="button" className="dx-btn" onClick={() => run(a.unit, fireground.donSuit)}>Don suit</button> : null}
                {w.hazmat.donning ? <span className="dx-dim">Donning suit</span> : null}
                {w.hazmat.suitDone && !w.hazmat.airOn ? <button type="button" className="dx-btn" onClick={() => run(a.unit, fireground.airOn)}>Air on</button> : null}
                {w.hazmat.airOn ? <span className="dx-dim">Air {w.hazmat.airMinutesLeft} min</span> : null}
                {w.hazmat.entered ? <button type="button" className="dx-btn dx-on" onClick={() => run(a.unit, fireground.leaveHazmat)}>Leave hot zone</button>
                  : <button type="button" className="dx-btn" onClick={() => run(a.unit, fireground.enterHazmat)}>Enter hazmat</button>}
              </>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

/** Station inspection checklist and pump test for one fire apparatus. */
function ApparatusCheck({ unit, fireground, act }) {
  const ap = fireground.apparatus(unit.id);
  const [check, setCheck] = useState({});
  const [reading, setReading] = useState(null);
  if (!ap) return null;
  const items = itemsFor(unit.kind);
  const rec = (fn, arg) => act(() => { const r = fn(unit.id, arg); if (!r?.ok) throw new Error(r?.reason ?? "That check could not be recorded."); });
  const standard = { pressurePsi: 150, flowGpm: ap.pumpTest?.reading?.flowGpm ?? 1000, durationMin: 10, leakMlMin: 0, ...(reading ?? {}) };
  const field = (key, label) => (
    <label className="dx-dim">{label} <input className="dx-field" style={{ width: 62 }} type="number" value={standard[key]}
      onChange={(e) => setReading({ ...standard, [key]: Number(e.target.value) })} /></label>
  );
  return (
    <div className="dx-pad" style={{ borderTop: "1px solid #263244" }}>
      <div className="dx-dim">Station checks: {ap.readiness.state}.{ap.readiness.reasons.length ? ` ${ap.readiness.reasons.join(" ")}` : ""}</div>
      <div className="dx-line" style={{ flexWrap: "wrap", marginTop: 4 }}>
        {items.length ? items.map((it) => (
          <label key={it.id} className="dx-dim"><input type="checkbox" checked={check[it.id] === true} onChange={(e) => setCheck((c) => ({ ...c, [it.id]: e.target.checked }))} /> {it.label}</label>
        )) : null}
        <button type="button" className="dx-btn" disabled={!!unit.incident} title={unit.incident ? "This unit is on a call" : undefined}
          onClick={() => rec(fireground.inspect, items.reduce((o, it) => ({ ...o, [it.id]: true }), {}))}>Record inspection</button>
        {ap.pumping ? (
          <>
            {field("pressurePsi", "psi")}{field("flowGpm", "gpm")}{field("durationMin", "min")}{field("leakMlMin", "ml/min")}
            <button type="button" className="dx-btn" disabled={!!unit.incident} title={unit.incident ? "This unit is on a call" : undefined}
              onClick={() => rec(fireground.pumpTest, standard)}>Record pump test</button>
          </>
        ) : null}
      </div>
    </div>
  );
}

export function IncidentRecord({ view, incident, call, nearest, dispatch, act, formRef, onSelect, onCallBack, air = null, fireground = null, pursuits = null, crews = null, onTake3d = null }) {
  const [note, setNote] = useState("");
  const inc = incident;
  const unit = (id) => view.units.find((u) => u.id === id);
  if (!inc) {
    const open = view.incidents.filter((i) => i.open);
    return (
      <Section title={call ? `New incident from ${call.id}` : "New incident"} grow={5}>
        {call && open.length ? (
          <div className="dx-pad">
            <select className="dx-field" value="" aria-label="Same as an open incident" onChange={(e) => e.target.value && act(() => { dispatch.link(e.target.value, call.id); onSelect({ kind: "incident", id: e.target.value }); })}>
              <option value="">Same emergency as an open incident?</option>
              {open.map((i) => <option key={i.id} value={i.id}>{i.id} {i.typeLabel}, {i.addressName}</option>)}
            </select>
          </div>
        ) : null}
        <IncidentForm key={call?.id ?? "none"} dispatch={dispatch} incident={null} call={call} nearest={nearest} formRef={formRef} act={act} onMade={(id) => onSelect({ kind: "incident", id })} />
      </Section>
    );
  }
  const plan = inc.open && inc.address ? dispatch.recommend(inc.id) : { needs: [], short: [] };
  const hospitals = plan.hospitals?.length ? plan.hospitals : dispatch.hospitals();
  // Hospitals whose receiving status is not plain open: high volume, diversion, or a service out.
  const flagged = hospitals.filter((h) => { const st = h.status; return st && (st.diversion.level !== "open" || Object.values(st.services ?? {}).some((s) => !s.ok)); });
  const assign = (id) => act(() => { if (!dispatch.assign(inc.id, id)) throw new Error("That unit is no longer free."); });
  const assigned = inc.units.map(unit).filter((u) => u?.incident === inc.id);
  const unsent = assigned.some((u) => inc.unitStatus[u.id] === "assigned");
  const responding = assigned.some((u) => ["dispatched", "enroute"].includes(inc.unitStatus[u.id]));
  const timeline = dispatch.timeline(inc.id);
  return (
    <Section title={`${inc.id}, ${inc.statusLabel}`} grow={5} right={<span style={{ color: PRIORITY_COLORS[inc.priority] }}>{inc.priorityLabel}</span>}>
      <div className="dx-pad">
        <div className="dx-line">
          {assigned.map((u) => (
            <span key={u.id} className="dx-tag" style={{ color: UNIT_COLORS[u.status] }}>
              {u.callsign} {u.label}{u.etaS != null && u.status === "enroute" ? ` ${elapsed(u.etaS)}` : ""}
              {inc.open ? <button type="button" className="dx-btn" style={{ marginLeft: 6, padding: "1px 4px" }} title={`Take ${u.callsign} off this incident`} aria-label={`Take ${u.callsign} off this incident`} onClick={() => act(() => dispatch.unassign(inc.id, u.id))}>×</button> : null}
            </span>
          ))}
          {!assigned.length && inc.open ? <span className="dx-hot">No unit assigned</span> : null}
          {assigned.filter((u) => u.timer).map((u) => (
            <span key={`timer-${u.id}`} className="dx-hot" role="status">Flag: {u.callsign} {u.label.toLowerCase()} for {elapsed(u.timer.ageS)}</span>
          ))}
          {assigned.filter((u) => u.welfare?.due).map((u) => (
            <button key={`welfare-${u.id}`} type="button" className="dx-btn" title={`${u.callsign} has been quiet for ${elapsed(u.welfare.quietS)}`}
              onClick={() => act(() => { if (!crews?.welfare(u.id)) throw new Error(`${u.callsign} could not be raised.`); })}>Check on crew ({u.callsign})</button>
          ))}
          {inc.open ? view.calls.filter((c) => inc.calls.includes(c.id) && c.state === "ended").slice(-1).map((c) => (
            <button type="button" key={c.id} className="dx-btn" onClick={() => onCallBack(c.id)}>Call back {c.phone}</button>
          )) : null}
          {responding ? <span className="dx-dim">Response: {responseText(inc)}</span> : null}
          {unsent ? (
            <>
              <label className="dx-dim" htmlFor={`dx-resp-${inc.id}`}>Response</label>
              <select id={`dx-resp-${inc.id}`} className="dx-field" style={{ width: "auto" }} value={inc.responseMode ?? "auto"}
                onChange={(e) => act(() => dispatch.response(inc.id, e.target.value))}>
                {Object.entries(RESPONSE_LABELS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
              </select>
              <button type="button" className="dx-btn dx-go" onClick={() => act(() => dispatch.send(inc.id))}>Send units<kbd>F9</kbd></button>
            </>
          ) : null}
        </div>
        {air && inc.open && assigned.some((u) => u.kind === "helicopter") ? <AirLz incidentId={inc.id} air={air} act={act} /> : null}
        {fireground && inc.open ? <ApparatusOps incident={inc} fireground={fireground} act={act} /> : null}
        {pursuits && inc.open && inc.type === "pursuit" ? <PursuitControls incidentId={inc.id} pursuits={pursuits} act={act} /> : null}
        {plan.reasons?.length ? <p className="dx-dim" style={{ margin: "6px 0 0" }}>{plan.reasons.join(". ")}.</p> : null}
        {plan.priority && plan.priority < inc.priority ? (
          <div className="dx-line" style={{ marginTop: 6 }}>
            <span className="dx-hot">The reports support {PRIORITIES[plan.priority].label.toLowerCase()}.</span>
            <button type="button" className="dx-btn" onClick={() => act(() => dispatch.report(inc.id, { priority: plan.priority }))}>Raise it</button>
          </div>
        ) : null}
        {plan.needs.map((n) => (
          <div key={n.need} style={{ marginTop: 6 }}>
            <div className={n.assigned.length < n.wanted ? "" : "dx-dim"}>{n.label}: {n.assigned.length} of {n.wanted}</div>
            {n.assigned.length < n.wanted ? n.options.slice(0, 3).map((o) => (
              <div key={o.unit} className="dx-line" style={{ flexWrap: "nowrap", alignItems: "baseline", marginTop: 2 }}>
                <button type="button" className="dx-btn" onClick={() => assign(o.unit)}>Assign</button>
                <b className="dx-mono" style={{ whiteSpace: "nowrap" }}>{unit(o.unit)?.callsign}</b>
                <span className="dx-mono" style={{ whiteSpace: "nowrap" }}>ETA {elapsed(o.etaS)}</span>
                <span className="dx-dim">{o.why.join(". ")}</span>
              </div>
            )) : null}
          </div>
        ))}
        {(plan.divert ?? []).slice(0, 2).map((d) => (
          <div key={d.unit} className="dx-line" style={{ marginTop: 6 }}>
            <button type="button" className="dx-btn" onClick={() => act(() => { dispatch.unassign(d.from, d.unit); dispatch.assign(inc.id, d.unit); })}>Turn round</button>
            <b className="dx-mono">{unit(d.unit)?.callsign}</b><span className="dx-mono">ETA {elapsed(d.etaS)}</span>
            <span className="dx-dim">now going to {d.from}</span>
          </div>
        ))}
        {plan.short.length ? (
          <div className="dx-line" style={{ marginTop: 6 }}>
            <span className="dx-hot">Not enough free: {plan.short.map((n) => NEED_LABELS[n].toLowerCase()).join(", ")}</span>
            {(plan.mutualAid ?? []).map((m) => <button type="button" key={m.need} className="dx-btn" onClick={() => act(() => dispatch.mutualAid(m.kind, undefined, inc.address))}>Mutual aid: {NEED_LABELS[m.need].toLowerCase()}</button>)}
          </div>
        ) : null}
        {inc.open ? <AnyUnit view={view} onAssign={assign} /> : null}
        {inc.open && inc.address && onTake3d ? (
          <div style={{ marginTop: 6 }}>
            <button type="button" className="dx-btn dx-go" title="Play this call in the 3D world with AI crews" onClick={() => onTake3d(inc.id)}>Take in 3D</button>
          </div>
        ) : null}
      </div>
      {inc.open ? <IncidentForm key={inc.id} dispatch={dispatch} incident={inc} call={call} nearest={nearest} formRef={formRef} act={act} onMade={() => {}} /> : null}
      {Object.keys(inc.reported).length ? (
        <div className="dx-pad dx-form">
          {Object.entries(inc.reported).filter(([k]) => !["address", "type", "priority"].includes(k)).map(([k, v]) => {
            const [label, text] = reportedText(dispatch, k, v.value);
            const by = v.from === "caller" || v.from === "dispatcher" ? null : unit(v.from)?.callsign ?? v.from;
            return [<span key={`k${k}`} className="dx-dim">{label}</span>, <span key={`v${k}`}>{text}{by ? <span className="dx-lime"> (from {by})</span> : null}</span>];
          })}
        </div>
      ) : null}
      {inc.open ? (
        <div className="dx-pad">
          <div className="dx-form">
            <label htmlFor="dx-dest">Hospital</label>
            <select id="dx-dest" className="dx-field" value={inc.destination ?? ""} onChange={(e) => e.target.value && act(() => dispatch.destination(inc.id, e.target.value))}>
              <option value="">Not decided</option>
              {hospitals.map((h) => {
                const div = h.diversion ?? h.status?.diversion?.level ?? "open";
                const tag = h.divert || div === "divert" ? ", diverted" : div === "saturation" ? ", high volume" : "";
                return <option key={h.id} value={h.id}>{h.name}{h.etaS != null ? `, ${elapsed(h.etaS)}` : ""}{h.suited ? ", suited" : ""}{tag}{h.offloadMin >= 10 ? `, ${h.offloadMin} min offload` : ""}</option>;
              })}
            </select>
            <label htmlFor="dx-hosp">Receiving</label>
            <div id="dx-hosp" className="dx-dim">
              {flagged.length ? flagged.map((h) => <div key={h.id}><b className="dx-mono">{h.name}</b>: {describeStatus(h.status)}</div>)
                : hospitals.some((h) => h.status) ? <div>All hospitals open.</div> : null}
            </div>
            <label htmlFor="dx-close">Close as</label>
            <select id="dx-close" className="dx-field" value="" onChange={(e) => e.target.value && act(() => dispatch.close(inc.id, e.target.value))}>
              <option value="">Keep open</option>
              {CLOSE_AS.map((d) => <option key={d}>{d}</option>)}
            </select>
          </div>
          <form className="dx-line" style={{ flexWrap: "nowrap", marginTop: 6 }} onSubmit={(e) => { e.preventDefault(); if (note.trim()) act(() => { dispatch.note(inc.id, note.trim()); setNote(""); }); }}>
            <input className="dx-field" value={note} aria-label="Add a note" placeholder="Add a note to the record" onChange={(e) => setNote(e.target.value)} />
            <button type="submit" className="dx-btn" disabled={!note.trim()}>Note</button>
          </form>
        </div>
      ) : <p className="dx-pad dx-dim">Disposition: {inc.disposition ?? "cleared by the crew"}.</p>}
      <div className="dx-h">Timeline</div>
      <ol className="dx-pad" style={{ margin: 0, listStyle: "none" }}>
        {timeline.map((e, n) => (
          <li key={`${e.seq} ${n}`} className="dx-line" style={{ flexWrap: "nowrap", alignItems: "baseline" }}>
            <span className="dx-mono dx-dim">{clockText(view.startHour, e.t)}</span><span>{e.text}</span>
          </li>
        ))}
      </ol>
    </Section>
  );
}

export function UnitRoster({ view, selected, onSelect, dispatch, act, fireground = null, stops = null, crews = null }) {
  const free = view.units.filter((u) => u.status === "available" && !u.incident).length;
  return (
    <Section title="Units" right={`${free} of ${view.units.length} free`} grow={3}>
      {busyFirst(view.units).map((u) => {
        const on = selected?.kind === "unit" && selected.id === u.id;
        const out = u.status === "unavailable";
        const toggle = () => act(() => { if (!(out ? dispatch.inService(u.id) : dispatch.outOfService(u.id))) throw new Error(`${u.callsign} could not be changed.`); });
        return (
          <Fragment key={u.id}>
          <button type="button" className={`dx-row ${on ? "dx-sel" : ""}`} style={{ gridTemplateColumns: "88px minmax(0,1fr) auto" }}
            onClick={() => onSelect({ kind: "unit", id: u.id })}>
            <b className="dx-mono">{u.callsign}</b>
            <span style={{ color: UNIT_COLORS[u.status] }}>{u.label}{u.incident ? `, ${u.incident}` : ""}{u.etaS != null ? ` ${elapsed(u.etaS)}` : ""}{u.timer ? <b className="dx-hot"> Flag: {Math.round(u.timer.limitS / 60)} min+</b> : null}</span>
            <span className="dx-mono dx-dim">{u.level ?? u.agency.toUpperCase()}</span>
            {on ? (
              <span className="dx-dim" style={{ gridColumn: "1 / -1" }}>
                {u.bound ? `Driving to ${u.bound}. ` : `At ${view.nameOf(u.at ?? u.home)}. `}Station: {view.nameOf(u.home)}.<br />
                Crew: {u.personnel.map((p) => p.name).join(", ")}.{u.roles?.pilot ? ` Pilot: ${u.roles.pilot}.` : ""}<br />Carries: {u.equipment.join(", ")}.
                {u.air ? <><br />Air: {u.air.state}. Fuel {Math.round(u.air.fuelFraction * 100)} percent, maintenance {u.air.maintenanceH} of {u.air.maintenanceLimitH} hours. Weather: {u.air.weatherOk ? "within limits" : u.air.reasons.join(", ")}.</> : null}
                {fireground?.apparatus(u.id) ? <><br />Apparatus: {fireground.apparatus(u.id).role}, {fireground.apparatus(u.id).seats} seats. Jobs: {fireground.apparatus(u.id).jobs.join(", ")}.</> : null}
              </span>
            ) : null}
          </button>
          {on ? (
            <div className="dx-pad dx-sel">
              <button type="button" className="dx-btn" disabled={!!u.incident} title={u.incident ? "This unit is on a call" : undefined} onClick={toggle}>{out ? "Put back in service" : "Take out of service"}</button>
              {u.welfare?.due && crews ? (
                <button type="button" className="dx-btn" onClick={() => act(() => { if (!crews.welfare(u.id)) throw new Error(`${u.callsign} could not be raised.`); })}>Check on crew</button>
              ) : null}
              {u.welfare && !u.welfare.due ? <span className="dx-dim">Crew quiet for {elapsed(u.welfare.quietS)}. Welfare check sent.</span> : null}
              {stops && u.agency === "police" && !u.incident && (u.status === "available" || u.status === "clear") ? (
                <>
                  <button type="button" className="dx-btn" onClick={() => act(() => { if (!stops.start(u.id, dispatch.time, { kind: "vehicle" })) throw new Error("That patrol unit cannot start a stop now."); })}>Start traffic stop</button>
                  <button type="button" className="dx-btn" onClick={() => act(() => { if (!stops.start(u.id, dispatch.time, { kind: "pedestrian" })) throw new Error("That patrol unit cannot start a stop now."); })}>Start pedestrian stop</button>
                </>
              ) : null}
              {u.air ? <button type="button" className="dx-btn" disabled={!!u.incident} onClick={() => act(() => { if (!dispatch.refuel(u.id)) throw new Error(`${u.callsign} can only refuel at the air base.`); })}>Refuel</button> : null}
              {u.air ? <button type="button" className="dx-btn" disabled={!!u.incident} onClick={() => act(() => { if (!dispatch.service(u.id)) throw new Error(`${u.callsign} can only be serviced at the air base.`); })}>Service</button> : null}
              {fireground?.apparatus(u.id) ? <ApparatusCheck unit={u} fireground={fireground} act={act} /> : null}
            </div>
          ) : null}
          </Fragment>
        );
      })}
    </Section>
  );
}

export function RadioPanel({ view, incident, selected, crews, act }) {
  const [to, setTo] = useState("");
  const [say, setSay] = useState("");
  const [only, setOnly] = useState(false);
  const log = view.radio.filter((r) => !only || (incident && r.incident === incident.id));
  const end = useStickToEnd(log.length);
  const target = to || (selected?.kind === "unit" ? selected.id : incident?.units[0]) || view.units[0]?.id;
  const sign = (id) => (id === "dispatch" ? "Dispatch" : id === "all" ? "All units" : view.units.find((u) => u.id === id)?.callsign ?? id);
  return (
    <>
      <Section title="Radio" basis={0} grow={1} right={<button type="button" className={`dx-btn ${only ? "dx-on" : ""}`} onClick={() => setOnly((o) => !o)}>This incident</button>}>
        <div className="dx-pad" aria-live="polite">
          {!log.length ? <p className="dx-dim">Nothing on the air.</p> : null}
          {log.map((r) => (
            <div key={r.id} className="dx-line" style={{ flexWrap: "nowrap", alignItems: "baseline" }}>
              <span className="dx-mono dx-dim">{clockText(view.startHour, r.t)}</span>
              <b className={`dx-mono ${r.from === "dispatch" ? "dx-dim" : "dx-lime"}`} style={{ whiteSpace: "nowrap" }}>{sign(r.from)}</b>
              <span>{r.text}</span>
            </div>
          ))}
          <div ref={end} />
        </div>
      </Section>
      <form className="dx-sec dx-pad dx-line" style={{ flex: "0 0 auto", flexDirection: "row", flexWrap: "nowrap" }}
        onSubmit={(e) => { e.preventDefault(); if (say.trim() && target) act(() => { crews.say(target, say.trim()); setSay(""); }); }}>
        <select className="dx-field" style={{ width: 120 }} value={target ?? ""} aria-label="Radio to" onChange={(e) => setTo(e.target.value)}>
          {view.units.map((u) => <option key={u.id} value={u.id}>{u.callsign}</option>)}
        </select>
        <input className="dx-field" value={say} aria-label="Radio message" placeholder="Transmit, then Enter" onChange={(e) => setSay(e.target.value)} />
        <button type="submit" className="dx-btn" disabled={!say.trim()}>Transmit</button>
      </form>
    </>
  );
}
