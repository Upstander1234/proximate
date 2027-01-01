// travelView.js: the small caption over the visible move between places. DOM only.
const BOX = "position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:21;padding:10px 18px;border-radius:8px;"
  + "background:#0f1c24e6;border:1px solid #3b5562;color:#dfe9ec;font:14px system-ui,sans-serif;text-align:center;pointer-events:none";
const SUB = "margin-top:4px;font:11px ui-monospace,monospace;color:#a9c3cf";
const BAR = "margin:8px auto 0;width:220px;height:4px;border-radius:2px;background:#24343e;overflow:hidden";
const FILL = "display:block;height:100%;width:0%;background:#7fd7a8";

export function createTravelView({ host = document.body, onSkip = () => {} } = {}) {
  const el = document.createElement("div");
  el.style.cssText = BOX;
  el.dataset.travelView = "1";
  const line = document.createElement("div");
  const sub = document.createElement("div");
  sub.style.cssText = SUB;
  const bar = document.createElement("div");
  bar.style.cssText = BAR;
  const fill = document.createElement("span");
  fill.style.cssText = FILL;
  bar.append(fill);
  el.append(line, sub, bar);
  el.style.display = "none";
  host.append(el);
  let active = false;
  const click = () => { if (active) onSkip(); };
  addEventListener("pointerdown", click, { passive: true });
  return {
    get active() { return active; },
    show({ from = "", to = "", label = "Traveling" } = {}) {
      active = true;
      line.textContent = to ? `${label} to ${to}` : label;
      sub.textContent = from ? `From ${from}. Press any key to skip.` : "Press any key to skip.";
      fill.style.width = "0%";
      el.style.display = "block";
    },
    update(u) { fill.style.width = `${Math.round(Math.max(0, Math.min(1, u)) * 100)}%`; },
    hide() { active = false; el.style.display = "none"; },
    dispose() { removeEventListener("pointerdown", click); el.remove(); },
  };
}
