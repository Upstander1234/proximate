import { useRef } from "react";
import { snap } from "../syringeDragRules.js";

export function useSyringeDrag({ value, max, step, onChange, onGrab, span = 220, viewWidth = 280 }) {
  const start = useRef(null);
  const set = (v) => {
    const next = Number(snap(v, step, 0, max).toFixed(6));
    if (next !== value) onChange(next);
  };
  return {
    tabIndex: 0,
    role: "slider",
    "aria-valuemin": 0,
    "aria-valuemax": max,
    "aria-valuenow": value,
    style: { touchAction: "none", cursor: "ew-resize" },
    onPointerDown: (e) => {
      e.preventDefault();
      const svg = e.currentTarget.ownerSVGElement || e.currentTarget;
      const width = svg.getBoundingClientRect().width;
      if (!width) return;
      onGrab?.();
      start.current = { x: e.clientX, value, perPx: (viewWidth / width) * (max / span) };
      e.currentTarget.setPointerCapture?.(e.pointerId);
    },
    onPointerMove: (e) => {
      const s = start.current;
      if (s) set(s.value + (e.clientX - s.x) * s.perPx);
    },
    onPointerUp: () => { start.current = null; },
    onPointerCancel: () => { start.current = null; },
    onKeyDown: (e) => {
      const next = e.key === "ArrowUp" || e.key === "ArrowRight" ? value + step
        : e.key === "ArrowDown" || e.key === "ArrowLeft" ? value - step
          : e.key === "PageUp" ? value + 10 * step
            : e.key === "PageDown" ? value - 10 * step
              : e.key === "Home" ? 0 : e.key === "End" ? max : null;
      if (next === null) return;
      e.preventDefault();
      set(next);
    },
  };
}
