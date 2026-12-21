import { useRef, useState } from "react";
import { CHEST_VIEW, CHEST, RIB_COUNT, NIPPLE, ribPath, chestFeel, canPlaceAt } from "../chestWall.js";
import { clientToView } from "../procDragRules.js";

// Needle decompression and chest tube: one hemithorax, ribs drawn from the
// same geometry the classifier reads (src/chestWall.js).
//   Feel: hold the button (or a finger) on the chest. Only while it is held, a
//   halo under the fingertip shows what is under it. Nothing else is colored.
//   Instrument: the needle or the scalpel is a separate object. Dragging it
//   never shows a color. On release it goes in only if its TIP is green;
//   anywhere else it just stays where it was dropped.
const FEEL_COLOR = { green: "#46E39B", yellow: "#F5D547", red: "#FF4D5A" };
const SHAFT = { dx: 17, dy: -17 }; // tip to hub
const REST = { x: 5, y: 168 }; // where the instrument lies before it is picked up

const clampTip = (p) => ({ x: Math.max(0, Math.min(CHEST_VIEW.w, p.x)), y: Math.max(0, Math.min(CHEST_VIEW.h, p.y)) });

function Needle({ tip, depth = 0 }) {
  const out = 1 - 0.7 * depth; // shaft still outside the skin
  const hx = tip.x + SHAFT.dx * out, hy = tip.y + SHAFT.dy * out;
  return (
    <g style={{ pointerEvents: "none" }}>
      <line x1={tip.x} y1={tip.y} x2={hx} y2={hy} stroke="#C8D3D9" strokeWidth={1.4} />
      <line x1={hx} y1={hy} x2={hx + 6} y2={hy - 6} stroke="#E8A33C" strokeWidth={4} strokeLinecap="round" />
      <line x1={hx + 6} y1={hy - 6} x2={hx + 11} y2={hy - 11} stroke="#D9DEE2" strokeWidth={3} />
    </g>
  );
}

function Scalpel({ tip }) {
  const bx = tip.x + 7, by = tip.y - 7;
  return (
    <g style={{ pointerEvents: "none" }}>
      <path d={`M${tip.x},${tip.y} L${bx + 1.8},${by - 0.2} L${bx - 0.2},${by + 1.8} Z`} fill="#D9DEE2" stroke="#9AA6AD" strokeWidth={0.4} />
      <line x1={bx} y1={by} x2={bx + 16} y2={by - 16} stroke="#7C8A93" strokeWidth={3.2} strokeLinecap="round" />
    </g>
  );
}

export default function ChestWallScene({ procId, tol = 1, depth = 0, placed, onPlace, style }) {
  const svgRef = useRef(null);
  const feelId = useRef(null);
  const grab = useRef(null);
  const [feel, setFeel] = useState(null); // fingertip point, only while held
  const [finger, setFinger] = useState(null); // where the fingertip was last left, uncolored
  const [tip, setTip] = useState(REST);
  const active = !placed;
  const isNeedle = procId === "needleD";
  const at = (e) => clientToView(e, svgRef.current);

  const feelDown = (e) => {
    if (!active || feelId.current != null || (e.button != null && e.button !== 0)) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    feelId.current = e.pointerId;
    setFeel(at(e));
  };
  const feelMove = (e) => { if (e.pointerId === feelId.current) setFeel(at(e)); };
  const feelUp = (e) => {
    if (e.pointerId !== feelId.current) return;
    feelId.current = null;
    setFinger(at(e));
    setFeel(null);
  };

  const toolDown = (e) => {
    if (!active || grab.current || (e.button != null && e.button !== 0)) return;
    e.preventDefault(); e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const p = at(e);
    grab.current = { id: e.pointerId, off: { x: p.x - tip.x, y: p.y - tip.y }, tip };
  };
  const toolMove = (e) => {
    const g = grab.current;
    if (!g || e.pointerId !== g.id) return;
    const p = at(e);
    g.tip = clampTip({ x: p.x - g.off.x, y: p.y - g.off.y });
    setTip(g.tip);
  };
  const toolUp = (e) => {
    const g = grab.current;
    if (!g || e.pointerId !== g.id) return;
    grab.current = null;
    if (e.type === "pointerup" && canPlaceAt(procId, g.tip, tol)) onPlace?.(g.tip);
  };

  const shown = placed || tip;
  const feelColor = feel ? FEEL_COLOR[chestFeel(procId, feel, tol)] : null;
  const ribs = Array.from({ length: RIB_COUNT }, (_, i) => i + 1);
  // Skin outline: the lateral edge is exactly where the ribcage ends for the
  // classifier, so nothing past it looks like chest.
  const skin = `M0,14 L${CHEST.lateral - 8},10 Q${CHEST.lateral},12 ${CHEST.lateral},26 L${CHEST.lateral},${CHEST_VIEW.h} L0,${CHEST_VIEW.h} Z`;

  return (
    <svg ref={svgRef} viewBox={`0 0 ${CHEST_VIEW.w} ${CHEST_VIEW.h}`} aria-label="Chest wall"
      style={{ width: "100%", background: "#0B0F12", borderRadius: 6, marginBottom: 10, userSelect: "none", touchAction: "none", ...style }}>
      <g onPointerDown={feelDown} onPointerMove={feelMove} onPointerUp={feelUp} onPointerCancel={feelUp}
        style={{ cursor: active ? "crosshair" : "default", touchAction: "none" }}>
        <rect x={0} y={0} width={CHEST_VIEW.w} height={CHEST_VIEW.h} fill="#0B0F12" />
        <defs><clipPath id="chestWallSkin"><path d={skin} /></clipPath></defs>
        <path d={skin} fill="#D9A98A" opacity={0.9} />
        <g clipPath="url(#chestWallSkin)">
          {ribs.map((k) => <path key={k} d={ribPath(k)} fill="#A8785A" opacity={0.6} />)}
          <rect x={CHEST.midline - 4} y={22} width={CHEST.sternalEdge - CHEST.midline + 4} height={CHEST_VIEW.h - 22} rx={3} fill="#C3906F" opacity={0.85} />
          <path d={`M2,20 Q60,12 ${CHEST.mal - 20},18`} stroke="#A8785A" strokeWidth={6} fill="none" strokeLinecap="round" opacity={0.7} />
        </g>
        <path d={skin} fill="none" stroke="#A9795D" strokeWidth={0.8} opacity={0.7} />
        <circle cx={NIPPLE.x} cy={NIPPLE.y} r={2.6} fill="#A86E5A" opacity={0.85} />
      </g>
      {finger && active && !feel && (
        <ellipse cx={finger.x} cy={finger.y} rx={3.4} ry={2.6} fill="none" stroke="#5A7A94" strokeWidth={0.9} opacity={0.8} style={{ pointerEvents: "none" }} />
      )}
      {feel && (
        <circle cx={feel.x} cy={feel.y} r={4.5} fill={feelColor} fillOpacity={0.35} stroke={feelColor} strokeWidth={1.2} style={{ pointerEvents: "none" }} />
      )}
      {placed && !isNeedle && (
        <line x1={placed.x - 5} y1={placed.y + 0.6} x2={placed.x + 5} y2={placed.y - 0.6} stroke="#8A2A2A" strokeWidth={1.4} strokeLinecap="round" />
      )}
      {placed && !isNeedle && depth > 0 && (
        <line x1={placed.x} y1={placed.y} x2={placed.x + 30 * (1 - depth)} y2={placed.y + 14} stroke="#E8EDEF" strokeWidth={3} opacity={0.85} />
      )}
      {isNeedle ? <Needle tip={shown} depth={placed ? depth : 0} /> : (!placed && <Scalpel tip={shown} />)}
      {active && (
        <g aria-label={isNeedle ? "Needle" : "Scalpel"} style={{ cursor: "grab", touchAction: "none" }}
          onPointerDown={toolDown} onPointerMove={toolMove} onPointerUp={toolUp} onPointerCancel={toolUp} onLostPointerCapture={toolUp}>
          <line x1={tip.x + 2} y1={tip.y - 2} x2={tip.x + 26} y2={tip.y - 26} stroke="transparent" strokeWidth={9} />
        </g>
      )}
    </svg>
  );
}
