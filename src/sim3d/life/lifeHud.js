// lifeHud.js: Zero-To-Hero's top bar and story scenes over the 3D city, as plain
// DOM like the rest of ../ui/. It reads the game state and draws it; it never
// changes it except through the callbacks the caller passes (a story choice).
//
// Top bar: the clock and date, energy, satiety and mood, money, where you are, the
// next shift or class, the status chips. The newest log lines show as toasts.
// Story scene: an event's lines one at a time, then its choices, then the reply,
// the same steps as the 2D hub's StoryScene (LifeHub.jsx), over the live world.
import { clock, dateText, timeOfDay, energyOf, LOCATIONS, burnoutLabel, usd } from "../../campaign/life.js";
import { speaker, choiceBlock } from "../../campaign/storyEvents.js";
import { statusChips, nextUp } from "./lifeWorld.js";
import { partnerMoraleOf, partnerMoraleLabel } from "../../campaign/relationships3d.js";

const Z = 15;
// The bar starts right of the 180 px minimap (ui/minimap.js), which sits at the top left.
const BAR = `position:fixed;left:204px;right:12px;top:12px;z-index:${Z};display:flex;flex-wrap:wrap;align-items:center;gap:6px 16px;`
  + "padding:8px 14px;border-radius:6px;background:#0f1c24d9;border:1px solid #3b5562;color:#dfe9ec;font:13px system-ui,sans-serif;pointer-events:none";
const MONO = "ui-monospace,monospace";
const TOASTS = `position:fixed;right:12px;bottom:12px;z-index:${Z};display:flex;flex-direction:column;gap:6px;align-items:flex-end;pointer-events:none;max-width:44vw`;
const TOAST = "padding:7px 12px;border-radius:6px;background:#0f1c24e6;border:1px solid #3b5562;color:#dfe9ec;font:13px system-ui,sans-serif;transition:opacity .6s";
const TOAST_MS = 4500;   // the 2D hub's fade time

function meter(label, value, warn) {
  const v = Math.max(0, Math.min(100, Math.round(value ?? 0)));
  const color = v < warn ? "#e0a23c" : "#7fd7a8";
  return `<span title="${label}" style="display:inline-flex;align-items:center;gap:6px"><span style="color:#a9c3cf">${label}</span>`
    + `<span style="display:inline-block;width:64px;height:6px;border-radius:3px;background:#24343e;overflow:hidden">`
    + `<span style="display:block;height:100%;width:${v}%;background:${color}"></span></span></span>`;
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/**
 * where(): the place name the player is standing in or at, or null on the street.
 */
export function createLifeHud({ host = document.body } = {}) {
  const bar = document.createElement("div");
  bar.style.cssText = BAR;
  bar.dataset.lifeHud = "1";
  const toasts = document.createElement("div");
  toasts.style.cssText = TOASTS;
  host.append(bar, toasts);
  let lastSig = "", seenLog = null;

  function update(g, { where = null } = {}) {
    if (!g?.life) return;
    const l = g.life;
    const chips = statusChips(g);
    const next = nextUp(g);
    const morale = partnerMoraleOf(g);
    const sig = [Math.floor(l.hour * 60), l.day, g.fatigue, l.satiety, l.mood, g.money, where, next, morale, chips.map((c) => c.label).join()].join("|");
    if (sig !== lastSig) {
      lastSig = sig;
      bar.innerHTML = `<span style="font:20px ${MONO};color:#fff">${clock(l.hour)}</span>`
        + `<span style="color:#a9c3cf">${esc(dateText(l.day))} · ${timeOfDay(l.hour)}</span>`
        + meter("Energy", energyOf(g), 35) + meter("Satiety", l.satiety, 30) + meter("Mood", l.mood, 35)
        + `<span title="Partner morale: moves with how you treat your partner" style="display:inline-flex;align-items:center;gap:5px">${meter("Partner", morale, 35)}<span style="color:#a9c3cf">Partner morale ${morale} (${partnerMoraleLabel(morale)})</span></span>`
        + `<span style="font:13px ${MONO};color:#a9c3cf">BURNOUT ${Math.round(l.burnout || 0)} (${burnoutLabel(l.burnout || 0)})</span>`
        + `<span style="margin-left:auto;font:14px ${MONO};color:#7fd7a8">${usd(g.money)}</span>`
        + `<span style="flex-basis:100%;display:flex;flex-wrap:wrap;gap:6px 14px;color:#cfe">`
        + `<span>${esc(where ?? "On the street")}</span>`
        + (next ? `<span style="color:#a9c3cf">Next: ${esc(next)}</span>` : "")
        + chips.slice(0, 8).map((c) => `<span style="font-size:11px;color:${c.tone === "bad" ? "#ff7a6b" : c.tone === "warn" ? "#e0a23c" : "#7fd7a8"}">${esc(c.label)}</span>`).join("")
        + `</span>`;
    }
    // New log lines become toasts. The log is append-only within a save.
    const log = l.log || [];
    if (seenLog == null) seenLog = log.length;
    for (const line of log.slice(seenLog).slice(-3)) toast(line.text);
    seenLog = log.length;
  }

  function toast(text) {
    const t = document.createElement("div");
    t.style.cssText = TOAST;
    t.textContent = text;
    toasts.append(t);
    while (toasts.children.length > 3) toasts.firstChild.remove();
    setTimeout(() => { t.style.opacity = "0"; setTimeout(() => t.remove(), 700); }, TOAST_MS);
  }

  return { update, toast, dispose: () => { bar.remove(); toasts.remove(); }, element: bar,
    /** Where the place name comes from: a place id, or null. */
    placeName: (id) => (id ? LOCATIONS[id]?.name ?? null : null) };
}

const PANEL = `position:fixed;inset:0;z-index:${Z + 5};display:none;align-items:flex-end;justify-content:center;padding:24px;background:#0006;font:15px system-ui,sans-serif;color:#dfe9ec`;
const BOX = "width:min(900px,100%);padding:18px 22px;border-radius:8px;background:#0f1c24f2;border:1px solid #3b5562";
const BTN = "padding:9px 14px;border-radius:5px;border:1px solid #3b5562;background:#1c2f3b;color:#dfe9ec;font:inherit;cursor:pointer;text-align:left";

/**
 * The story-event overlay. play(ev, getG, resolve) shows one event; resolve(i)
 * applies choice i (null for a plain Continue) and returns nothing. A hands-on
 * choice (CPR, a blood pressure) resolves with no result, as Skip does in the 2D
 * hub, and says so; the minigame itself is not in 3D yet.
 */
export function createStoryPanel({ host = document.body, onOpen = () => {}, onClose = () => {} } = {}) {
  const el = document.createElement("div");
  el.style.cssText = PANEL;
  el.dataset.storyPanel = "1";
  const box = document.createElement("div");
  box.style.cssText = BOX;
  el.append(box);
  host.append(el);
  let current = null;

  function draw() {
    const { ev, lines, step, getG, after } = current;
    const line = lines[Math.min(step, lines.length - 1)];
    const atEnd = step >= lines.length - 1;
    box.replaceChildren();
    const title = document.createElement("div");
    title.style.cssText = `font:10px ${MONO};letter-spacing:.16em;color:#e0a23c;margin-bottom:8px`;
    title.textContent = ev.title.toUpperCase();
    box.append(title);
    if (line) {
      if (line.who) {
        const who = document.createElement("div");
        who.style.cssText = "font-weight:600;margin-bottom:4px;color:" + (line.who === "you" ? "#7fd7ff" : "#ffd28a");
        who.textContent = speaker(line.who, getG()) || line.name || ""; // name: someone outside the cast
        box.append(who);
      }
      const t = document.createElement("div");
      t.style.cssText = `font-size:16px;line-height:1.6;${line.who ? "" : "color:#a9c3cf;font-style:italic"}`;
      t.textContent = line.text;
      box.append(t);
    }
    const row = document.createElement("div");
    row.style.cssText = "display:flex;flex-direction:column;gap:8px;margin-top:14px";
    const button = (text, run, why = null) => {
      const b = document.createElement("button");
      b.style.cssText = BTN + (why ? ";opacity:.5;cursor:default" : "");
      b.textContent = why ? `${text} (${why})` : text;
      b.disabled = !!why;
      b.onclick = run;
      row.append(b);
    };
    if (!atEnd) button("Next", () => { current.step++; draw(); });
    else if (after === "choices") {
      if (ev.choices?.length) {
        ev.choices.forEach((c, i) => {
          if (c.minigame) return button(c.text, () => {}, "hands-on step, opens on the story screen");
          return button(c.text, () => pick(i), choiceBlock(getG(), ev.id, i));
        });
      } else button("Continue", () => { current.resolve(null); close(); });
    } else button("Continue", close);
    box.append(row);
  }

  function pick(i) {
    const { ev, resolve } = current;
    resolve(i);
    const reply = ev.choices[i].reply || [];
    if (reply.length) { current = { ...current, lines: reply, step: 0, after: "close" }; draw(); } else close();
  }

  function close() {
    el.style.display = "none";
    current = null;
    onClose();
  }

  return {
    get open() { return !!current; },
    play(ev, getG, resolve) {
      current = { ev, lines: ev.lines, step: 0, getG, resolve, after: "choices" };
      el.style.display = "flex";
      document.exitPointerLock?.();
      onOpen();
      draw();
    },
    dispose: () => el.remove(),
  };
}

/**
 * The long-activity panel: the player holds the work button, or Space, while the
 * session runs in real time. Releasing pauses progress; stepping away cancels.
 */
export function createActivityPanel({ host = document.body, onCancel = () => {} } = {}) {
  const el = document.createElement("div");
  el.style.cssText = "position:fixed;inset:0;z-index:40;display:none;align-items:center;justify-content:center;padding:24px;background:#0008;font:15px system-ui,sans-serif;color:#dfe9ec";
  el.dataset.activityPanel = "1";
  const box = document.createElement("div");
  box.style.cssText = "width:min(560px,100%);padding:18px 22px;border-radius:8px;background:#0f1c24f7;border:1px solid #3b5562";
  box.innerHTML = `<div style="font:10px ui-monospace,monospace;letter-spacing:.16em;color:#e0a23c;margin-bottom:8px">WORK IN PROGRESS</div>
    <div data-title style="font-size:18px;font-weight:600;color:#fff;margin-bottom:4px"></div>
    <div data-sub style="font-size:13px;color:#a9c3cf;margin-bottom:12px"></div>
    <div style="height:10px;border-radius:5px;background:#24343e;overflow:hidden;margin-bottom:14px"><div data-bar style="height:100%;width:0;background:#7fd7a8;transition:width .1s linear"></div></div>`;
  const row = document.createElement("div");
  row.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:10px";
  const hold = document.createElement("button");
  hold.type = "button";
  hold.style.cssText = BTN + ";font-weight:600;border-color:#e0a23c";
  const away = document.createElement("button");
  away.type = "button";
  away.textContent = "Step away";
  away.style.cssText = BTN + ";color:#a9c3cf";
  row.append(hold, away);
  box.append(row);
  el.append(box);
  host.append(el);
  const title = box.querySelector("[data-title]");
  const sub = box.querySelector("[data-sub]");
  const bar = box.querySelector("[data-bar]");
  let held = false;
  const release = () => { held = false; hold.textContent = "Hold to work (or hold Space)"; };
  hold.addEventListener("pointerdown", (e) => { e.preventDefault(); held = true; hold.textContent = "Working..."; });
  hold.addEventListener("pointerup", release);
  hold.addEventListener("pointerleave", release);
  hold.addEventListener("pointercancel", release);
  const onKeyDown = (e) => { if (e.code === "Space" && !e.repeat) { e.preventDefault(); held = true; hold.textContent = "Working..."; } };
  const onKeyUp = (e) => { if (e.code === "Space") release(); };
  addEventListener("keydown", onKeyDown);
  addEventListener("keyup", onKeyUp);
  away.onclick = () => { release(); onCancel(); };
  let shownFor = null;
  return {
    held: () => held,
    show(session) {
      const sig = `${session.id}|${session.hours}`;
      if (shownFor === sig && el.style.display === "flex") return;
      shownFor = sig;
      title.textContent = session.name;
      sub.textContent = `${session.hours < 2 ? `${Math.round(session.hours * 60)} minutes` : `${session.hours} hours`} of work. Hold to finish the task.`;
      release();
      el.style.display = "flex";
      document.exitPointerLock?.();
    },
    update(progress) {
      bar.style.width = `${Math.round(Math.max(0, Math.min(1, progress)) * 100)}%`;
    },
    hide() { if (el.style.display !== "none") { release(); el.style.display = "none"; shownFor = null; } },
    dispose: () => { removeEventListener("keydown", onKeyDown); removeEventListener("keyup", onKeyUp); el.remove(); },
  };
}

const LIST = `position:fixed;inset:0;z-index:${Z + 4};display:none;align-items:center;justify-content:center;background:#0008;font:14px system-ui,sans-serif;color:#dfe9ec`;
const fmtH = (h) => (h < 1 ? `${Math.round(h * 60)} min` : `${h.toFixed(1)} h`);

/**
 * The trip list: every place you can go, filtered by typing, each with the ways to
 * get there (time and cost, or why not). A list rather than the ring, because the
 * ring stacks children in one column and the city has a hundred places.
 * show(rows): rows = [{ id, name, group, modes: [{ mode, hours, cost, reason }] }].
 * pick(id, mode) is called on a choice.
 */
export function createTripPanel({ host = document.body, pick = () => {} } = {}) {
  const el = document.createElement("div");
  el.style.cssText = LIST;
  el.dataset.tripPanel = "1";
  const box = document.createElement("div");
  box.style.cssText = "display:flex;flex-direction:column;gap:8px;width:min(640px,94vw);max-height:84vh;padding:16px;border-radius:8px;background:#13202a;border:1px solid #3b5562";
  const filter = document.createElement("input");
  filter.placeholder = "Where to?";
  filter.style.cssText = "padding:8px 10px;border-radius:5px;border:1px solid #3b5562;background:#0f1c24;color:#dfe9ec;font:inherit";
  const list = document.createElement("div");
  list.style.cssText = "overflow:auto;display:flex;flex-direction:column;gap:4px";
  const stay = document.createElement("button");
  stay.textContent = "Stay here";
  stay.style.cssText = BTN;
  box.append(filter, list, stay);
  el.append(box);
  host.append(el);
  let rows = [];

  function draw() {
    const q = filter.value.trim().toLowerCase();
    list.replaceChildren();
    let group = null;
    for (const r of rows) {
      if (q && !r.name.toLowerCase().includes(q)) continue;
      if (r.group !== group) {
        group = r.group;
        const h = document.createElement("div");
        h.style.cssText = `margin-top:6px;font:11px ${MONO};letter-spacing:.12em;color:#e0a23c`;
        h.textContent = group.toUpperCase();
        list.append(h);
      }
      const line = document.createElement("div");
      line.style.cssText = "display:flex;align-items:center;gap:8px;padding:3px 0;border-bottom:1px solid #24343e";
      const name = document.createElement("span");
      name.style.cssText = "flex:1";
      name.textContent = r.name;
      line.append(name);
      for (const m of r.modes) {
        const b = document.createElement("button");
        b.style.cssText = BTN + ";padding:4px 9px;font-size:12px" + (m.reason ? ";opacity:.45;cursor:default" : "");
        b.textContent = `${m.mode} ${fmtH(m.hours)}${m.cost ? ` $${m.cost.toFixed(2)}` : ""}`;
        b.title = m.reason ?? "";
        b.disabled = !!m.reason;
        b.onclick = () => { hide(); pick(r.id, m.mode); };
        line.append(b);
      }
      list.append(line);
    }
  }
  function hide() { el.style.display = "none"; }
  filter.oninput = draw;
  stay.onclick = hide;
  // Typing a place name must not walk the player or open the ring.
  el.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") hide(); });
  return {
    get open() { return el.style.display !== "none"; },
    show(next) { rows = next; filter.value = ""; el.style.display = "flex"; document.exitPointerLock?.(); draw(); filter.focus(); },
    hide,
    dispose: () => el.remove(),
  };
}
