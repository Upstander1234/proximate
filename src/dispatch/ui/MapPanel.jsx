// MapPanel.jsx: the CAD map. Drag to pan, wheel to zoom, click a unit, incident or station.
import { useCallback, useEffect, useRef, useState } from "react";
import { createView, fitView, zoomAt, panBy, centerOn, drawBase, drawLive, pick } from "./mapView.js";

/** focus: { x, y, key } to jump to; it moves the map once per new key. */
export default function MapPanel({ prepared, units, incidents, phones, selected, onSelect, focus = null }) {
  const host = useRef(null), canvas = useRef(null);
  const view = useRef(null), base = useRef(null), hits = useRef([]), drag = useRef(null);
  const data = useRef({});
  const [coverage, setCoverage] = useState(false);

  const draw = useCallback(() => {
    const el = canvas.current, v = view.current;
    if (!el || !v || !v.width) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (el.width !== Math.round(v.width * dpr) || el.height !== Math.round(v.height * dpr)) {
      el.width = Math.round(v.width * dpr); el.height = Math.round(v.height * dpr); base.current = null;
    }
    // The streets are only redrawn when the view moves; units move over a kept picture of them.
    const key = `${v.x} ${v.y} ${v.scale} ${el.width} ${el.height}`;
    if (base.current?.key !== key) {
      const off = base.current?.canvas ?? document.createElement("canvas");
      off.width = el.width; off.height = el.height;
      const c = off.getContext("2d");
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawBase(c, prepared, v);
      base.current = { key, canvas: off };
    }
    const c = el.getContext("2d");
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(base.current.canvas, 0, 0);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    hits.current = drawLive(c, prepared, v, { ...data.current, blink: Math.floor(performance.now() / 500) % 2 === 0 });
  }, [prepared]);

  useEffect(() => { data.current = { units, incidents, phones, selected, coverage }; draw(); });

  useEffect(() => {
    const el = host.current;
    const size = () => {
      const { width, height } = el.getBoundingClientRect();
      if (!width || !height) return;
      // It opens on the old core, where the first stations and most calls are.
      view.current = view.current ? { ...view.current, width, height }
        : createView({ x: 1200, y: 950, width, height, scale: Math.min(width / 2600, height / 2100) });
      draw();
    };
    const seen = new ResizeObserver(size);
    seen.observe(el);
    size();
    const wheel = (e) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      view.current = zoomAt(view.current, e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.0015));
      draw();
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => { seen.disconnect(); el.removeEventListener("wheel", wheel); };
  }, [draw]);

  useEffect(() => {
    if (!focus || !view.current) return;
    view.current = centerOn(view.current, focus.x, focus.y, Math.max(view.current.scale, 0.35));
    draw();
  }, [focus?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  const at = (e) => { const r = host.current.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const button = (label, title, onClick, on = false) => (
    <button type="button" className={`dx-btn ${on ? "dx-on" : ""}`} title={title} aria-pressed={on || undefined}
      onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()} onClick={onClick}>{label}</button>
  );
  const zoom = (f) => { view.current = zoomAt(view.current, view.current.width / 2, view.current.height / 2, f); draw(); };

  return (
    <div ref={host} className="dx-map"
      onPointerDown={(e) => { if (e.button) return; drag.current = { at: at(e), moved: 0 }; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) { canvas.current.style.cursor = pick(hits.current, ...at(e)) ? "pointer" : "grab"; return; }
        const p = at(e), dx = p[0] - d.at[0], dy = p[1] - d.at[1];
        d.at = p; d.moved += Math.abs(dx) + Math.abs(dy);
        view.current = panBy(view.current, dx, dy); draw();
      }}
      onPointerUp={(e) => {
        const d = drag.current; drag.current = null;
        if (d && d.moved < 6) { const h = pick(hits.current, ...at(e)); if (h) onSelect({ kind: h.kind, id: h.id }); }
      }}>
      <canvas ref={canvas} style={{ width: "100%", height: "100%", display: "block" }} />
      <div className="dx-map-tools">
        {button("+", "Zoom in", () => zoom(1.5))}
        {button("−", "Zoom out", () => zoom(1 / 1.5))}
        {button("All", "Whole city", () => { view.current = fitView(prepared.bounds, view.current.width, view.current.height); draw(); })}
        {button("Core", "Downtown", () => { view.current = centerOn(view.current, 1200, 950, Math.min(view.current.width / 2600, view.current.height / 2100)); draw(); })}
        {button("Coverage", "Show what available ambulances cover", () => setCoverage((c) => !c), coverage)}
      </div>
    </div>
  );
}
