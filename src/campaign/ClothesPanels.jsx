// Life-sim clothing screens (2026-11-30): the dresser at home and the clothes shop (thrift store, mall, online). Rules
// live in clothing.js; this draws them. Full-screen panels like LifeHub's job board, or docked beside the 3D fitting
// room (sim3d/story/scenes/Clothes.jsx), where the player's own body shows the clothes.
import { useContext } from "react";
import { VnViewContext } from "../components/vnView.js";
import { C } from "../theme.js";
import { avatarSrc } from "../avatar/index.js";
import { WARDROBE } from "../avatar/sprite.js";
import { useClothing } from "./useClothing.js";
import { seasonOf, usd } from "./life.js";
import { DIRTY, FILTHY, ONLINE_SHIPPING, SEASON_WARMTH, THRIFT_PRICE, buy, catalog, pieceStats, previewWarmth, storeStock,
  warmthMiss, wornStats, toggleWorn } from "./clothing.js";

const glass = { background: "rgba(14,18,22,0.82)", border: `1px solid ${C.line}`, borderRadius: 8 };
const btn = { ...glass, color: C.text, padding: "6px 12px", fontSize: 13, cursor: "pointer" };
const SLOT_NAME = { top: "Top", bottom: "Bottom", dress: "Dress", outer: "Outer layer", legwear: "Legwear", acc_head: "Head", acc_face: "Face",
  acc_ears: "Ears", acc_neck: "Neck", acc_wrists: "Wrists", acc_waist: "Waist", acc_bag: "Bag", acc_navel: "Navel" };
const STAT_LABEL = [["warmth", "Warmth"], ["comfort", "Comfort"], ["pro", "Professional"], ["style", "Style"]];
const fmt = (v) => (v > 0 ? `+${v}` : `${v}`);
const full = { position: "absolute", inset: 0, background: "rgba(5,8,10,0.92)", zIndex: 32, overflow: "auto", padding: "32px 32px 32px" };
const side = { height: "100%", background: "rgba(5,8,10,0.96)", overflow: "auto", padding: "18px 18px 28px", boxSizing: "border-box", color: C.text };

function StatLine({ s, small }) {
  return (
    <div style={{ display: "flex", gap: 10, flexWrap: "wrap", fontSize: small ? 11.5 : 13, color: C.dim }}>
      {STAT_LABEL.map(([k, l]) => (
        <span key={k} style={{ color: s[k] > 0 ? C.hr : s[k] < 0 ? C.amber : C.dim }}>{l} {fmt(Math.round((s[k] ?? 0) * 10) / 10)}</span>))}
    </div>
  );
}

function Summary({ g }) {
  const ws = wornStats(g), season = seasonOf(g.life.day), [lo, hi] = SEASON_WARMTH[season], miss = warmthMiss(ws.warmth, season);
  return (
    <div style={{ ...glass, padding: "10px 14px", marginBottom: 14 }}>
      <div style={{ fontSize: 13, color: C.text, marginBottom: 4 }}>Wearing now</div>
      <StatLine s={ws} />
      <div style={{ fontSize: 12, color: miss ? C.amber : C.dim, marginTop: 4 }}>
        {season} wants warmth {lo} to {hi}. {miss < 0 ? "You will be cold out there." : miss > 0 ? "You will be too warm." : "This is about right for the weather."}
        {ws.dirtiest >= FILTHY ? " Your clothes are filthy, and people notice." : ws.dirtiest >= DIRTY ? " Something you have on needs a wash." : ""}
      </div>
    </div>
  );
}

const isFem = (g) => (g.avatar?.sprite ?? "medic") === "medic";

export function Dresser({ g, set, onClose, docked = false, onWear = null }) {
  const inRoom = !!useContext(VnViewContext);   // the 3D story draws no flat picture of you
  const ready = useClothing();
  const closet = g.life.closet || {};
  const worn = g.avatar?.wardrobe || {};
  const owned = Object.keys(closet).map((id) => WARDROBE.items.get(id)).filter((it) => it && it.slot !== "underwear");
  const slots = [...new Set(owned.map((it) => it.slot))];
  const wear = (it) => {
    set((s) => {
      const w = toggleWorn(s.avatar?.wardrobe || { underwear: { id: "underwear:underwear" } }, it);
      return { ...s, avatar: { ...s.avatar, wardrobe: w } };
    });
    onWear?.(it);
  };
  const pic = !docked && !inRoom && ready && avatarSrc(g.avatar, { expression: "neutral" });
  return (
    <div style={docked ? side : full}>
      <div style={docked ? undefined : { maxWidth: 980, margin: "0 auto", display: "grid", gridTemplateColumns: "minmax(0,220px) minmax(0,1fr)", gap: 24 }}>
        {docked ? null : <div>{pic && <img src={pic} alt="You" style={{ width: "100%", ...glass, padding: 6 }} />}</div>}
        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <h2 style={{ fontSize: 22, fontWeight: 600, margin: 0 }}>Get dressed</h2>
            <button onClick={onClose} style={btn}>Done</button>
          </div>
          {!isFem(g) ? <p style={{ color: C.dim, fontSize: 13 }}>Clothes for this character are still being drawn.</p> : !ready ? <p style={{ color: C.dim }}>Opening the closet...</p> : <>
            <p style={{ fontSize: 13, color: C.dim, margin: "4px 0 12px" }}>Tap a piece to put it on or take it off. Work uniforms come from each job.</p>
            <Summary g={g} />
            {slots.map((slot) => (
              <div key={slot} style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 12, color: C.faint, marginBottom: 6 }}>{SLOT_NAME[slot] ?? slot}
                  {slot.startsWith("acc_") && !["acc_head", "acc_face", "acc_wrists"].includes(slot) && worn[slot]?.id && (
                    <button aria-label={`Wear the ${SLOT_NAME[slot] ?? slot} accessory ${worn[slot].over ? "under" : "over"} your clothes`} style={{ ...btn, marginLeft: 10, padding: "1px 8px", fontSize: 11 }}
                      onClick={() => set((s) => ({ ...s, avatar: { ...s.avatar, wardrobe: { ...s.avatar.wardrobe, [slot]: { ...s.avatar.wardrobe[slot], over: !s.avatar.wardrobe[slot].over } } } }))}>
                      {worn[slot].over ? "Over clothes" : "Under clothes"}
                    </button>)}
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {owned.filter((it) => it.slot === slot).map((it) => {
                    const on = worn[slot]?.id === it.id, dirt = closet[it.id]?.dirt ?? 0;
                    return (
                      <button key={it.id} onClick={() => wear(it)} style={{ ...btn, textAlign: "left", minWidth: 200, borderColor: on ? C.amber : C.line,
                        background: on ? "rgba(42,32,20,0.9)" : glass.background }}>
                        <div style={{ color: on ? C.amber : C.text }}>{it.label.replace(/^inner top of /, "Under layer: ")}{on ? " (wearing)" : ""}</div>
                        <StatLine s={pieceStats(it.id, it.slot)} small />
                        {(() => {
                          const { now, after, delta } = previewWarmth(g, it);
                          const season = seasonOf(g.life.day);
                          const currentMiss = warmthMiss(now, season);
                          const newMiss = warmthMiss(after, season);
                          let previewColor = C.dim;
                          if (currentMiss === 0 && newMiss === 0) {
                            previewColor = C.dim;
                          } else if (Math.abs(newMiss) < Math.abs(currentMiss)) {
                            previewColor = C.hr;
                          } else if (Math.abs(newMiss) > Math.abs(currentMiss)) {
                            previewColor = C.amber;
                          }
                          const deltaRounded = Math.round(delta * 10) / 10;
                          if (deltaRounded === 0) return null;
                          return (
                            <div style={{ fontSize: 11.5, color: previewColor }}>
                              Warmth {deltaRounded > 0 ? `+${deltaRounded}` : deltaRounded} if you {on ? "take it off" : "put it on"}
                            </div>
                          );
                        })()}
                        {dirt >= DIRTY && <div style={{ fontSize: 11.5, color: C.amber }}>{dirt >= FILTHY ? "Filthy" : "Dirty"}: wash before wearing</div>}
                      </button>);
                  })}
                </div>
              </div>))}
          </>}
        </div>
      </div>
    </div>
  );
}

export function Shop({ g, set, source, onClose, docked = false, tried = null, onTry = null, preview = null }) {
  const ready = useClothing();
  const sets = ready ? catalog() : [];
  const stock = storeStock(sets, source);
  const owns = (s) => s.items.every((it) => g.life.closet?.[it.id]);
  const price = (s) => (source === "thrift" ? Math.round(s.price * THRIFT_PRICE) : s.price + (source === "online" ? ONLINE_SHIPPING : 0));
  const title = { thrift: "Second Chance Thrift", mall: "Northwood Commons", online: "Shopping online" }[source];
  const note = { thrift: "Secondhand and cheap. Wash things before you wear them.",
    mall: "New clothes, full price.", online: `Mall prices plus $${ONLINE_SHIPPING} shipping. Orders arrive in a couple of days.` }[source];
  return (
    <div style={docked ? side : full}>
      <div style={{ maxWidth: 980, margin: "0 auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <h2 style={{ fontSize: 22, fontWeight: 600, margin: 0 }}>{title}</h2>
          <button onClick={onClose} style={btn}>Leave</button>
        </div>
        <p style={{ fontSize: 13, color: C.dim, margin: "4px 0 12px" }}>{note} You have {usd(g.money)}.</p>
        {!isFem(g) ? <p style={{ color: C.dim, fontSize: 13 }}>Clothes for this character are still being drawn.</p> : !ready ? <p style={{ color: C.dim }}>Loading...</p> :
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(260px,1fr))", gap: 10 }}>
            {stock.map((s) => {
              const have = owns(s), p = price(s), afford = (g.money ?? 0) >= p;
              const st = { warmth: s.stats[0], comfort: s.stats[1], pro: s.stats[2], style: s.stats[3] };
              return (
                <div key={s.key} data-set={s.key} style={{ ...glass, padding: 12, borderColor: tried === s.key ? C.amber : C.line }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <div style={{ fontSize: 14, color: C.text }}>{s.label}</div>
                    <div style={{ fontSize: 14, color: C.amber }}>${p}</div>
                  </div>
                  <div style={{ fontSize: 11.5, color: C.faint, margin: "2px 0 6px" }}>{s.items.length > 1 ? `${s.items.length} pieces` : SLOT_NAME[s.items[0].slot]}</div>
                  <StatLine s={st} small />
                  {tried === s.key ? preview : null}
                  {onTry ? (
                    <button onClick={() => onTry(s)} aria-pressed={tried === s.key} style={{ ...btn, marginTop: 8, width: "100%" }}>
                      {tried === s.key ? "Take it off" : "Try on"}</button>) : null}
                  <button disabled={have || !afford} onClick={() => set((x) => buy(x, s, source))}
                    style={{ ...btn, marginTop: 8, width: "100%", opacity: have || !afford ? 0.5 : 1, cursor: have || !afford ? "default" : "pointer" }}>
                    {have ? "You own this" : afford ? (source === "online" ? "Order" : "Buy") : "Not enough money"}</button>
                </div>);
            })}
          </div>}
      </div>
    </div>
  );
}
