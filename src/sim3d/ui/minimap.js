// minimap.js: the corner map. North up, centered on the player, with the GPS route to the call.
const SIZE = 180;        // px on screen
const SPAN_M = 320;      // meters across

/** The roads whose stroke can touch the map window (me, spanM across), with room for the road's width.
 *  The city has thousands of roads; stroking only these keeps the redraw small. */
export function roadsInView(roads, me, spanM = SPAN_M) {
  const half = spanM / 2, out = [];
  for (const r of roads) {
    const pad = r.width / 2 + 1, ax = r.a.x, ay = r.a.y, bx = r.b.x, by = r.b.y;
    if (Math.min(ax, bx) - pad > me.x + half || Math.max(ax, bx) + pad < me.x - half) continue;
    if (Math.min(ay, by) - pad > me.y + half || Math.max(ay, by) + pad < me.y - half) continue;
    out.push(r);
  }
  return out;
}

export function createMinimap(roads, { parent = document.body } = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE * 2;
  canvas.dataset.minimap = "1";
  canvas.style.cssText = `position:fixed;left:12px;top:12px;width:${SIZE}px;height:${SIZE}px;border-radius:2px;border:1px solid #4C5349;background:#151815;box-shadow:0 4px 18px #0007;pointer-events:none;z-index:20`;
  parent.appendChild(canvas);
  const c = canvas.getContext("2d"), k = (SIZE * 2) / SPAN_M;
  let last = 0;
  return {
    /** me: {x, y, heading} in map meters (heading clockwise from +y); route: [{x,y}]; target: {x,y} or null;
     *  markers: extra places to show, [{ x, y }] (the EMS room desk at the hospital). */
    draw(now, me, route, target, markers = []) {
      if (now - last < 100) return; // ten times a second is plenty
      last = now;
      // World +y is up on screen.
      const P = (x, y) => [SIZE + (x - me.x) * k, SIZE - (y - me.y) * k];
      c.clearRect(0, 0, SIZE * 2, SIZE * 2);
      c.lineCap = "round"; c.lineJoin = "round";
      c.strokeStyle = "#565B53";
      for (const r of roadsInView(roads, me)) { c.lineWidth = r.width * k; c.beginPath(); c.moveTo(...P(r.a.x, r.a.y)); c.lineTo(...P(r.b.x, r.b.y)); c.stroke(); }
      if (route.length > 1) {
        c.strokeStyle = "#D4EE3C"; c.lineWidth = 7; c.beginPath();
        route.forEach((p, i) => (i ? c.lineTo(...P(p.x, p.y)) : c.moveTo(...P(p.x, p.y))));
        c.stroke();
      }
      if (target) {
        // Off the edge, the call marker stays on the rim in its direction.
        const [tx, ty] = P(target.x, target.y), clamp = (v) => Math.max(12, Math.min(SIZE * 2 - 12, v));
        c.fillStyle = "#E2452F"; c.beginPath(); c.arc(clamp(tx), clamp(ty), 10, 0, Math.PI * 2); c.fill();
      }
      for (const m of markers ?? []) {
        const [mx, my] = P(m.x, m.y);
        if (mx < 0 || my < 0 || mx > SIZE * 2 || my > SIZE * 2) continue;
        c.fillStyle = "#5FD3E8"; c.strokeStyle = "#000"; c.lineWidth = 2;
        c.beginPath(); c.rect(mx - 9, my - 9, 18, 18); c.fill(); c.stroke();
      }
      c.save(); c.translate(SIZE, SIZE); c.rotate(me.heading);
      c.fillStyle = "#fff"; c.strokeStyle = "#000"; c.lineWidth = 2;
      c.beginPath(); c.moveTo(0, -15); c.lineTo(10, 11); c.lineTo(0, 5); c.lineTo(-10, 11); c.closePath(); c.fill(); c.stroke();
      c.restore();
    },
    dispose: () => canvas.remove(),
  };
}
