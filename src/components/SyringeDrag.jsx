import { useSyringeDrag } from "./useSyringeDrag.js";

// A plunger pulled along a horizontal track. The drag is relative to where it
// was grabbed, so pressing on the track never jumps the plunger, and the value
// follows the pointer in the track's own units.
const W = 280, X0 = 20, X1 = 240;

export default function SyringeDrag({ value, max, step, onChange, onGrab, label, children }) {
  const handlers = useSyringeDrag({ value, max, step, onChange, onGrab });
  const x = X0 + (Math.max(0, Math.min(max, value)) / max) * (X1 - X0);
  return (
    <svg viewBox={`0 0 ${W} 40`} style={{ width: "100%", display: "block", background: "#0B0F12", borderRadius: 6, marginBottom: 8 }}>
      <line x1={X0} y1={20} x2={X1} y2={20} stroke="#3A4A54" strokeWidth={3} strokeLinecap="round" />
      <g {...handlers} aria-label={label}>
        <rect x={0} y={0} width={W} height={40} fill="transparent" />
        <line x1={X0} y1={20} x2={x} y2={20} stroke="#8FA1AB" strokeWidth={5} />
        <rect x={x - 4} y={6} width={8} height={28} rx={2} fill="#C8D3D9" />
      </g>
      {children}
    </svg>
  );
}
