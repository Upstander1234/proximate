import { useState } from "react";
import { C, MONO } from "../theme.js";
import { RN } from "../gear.js";
import { orderBlockReason } from "../orderGates.js";
import { LIMBS as TARGET_LIMBS, IV_GAUGES, DEFAULT_IV_GAUGE, tqTargets, defaultTqLimb, ivTargets, defaultIvSite } from "../orderTargets.js";
import { groupCrewTasks, categoriesOf } from "../crewMenu.js";

// One responder's order drawer on the Crew tab. App.jsx renders it only for
// the open card (keyed by crew id, so search, category and More reset when
// the player switches person) and passes:
//   tasks        orderableTasksFor(c), the list voice orders also use
//   gctx         crewGateCtx(g,V), the indication-gate context
//   targetState  (taskId) => orderTargetState(g,taskId,c.id)
//   orderPick/setOrderPick, order  App state and the order() dispatcher
export default function CrewDrawer({ c, busy, tasks, gctx, targetState, orderPick, setOrderPick, order }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);

  if (!tasks || tasks.length === 0) return <div data-testid="crew-drawer" style={{ fontSize: 11, color: C.faint }}>Nothing to order right now.</div>;

  // Indication gate (src/orderGates.js): a task the patient gives no reason
  // for sits behind More, disabled, with the crew's reason.
  const { available, blocked } = groupCrewTasks(tasks, (t) => orderBlockReason(t.id,gctx), { query, category });
  const cats = categoriesOf(tasks);

  const chip = (on, dis) => ({
    background: on ? "#2E4A3A" : "transparent", border: `1px solid ${on ? "#4F8A66" : C.line}`, borderRadius: 5,
    color: dis ? C.faint : C.text, fontFamily: MONO, fontSize: 9.5, padding: "2px 6px", cursor: dis ? "not-allowed" : "pointer", opacity: dis ? 0.5 : 1,
  });

  const renderTask = (t, gateWhy) => {
    const redirect = busy && busy.taskId !== t.id;
    // Limb (and gauge) chips for tourniquet and IV orders
    // (src/orderTargets.js): the default, from what is observable only, is
    // preselected and marked; limbs the crew cannot use are disabled. No
    // observed bleeding limb: nothing preselected for a tourniquet.
    const limbTask = !!(t.tqAttempt || t.ivAttempt), pickKey = `${c.id}|${t.id}`, pick = orderPick[pickKey] || {};
    const tst = limbTask ? targetState(t.id) : null;
    const avail = limbTask ? (t.tqAttempt ? tqTargets(tst) : ivTargets(tst)) : [];
    const defLimb = limbTask ? (t.tqAttempt ? defaultTqLimb(tst) : defaultIvSite(tst)) : null;
    const selLimb = pick.limb && avail.includes(pick.limb) ? pick.limb : defLimb;
    const selGauge = IV_GAUGES.includes(pick.gauge) ? pick.gauge : DEFAULT_IV_GAUGE;
    const setPick = (patch) => setOrderPick((p) => ({ ...p, [pickKey]: { ...(p[pickKey] || {}), ...patch } }));
    const limb = selLimb, gauge = selGauge;
    const btn = (<button key={limbTask ? undefined : t.id} disabled={!!gateWhy} data-testid="crew-task"
      onClick={() => { if (limbTask) { order(c,t,{limb,gauge}); setOrderPick((p) => { const q = { ...p }; delete q[pickKey]; return q; }); } else order(c, t); }}
      className="text-left px-2.5 py-1.5 rounded w-full"
      style={{ background: "transparent", border: `1px solid ${gateWhy ? C.line : "#2E4A3A"}`,
        color: gateWhy ? C.faint : C.text, fontSize: 11.5, cursor: gateWhy ? "not-allowed" : "pointer" }}>
      <div>{redirect ? "↳ " : ""}{t.name}</div>
      {t.dur > 9000 && <div style={{ fontFamily: MONO, fontSize: 9, color: C.dim }}>ongoing</div>}
      {gateWhy&&<div style={{ fontSize: 10, color: C.amber, marginTop: 2, lineHeight: 1.4 }}>{gateWhy}</div>}
    </button>);
    if (!limbTask) return btn;
    return (<div key={t.id}>{btn}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 3, marginTop: 3 }}>
        {TARGET_LIMBS.map((l) => { const dis = !!gateWhy || !avail.includes(l);
          return (<button key={l} disabled={dis} onClick={() => setPick({ limb: l })} title={l === defLimb ? "Default" : undefined}
            style={chip(selLimb === l, dis)}>{l === defLimb ? "• " : ""}{RN[l]}</button>); })}
      </div>
      {t.ivAttempt && <div style={{ display: "flex", flexWrap: "wrap", gap: 3, marginTop: 3 }}>
        {IV_GAUGES.map((gg) => <button key={gg} disabled={!!gateWhy} onClick={() => setPick({ gauge: gg })}
          title={gg === DEFAULT_IV_GAUGE ? "Default" : undefined} style={chip(selGauge === gg, !!gateWhy)}>{gg === DEFAULT_IV_GAUGE ? "• " : ""}{gg}g</button>)}
      </div>}
    </div>);
  };

  return (<div data-testid="crew-drawer" style={{ marginTop: 4 }}>
    <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" aria-label="Search tasks"
      data-testid="crew-search"
      style={{ width: "100%", background: "transparent", border: `1px solid ${C.line}`, borderRadius: 5, color: C.text, fontSize: 11.5, padding: "4px 8px", marginBottom: 6 }} />
    {cats.length > 1 && <div style={{ display: "flex", flexWrap: "wrap", gap: 3, marginBottom: 6 }}>
      {["", ...cats].map((k) => <button key={k || "all"} data-testid="crew-category" aria-pressed={category === k}
        onClick={() => setCategory(k)} style={chip(category === k, false)}>{k || "All"}</button>)}
    </div>}
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
      {available.length === 0 && blocked.length === 0 && <div style={{ fontSize: 11, color: C.faint }}>Nothing to order right now.</div>}
      {available.map((t) => renderTask(t, null))}
    </div>
    {blocked.length > 0 && <>
      <button data-testid="crew-more" aria-expanded={moreOpen} onClick={() => setMoreOpen((o) => !o)}
        style={{ ...chip(moreOpen, false), marginTop: 6 }}>More ({blocked.length})</button>
      {moreOpen && <div className="grid grid-cols-1 sm:grid-cols-2 gap-1" style={{ marginTop: 4 }}>
        {blocked.map(({ task, reason }) => renderTask(task, reason))}
      </div>}
    </>}
  </div>);
}
