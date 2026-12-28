// DealerScreen.jsx: a vehicle seller in 3D, with the same buying, financing and selling rules as the
// 2D dealer panel (campaign/LifeHub.jsx). Click a vehicle, or step with the arrow keys or A and D.
// Every purchase goes through setG, which saves the story.
import { useCallback, useMemo, useState } from "react";
import { VEHICLES, buyBlock, buyVehicle, sellVehicle } from "../../../campaign/transport.js";
import { JOBS } from "../../../campaign/life.js";
import RideScreen, { Action } from "./RideScreen.jsx";
import { dollars, styles } from "./rideUi.js";
import { useStage } from "./useStage.js";

const paidJob = (jobId) => (JOBS[jobId]?.pay || 0) > 0;
const details = (v) => (v.kind === "car"
  ? [`Gas $${v.gasPerKm.toFixed(2)}/km`, `Breakdown ${+(v.breakdownPerTrip * 100).toFixed(1)}% per trip`, `Insurance $${v.insuranceWeekly}/week`]
  : [`${v.speed} km/h`, `${v.lock === "ulock" ? "U-lock" : "Cable lock"}`]);

/** What selling the owned vehicle brings in, and why it cannot be sold now (the rule in sellVehicle). */
function sale(g, kind, id) {
  const resale = VEHICLES[id].price * (kind === "car" ? 0.55 : 0.5);
  const loan = kind === "car" ? g.life.transport?.carLoan?.balance || 0 : 0;
  const net = +(resale - loan).toFixed(2);
  return { net, reason: net < 0 && (g.money || 0) < -net ? `You need ${dollars(-net)} to clear the loan first` : null };
}

export default function DealerScreen({ kind, title, build, g, setG, close }) {
  const ids = useMemo(() => Object.keys(VEHICLES).filter((id) => VEHICLES[id].kind === kind), [kind]);
  const owned = g.life?.transport?.[kind] || null;
  const [selected, setSelected] = useState(null);
  const step = useCallback((by) => setSelected((now) => {
    const i = ids.indexOf(now);
    return ids[i < 0 ? (by > 0 ? 0 : ids.length - 1) : (i + by + ids.length) % ids.length];
  }), [ids]);
  const view = useMemo(() => ({ owned, selected }), [owned, selected]);
  const { hostRef, ready, error } = useStage(build, view, (id) => { if (ids.includes(id)) setSelected(id); });
  const v = VEHICLES[selected];
  const selling = owned && VEHICLES[owned] ? sale(g, kind, owned) : null;

  return (
    <RideScreen title={title} cash={g.money || 0} hostRef={hostRef} ready={ready} error={error} close={close} onStep={step}>
      <div style={styles.rule}>
        {ids.map((id) => (
          <button key={id} type="button" onClick={() => setSelected(id)}
            style={{ ...styles.button, display: "flex", justifyContent: "space-between", gap: 10, width: "100%", marginBottom: 6,
              borderColor: id === selected ? "#e0a84a" : "#3b5562" }}>
            <span>{VEHICLES[id].name}</span><span>{dollars(VEHICLES[id].price)}</span>
          </button>
        ))}
      </div>
      {v ? (
        <div style={styles.rule}>
          <div style={{ fontWeight: 600 }}>{v.name}</div>
          {details(v).map((line) => <div key={line} style={styles.dim}>{line}</div>)}
          <Action primary label={`Buy for ${dollars(v.price)}`} reason={buyBlock(g, selected, {}, { isPaidJob: paidJob })}
            onClick={() => setG((s) => buyVehicle(s, selected, {}, { isPaidJob: paidJob }))} />
          {kind === "car" ? (
            <Action label={`Finance with ${dollars(v.price * 0.1)} down`} reason={buyBlock(g, selected, { finance: true }, { isPaidJob: paidJob })}
              onClick={() => setG((s) => buyVehicle(s, selected, { finance: true }, { isPaidJob: paidJob }))} />
          ) : null}
        </div>
      ) : (
        <div style={{ ...styles.rule, ...styles.dim }}>Click a {kind === "car" ? "car" : "bike"} to look it over.</div>
      )}
      {selling ? (
        <div style={styles.rule}>
          <div>You own the {VEHICLES[owned].name.toLowerCase()}.</div>
          <Action label={selling.net < 0 ? `Sell and pay off ${dollars(-selling.net)}` : `Sell for ${dollars(selling.net)}`}
            reason={selling.reason} onClick={() => setG((s) => sellVehicle(s, kind))} />
        </div>
      ) : null}
    </RideScreen>
  );
}
