"use strict";
/* Steam page + floating quiz companion. The timer lives in the main process (steam.js); this file is the UI
   (main window) and the quiz runner (overlay window, loaded with #overlay). */
const Comp = { games: null, installed: true, running: false, left: 0, every: 0, busy: false };

if (OVERLAY) {
  const st = document.createElement("style");
  st.textContent = `html,body{background:transparent!important}body.overlay-mode #app,body.overlay-mode #layer{display:none!important}
  body.overlay-mode .qbreak{position:fixed;inset:0;background:rgba(8,12,11,.62);backdrop-filter:blur(6px)}
  .esc-hint{position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:9;padding:6px 14px;border-radius:999px;background:var(--sheet);color:var(--ink);border:1px solid var(--line);font-size:.85rem;box-shadow:var(--shadow)}`;
  document.head.append(st);
  let token = 0;
  const finish = (start, my) => { if (my !== token) return; token++; document.querySelectorAll(".qbreak,.esc-hint").forEach(n => n.remove()); Quiz.active = false; window.api.overlay.done(state.revlog.slice(start)); };
  window.runOverlayQuiz = async () => {
    for (let i = 0; i < 100 && !window.overlayReady; i++) await new Promise(r => setTimeout(r, 50));
    await loadState(); applyTheme(); document.body.classList.add("overlay-mode");
    token++; const my = token; const start = state.revlog.length; Quiz.active = false;
    const hint = document.createElement("div"); hint.className = "esc-hint"; hint.textContent = "Esc to skip"; document.body.append(hint);
    window.__ovStart = start; window.__ovMy = my;
    try { await Quiz.run(document.body); } catch (e) { console.error(e); }
    finish(start, my);
  };
  window.addEventListener("keydown", e => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); finish(window.__ovStart || 0, window.__ovMy); } }, true);
  window.api?.overlay?.onShow?.(() => window.runOverlayQuiz());
  window.api?.overlay?.onEsc?.(() => finish(window.__ovStart || 0, window.__ovMy));
} else {
  const fmt = s => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  function compStatusText() { return Comp.running ? `Companion running. Next card in <b class="num">${fmt(Comp.left)}</b>` : "Companion is off."; }
  function paintComp() {
    const el = $("#cstat"); if (el) el.innerHTML = compStatusText();
    const b = $("#cstop"); if (b) b.disabled = !Comp.running;
  }
  async function compStart(quiet) {
    const sec = state.settings.breakEverySec;
    if (!sec || sec < 5) { toast("Set the quiz interval above 0 first."); return false; }
    const r = await window.api?.companion?.start({ everySec: sec });
    if (!r?.ok) { toast(r?.error || "Couldn't start the companion."); return false; }
    Object.assign(Comp, { running: true, left: r.left, every: sec }); paintComp(); if (!quiet) toast("Companion on. A card will appear over your game every " + fmt(sec) + "."); return true;
  }
  window.api?.companion?.onTick?.(s => { Comp.running = !!s.running; Comp.left = s.left; paintComp(); });
  window.api?.companion?.onRecords?.(recs => {
    let n = 0;
    for (const r of recs || []) {
      if (!r || !state.cards[r.cid]) continue;
      state.revlog.push({ t: r.t, cid: r.cid, g: r.g, kind: "cram", ms: r.ms, ivl: 0 }); state.game.breakCards = (state.game.breakCards || 0) + 1; award(r.g === 3 ? 3 : 1); n++;
    }
    if (n) { save(); checkBadges(); renderRail(); }
  });
  VIEWS.steam = () => {
    const g = Comp.games, noApi = !window.api?.steam;
    const body = noApi ? `<div class="panel"><p class="muted">Steam support needs the Mac app.</p></div>` : g === null ? `<div class="panel muted">Looking for installed Steam games…</div>`
      : !Comp.installed ? `<div class="panel" style="text-align:center;padding:28px"><h2>Steam not found</h2><p class="muted">Couldn't find a Steam library on this Mac. You can still run the quiz companion alongside any app or game.</p></div>`
      : !g.length ? `<div class="panel muted">Steam is installed but no games were found.</div>`
      : `<div class="gamegrid">${g.map(x => `<div class="gamecard"><b>${esc(x.name)}</b><div class="muted small">Steam app ${esc(x.appid)}</div><div class="row"><button class="btn primary sm" data-play="${esc(x.appid)}">Play</button></div></div>`).join("")}</div>`;
    return `<div class="head"><div><h1>Steam</h1><div class="sub">Launch an installed Steam game; flashcards pop up over it on your timer.</div></div></div>
    <div class="panel" style="display:flex;flex-direction:column;gap:10px;margin-bottom:14px"><h2>Companion session</h2><div id="cstat" role="status">${compStatusText()}</div>
      <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn" id="cstart">Start companion without launching a game</button><button class="btn" id="ctest">Test quiz now</button><button class="btn ghost" id="cstop" ${Comp.running ? "" : "disabled"}>Stop</button></div>
      <p class="faint small" style="margin:0">Works over windowed and borderless games. It may not appear over a true exclusive-fullscreen game. Press Esc on a card to skip it.</p></div>
    ${breakPanel(true)}<h2 style="margin:18px 0 10px">Installed games</h2>${body}`;
  };
  BIND.steam = () => {
    bindBreakPanel();
    $("#qb-every")?.addEventListener("change", () => { if (Comp.running) setTimeout(() => compStart(true), 0); });
    $("#cstart").onclick = () => compStart();
    $("#ctest").onclick = async () => { const r = await window.api?.companion?.test(); if (!r?.ok) toast("Quiz is already showing."); };
    $("#cstop").onclick = async () => { await window.api.companion.stop(); Comp.running = false; paintComp(); toast("Companion stopped."); };
    $$("[data-play]").forEach(b => b.onclick = async () => {
      const r = await window.api.steam.launch(b.dataset.play); if (!r?.ok) { toast(r?.error || "Couldn't launch the game."); return; }
      await compStart(true); toast("Launching through Steam. Quiz companion is on.");
    });
    window.api?.companion?.status?.().then(s => { if (s) { Comp.running = !!s.running; Comp.left = s.left; paintComp(); } });
    if (Comp.games === null && window.api?.steam) window.api.steam.list().then(r => { Comp.games = r.games || []; Comp.installed = !!r.installed; if (route.view === "steam") render(); }).catch(() => { Comp.games = []; Comp.installed = false; if (route.view === "steam") render(); });
  };
}
