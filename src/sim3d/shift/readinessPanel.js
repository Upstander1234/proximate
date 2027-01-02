// readinessPanel.js: the readiness board in the vehicle screen. It draws the same report the
// station wall board uses (shift/stationReadiness.js) plus the full pre-shift checklist.
import { ensureLook, FONT, INK } from "../ui/look.js";

const COLOR = { ok: "#A8E6A1", low: "#FFC15A", out: "#FF8A7A", off: "#9AA7AD" };

export function createReadinessPanel({ report, signal = null, mount = document.body }) {
  ensureLook();
  const panel = document.createElement("div");
  panel.dataset.readinessPanel = "";
  panel.className = "px-panel";
  panel.style.cssText = "position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:22;"
    + "padding:16px 20px 18px;width:min(560px,92vw);max-height:88vh;overflow:auto;box-sizing:border-box;display:none;";
  const title = document.createElement("div");
  title.className = "px-head";
  const sub = document.createElement("div");
  sub.style.cssText = `margin:0 0 10px;font:13px/1.4 ${FONT.body};color:${INK.dim}`;
  const list = document.createElement("div");
  list.style.cssText = "display:flex;flex-direction:column;gap:6px;margin:0 0 12px";
  const checklistHead = document.createElement("div");
  checklistHead.textContent = "Before-shift checklist";
  checklistHead.style.cssText = `margin:10px 0 4px;font:600 12px/1.3 ${FONT.body};color:${INK.dim};text-transform:uppercase;letter-spacing:.04em`;
  const checklist = document.createElement("div");
  checklist.style.cssText = "display:flex;flex-direction:column;gap:4px;margin:0 0 12px";
  const footer = document.createElement("div");
  footer.style.cssText = "padding:8px 10px;border-radius:3px;font-weight:700;text-align:center";
  const close = document.createElement("button");
  close.type = "button"; close.className = "px-btn"; close.textContent = "Close";
  close.style.cssText = "width:auto;min-width:110px;margin-top:12px";
  panel.append(title, sub, list, checklistHead, checklist, footer, close);
  mount.append(panel);
  const row = (label, value, state) => {
    const r = document.createElement("div");
    r.style.cssText = "display:flex;justify-content:space-between;gap:12px;align-items:baseline;padding:5px 8px;"
      + `border:1px solid ${INK.rule};border-radius:3px;background:${INK.bg}`;
    const l = document.createElement("span"); l.textContent = label;
    l.style.cssText = `font:13px/1.4 ${FONT.body};color:${INK.dim}`;
    const v = document.createElement("span"); v.textContent = value;
    v.style.cssText = `font:600 13px/1.4 ${FONT.body};color:${COLOR[state] ?? INK.text};text-align:right`;
    r.append(l, v); return r;
  };
  function hide() { panel.style.display = "none"; }
  function show() {
    const r = report?.() ?? {};
    title.textContent = r.title ?? "READINESS";
    sub.textContent = r.sub ?? "";
    list.replaceChildren(...(r.rows ?? []).map((x) => row(x.label, x.value, x.state)));
    const items = r.checklist ?? [];
    checklist.replaceChildren(...(items.length ? items.map((x) => row(x.label, x.ok ? x.note : `FAILED: ${x.note}`, x.ok ? "ok" : "out"))
      : [row("Checklist", "Not checked yet", "off")]));
    footer.textContent = r.footer?.text ?? "";
    footer.style.color = COLOR[r.footer?.state] ?? INK.text;
    footer.style.background = r.footer?.state === "out" ? "#7A2C25" : r.footer?.state === "low" ? "#4A3A16" : "#1E3A24";
    panel.style.display = "block";
    if (typeof document !== "undefined" && document.pointerLockElement) document.exitPointerLock();
  }
  close.onclick = hide;
  signal?.addEventListener?.("abort", () => panel.remove(), { once: true });
  return { show, hide, get open() { return panel.style.display === "block"; }, dispose() { panel.remove(); } };
}
