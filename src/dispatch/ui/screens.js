// screens.js: what the monitors and the video wall in the 3D room show (room3d.js SCREENS): the
// same picture the workstation has, drawn onto canvases.
import { prepareMap, createView, drawBase, drawLive, PRIORITY_COLORS, UNIT_COLORS } from "./mapView.js";
import { elapsed, busyFirst, clockText } from "./view.js";

const INK = "#E8E6DD", DIM = "#9C9E93", BG = "#0B0D0F", HOT = "#FF5A45", LIME = "#D4EE3C";
const MONO = "'IBM Plex Mono', monospace";

const text = (c, s, x, y, color = INK, size = 20, weight = 500, max = undefined) => {
  c.fillStyle = color; c.font = `${weight} ${size}px ${MONO}`; c.textAlign = "left"; c.textBaseline = "top";
  c.fillText(s, x, y, max);
};
const panel = (c, w, h, title, right = "") => {
  c.fillStyle = BG; c.fillRect(0, 0, w, h);
  c.fillStyle = "#181C20"; c.fillRect(0, 0, w, 46);
  text(c, title, 16, 11, LIME, 24, 600);
  if (right) { c.font = `600 24px ${MONO}`; text(c, right, w - 16 - c.measureText(right).width, 11, INK, 24, 600); }
};

export function createScreenPainters(map, startHour) {
  const prepared = prepareMap(map);
  const cache = {};
  // The wall and the desk keep the old core in view and pull back to take in calls further out.
  const drawMap = (key, c, w, h, data) => {
    const spots = [{ x: 200, y: 200 }, { x: 2200, y: 1700 }, ...data.phones,
      ...data.incidents.filter((i) => i.open && i.x != null)];
    const xs = spots.map((p) => p.x), ys = spots.map((p) => p.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const v = createView({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, scale: Math.min(w / (x1 - x0 + 500), h / (y1 - y0 + 400)), width: w, height: h });
    const at = `${v.x} ${v.y} ${v.scale}`;
    if (cache[key]?.at !== at) {
      const off = cache[key]?.off ?? document.createElement("canvas");
      off.width = w; off.height = h;
      drawBase(off.getContext("2d"), prepared, v);
      cache[key] = { at, off };
    }
    c.drawImage(cache[key].off, 0, 0);
    drawLive(c, prepared, v, { ...data, incidents: data.incidents.filter((i) => i.open), blink: Math.floor(data.t) % 2 === 0 });
  };

  const incidentBoard = (view) => (c, w, h) => {
    const list = view.incidents.filter((i) => i.open);
    panel(c, w, h, "ACTIVE INCIDENTS", String(list.length));
    if (!list.length) text(c, "No open incidents", 16, 64, DIM, 22);
    list.slice(0, 6).forEach((i, n) => {
      const y = 56 + n * 74;
      c.fillStyle = PRIORITY_COLORS[i.priority] ?? DIM; c.fillRect(10, y, 8, 64);
      text(c, `${i.id}  P${i.priority}  ${i.typeLabel}`, 28, y + 4, INK, 22, 600, w - 40);
      text(c, i.addressName || "Location not established", 28, y + 32, DIM, 19, 500, w - 200);
      text(c, i.statusLabel, w - 180, y + 32, i.waiting ? HOT : LIME, 19, 600, 170);
    });
  };

  const unitBoard = (view) => (c, w, h) => {
    const free = view.units.filter((u) => u.status === "available" && !u.incident).length;
    panel(c, w, h, "UNITS", `${free} free`);
    const rows = Math.floor((h - 52) / 37);
    busyFirst(view.units).slice(0, rows * 2).forEach((u, n) => {
      const col = n < rows ? 0 : 1, y = 54 + (n % rows) * 37, x = 16 + col * (w / 2);
      c.fillStyle = UNIT_COLORS[u.status] ?? DIM; c.fillRect(x, y + 4, 14, 18);
      text(c, u.callsign, x + 24, y + 2, INK, 19, 600, 130);
      text(c, u.label, x + 160, y + 2, UNIT_COLORS[u.status] ?? DIM, 17, 500, w / 2 - 178);
    });
  };

  const callBoard = (view) => (c, w, h) => {
    const ringing = view.live.filter((x) => x.state === "ringing").length;
    panel(c, w, h, "PHONE", clockText(startHour, view.t));
    if (!view.live.length) text(c, "All lines quiet", 16, 64, DIM, 22);
    view.live.slice(0, 3).forEach((x, n) => {
      const y = 58 + n * 34;
      const flash = x.state === "ringing" && Math.floor(view.t * 2) % 2 === 0;
      if (flash) { c.fillStyle = "#5A1A14"; c.fillRect(8, y - 4, w - 16, 32); }
      text(c, `${x.id}  ${x.state.toUpperCase()}  ${x.phone ?? ""}`, 16, y, x.state === "ringing" ? HOT : INK, 20, 600);
      text(c, elapsed(view.t - x.ringingAt), w - 90, y, DIM, 20);
    });
    const active = view.live.find((x) => x.state === "active");
    for (const [n, l] of (active?.lines.slice(-4) ?? []).entries()) {
      text(c, `${l.who === "caller" ? "CALLER" : "YOU"}: ${l.text}`, 16, 180 + n * 38, l.who === "caller" ? INK : DIM, 19, 500, w - 32);
    }
    if (ringing) text(c, "F2 to answer", 16, h - 30, LIME, 20, 600);
  };

  return {
    paint(view) {
      return {
        wallIncidents: incidentBoard(view),
        wallUnits: unitBoard(view),
        wallMap: (c, w, h) => drawMap("wall", c, w, h, view),
        deskCalls: callBoard(view),
        deskMap: (c, w, h) => drawMap("desk", c, w, h, view),
        deskUnits: unitBoard(view),
      };
    },
  };
}
