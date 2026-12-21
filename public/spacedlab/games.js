/* ================= Games, scroll feeds and quiz breaks ================= */
/* Every game is an open-source project loaded from its own public page inside a sandboxed <webview>;
   nothing is bundled. Sources: bobeff/open-source-games, michelpereira/awesome-open-source-games, osgameclones.com */
const GAMES = [
  { id: "snake", n: "Quiz Snake", g: "Arcade", d: "Built in. Eat, grow, and answer a card to revive when you crash.", builtin: true },
  { id: "pokerogue", n: "PokéRogue", g: "Pokémon", u: "https://pokerogue.net/", d: "Pokémon roguelite. One flashcard every N waves (set below).", src: "https://github.com/pagefaultgames/pokerogue", waves: true },
  { id: "showdown", n: "Pokémon Showdown", g: "Pokémon", u: "https://play.pokemonshowdown.com/", d: "Competitive Pokémon battle simulator. Cards come on your normal timer.", src: "https://github.com/smogon/pokemon-showdown-client" },
  { id: "rebirth", n: "Pokémon Rebirth", g: "Pokémon", u: "https://www.pokemonrebirth.com/", d: "Online Pokémon RPG (a fan game, not open source). Cards come on your normal timer." },
  { id: "2048", n: "2048", g: "Puzzle", u: "https://gabrielecirulli.github.io/2048/", d: "Slide and merge tiles to reach 2048.", src: "https://github.com/gabrielecirulli/2048" },
  { id: "ellaz2048", n: "2048 (Ellaz)", g: "Puzzle", u: "https://ellaz.fun/games/2048/", d: "Another take on 2048 in TypeScript." },
  { id: "match3", n: "Match Three", g: "Puzzle", u: "https://ellaz.fun/games/match3/", d: "Bejeweled-style gem swapping." },
  { id: "hex2048", n: "Hex 2048", g: "Puzzle", u: "https://jeffhou.github.io/hex-2048/", d: "2048 on a hex grid.", src: "https://github.com/jeffhou/hex-2048" },
  { id: "blockrain", n: "Blockrain Tetris", g: "Puzzle", u: "https://aerolab.github.io/blockrain.js/", d: "Falling blocks, classic rules.", src: "https://github.com/Aerolab/blockrain.js" },
  { id: "cubecomposer", n: "Cube Composer", g: "Puzzle", u: "https://david-peter.de/cube-composer/", d: "Transform stacks of cubes with a tiny functional language.", src: "https://github.com/sharkdp/cube-composer" },
  { id: "popwin", n: "Pop Pop Win", g: "Puzzle", u: "https://dart-lang.github.io/sample-pop_pop_win/", d: "Minesweeper meets bubble popping.", src: "https://github.com/dart-lang/sample-pop_pop_win" },
  { id: "astray", n: "Astray", g: "Puzzle", u: "https://wwwtyro.github.io/Astray/", d: "Tilt a ball through a 3D maze.", src: "https://github.com/wwwtyro/Astray" },
  { id: "matching", n: "Matching Pairs", g: "Puzzle", u: "https://gamedolphin.github.io/matching-pairs/", d: "Flip cards and find the pairs.", src: "https://github.com/gamedolphin/matching-pairs" },
  { id: "banania", n: "Banania", g: "Puzzle", u: "https://mental-reverb.com/creations/banania/banania.html", d: "Collect bananas, dodge the traps." },
  { id: "whatajong", n: "Whatajong", g: "Puzzle", u: "https://whatajong.com", d: "Mahjong solitaire with a twist." },
  { id: "mahjong", n: "Green Mahjong", g: "Puzzle", u: "https://danbeck.github.io/green-mahjong/", d: "Match tiles in this mahjong solitaire.", src: "https://github.com/danbeck/green-mahjong" },
  { id: "clumsy", n: "Clumsy Bird", g: "Arcade", u: "https://ellisonleao.github.io/clumsy-bird/", d: "Flappy-style one-button flier.", src: "https://github.com/ellisonleao/clumsy-bird" },
  { id: "curvytron", n: "Curvytron", g: "Arcade", u: "https://www.curvytron.com", d: "Multiplayer snake-trails (Achtung die Kurve)." },
  { id: "achtung", n: "Achtung Kurve", g: "Arcade", u: "https://achtungkurve.com/", d: "Hot-seat curve battle." },
  { id: "kurve", n: "Kurve Classic", g: "Arcade", u: "https://kurve.se/", d: "Faithful Achtung, die Kurve! recreation." },
  { id: "battlecity", n: "Battle City", g: "Arcade", u: "https://newagebegins.github.io/BattleCity/BattleCity.html", d: "NES tank classic.", src: "https://github.com/newagebegins/BattleCity" },
  { id: "asteroids", n: "Colorful Asteroids", g: "Arcade", u: "https://ianmurfinxyz.github.io/colorful_asteroids/", d: "Asteroids with a colour twist.", src: "https://github.com/ianmurfinxyz/colorful_asteroids" },
  { id: "balloon", n: "Balloon Fight", g: "Arcade", u: "http://js.mikedx.co.uk/balloonfight.html", d: "Flap, pop balloons, survive." },
  { id: "armor", n: "Armor Alley", g: "Arcade", u: "https://armor-alley.net", d: "Remastered real-time helicopter tactics." },
  { id: "skifree", n: "SkiFree", g: "Arcade", u: "https://basicallydan.github.io/skifree.js/", d: "Outrun the yeti.", src: "https://github.com/basicallydan/skifree.js" },
  { id: "anotherworld", n: "Another World", g: "Adventure", u: "https://cyxx.github.io/another_js", d: "Cinematic platformer, JS port." },
  { id: "hexgl", n: "HexGL", g: "Racing", u: "https://hexgl.bkcore.com/play/", d: "Futuristic WebGL racer.", src: "https://github.com/BKcore/HexGL" },
  { id: "ancient", n: "Ancient Beast", g: "Strategy", u: "https://ancientbeast.com", d: "Turn-based creature tactics.", src: "https://github.com/FreezingMoon/AncientBeast" },
  { id: "micropolis", n: "micropolisJS", g: "Strategy", u: "http://www.graememcc.co.uk/micropolisJS", d: "SimCity classic, in JavaScript." },
  { id: "isocity", n: "IsoCity", g: "Strategy", u: "https://iso-city.com", d: "Isometric city builder." },
  { id: "openpanzer", n: "OpenPanzer", g: "Strategy", u: "https://www.linuxconsulting.ro/openpanzer", d: "Turn-based WW2 hex strategy." },
  { id: "serversurvival", n: "Server Survival", g: "Strategy", u: "https://pshenok.github.io/server-survival", d: "Tower defense, but you run servers." },
  { id: "freeciv", n: "Freeciv Web", g: "Strategy", u: "https://www.fciv.net", d: "Civilization-style empire building.", src: "https://github.com/freeciv/freeciv-web" },
  { id: "hnefatafl", n: "Hnefatafl", g: "Board", u: "https://hnefatafl.org", d: "The Viking strategy board game." },
  { id: "c4", n: "Connect 4", g: "Board", u: "https://kenrick95.github.io/c4/", d: "Four in a row against the computer.", src: "https://github.com/kenrick95/c4" },
  { id: "lichess", n: "Lichess", g: "Board", u: "https://lichess.org", d: "Free open-source chess.", src: "https://github.com/lichess-org/lila" },
  { id: "sandboxels", n: "Sandboxels", g: "Sandbox", u: "https://sandboxels.R74n.com/", d: "Falling-sand physics toybox.", src: "https://github.com/R74nCom/sandboxels" },
  { id: "bemuse", n: "Bemuse", g: "Rhythm", u: "https://bemuse.ninja/", d: "Online BMS rhythm game.", src: "https://github.com/bemusic/bemuse" },
  /* ---- itch.io browse pages: pick a game inside the window (HTML5 games run right on the itch page). Free to play, mostly NOT open source. ---- */
  { id: "itch-html5", n: "itch.io: all browser games", g: "itch.io", u: "https://itch.io/games/html5", d: "Everything on itch.io that plays in the browser. Pick one inside the window. Not open source.", itch: true },
  { id: "itch-vn", n: "itch.io: visual novels", g: "itch.io", g2: "Visual novel", u: "https://itch.io/games/html5/tag-visual-novel", d: "Browser-playable visual novels. Free to play, not open source.", itch: true },
  { id: "itch-rpg", n: "itch.io: RPGs", g: "itch.io", g2: "RPG", u: "https://itch.io/games/html5/tag-rpg", d: "Browser-playable RPGs. Not open source.", itch: true },
  { id: "itch-free", n: "itch.io: free games", g: "itch.io", u: "https://itch.io/games/html5/free", d: "Free browser games. Not open source.", itch: true },
  { id: "itch-puzzle", n: "itch.io: puzzle", g: "itch.io", u: "https://itch.io/games/html5/tag-puzzle", d: "Browser puzzle games. Not open source.", itch: true },
  { id: "itch-adv", n: "itch.io: adventure", g: "itch.io", u: "https://itch.io/games/html5/tag-adventure", d: "Browser adventure games. Not open source.", itch: true },
  { id: "itch-text", n: "itch.io: text-based", g: "itch.io", g2: "Visual novel", u: "https://itch.io/games/html5/tag-text-based", d: "Text-driven and story games, many made with Twine. Not open source.", itch: true },
  { id: "itch-edu", n: "itch.io: educational", g: "itch.io", u: "https://itch.io/games/html5/tag-educational", d: "Browser games that teach something. Not open source.", itch: true },
  { id: "itch-turn", n: "itch.io: turn-based", g: "itch.io", g2: "RPG", u: "https://itch.io/games/html5/tag-turn-based", d: "Turn-based browser games. Not open source.", itch: true },
  { id: "itch-twine", n: "itch.io: Twine stories", g: "Visual novel", u: "https://itch.io/games/html5/tag-twine", d: "Branching stories made with Twine. Free to play, not open source.", itch: true },
  { id: "itch-story", n: "itch.io: story rich", g: "Visual novel", u: "https://itch.io/games/html5/tag-story-rich", d: "Narrative-heavy browser games. Not open source.", itch: true },
  { id: "itch-rogue", n: "itch.io: roguelikes", g: "RPG", u: "https://itch.io/games/html5/tag-roguelike", d: "Browser roguelikes. Not open source.", itch: true },
  { id: "itch-if", n: "itch.io: interactive fiction", g: "Visual novel", u: "https://itch.io/games/html5/tag-interactive-fiction", d: "Text adventures and interactive fiction. Not open source.", itch: true },
  { id: "adarkroom", n: "A Dark Room", g: "RPG", u: "https://adarkroom.doublespeakgames.com/", d: "Minimalist text RPG: stoke a fire, build a village, explore. Open source.", src: "https://github.com/doublespeakgames/adarkroom" },
  { id: "candybox2", n: "Candy Box 2", g: "RPG", u: "https://candybox2.github.io/", d: "ASCII adventure RPG that starts as a candy counter. Open source.", src: "https://github.com/candybox2/candybox2.github.io" },
  { id: "advent", n: "Colossal Cave Adventure", g: "Interactive fiction", u: "https://iplayif.com/?story=https://ifarchive.org/if-archive/games/zcode/Advent.z5", d: "The original text adventure, run by the open-source Parchment player.", src: "https://github.com/curiousdannii/parchment" },
  { id: "lostpig", n: "Lost Pig", g: "Interactive fiction", u: "https://iplayif.com/?story=https://ifarchive.org/if-archive/games/zcode/LostPig.z8", d: "Comic text adventure as a grunting orc. Free game (not open source) in the open-source Parchment player.", src: "https://github.com/curiousdannii/parchment" },
  { id: "choicegames", n: "Choice of Games", g: "Visual novel", u: "https://www.choiceofgames.com/", d: "Interactive novels in the browser. Free demos and some free titles; some chapters are paid. Not open source." }
];
const FEEDS = [
  { id: "youtube", n: "YouTube", u: "https://www.youtube.com/", d: "Watch. Ads are muted and replaced with flashcards.", video: true },
  { id: "twitch", n: "Twitch", u: "https://www.twitch.tv/", d: "Watch streams. Ads are muted and replaced with flashcards.", video: true },
  { id: "tiktok", n: "TikTok", u: "https://www.tiktok.com/", d: "For You feed" },
  { id: "reels", n: "Instagram Reels", u: "https://www.instagram.com/reels/", d: "Short videos" },
  { id: "shorts", n: "YouTube Shorts", u: "https://www.youtube.com/shorts", d: "Vertical videos" },
  { id: "reddit", n: "Reddit", u: "https://www.reddit.com/", d: "Front page" }
];
/* Runs inside the YouTube/Twitch page. Returns true while an ad is on screen. Selectors are best-effort: those sites change them. */
const AD_PROBE = `(() => { try { const h = location.hostname, q = s => document.querySelector(s);
  if (/(^|\\.)youtube\\.com$/.test(h)) { return [...document.querySelectorAll(".html5-video-player")].some(p => p.classList.contains("ad-showing") || p.classList.contains("ad-interrupting")) || !!q(".ytp-ad-player-overlay-layout, .ytp-ad-player-overlay"); }
  if (/(^|\\.)twitch\\.tv$/.test(h)) return !!q('[data-a-target="video-ad-label"], [data-a-target="video-ad-countdown"], [data-test-selector="sad-overlay"], [data-test-selector="ad-banner-default-text"]');
  return false; } catch (e) { return false; } })()`;
const PHONE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";

/* ---------- quiz breaks ---------- */
const Quiz = {
  active: false,
  pool() {
    const S = state.settings; let cards = cardsIn(S.breakDeck || undefined).filter(c => !c.suspended);
    if (S.breakStarred) { const st = cards.filter(c => c.starred); if (st.length) cards = st; }
    return cards;
  },
  pick(n) {
    const all = this.pool(); if (!all.length) return [];
    let ranked;
    if (state.settings.breakScope === "random") ranked = shuffle(all);
    else ranked = shuffle(all).sort((a, b) => (retrievability(a) ?? 0.5) - (retrievability(b) ?? 0.5)).slice(0, Math.max(n * 4, 8));
    return shuffle(ranked).slice(0, n);
  },
  mode(c, pool) {
    const m = state.settings.breakMode; const long = isLongAnswer(c);
    if (m === "mixed") { const opts = ["flash"]; if (pool.length >= 4 && !long) opts.push("mcq"); if (!long) opts.push("written"); return opts[Math.floor(Math.random() * opts.length)]; }
    if (m === "mcq" && pool.length < 2) return "flash";
    if (m === "written" && long) return "flash";
    return m;
  },
  /* shows n cards in an overlay on `host`; resolves { right, total } */
  async run(host, n = state.settings.breakCount, o = {}) {
    if (this.active) return { right: 0, total: 0 }; const cards = this.pick(n);
    if (!cards.length) { toast("No cards for a quiz break. Add some or change the break deck in Settings."); return { right: 0, total: 0 }; }
    this.active = true; const S = state.settings; const pool = this.pool(); let right = 0, i = 0;
    const ov = document.createElement("div"); ov.className = "qbreak"; ov.tabIndex = -1; host.append(ov); ov.focus();
    const done = () => { ov.remove(); this.active = false; };
    for (let idx = 0; ; idx++) {
      let c; if (o.signal) { if (o.signal.done) break; c = this.pick(1)[0]; if (!c) break; } else { c = cards[idx]; if (!c) break; }
      i++; const mode = this.mode(c, pool); const t0 = now();
      const ok = await new Promise(async resolve => {
        if (o.signal) o.signal.cancel = () => resolve(null);
        const strict = S.breakStrict && !o.noStrict;
        ov.innerHTML = `<div class="qcard"><div class="row" style="justify-content:space-between"><span class="label">${o.title || "Quiz break"} · ${o.signal ? "card " + i : i + "/" + cards.length}</span><span class="grow"></span><span class="faint small">Esc to leave</span>${strict ? "" : `<button class="btn ghost sm" data-skip>Skip</button>`}</div><div class="face" id="qq" style="min-height:0"></div><div id="qa"></div><div id="qfb"></div></div>`;
        $("[data-skip]", ov) && ($("[data-skip]", ov).onclick = () => resolve(null));
        $("#qq", ov).append(await questionEl(c, false)); const qa = $("#qa", ov), fb = $("#qfb", ov);
        const finish = async (good, extra) => {
          if (finish.d) return; finish.d = true; fb.innerHTML = `<div class="feedback ${good ? "ok" : "no"}"><b>${good ? "Correct." : "Not quite."}</b><span class="grow"></span><button class="btn sm primary" id="qcont">Continue <kbd style="margin-left:6px;border-color:currentColor;color:inherit">enter</kbd></button></div>${extra ? "" : `<div class="panel small"><span class="label">Answer</span><div class="ac" id="qans"></div></div>`}`;
          if ($("#qans", ov)) $("#qans", ov).append(await answerEl(c, false));
          const go = () => resolve(good); $("#qcont", ov).onclick = go; $("#qcont", ov).focus(); ov.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); go(); } };
        };
        if (mode === "flash") {
          qa.innerHTML = `<button class="btn primary" id="qrev">Show answer <kbd style="margin-left:6px;border-color:currentColor;color:inherit">space</kbd></button>`;
          const rev = async () => {
            if (rev.d) return; rev.d = true; const box = document.createElement("div"); box.className = "face"; box.style.minHeight = "0"; box.append(await answerEl(c, false, true)); qa.innerHTML = ""; qa.append(box);
            const r = document.createElement("div"); r.className = "opts"; r.style.cssText = "grid-template-columns:1fr 1fr;margin-top:10px"; r.innerHTML = `<button class="opt" data-g="0"><span class="k">1</span><b>Missed it</b></button><button class="opt" data-g="1"><span class="k">2</span><b>Got it</b></button>`; qa.append(r);
            $$("[data-g]", r).forEach(b => b.onclick = () => resolve(b.dataset.g === "1")); ov.onkeydown = e => { if (e.key === "1") resolve(false); if (e.key === "2") resolve(true); };
          };
          $("#qrev", ov).onclick = rev; ov.onkeydown = e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); rev(); } }; $("#qrev", ov).focus();
        } else if (mode === "mcq") {
          const opts = shuffle([c, ...distractors(c, pool.length > 3 ? pool : cardsIn())]);
          qa.innerHTML = `<div class="opts">${opts.map((o2, k) => `<button class="opt" data-i="${k}"><span class="k">${k + 1}</span><div class="slot"></div></button>`).join("")}</div>`;
          for (const [k, o2] of opts.entries()) $$(".slot", qa)[k].append(await answerEl(o2, false));
          const pick = k => { if (finish.d) return; const bs = $$(".opt", qa); bs.forEach(b => b.disabled = true); bs[opts.findIndex(x => x.id === c.id)].classList.add("right"); if (opts[k].id !== c.id) bs[k].classList.add("wrong"); finish(opts[k].id === c.id, true); };
          $$(".opt", qa).forEach((b, k) => b.onclick = () => pick(k)); ov.onkeydown = e => { const k = +e.key; if (k >= 1 && k <= opts.length) pick(k - 1); };
        } else {
          qa.innerHTML = `<div class="row"><input type="text" id="qin" class="grow" placeholder="Type the answer" autocomplete="off" spellcheck="false" style="font-size:1.05rem;padding:12px"><button class="btn primary" id="qgo">Check</button></div>`;
          const inp = $("#qin", ov); inp.focus(); const check = () => { if (finish.d) return; const exp = cardAText(c); const r = gradeWritten(inp.value, exp); finish(r.ok); };
          $("#qgo", ov).onclick = check; inp.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); check(); } };
        }
      });
      if (ok === null) continue; if (ok) right++;
      state.revlog.push({ t: now(), cid: c.id, g: ok ? 3 : 1, kind: "cram", ms: now() - t0, ivl: 0 }); state.game.breakCards = (state.game.breakCards || 0) + 1; award(ok ? 3 : 1);
    }
    done(); save(); checkBadges();
    return { right, total: cards.length };
  }
};

/* ---------- web stage: a game or a feed with periodic quiz breaks ---------- */
const WebStage = {
  open({ title, url, kind, phone, waves }) {
    this.close(); const S = state.settings; this.kind = kind; this.inAd = false; this.adManual = false; this.adMiss = 0; this.waves = !!waves; this.doneWave = 0; this.wave = 0; this.url = url; this.phone = !!phone; this.left = S.breakEverySec * 1000; this.t0 = now();
    const el = this.el = document.createElement("div"); el.className = "stage gstage";
    el.innerHTML = `<div class="stagebar"><button class="btn ghost sm" data-x aria-label="Close">${ic("close")}</button><div class="ttl">${esc(title)}</div><span class="faint small">Esc to exit</span><div class="grow"></div><span class="chip" id="gcount" title="Time until your next quiz break"></span>
      <button class="btn ghost sm" data-cfg title="Change quiz timing, waves and card style without leaving">⚙ Quiz</button><button class="btn ghost sm" data-lock title="Lock the game so clicks and keys don't reach it (Shift+Tab)">Lock ⇧⇥</button><button class="btn sm" data-q>Quiz me now</button><button class="btn ghost sm" data-back title="Back">←</button><button class="btn ghost sm" data-rl title="Reload">↻</button>${kind === "feed" ? `<button class="btn ghost sm" data-ph title="Phone-sized layout">Phone</button>` : ""}${kind === "feed" || kind === "video" ? `<button class="btn ghost sm" data-ad title="Use if an ad plays but isn't detected. Click again when it ends.">Ad: off</button>` : ""}<button class="btn ghost sm" data-ext title="Open in your browser">↗</button></div>
      <div class="gcfg" id="gcfg" hidden></div>
      <div class="wvhost" id="wvhost"><div class="wvlock" hidden tabindex="-1"><div class="wvlockmsg">Game input locked. <button class="btn sm primary" data-unlock>Resume</button> <span class="faint small">or press Shift+Tab</span></div></div></div>`;
    this.locked = false; document.body.append(el); this.mount();
    $("[data-x]", el).onclick = () => this.close(); $("[data-q]", el).onclick = () => this.breakNow(); $("[data-back]", el).onclick = () => this.wv?.canGoBack?.() && this.wv.goBack(); $("[data-rl]", el).onclick = () => this.wv?.reload?.();
    $("[data-ext]", el).onclick = () => window.open(this.url); $("[data-ad]", el) && ($("[data-ad]", el).onclick = () => { this.adManual = !this.adManual; $("[data-ad]", el).textContent = this.adManual ? "Ad: on" : "Ad: off"; }); $("[data-ph]", el) && ($("[data-ph]", el).onclick = () => { this.phone = !this.phone; state.settings.feedPhone = this.phone; save(); this.mount(); });
    $("[data-lock]", el).onclick = () => this.toggleLock(); $("[data-unlock]", el).onclick = () => this.toggleLock(false); $("[data-cfg]", el).onclick = () => this.toggleCfg();
    this.timer = setInterval(() => this.tick(), 500); this.tick();
    this.esc = e => { if (e.key === "Escape") { e.preventDefault(); this.close(); } else if (e.key === "Tab" && e.shiftKey) { e.preventDefault(); this.toggleLock(); } }; document.addEventListener("keydown", this.esc);
  },
  mount() {
    const host = $("#wvhost", this.el); $("webview", host)?.remove(); $(".wverr", host)?.remove();
    const wv = this.wv = document.createElement("webview"); wv.setAttribute("src", this.url);
    wv.setAttribute("partition", this.kind === "feed" ? "persist:social" : "persist:games");
    wv.setAttribute("allowpopups", "");   // popups are denied by main.js's window-open handler and sent to the system browser instead
    wv.setAttribute("webpreferences", "autoplayPolicy=no-user-gesture-required"); if (this.phone) wv.setAttribute("useragent", PHONE_UA);
    wv.className = this.phone ? "phone" : ""; host.prepend(wv);
    wv.addEventListener("did-fail-load", e => { if (e.errorCode === -3 || !e.isMainFrame) return; clearTimeout(this.slow); $(".wverr", host)?.remove(); const d = document.createElement("div"); d.className = "wverr"; d.innerHTML = `<b>Couldn't load this page.</b><div class="muted small">${esc(e.errorDescription || "Network error")} · it may be offline or blocked.</div><button class="btn sm">Open in your browser</button>`; $("button", d).onclick = () => window.open(this.url); host.append(d); });
    const status = (html, ms) => { $(".wverr", host)?.remove(); if (!html) return; const d = document.createElement("div"); d.className = "wverr"; d.innerHTML = html + `<button class="btn sm" data-ext2>Open in your browser</button>`; $("[data-ext2]", d).onclick = () => window.open(this.url); host.append(d); };
    status(`<b>Loading…</b><div class="muted small">${esc(this.url)}</div>`);
    clearTimeout(this.slow); this.slow = setTimeout(() => { if (this.wv === wv && $(".wverr b", host)?.textContent === "Loading…") status(`<b>Still loading…</b><div class="muted small">This site is slow or blocking embedded browsers.</div>`); }, 12000);
    wv.addEventListener("dom-ready", () => { clearTimeout(this.slow); $(".wverr", host)?.remove(); });
    wv.addEventListener("did-finish-load", () => $(".wverr", host)?.remove());
    wv.addEventListener("render-process-gone", () => status(`<b>The page crashed.</b>`));
    wv.addEventListener("did-start-loading", () => $(".wverr b", host)?.textContent === "Couldn't load this page." && $(".wverr", host).remove());
    wv.addEventListener("did-navigate", e => { this.url = e.url; });
    wv.addEventListener("did-navigate-in-page", e => { if (e.isMainFrame) this.url = e.url; });
    clearInterval(this.adTimer); this.inAd = false;
    if (this.kind === "feed" || this.kind === "video") this.adTimer = setInterval(() => this.adCheck(wv), 500);
    clearInterval(this.waveTimer);
    if (this.waves) this.waveTimer = setInterval(async () => {
      if (this.wv !== wv || Quiz.active) return; let w = 0;
      try { w = +(await wv.executeJavaScript("(window.gameInfo && window.gameInfo.wave) || 0")) || 0; } catch (e) { return; }
      if (w < this.wave) this.doneWave = 0; this.wave = w;   // a new run started
      const N = Math.max(1, state.settings.waveEvery || 10);
      if (w > 0 && w % N === 0 && w !== this.doneWave && (state.settings.waveTrigger || "waves") !== "time") { this.doneWave = w; this.breakNow(1); }
    }, 1000);
  },
  async adCheck(wv) {
    if (this.wv !== wv || !this.el || !state.settings.adBreak) return;
    let ad = this.adManual; if (!ad) { try { ad = !!(await wv.executeJavaScript(AD_PROBE)); } catch (e) { return; } }
    if (ad) { this.adMiss = 0; if (!this.inAd) this.adStart(wv); return; }
    if (this.inAd && ++this.adMiss >= 3) this.adEnd(wv);   // ~1.5s of no ad before we let go
  },
  /* Shift+Tab (also caught in the main process when the game has focus): stop the game receiving clicks and keys */
  toggleLock(force) {
    if (!this.el) return; this.locked = force === undefined ? !this.locked : !!force; const lk = $(".wvlock", this.el); lk.hidden = !this.locked;
    const b = $("[data-lock]", this.el); if (b) b.textContent = this.locked ? "Unlock ⇧⇥" : "Lock ⇧⇥";
    if (this.locked) { try { this.wv?.blur(); } catch (e) { } document.activeElement?.blur?.(); lk.focus(); } else { try { this.wv?.focus(); } catch (e) { } }
  },
  toggleCfg() {
    const box = $("#gcfg", this.el); if (!box.hidden) { box.hidden = true; return; }
    box.innerHTML = `<div class="row" style="justify-content:space-between"><b>Quiz settings</b><button class="btn ghost sm" data-cfgx>${ic("close")}</button></div>` + breakPanel(true, "-s"); box.hidden = false; bindBreakPanel("-s"); $("[data-cfgx]", box).onclick = () => { box.hidden = true; };
  },
  adStart(wv) {
    this.inAd = true; try { wv.setAudioMuted(true); } catch (e) { }
    if (Quiz.active) { if (this.lastSig?.done) { this.lastSig.done = false; this.adSig = this.lastSig; $(".adover", this.el)?.remove(); } return; }   // a break (or the previous ad's card) is up; keep it going
    const sig = this.adSig = this.lastSig = { done: false, cancel() { } };
    Quiz.run($("#wvhost", this.el), 1, { signal: sig, title: "Ad break", noStrict: true }).then(() => { if (this.wv === wv && !this.inAd) try { wv.setAudioMuted(false); } catch (e) { } });
  },
  adEnd(wv) {
    this.inAd = false;
    if (this.adSig) {   // don't yank the card away: the quiz ends after this card is answered or skipped
      this.adSig.done = true; this.adSig = null; const card = $(".qcard", this.el);
      if (card && !$(".adover", card)) { const n = document.createElement("div"); n.className = "chip adover"; n.textContent = "The ad is over. Finish this card to get back to the video."; card.prepend(n); }
    }
    if (!Quiz.active) try { wv.setAudioMuted(false); } catch (e) { }
  },
  tick() {
    const chip = $("#gcount", this.el); if (!chip) return; const S = state.settings;
    const mode = this.waves ? (S.waveTrigger || "waves") : "time", useW = this.waves && mode !== "time", useT = mode !== "waves" && S.breakEverySec > 0 && (this.kind !== "video" || S.videoTimed);
    if (Quiz.active) { chip.textContent = this.inAd ? "Ad: quiz until it ends" : "Quiz time"; this.lt = now(); return; }
    const parts = [];
    if (this.waves) { const N = Math.max(1, S.waveEvery || 10); if (useW) parts.push(this.wave ? `Wave ${this.wave} · card at ${Math.floor(this.wave / N) * N + N}` : `Card every ${N} waves`); else if (this.wave) parts.push(`Wave ${this.wave}`); }
    const t = now(), dt = Math.min(2000, t - (this.lt || t)); this.lt = t;
    if (useT) { if (!document.hidden) this.left -= dt; const s = Math.max(0, Math.ceil(this.left / 1000)); parts.push(`${useW ? "or " : "Next card "}${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`); }
    if (this.kind === "video" && !useT) parts.push(S.adBreak ? (this.inAd ? "Ad playing" : "Quiz on ads") : "Ad quizzes off");
    chip.textContent = parts.join(" · ") || "Breaks off";
    if (useT && this.left <= 0) this.breakNow();
  },
  async breakNow(n) {
    if (Quiz.active || !this.el) return; const host = $("#wvhost", this.el); const wv = this.wv;
    try { wv.setAudioMuted(true); } catch (e) { }
    await Quiz.run(host, n || state.settings.breakCount);
    try { wv.setAudioMuted(false); wv.focus(); } catch (e) { }
    this.left = state.settings.breakEverySec * 1000;
  },
  close() {
    if (!this.el) return; clearInterval(this.timer); clearInterval(this.waveTimer); clearInterval(this.adTimer); if (this.adSig) this.adSig.done = true; document.removeEventListener("keydown", this.esc); const mins = Math.round((now() - this.t0) / 60000); this.el.remove(); this.el = null; this.wv = null; Quiz.active = false;
    state.game.playMin = (state.game.playMin || 0) + mins; save(); if (route.view === "games" || route.view === "scroll") render();
  }
};

/* ---------- built-in Quiz Snake ---------- */
const SnakeGame = {
  open() {
    WebStage.close(); const S = state.settings; const el = WebStage.el = document.createElement("div"); el.className = "stage gstage"; WebStage.kind = "snake"; WebStage.left = S.breakEverySec * 1000; WebStage.t0 = now();
    el.innerHTML = `<div class="stagebar"><button class="btn ghost sm" data-x>${ic("close")}</button><div class="ttl">Quiz Snake</div><span class="faint small">Esc to exit</span><div class="grow"></div><span class="chip" id="gcount"></span><span class="chip" id="sscore">0</span></div><div class="wvhost" id="wvhost" style="display:grid;place-items:center"><canvas id="snk" width="480" height="480" style="max-width:min(92vw,70vh);border:1px solid var(--line);border-radius:12px;background:var(--sheet)"></canvas></div>`;
    document.body.append(el); const cv = $("#snk", el), ctx = cv.getContext("2d"), N = 20, W = cv.width / N; let snake, dir, nxt, food, score, best = +(state.game.snakeBest || 0), alive, tickT = 0, started = false;
    const reset = keep => { snake = [[10, 10], [9, 10], [8, 10]]; dir = [1, 0]; nxt = dir; if (!keep) score = 0; place(); alive = true; started = false; };
    const place = () => { do { food = [Math.floor(Math.random() * N), Math.floor(Math.random() * N)]; } while (snake.some(s => s[0] === food[0] && s[1] === food[1])); };
    const col = n => getComputedStyle(document.body).getPropertyValue(n) || "#0b7a70";
    const draw = () => { ctx.clearRect(0, 0, cv.width, cv.height); ctx.fillStyle = col("--again"); ctx.beginPath(); ctx.arc(food[0] * W + W / 2, food[1] * W + W / 2, W * .36, 0, 7); ctx.fill(); snake.forEach((s, i) => { ctx.fillStyle = i ? col("--accent") : col("--good"); ctx.fillRect(s[0] * W + 1, s[1] * W + 1, W - 2, W - 2); }); $("#sscore", el).textContent = `${score} · best ${best}`; if (!started && alive) { ctx.fillStyle = "rgba(0,0,0,.45)"; ctx.fillRect(0, 0, cv.width, cv.height); ctx.fillStyle = "#fff"; ctx.font = "700 24px sans-serif"; ctx.textAlign = "center"; ctx.fillText("Press an arrow key to start", cv.width / 2, cv.height / 2); } };
    const over = async () => {
      alive = false; if (score > best) { best = score; state.game.snakeBest = best; } save();
      if (S.breakRevive) { const r = await Quiz.run($("#wvhost", el), 1, { title: "Answer to revive", noStrict: true }); if (r.right) { reset(true); draw(); return; } }
      ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.fillRect(0, 0, cv.width, cv.height); ctx.fillStyle = "#fff"; ctx.font = "700 26px sans-serif"; ctx.textAlign = "center"; ctx.fillText("Game over · press Space", cv.width / 2, cv.height / 2); tickT = -1;
    };
    const step = () => { if (!alive || !started || Quiz.active) return; dir = nxt; const h = [snake[0][0] + dir[0], snake[0][1] + dir[1]]; if (h[0] < 0 || h[1] < 0 || h[0] >= N || h[1] >= N || snake.some(s => s[0] === h[0] && s[1] === h[1])) return over(); snake.unshift(h); if (h[0] === food[0] && h[1] === food[1]) { score++; award(1, 0); place(); } else snake.pop(); draw(); };
    const key = e => { if (e.key === "Escape") { e.preventDefault(); WebStage.close(); return; } if (Quiz.active) return; const m = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] }[e.key]; if (m) { e.preventDefault(); if (!started) { started = true; if (m[0] === -dir[0] && m[1] === -dir[1]) return; } if (m[0] !== -dir[0] || m[1] !== -dir[1]) nxt = m; } else if (e.key === " " && !alive) { e.preventDefault(); reset(); draw(); tickT = 0; } };
    document.addEventListener("keydown", key); const loop = setInterval(step, 110);
    const cd = setInterval(() => { const chip = $("#gcount", el); if (!chip) return; if (!S.breakEverySec) { chip.textContent = "Breaks off"; return; } if (!Quiz.active && alive && !document.hidden) WebStage.left -= 250; const s = Math.max(0, Math.ceil(WebStage.left / 1000)); chip.textContent = `Next card ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; if (WebStage.left <= 0 && !Quiz.active && alive) { WebStage.left = S.breakEverySec * 1000; Quiz.run($("#wvhost", el), S.breakCount); } }, 250);
    WebStage.timer = cd; const origClose = WebStage.close; WebStage.close = function () { clearInterval(loop); document.removeEventListener("keydown", key); WebStage.close = origClose; origClose.call(WebStage); };
    $("[data-x]", el).onclick = () => WebStage.close(); reset(); draw();
  }
};

/* ---------- shared controls (Games, Scroll and Settings) ---------- */
function _breakPanelHtml(compact) {
  const s = state.settings, mins = s.breakEverySec / 60;
  const sel = (id, v, list) => `<select id="${id}">${list.map(([k, l]) => `<option value="${k}" ${String(v) === String(k) ? "selected" : ""}>${l}</option>`).join("")}</select>`;
  return `<div class="panel" style="display:flex;flex-direction:column;gap:12px"><h2>Quiz breaks</h2>${compact ? "" : `<p class="muted small" style="margin:0">While you play or scroll, a card from your decks pops up over the screen on a timer. The timer only counts while this window is visible.</p>`}
   <div class="grid3" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))"><label class="field"><span>Card style</span>${sel("qb-mode", s.breakMode, [["flash", "Flashcards (flip and self-grade)"], ["mcq", "Multiple choice"], ["written", "Type the answer"], ["mixed", "Mixed"]])}</label>
   <label class="field"><span>Every (minutes, 0 = off)</span><input type="number" id="qb-every" value="${+mins.toFixed(2)}" min="0" max="240" step="0.25"></label>
   <label class="field"><span>Wave games: trigger by</span>${sel("qb-wtrig", s.waveTrigger, [["waves", "Waves (every N)"], ["time", "Time (the interval above)"], ["both", "Both, whichever comes first"]])}</label>
   <label class="field"><span>Wave games: card every N waves</span><input type="number" id="qb-wave" value="${s.waveEvery}" min="1" max="100"></label>
   <label class="field"><span>Cards per break</span><input type="number" id="qb-count" value="${s.breakCount}" min="1" max="10"></label></div>
   <div class="grid3"><label class="field"><span>Deck</span><select id="qb-deck"><option value="">All decks</option>${deckOptions(s.breakDeck)}</select></label>
   <label class="field"><span>Which cards</span>${sel("qb-scope", s.breakScope, [["weak", "Weakest recall first"], ["random", "Random"]])}</label></div>
   <div class="row"><label class="chk"><input type="checkbox" id="qb-strict" ${s.breakStrict ? "checked" : ""}> Can't skip a card</label><label class="chk"><input type="checkbox" id="qb-star" ${s.breakStarred ? "checked" : ""}> Starred cards only (if any)</label><label class="chk"><input type="checkbox" id="qb-ad" ${s.adBreak ? "checked" : ""}> YouTube/Twitch: mute ads and quiz until the ad ends</label><label class="chk"><input type="checkbox" id="qb-vt" ${s.videoTimed ? "checked" : ""}> Also use timed breaks while watching video</label><label class="chk"><input type="checkbox" id="qb-rev" ${s.breakRevive ? "checked" : ""}> Quiz Snake: answer a card to revive</label></div></div>`;
}
function breakPanel(compact, sfx = "") { const h = _breakPanelHtml(compact); return sfx ? h.replace(/id="(qb-[a-z]+)"/g, `id="$1${sfx}"`) : h; }
function bindBreakPanel(sfx = "") {
  const s = state.settings, set = (k, v) => { s[k] = v; save(); };
  $("#qb-mode" + sfx) && ($("#qb-mode" + sfx).onchange = e => set("breakMode", e.target.value));
  $("#qb-every" + sfx) && ($("#qb-every" + sfx).onchange = e => { set("breakEverySec", Math.max(0, Math.round((+e.target.value || 0) * 60))); if (WebStage.el) WebStage.left = s.breakEverySec * 1000; });
  $("#qb-wtrig" + sfx) && ($("#qb-wtrig" + sfx).onchange = e => { set("waveTrigger", e.target.value); if (WebStage.el) WebStage.left = s.breakEverySec * 1000; });
  $("#qb-wave" + sfx) && ($("#qb-wave" + sfx).onchange = e => set("waveEvery", Math.max(1, Math.min(100, +e.target.value || 10))));
  $("#qb-count" + sfx) && ($("#qb-count" + sfx).onchange = e => set("breakCount", Math.max(1, Math.min(10, +e.target.value || 1))));
  $("#qb-deck" + sfx) && ($("#qb-deck" + sfx).onchange = e => set("breakDeck", e.target.value));
  $("#qb-scope" + sfx) && ($("#qb-scope" + sfx).onchange = e => set("breakScope", e.target.value));
  $("#qb-strict" + sfx) && ($("#qb-strict" + sfx).onchange = e => set("breakStrict", e.target.checked));
  $("#qb-star" + sfx) && ($("#qb-star" + sfx).onchange = e => set("breakStarred", e.target.checked));
  $("#qb-ad" + sfx) && ($("#qb-ad" + sfx).onchange = e => set("adBreak", e.target.checked));
  $("#qb-vt" + sfx) && ($("#qb-vt" + sfx).onchange = e => set("videoTimed", e.target.checked));
  $("#qb-rev" + sfx) && ($("#qb-rev" + sfx).onchange = e => set("breakRevive", e.target.checked));
}

VIEWS.games = () => {
  const s = state.settings, fav = new Set(s.favGames || []); const cats = ["All", "Favorites", ...new Set(GAMES.flatMap(g => g.g2 ? [g.g, g.g2] : [g.g]))]; const f = route.cat || "All", q = (route.q || "").toLowerCase();
  const list = GAMES.filter(g => (f === "All" || (f === "Favorites" ? fav.has(g.id) : g.g === f || g.g2 === f)) && (!q || (g.n + g.d + g.g).toLowerCase().includes(q)));
  return `<div class="head"><div><h1>Games</h1><div class="sub">${GAMES.length} games, playable here (most are open source; itch.io and some RPG/story entries are free but not, and are labelled). Flashcards pop up while you play.</div></div></div>
  ${breakPanel(true)}
  <div class="row" style="gap:8px;margin-top:14px"><input type="text" id="game-url" class="grow" placeholder="Play any itch.io / web game: paste a link"><button class="btn primary sm" id="game-url-go">Play</button></div>
  <div class="row" style="gap:6px;flex-wrap:wrap;margin:14px 0">${cats.map(c => `<button class="btn sm ${c === f ? "primary" : ""}" data-cat="${c}">${c}</button>`).join("")}<input type="search" id="gq" placeholder="Search games" value="${esc(route.q || "")}" style="margin-left:auto;width:200px"></div>
  <div class="gamegrid">${list.map(g => `<div class="gamecard"><div class="row" style="justify-content:space-between"><span class="chip">${g.g}</span><button class="btn ghost sm" data-fav="${g.id}" title="Favorite">${fav.has(g.id) ? "★" : "☆"}</button></div><b>${esc(g.n)}</b><div class="muted small grow">${esc(g.d)}</div><div class="row"><button class="btn primary sm" data-play="${g.id}">Play</button>${g.src ? `<a class="small faint" href="${g.src}" target="_blank" rel="noreferrer">source</a>` : g.builtin ? `<span class="small faint">built in</span>` : ""}</div></div>`).join("") || `<p class="muted">No games match.</p>`}</div>
  <p class="faint small" style="margin-top:16px">Games load from their authors' own pages (listed in bobeff/open-source-games, awesome-open-source-games and osgameclones.com). If one is offline it will say so.</p>`;
};
BIND.games = () => {
  bindBreakPanel();
  $$("[data-cat]").forEach(b => b.onclick = () => { route.cat = b.dataset.cat; render(); });
  $("#gq").oninput = e => { route.q = e.target.value; const p = e.target.selectionStart; render(); const i = $("#gq"); i.focus(); i.setSelectionRange(p, p); };
  $$("[data-fav]").forEach(b => b.onclick = () => { const s = state.settings; const set = new Set(s.favGames || []); set.has(b.dataset.fav) ? set.delete(b.dataset.fav) : set.add(b.dataset.fav); s.favGames = [...set]; save(); render(); });
  const goUrl = () => { let u = $("#game-url").value.trim(); if (!u) return toast("Paste a game link first."); if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = "https://" + u; let p; try { p = new URL(u); } catch (e) { return toast("That doesn't look like a link."); } if (!/^https?:$/.test(p.protocol) || !p.hostname.includes(".")) return toast("Only http(s) links work."); WebStage.open({ title: p.hostname, url: p.href, kind: "game" }); };
  $("#game-url-go").onclick = goUrl; $("#game-url").onkeydown = e => { if (e.key === "Enter") goUrl(); };
  $$("[data-play]").forEach(b => b.onclick = () => { const g = GAMES.find(x => x.id === b.dataset.play); if (g.builtin) return SnakeGame.open(); WebStage.open({ title: g.n, url: g.u, kind: "game", waves: g.waves }); });
};
VIEWS.scroll = () => `<div class="head"><div><h1>Scroll</h1><div class="sub">Scroll feeds or watch YouTube and Twitch inside Spaced Lab. Flashcards interrupt you on your timer, and during video ads.</div></div></div>
  ${breakPanel(true)}
  <div class="gamegrid" style="margin-top:14px">${FEEDS.map(f => `<div class="gamecard"><b>${f.n}</b><div class="muted small grow">${f.d}</div><button class="btn primary sm" data-feed="${f.id}">Open</button></div>`).join("")}
  <div class="gamecard"><b>Any site</b><div class="muted small grow">Paste a link</div><div class="row"><input type="text" id="feed-url" placeholder="https://" class="grow"><button class="btn primary sm" data-feed="custom">Open</button></div></div></div>
  <label class="chk" style="margin-top:14px"><input type="checkbox" id="feed-phone" ${state.settings.feedPhone ? "checked" : ""}> Phone-sized layout (vertical video feeds work best this way)</label>
  <p class="faint small" style="margin-top:12px">You sign in to each site yourself inside the app; the login stays in this app only. Spaced Lab never sees your password or your feed.</p>`;
BIND.scroll = () => {
  bindBreakPanel(); $("#feed-phone").onchange = e => { state.settings.feedPhone = e.target.checked; save(); };
  $$("[data-feed]").forEach(b => b.onclick = () => {
    let f = FEEDS.find(x => x.id === b.dataset.feed); if (!f) { let u = $("#feed-url").value.trim(); if (!u) return toast("Paste a link first."); if (!/^https?:\/\//i.test(u)) u = "https://" + u; try { new URL(u); } catch (e) { return toast("That doesn't look like a link."); } f = { n: new URL(u).hostname, u }; }
    WebStage.open({ title: f.n, url: f.u, kind: f.video ? "video" : "feed", phone: f.video ? false : state.settings.feedPhone });
  });
};

/* Shift+Tab pressed while the game itself has focus reaches us from the main process */
window.api?.onStageLock?.(() => { if (WebStage.el && WebStage.kind !== "snake") WebStage.toggleLock(); });
