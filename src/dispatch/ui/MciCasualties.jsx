// MciCasualties.jsx: the casualty list, loading order and family reunification sections of the
// dispatcher's major incident desk (MciPanel.jsx). A pure view over the resource board from
// ../../mci/board.js; every change goes through the MCI controller's `run`.
import { useState } from "react";
import { TAGS, TAG_KEYS, TAG_CSS, tagShort } from "../../mci/triage.js";
import { PLACEMENTS, PLACEMENT_LABELS } from "../../mci/areas.js";
import { LOCATION_LABELS } from "../../mci/board.js";

/** A START tag drawn as a coloured chip. */
export function TagChip({ tag }) {
  const t = tag ? TAGS[tag] : null;
  const style = t
    ? { background: TAG_CSS[tag], color: tag === "delayed" ? "#1B1D1B" : "#fff", borderColor: TAG_CSS[tag] }
    : { borderColor: "#5A5F57", color: "#9C9E93" };
  return <span className="dx-mci-chip" style={style}>{t ? t.label : "Untagged"}</span>;
}

export default function MciCasualties({ board, mci, incidentId, run }) {
  const [identifyId, setIdentifyId] = useState("");
  const [identifyName, setIdentifyName] = useState("");
  const [linkPick, setLinkPick] = useState({});
  const [missingName, setMissingName] = useState("");
  const [missingDesc, setMissingDesc] = useState("");
  const rows = board.rows;
  const hospitalName = (hid) => board.hospitals.find((h) => h.id === hid)?.name ?? hid;
  const loads = board.transport.loads;
  const next = loads[0] ?? null;
  const unidentified = rows.filter((r) => !r.identified);
  const pickCasualty = identifyId || unidentified[0]?.id || rows[0]?.id || "";

  const submitIdentify = (e) => {
    e.preventDefault();
    if (!pickCasualty || !identifyName.trim()) return;
    run(() => mci.identify(pickCasualty, { name: identifyName.trim(), by: "dispatcher" }));
    setIdentifyName("");
  };
  const submitMissing = (e) => {
    e.preventDefault();
    if (!missingName.trim() && !missingDesc.trim()) return;
    run(() => mci.reportMissing(incidentId, { name: missingName.trim(), description: missingDesc.trim(), by: "dispatcher" }));
    setMissingName(""); setMissingDesc("");
  };

  return (
    <>
      <section className="dx-mci-sec" aria-label="Loading order">
        <h3>Loading order</h3>
        {next ? (
          <div className="dx-mci-next">
            <span>
              Next: <b className="dx-mono">{next.casualtyId}</b> {next.label} <TagChip tag={next.tag} /> on <b>{next.callsign}</b> to <b>{next.hospitalName}</b>
              {next.overCapacity ? <span className="dx-hot"> (hospital over capacity)</span> : null}
            </span>
            <button type="button" className="dx-btn dx-go" onClick={() => run(() => mci.load(next.casualtyId, { unit: next.ambulanceId, hospital: next.hospitalId }))}>
              Load next
            </button>
          </div>
        ) : (
          <p className="dx-dim">{board.transport.waiting.length ? "No casualty can be loaded now." : "Nobody is waiting for transport."}</p>
        )}
        {loads.length > 1 ? (
          <ol className="dx-mci-list">
            {loads.slice(1).map((l) => (
              <li key={l.casualtyId}>
                <b className="dx-mono">{l.casualtyId}</b> {l.label} <TagChip tag={l.tag} /> on {l.callsign} to {l.hospitalName}
                {l.overCapacity ? <span className="dx-hot"> (over capacity)</span> : null}
              </li>
            ))}
          </ol>
        ) : null}
        {board.transport.waiting.length ? (
          <p className="dx-dim">
            Waiting: {board.transport.waiting.map((w) => `${w.id} (${w.tag ? tagShort(w.tag) : "untagged"}${w.reason ? `, ${w.reason}` : ""})`).join("; ")}.
          </p>
        ) : null}
      </section>

      <section className="dx-mci-sec" aria-label="Casualties">
        <h3>
          Casualties <span className="dx-dim">{rows.length}</span>
          <button type="button" className="dx-btn" onClick={() => run(() => mci.addCasualty(incidentId))}>Add casualty</button>
        </h3>
        {rows.length ? (
          <table className="dx-mci-table">
            <thead><tr><th>Casualty</th><th>START tag</th><th>Where</th><th /></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <b className="dx-mono">{r.id}</b> {r.name ?? r.label ?? ""}
                    {r.retags ? <span className="dx-dim" title={`Retagged ${r.retags} time${r.retags === 1 ? "" : "s"}`}> (retagged)</span> : null}
                    {r.reunifiedAt != null ? <span className="dx-lime"> (reunited)</span> : null}
                  </td>
                  <td>
                    <div className="dx-mci-tags" role="group" aria-label={`START tag for ${r.id}`}>
                      {TAG_KEYS.map((k) => (
                        <button type="button" key={k} className={`dx-mci-tagbtn ${r.tag === k ? "dx-on" : ""}`} style={{ "--tag": TAG_CSS[k] }}
                          aria-pressed={r.tag === k} aria-label={`${r.id} ${TAGS[k].label}`} title={`${TAGS[k].label} (${TAGS[k].colorName})`}
                          disabled={r.location === "delivered"}
                          onClick={() => run(() => mci.tag(r.id, { tag: k, by: "dispatcher" }))}>{TAGS[k].letter}</button>
                      ))}
                    </div>
                  </td>
                  <td>
                    {r.location === "aboard" || r.location === "delivered" ? (
                      <span>{LOCATION_LABELS[r.location]}{r.hospital ? ` to ${hospitalName(r.hospital)}` : ""}</span>
                    ) : (
                      <select className="dx-field" aria-label={`Where ${r.id} is`} value={r.location}
                        onChange={(e) => run(() => mci.place(r.id, e.target.value, { by: "dispatcher" }))}>
                        {PLACEMENTS.map((p) => <option key={p} value={p}>{PLACEMENT_LABELS[p]}</option>)}
                      </select>
                    )}
                  </td>
                  <td>
                    {r.location === "aboard" ? (
                      <button type="button" className="dx-btn" title="Hand over at the hospital" onClick={() => run(() => mci.deliver(r.id))}>Delivered</button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="dx-dim">No casualties on this incident yet. Add one for each patient reported.</p>}
        {rows.length ? (
          <form className="dx-line dx-mci-form" onSubmit={submitIdentify}>
            <select className="dx-field" aria-label="Casualty to identify" value={pickCasualty} onChange={(e) => setIdentifyId(e.target.value)}>
              {rows.map((r) => <option key={r.id} value={r.id}>{r.id} {r.name ?? r.label ?? ""}{r.identified ? "" : " (no name)"}</option>)}
            </select>
            <input className="dx-field" aria-label="Name of the casualty" placeholder="Name" value={identifyName} onChange={(e) => setIdentifyName(e.target.value)} />
            <button type="submit" className="dx-btn" disabled={!identifyName.trim() || !pickCasualty}>Identify</button>
          </form>
        ) : null}
      </section>

      <section className="dx-mci-sec" aria-label="Missing people and family reunification">
        <h3>Missing people and family reunification</h3>
        <p className="dx-dim">
          Missing person reports: {board.family.reported} ({board.family.missing} missing, {board.family.located} found safe, {board.family.reunified} reunified).
          Unidentified casualties: {board.family.unidentified} of {board.counts.total}.
        </p>
        {board.missing.map((m) => (
          <div key={m.id} className="dx-line dx-mci-missing">
            <b className="dx-mono">{m.id}</b>
            <span>{m.name || "No name"}{m.description ? `, ${m.description}` : ""}</span>
            <span className={m.status === "missing" ? "dx-hot" : "dx-lime"}>
              {m.status === "missing" ? "Missing" : m.status === "located" ? "Found safe" : `Reunified${m.casualtyId ? ` with ${m.casualtyId}` : ""}`}
            </span>
            {m.status === "missing" ? (
              <button type="button" className="dx-btn" onClick={() => run(() => mci.missingStatus(incidentId, m.id, "located"))}>Found safe</button>
            ) : null}
            {m.status !== "reunified" ? (
              <>
                <select className="dx-field" aria-label={`Casualty reunited with ${m.id}`} value={linkPick[m.id] ?? ""}
                  onChange={(e) => setLinkPick((p) => ({ ...p, [m.id]: e.target.value }))}>
                  <option value="">Reunite with casualty...</option>
                  {rows.map((r) => <option key={r.id} value={r.id}>{r.id} {r.name ?? r.label ?? ""}</option>)}
                </select>
                <button type="button" className="dx-btn" disabled={!linkPick[m.id]}
                  onClick={() => run(() => mci.reunite(incidentId, m.id, { casualtyId: linkPick[m.id], by: "dispatcher" }))}>Reunite</button>
              </>
            ) : null}
          </div>
        ))}
        <form className="dx-line dx-mci-form" onSubmit={submitMissing}>
          <input className="dx-field" aria-label="Missing person name" placeholder="Name" value={missingName} onChange={(e) => setMissingName(e.target.value)} />
          <input className="dx-field" aria-label="Missing person description" placeholder="Description (age, clothing)" value={missingDesc} onChange={(e) => setMissingDesc(e.target.value)} />
          <button type="submit" className="dx-btn" disabled={!missingName.trim() && !missingDesc.trim()}>Report missing</button>
        </form>
      </section>
    </>
  );
}
