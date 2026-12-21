/* Spaced Lab · Chem lectures.
   One idea per screen, an interaction on every screen, adaptive retry/remediation and spaced review.
   Content comes from lectures/content/<deck>.js (format in lectures/content/SCHEMA.md), indexed by lectures/content/index.js. */
(() => {
  const BASE = "lectures/";
  const COURSES = { "14AE": "General Chemistry I", "14BE": "General Chemistry II (thermo)", "14BL": "Gen Chem Lab lecture", "14C": "Structure of Organic Molecules", "14D": "Organic Reactions" };
  const DAY_MS = 864e5, MIN = 6e4;
  const G = () => state.settings.gameOn !== false;
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const rich = s => String(s ?? "").replace(/&(?!(?:[a-z]+|#\d+);)/gi, "&amp;").replace(/<(?!\/?(?:b|i|sub|sup|br)\s*\/?>)/gi, "&lt;");
  const norm = s => String(s ?? "").toLowerCase().normalize("NFKC").replace(/[₀-₉]/g, c => "0123456789"["₀₁₂₃₄₅₆₇₈₉".indexOf(c)]).replace(/[⁰¹²³⁴-⁹]/g, c => ({ "⁰": 0, "¹": 1, "²": 2, "³": 3, "⁴": 4, "⁵": 5, "⁶": 6, "⁷": 7, "⁸": 8, "⁹": 9 })[c] ?? c).replace(/[−–—]/g, "-").replace(/\s+/g, " ").replace(/[.,;:!]+$/, "").trim();
  const num = s => { s = String(s).trim().replace(/\s/g, "").replace(/[×x]10\^?/i, "e").replace(/[−–]/g, "-").replace(/,/g, ""); const v = parseFloat(s); return isFinite(v) ? v : NaN; };

  // mcq options can be structures: "smi:SMILES" or "smi:SMILES|caption" (drawn with RDKit); " + " separates several molecules
  const isSmi = o => typeof o === "string" && o.startsWith("smi:");
  const smiParts = o => { const [sm, ...cap] = o.slice(4).split("|"); return { sm, cap: cap.join("|") }; };
  const optHtml = o => { if (!isSmi(o)) return rich(o); const { sm, cap } = smiParts(o); return `<span class="lxsmi">${sm.split(" + ").map(x => `<span class="smi" data-s="${esc(x)}"></span>`).join(`<b class="lxplus">+</b>`)}</span>${cap ? `<span class="lxcap">${rich(cap)}</span>` : ""}`; };
  const optText = o => { if (!isSmi(o)) return o; const { sm, cap } = smiParts(o); return cap || sm.split(" + ").map(x => `[smiles]${x}[/smiles]`).join(" + "); };

  // Khan Academy (or other) videos for a step: video: [["title", "https://..."], ...]. Links open in the browser.
  const vids = (step, inline) => (step.video || []).length ? `<${inline ? "span" : "div"} class="lvids" data-tags="${esc((step.tags || []).join(","))}">${step.video.map(([t, u]) => `<a class="btn sm lvid" href="${esc(u)}" target="_blank" rel="noopener">▶ ${esc(t)}</a>`).join(" ")}</${inline ? "span" : "div"}>` : "";

  // videos are optional: always behind a closed "Prefer a video?" box (the in-app player opens inside it)
  const vidsOpt = (step, label = "🎬 Prefer a video? (optional)") => (step.video || []).length ? `<details class="lvopt"><summary>${label}</summary>${vids(step)}</details>` : "";
  // closing the box stops its video
  document.addEventListener("toggle", ev => { const d = ev.target; if (d?.matches?.(".lvopt") && !d.open) d.querySelectorAll(".lvplay").forEach(x => { clearInterval(x._t); x.remove(); }); }, true);

  /* ---------- state ---------- */
  const L = () => { state.lec ||= {}; const l = state.lec; l.decks ||= {}; l.items ||= {}; l.tags ||= {}; l.days ||= {}; l.hi ||= {}; return l; };
  const S = () => { state.settings.lec ||= {}; const s = state.settings.lec; s.sprint ??= 15; s.breakEvery ??= 8; s.support ??= "auto"; s.pics ??= "auto"; s.sketch ??= "auto"; s.focus ??= "14D"; return s; };
  const VISUAL = c => c === "14C" || c === "14D"; // structure-heavy courses: pictures + sketchpad on by default
  const courseOf = k => window.LECINDEX?.decks.find(d => d.key === k)?.course || window.LECDECKS?.[k]?.course || "";
  const badge = c => c ? `<span class="lcourse c${esc(c)}">${esc(c)}</span>` : "";
  const mastery = t => L().tags[t]?.p ?? 0.3;
  const tagUpdate = (tags, score) => { for (const t of tags || []) { const r = L().tags[t] ||= { p: 0.3, n: 0 }; r.n++; r.p = score >= 1 ? r.p + (1 - r.p) * 0.35 : score > 0 ? r.p + (1 - r.p) * 0.1 : r.p * 0.55; r.last = Date.now(); } };
  const weak = tags => (tags || []).some(t => mastery(t) < 0.45);
  function schedule(id, deck, score) { // expanding intervals; misses come back soon
    const it = L().items[id] ||= { k: deck, n: 0, ok: 0, ivl: 0 }; it.n++; it.last = Date.now();
    if (score >= 1) { it.ok++; it.ivl = it.ivl ? Math.min(it.ivl * 2.5, 60 * DAY_MS) : DAY_MS; }
    else if (score > 0) it.ivl = Math.max(DAY_MS / 2, (it.ivl || DAY_MS) * 0.8);
    else it.ivl = 10 * MIN;
    it.due = Date.now() + it.ivl;
  }
  const dueItems = () => Object.entries(L().items).filter(([, v]) => v.due <= Date.now()).sort((a, b) => a[1].due - b[1].due);
  const logToday = () => { const d = dayKey(); L().days[d] = (L().days[d] || 0) + 1; };

  /* ---------- content loading ---------- */
  const loaded = {};
  const loadScript = src => new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => no(new Error("missing " + src)); document.head.append(s); });
  async function index() { if (!window.LECINDEX) { try { await loadScript(BASE + "content/index.js"); } catch (e) { window.LECINDEX = { decks: [], basics: {} }; } } if (!window.LECDRAW) await loadScript(BASE + "content/draw.js").catch(() => { window.LECDRAW = {}; }); if (!window.LECHELP) await loadScript(BASE + "content/help.js").catch(() => { }); if (!window.LECVIDS) await loadScript(BASE + "content/videos.js").catch(() => { window.LECVIDS = {}; }); if (!window.LECMECH) await loadScript(BASE + "content/mech.js").catch(() => { window.LECMECH = []; }); if (!window.cardMech) await loadScript(BASE + "cardmech.js").catch(() => { }); return window.LECINDEX; }

  /* ---------- in-app video player ----------
     Videos play INSIDE the app (sandboxed webview). When the video's YouTube copy is known (content/videos.js, built from each
     video's transcript), the player reads the playback time and STOPS at checkpoints placed where the transcript finishes an idea.
     You answer a question about what was just said before it continues, and you can't skip past an unanswered checkpoint.
     Without that data the page just plays, and a topic question pops up every ~2.5 minutes. */
  const VQ_EVERY = 150;
  const vidKey = url => { const u = String(url), m = u.match(/\/v\/([^/?#]+)/) || u.match(/[?&]v=([\w-]{11})/) || u.match(/youtu\.be\/([\w-]{11})/); return m ? m[1] : u; };
  async function topicQ(tags, used) { // a basics question on these topics (any course), walking down the prerequisite ladder if needed
    const idx = await index(); let ts = (tags || []).slice(), pool = [];
    for (let hop = 0; hop < 3 && !pool.length; hop++) { pool = ts.flatMap(t => idx.basics[t] || []).filter(([, id]) => !used.has(id)); ts = [...new Set(ts.flatMap(t => window.LECHELP?.pre(t) || []))]; }
    for (const [k, id] of shuffle(pool)) { used.add(id); const s = await stepById(k, id); if (s?.do && !["predict", "explain"].includes(s.do.type)) return { d: s.do, title: s.title, tags: s.tags, plain: s.plain, id: s.id, k }; }
    return null;
  }
  async function playVideo(after, url, title, tags) {
    document.querySelectorAll(".lvplay").forEach(x => { clearInterval(x._t); x.remove(); });
    if (!window.LECVIDS) await loadScript(BASE + "content/videos.js").catch(() => { window.LECVIDS = {}; });
    const key = vidKey(url), meta = window.LECVIDS[key] || (/youtu/.test(url) ? { id: key } : null), yt = !!meta?.id;
    const cps = (meta?.cps || []).map(c => ({ ...c, done: false })), used = new Set();
    const box = document.createElement("div"); box.className = "lvplay";
    box.innerHTML = `<div class="lvbar"><b>▶ ${esc(title)}</b><span class="faint small">${cps.length ? `The video stops ${cps.length} time${cps.length > 1 ? "s" : ""} to quiz you on what was just said.` : "A quick question pops up every ~2.5 min."}</span><button class="btn sm" data-q>🧠 Quiz me now</button><button class="btn sm ghost" data-x>✕ Close video</button></div><div class="lvq" hidden></div><webview partition="persist:learn" src="${esc(yt ? "https://www.youtube.com/watch?v=" + meta.id : url)}"></webview>`;
    after.insertAdjacentElement("afterend", box); box.scrollIntoView({ block: "nearest", behavior: "smooth" });
    const wv = $("webview", box), qh = $(".lvq", box), ex = js => wv.executeJavaScript(js).catch(() => null);
    if (yt) wv.addEventListener("dom-ready", () => wv.insertCSS("#masthead-container,#secondary,#comments,#below,#related,ytd-merch-shelf-renderer,#chat{display:none!important}#page-manager{margin-top:0!important}").catch(() => { }));
    let blocking = false, secs = 0;
    // ask one question in the panel above the video; resolves when the learner presses continue
    const ask = (q, head, rewind) => new Promise(done => {
      qh.hidden = false; qh.innerHTML = `<div class="lvqh">${head}</div><div class="lx">${doHtml(q.d)}</div><div class="lxfb"></div>`;
      bindDo($(".lx", qh), q.d, (sc, html) => {
        tagUpdate(q.tags, sc); if (q.id) schedule(q.id, q.k, sc); logToday(); save(true);
        $(".lxfb", qh).innerHTML = `<div class="lfb ${sc >= 1 ? "ok" : "no"}"><b>${sc >= 1 ? "Correct." : "Not correct."}</b> ${html}${sc < 1 && q.plain ? `<div><b>In plain words:</b> ${rich(q.plain)}</div>` : ""}<div class="row" style="gap:6px;margin-top:8px">${sc < 1 && rewind != null ? `<button class="btn sm" data-rw>⏪ Rewatch that part</button>` : ""}<button class="btn primary sm" data-go>▶ Continue the video</button></div></div>`;
        $("[data-go]", qh).onclick = () => { qh.hidden = true; qh.innerHTML = ""; done({ sc, rewind: false }); };
        $("[data-rw]", qh)?.addEventListener("click", () => { qh.hidden = true; qh.innerHTML = ""; done({ sc, rewind: true }); });
      });
      keyHandler($(".lx", qh));
    });
    const popTopic = async () => { if (blocking || !qh.hidden) return; const q = await topicQ(tags, used); if (!q) return; blocking = true; if (yt) await ex("document.querySelector('video')?.pause()"); await ask(q, `<b>⏸ Quick check.</b> <i>${rich(q.title)}</i>`); blocking = false; secs = 0; if (yt) ex("document.querySelector('video')?.play()"); };
    $("[data-q]", box).onclick = popTopic;
    $("[data-x]", box).onclick = () => { clearInterval(box._t); box.remove(); };
    box._t = setInterval(async () => {
      if (!document.body.contains(box)) return clearInterval(box._t);
      if (!cps.length) { if (!document.hidden && ++secs >= VQ_EVERY) { secs = 0; popTopic(); } return; }
      if (blocking) return;
      const st = await ex("(()=>{const v=document.querySelector('video');return v?[v.currentTime,v.paused]:null})()"); if (!st) return;
      const cp = cps.find(c => !c.done && st[0] >= c.t); if (!cp) return;
      blocking = true; await ex("document.querySelector('video')?.pause()");
      if (st[0] > cp.t + 4) await ex(`(v=>{if(v)v.currentTime=${cp.t}})(document.querySelector('video'))`); // no skipping past a checkpoint
      const q = cp.q ? { d: cp.q, tags: cp.tags || tags } : await topicQ(cp.tags || tags, used);
      if (q) { const r = await ask(q, `<b>⏸ Checkpoint ${cps.indexOf(cp) + 1} of ${cps.length}.</b> Answer to keep watching.`, cp.from ?? Math.max(0, cp.t - 60));
        if (r.rewind) { await ex(`(v=>{if(v){v.currentTime=${cp.from ?? Math.max(0, cp.t - 60)};v.play()}})(document.querySelector('video'))`); if (cp.q2) cp.q = cp.q2, delete cp.q2; else delete cp.q; blocking = false; return; } }
      cp.done = true; blocking = false; ex("document.querySelector('video')?.play()");
    }, 700);
  }
  if (!window._lecVidHook) { window._lecVidHook = true; document.addEventListener("click", ev => { const a = ev.target.closest?.("a.lvid"); if (!a || !a.closest("#lroot")) return; ev.preventDefault(); const host = a.closest(".lvids") || a; playVideo(host, a.href, a.textContent.replace(/^▶\s*/, ""), (a.closest("[data-tags]")?.dataset.tags || "").split(",").filter(Boolean)); }); }
  // a picture for any topic: {r, c, p, note} reaction or {set, note} row of molecules
  async function picInto(host, pic) {
    if (!pic) return; try { await Chem.load(); } catch (e) { return; }
    const svg = pic.set ? Chem.scheme([{ reactants: [], above: "", below: "", products: pic.set, bare: true }]) : Chem.scheme([{ reactants: pic.r, above: pic.c || "", below: "", products: pic.p }]);
    host.innerHTML = `<div class="lhx-svg">${svg}</div><div class="small">${rich(pic.note || "")}</div>`;
  }
  async function deck(key) { if (window.LECDECKS?.[key]) return window.LECDECKS[key]; loaded[key] ||= loadScript(BASE + "content/" + encodeURIComponent(key) + ".js"); await loaded[key]; return window.LECDECKS[key]; }
  async function stepById(key, id) { const d = await deck(key); return d?.steps.find(s => s.id === id) || d?.bank?.find(s => s.id === id); }
  // decks can declare parts: [[firstStepId, "name"], ...] so every screen says exactly where you are
  function partOf(d, id) {
    if (!d?.parts?.length) return null; const i = d.steps.findIndex(s => s.id === id); if (i < 0) return null;
    const starts = d.parts.map(([sid]) => d.steps.findIndex(s => s.id === sid)); let p = 0; starts.forEach((st, j) => { if (st >= 0 && st <= i) p = j; });
    const end = starts[p + 1] > 0 ? starts[p + 1] : d.steps.length; return { p, n: d.parts.length, name: d.parts[p][1], at: i - starts[p] + 1, len: end - starts[p] };
  }
  // practice-exam decks (quiz: true) have no lecture slides to take notes on. The index has no quiz flag, so the p-* keys are known here too.
  const isQuizDeck = d => !!(d.quiz || window.LECDECKS?.[d.key]?.quiz || /^p-\d/.test(d.key));
  const calm = k => !!window.LECDECKS?.[k]?.calm; // no sounds / confetti / pop-ups (sensory-friendly decks)

  /* ---------- UI state ---------- */
  let UI = { mode: "home" }, SES = null;
  const setUI = u => { UI = u; render(); $("#main").scrollTop = 0; };
  // autosave: the live session is written to disk after every step, so quitting or a crash never resets you
  const persist = () => { if (SES && ["pre", "check", "run", "recall"].includes(UI.mode)) L().ses = { ses: SES, ui: UI.mode === "pre" ? { mode: "pre", i: UI.i } : UI.mode === "check" ? { mode: "check" } : { mode: "run" }, at: Date.now() }; else if (!SES) delete L().ses; save(true); };
  const dropSaved = () => { if (L().ses?.ses?.kind === "course") delete L().course; delete L().ses; save(true); };
  // the course in progress lives in its own slot (L().course): other sessions or a stray click can never wipe it
  const stashCourse = () => { const sv = L().ses; if (sv?.ses?.kind === "course" && sv.ses.pos < sv.ses.q.length) L().course = JSON.parse(JSON.stringify(sv)); };
  const savedCourse = c => { const sv = L().ses?.ses?.kind === "course" ? L().ses : L().course; return sv?.ses?.course === c && sv.ses.pos < sv.ses.q.length ? sv : null; };
  let triedResume = false;
  function restore() { const r = L().ses; if (!r?.ses?.q) return false; SES = r.ses; if (SES.answered === SES.pos) { SES.pos++; SES.since++; } delete SES.answered; UI = r.ui?.mode === "pre" && SES.pre?.[r.ui.i] ? r.ui : r.ui?.mode === "check" && SES.chk ? { mode: "check" } : { mode: "run" }; return true; }

  /* ---------- redesigned slides: every original slide (or section) as a clean in-app slide, shown before its questions ---------- */
  const slideKey = st => st.slide ? "s:" + st.slide.replace(/[a-z]?\.(png|jpe?g)$/i, "") : "x:" + (String(st.id).match(/^(.*-\d+)[a-z]*$/) || [, st.id])[1];
  function slideGroups(d) { const out = []; for (const st of d.steps) { const k = slideKey(st), g = out[out.length - 1]; if (g && g.k === k) g.st.push(st); else out.push({ k, st: [st] }); } return out; }
  // insert a slide screen before the first queued step of each slide (skipped for topics the pre-check said you know)
  function withSlides(q, d) {
    if (!d || d.quiz) return q; const out = [], shown = new Set();
    for (const e of q) { const st = d.steps.find(x => x.id === e.id); if (st && !e.why) { const k = slideKey(st); if (!shown.has(k)) { shown.add(k); out.push({ k: e.k, id: st.id, why: "slide", g: k }); } } out.push(e); }
    return out;
  }
  // your own Chem 14D flashcards, matched to a step by topic
  const FC_RULES = [[/Zaitsev/i, ["zaitsev", "e2", "e1"]], [/Hofmann|bulky/i, ["hofmann", "bulky-base", "e2"]], [/anti rule|anti-periplanar/i, ["anti", "e2"]], [/rearrang|shift/i, ["carbocation-rearrangement", "rearrangement"]],
    [/carbocation stability/i, ["carbocation-stability"]], [/alkene stability/i, ["alkene-stability", "alkene-substitution"]], [/stereo outcome|inversion/i, ["inversion", "stereocenter", "racemic"]], [/rate law/i, ["rate-law"]],
    [/can NOT do SN2|Methyl halide|haloalkane \+|Decision table/i, ["sn-e-decision", "mechanism-decision", "substrate-class", "sn1-vs-sn2"]], [/neutral \(H₂O/i, ["sn1", "oxonium"]], [/solvent|protic|aprotic/i, ["solvent"]],
    [/nucleophilicity|Charged vs neutral|Good nucleophile but weak base/i, ["nucleophilicity", "nucleophile"]], [/leaving group/i, ["leaving-group"]], [/Grignard|RMgBr|Mg\(s\)/i, ["grignard"]],
    [/epoxide|oxirane/i, ["epoxide-opening", "epoxide"]], [/PCC|Chromic|K₂Cr₂O₇|\[O\]|oxidation/i, ["alcohol-oxidation", "oxidation", "pcc"]], [/NaBH₄|LiAlH₄|reduction/i, ["hydride-reduction", "carbonyl-reduction"]],
    [/PBr₃|SOCl₂|Lucas|TsCl|\+ HBr|HBr, HCl/i, ["pbr3-socl2", "alcohol-to-haloalkane", "leaving-group"]], [/H₂SO₄ or H₃PO₄|H₃O⁺ → \?|dehydration/i, ["dehydration", "alcohol-dehydration", "e1"]], [/Williamson|Na \(or NaH\)|strong base 2\. RX/i, ["williamson"]],
    [/⁻OH → \?|1-Bromopropane \+ ⁻OH/i, ["sn2"]]];
  let FC = null;
  function flashcards() {
    if (FC) return FC; FC = [];
    try { const decks = Object.values(state.decks || {}), cards = Object.values(state.cards || {}), nm = id => decks.find(x => x.id === id)?.name || "";
      for (const c of cards) { if (!/14D/.test(c.from || nm(c.deckId)) || c.suspended) continue; const txt = String(c.qtext || "") + " " + String(c.ans || "") + " " + String(c.front || "").replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, " ");
        const tags = new Set(); for (const [re, ts] of FC_RULES) if (re.test(txt)) ts.forEach(t => tags.add(t)); if (tags.size) FC.push({ c, tags: [...tags] }); } } catch (e) { }
    return FC;
  }
  const cardsFor = (tags, n = 2) => { const T = new Set(tags || []); return flashcards().map(x => [x, x.tags.filter(t => T.has(t)).length]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, n).map(x => x[0].c); };
  const fcHtml = cs => cs.length ? `<div class="lfcs"><div class="lhx-h">📇 Your flashcards on this (try to answer, then flip)</div>${cs.map(c => `<div class="lfc"><div class="lfcf">${c.front}</div><div class="lfcb" hidden>${c.back}</div><button class="btn sm" data-flip>Flip ↻</button></div>`).join("")}</div>` : "";
  document.addEventListener("click", ev => { const b = ev.target.closest(".lfc [data-flip]"); if (!b) return; const f = b.closest(".lfc"); const back = f.querySelector(".lfcb"); back.hidden = !back.hidden; f.querySelector(".lfcf").hidden = !back.hidden; b.textContent = back.hidden ? "Flip ↻" : "Show the question ↺"; });
  // plain-language glossary: the first time a term appears on a slide it gets a tap-to-explain button
  const GLOSS = { "nucleophile": "an electron-rich atom or ion that ATTACKS (gives a pair of electrons to) an electron-poor atom. Nucleus-lover.", "electrophile": "an electron-poor atom that RECEIVES a pair of electrons (often has a + or δ+). Electron-lover.",
    "carbocation": "a carbon with only 3 bonds and a + charge (an empty orbital). Very reactive; more stable when more carbons are attached.", "leaving group": "the atom or group that leaves with the bond's two electrons (good ones: Br⁻, Cl⁻, I⁻, H₂O, OTs).",
    "Markovnikov": "in HX or H₃O⁺ addition, the H goes on the alkene carbon that already has more H's; the other piece goes on the more substituted carbon.", "anti-Markovnikov": "the opposite of Markovnikov: the H goes on the more substituted carbon (hydroboration, HBr + ROOR).",
    "syn": "both new groups add to the SAME face of the double bond.", "anti": "the two new groups add to OPPOSITE faces of the double bond.", "stereocenter": "a carbon with 4 DIFFERENT groups attached; it can be R or S.",
    "racemic": "a 50:50 mixture of two mirror-image molecules (enantiomers).", "enantiomer": "the non-superimposable mirror image of a molecule.", "enol": "a molecule with OH on a C=C carbon. It turns into a C=O (tautomerizes).",
    "tautomer": "an isomer that differs by where ONE H atom sits (and a double bond moves). Not resonance: an atom actually moves.", "arenium ion": "the + charged ring formed when benzene attacks an electrophile in EAS (aromaticity is lost until H⁺ leaves).",
    "aromatic": "a flat ring of overlapping p orbitals with 6 (4n+2) π electrons, like benzene. Extra stable.", "benzylic": "the carbon attached DIRECTLY to a benzene ring (not in the ring).",
    "ortho": "next to the existing group (positions 1,2).", "meta": "one carbon skipped (positions 1,3).", "para": "straight across the ring (positions 1,4).", "Lewis acid": "an electron-PAIR acceptor (has an empty orbital), like AlCl₃, FeBr₃, BH₃, H⁺.",
    "Lewis base": "an electron-PAIR donor (has a lone pair).", "pKa": "a measure of acidity: LOWER pKa = STRONGER acid. A reaction goes toward the weaker acid (higher pKa).", "hydride": "H⁻: a hydrogen with 2 electrons (from NaBH₄ or LiAlH₄).",
    "Grignard": "R–MgBr: the carbon acts like R⁻, a carbon nucleophile that makes new C–C bonds. Destroyed by water.", "acetal": "a carbon with TWO –OR groups (made from C=O + 2 ROH, H⁺).", "hemiacetal": "a carbon with one –OR and one –OH (halfway to an acetal).",
    "imine": "C=N–R, from a C=O + a 1° amine.", "enamine": "C=C–NR₂, from a C=O + a 2° amine.", "ylide": "a molecule with + and − charges on neighbouring atoms (Ph₃P⁺–C⁻R₂ in the Wittig reaction).",
    "radical": "an atom with ONE unpaired electron. Fishhook (half) arrows move single electrons.", "conjugate base": "what's left after an acid loses H⁺.", "regiochemistry": "WHERE on the molecule the new group goes.", "stereochemistry": "the 3-D arrangement (which face, wedge or dash).",
    "Zaitsev": "elimination gives mostly the MORE substituted (more stable) alkene.", "Hofmann": "a bulky base gives mostly the LESS substituted alkene.", "SN2": "one-step substitution: the nucleophile attacks from the back as the leaving group leaves (inversion).",
    "SN1": "two-step substitution: the leaving group leaves first (carbocation), then the nucleophile attacks (both faces).", "E2": "one-step elimination: base takes an H while the leaving group leaves (anti-periplanar).", "E1": "two-step elimination: carbocation first, then a base removes an H." };
  const GKEYS = Object.keys(GLOSS).sort((a, b) => b.length - a.length);
  function glossify(html, used) { // wraps the first unused glossary term in each text chunk (never inside tags)
    return html.replace(/(^|>)([^<]+)/g, (m, a, txt) => { for (const k of GKEYS) { if (used.has(k)) continue; const re = new RegExp(`(^|[^\\w-])(${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})(?![\\w-])`, k === "anti" || k === "syn" || k === "meta" || k === "para" || k === "ortho" ? "" : "i");
      const mm = txt.match(re); if (mm) { used.add(k); const i = mm.index + mm[1].length; txt = txt.slice(0, i) + `<button class="lgl" type="button" data-g="${esc(k)}">${mm[2]}</button>` + txt.slice(i + mm[2].length); break; } } return a + txt; });
  }
  document.addEventListener("click", ev => { const b = ev.target.closest(".lgl"); if (!b) return; const nx = b.nextElementSibling; if (nx?.classList.contains("lgld")) { nx.remove(); return; } b.insertAdjacentHTML("afterend", `<span class="lgld"><b>${esc(b.dataset.g)}:</b> ${esc(GLOSS[b.dataset.g] || "")}</span>`); });
  async function slideView(root, e, after) {
    const d = await deck(e.k), G = slideGroups(d), gi = G.findIndex(g => g.k === e.g), grp = G[gi] || { st: [await stepById(e.k, e.id)] };
    const st = grp.st, main = st.find(x => x.kind === "concept" && !x.basic) || st.find(x => !x.basic) || st[0];
    const used = new Set(), course = courseOf(e.k), pct = Math.round(100 * SES.pos / SES.q.length);
    const pts = st.map((x, i) => { const dr = window.LECDRAW?.[x.id], hide = !!dr && (dr.hide || x.do?.type === "predict" || !!window.LECDECKS?.[e.k]?.quiz);
      return `<li class="lsp"><div class="lspt">${glossify(rich(x.title), used)}${x.basic ? ` <span class="lchip basics">🧱 basics</span>` : ""}</div>${hide && x.rxn?.p && strip(x.idea || "").toLowerCase().includes(strip(x.rxn.p).toLowerCase().slice(0, 12)) ? `<div class="lspi"><button class="btn sm ghost" data-unhide>🙈 Hidden so you can predict it first. Tap to show.</button><span hidden>${glossify(rich(x.idea || ""), used)}</span></div>` : `<div class="lspi">${glossify(rich(x.idea || ""), used)}</div>`}
        ${dr ? `<figure class="ldraw lsd" data-sid="${esc(x.id)}" data-hide="${hide ? 1 : ""}"><div class="ldsvg"><span class="faint small">Drawing…</span></div><figcaption class="small">${rich(x.rxn?.r || "")} <span class="lar">—${rich(x.rxn?.c || "")}→</span> ${hide ? `<span class="ldq">? <i class="faint">(you'll predict this next)</i></span>` : rich(x.rxn?.p || "")}</figcaption></figure>`
          : x.rxn ? `<div class="lrx"><b>${rich(x.rxn.r)}</b> <span class="lar">—${rich(x.rxn.c)}→</span> <b>${hide ? "?" : rich(x.rxn.p)}</b></div>` : ""}
        ${x.kind === "worked" && x.steps?.length ? `<ol class="lsws">${x.steps.map(y => `<li>${rich(y)}</li>`).join("")}</ol>` : ""}</li>`; }).join("");
    const plains = st.filter(x => x.plain), mores = st.filter(x => x.more || x.remedy);
    const ms = [...new Map(st.flatMap(x => mechFor(x, null, 2)).map(m => [m.k, m])).values()].slice(0, 2);
    const fcs = cardsFor(st.flatMap(x => x.tags || []));
    const imgs = [...new Set(st.map(x => x.slide).filter(Boolean))];
    root.innerHTML = `<div class="lrun"><div class="ltop"><button class="btn sm ghost" id="lquit">✕ Exit</button>${badge(course)}<span class="lprog big"><span style="width:${pct}%"></span></span><span class="small mono">${SES.pos + 1}/${SES.q.length}</span></div>
      <article class="panel lcard lslide2"><header class="lsh"><div class="lshk">${esc(d.title)} · slide ${gi + 1} of ${G.length}</div><h2>${glossify(rich(main.title), used)}</h2></header>
      <ol class="lsps">${pts}</ol>
      ${plains.length ? `<div class="lsplain"><div class="lhx-h">🧠 In plain words (for you)</div><ul>${plains.map(x => `<li>${rich(x.plain)}</li>`).join("")}</ul></div>` : ""}
      ${mores.length ? `<details class="lmore"><summary>🔍 Explain every detail, slowly</summary>${mores.map(x => `<div class="lsmore"><b>${rich(x.title)}:</b> ${rich(x.more || "")}${x.remedy ? `<div><b>If this feels shaky:</b> ${rich(x.remedy)}</div>` : ""}</div>`).join("")}</details>` : ""}
      ${mechHtml(ms, false)}${fcHtml(fcs)}
      ${vidsOpt({ video: st.flatMap(x => x.video || []).slice(0, 4), tags: st.flatMap(x => x.tags || []) })}
      ${imgs.length ? `<details class="lsorig"><summary>🖼 See the original lecture slide${imgs.length > 1 ? "s" : ""}</summary>${imgs.map(f => `<button class="lslidebtn" data-z="${esc(f)}"><img class="lslide" src="${BASE}slides/${esc(f)}" alt="Original lecture slide" loading="lazy"></button>`).join("")}</details>` : ""}
      <div class="lnav"><button class="btn" id="lnotes" title="Opens the detailed notes for this slide. Back brings you here again.">📒 Full notes for this slide</button><span class="faint small">📖 Read it, then the questions on this slide come next.</span><button class="btn primary" id="lnext">Questions on this →</button></div></article></div>`;
    $$(".lsorig [data-z]", root).forEach(b => b.onclick = () => zoomSlide(BASE + "slides/" + b.dataset.z));
    $$("[data-unhide]", root).forEach(b => b.onclick = () => { b.nextElementSibling.hidden = false; b.remove(); });
    $$(".lsd", root).forEach(f => { const x = st.find(y => y.id === f.dataset.sid); drawInto(f, window.LECDRAW[x.id], x, !!f.dataset.hide); });
    Chem.renderTags(root);
    $("#lquit").onclick = () => { persist(); SES = null; setUI({ mode: "home" }); };
    $("#lnotes").onclick = () => { persist(); openNotes(e.k, Math.max(0, gi), "run"); };
    const nx = $("#lnext"); nx.onclick = () => { SES.pos++; persist(); after(); $("#main").scrollTop = 0; }; nx.focus(); keyHandler(nx);
  }

  /* ---------- curved-arrow mechanisms (content/mech.js): which ones explain a step, and a one-frame-at-a-time viewer ---------- */
  const mechText = (step, d) => { const x = d || step.do || {}; return [step.title, step.idea, step.plain, step.more, step.rxn?.r, step.rxn?.c, step.rxn?.p, ...(step.steps || []), x.q, x.text, ...(x.o || []).map(o => String(o).replace(/^smi:[^|]*\|?/, "")), x.why, x.answer, x.model].filter(Boolean).join(" ").replace(/<[^>]+>/g, " "); };
  function mechFor(step, d, max = 2) {
    const M = window.LECMECH || []; if (!M.length || !step) return [];
    const fixed = window.LECMECHMAP?.[step.id]; if (fixed) return fixed.map(k => M.find(m => m.k === k)).filter(Boolean).slice(0, Math.max(max, fixed.length));
    const tags = step.tags || [], txt = mechText(step, d), cond = [step.rxn?.c, step.rxn?.r, step.title].filter(Boolean).join(" ");
    const out = [];
    for (const m of M) { const tagHit = m.t.filter(t => tags.includes(t)).length; const re = m.re ? new RegExp(m.re, m.ref) : null, no = m.no ? new RegExp(m.no, m.nof) : null;
      if (no && no.test(txt)) continue; const reHit = !re || re.test(txt), strong = !!re && m.re !== ".*" && re.test(cond);
      if (tagHit && reHit) out.push([m, tagHit * 2 + (reHit && m.re && m.re !== ".*" ? 1 : 0) + (strong ? 2 : 0)]); }
    return out.sort((a, b) => b[1] - a[1]).slice(0, max).map(x => x[0]);
  }
  const REQ = { fin: `<span class="lchip hot">✏️ You must draw these arrows on the final</span>`, yes: `<span class="lchip hot">✏️ You must draw these arrows on Exam 2</span>`, e1: `<span class="lchip">✏️ Exam 1 mechanism: fair game</span>`, no: `<span class="lchip basics">👀 Not drawn on the exam: shown so it makes sense</span>` };
  function mechHtml(list, open) {
    return list.map(m => `<details class="lmech" ${open ? "open" : ""}><summary>🏹 Every arrow, step by step: ${rich(m.title)} ${REQ[m.req] || ""}</summary>
      ${m.note ? `<div class="small muted lmnote">${rich(m.note)}</div>` : ""}
      <div class="lmhow small faint">Pink arrows show where electrons move: the tail is where the electrons start (a lone pair •• or a bond), the head is where they go. A half-headed (fishhook) arrow moves ONE electron. The numbers match the text.</div>
      <div class="lmframes" data-i="0">${m.frames.map((f, i) => `<figure class="lmf" ${i ? "hidden" : ""}><div class="lmsvg">${f.svg}</div><figcaption><b>Step ${i + 1} of ${m.frames.length}.</b> ${f.say}</figcaption></figure>`).join("")}</div>
      <div class="lmnav"><button class="btn sm" data-mp disabled>← Back</button><span class="small mono" data-mc>1 / ${m.frames.length}</span><button class="btn sm primary" data-mn ${m.frames.length < 2 ? "disabled" : ""}>Next step →</button><button class="btn sm ghost" data-ma>Show all steps</button></div></details>`).join("");
  }
  // one click handler for every mechanism viewer on the page
  document.addEventListener("click", ev => { const b = ev.target.closest(".lmech [data-mp], .lmech [data-mn], .lmech [data-ma]"); if (!b) return; const box = b.closest(".lmech"), fs = [...box.querySelectorAll(".lmf")], fr = box.querySelector(".lmframes");
    const sync = () => { const i = +fr.dataset.i; box.querySelector("[data-mc]").textContent = `${i + 1} / ${fs.length}`; box.querySelector("[data-mp]").disabled = i === 0; box.querySelector("[data-mn]").disabled = i === fs.length - 1; };
    if (b.hasAttribute("data-ma")) { const showAll = fs.some(f => f.hidden); fs.forEach((f, i) => f.hidden = showAll ? false : i !== +fr.dataset.i); b.textContent = showAll ? "One step at a time" : "Show all steps";
      if (showAll) { box.querySelector("[data-mp]").disabled = box.querySelector("[data-mn]").disabled = true; } else sync(); return; }
    let i = +fr.dataset.i + (b.hasAttribute("data-mn") ? 1 : -1); i = Math.max(0, Math.min(fs.length - 1, i)); fr.dataset.i = i; fs.forEach((f, j) => f.hidden = j !== i); sync(); });

  /* ---------- Notes mode: one original slide per screen, everything about it, ready to copy into a notebook ----------
     UI = {mode:"notes", k:deckKey, i:slideIndex, back:"home"|"run"}. Detailed notes come from lectures/content/notes/<deck>.js
     (window.LECNOTES[deck][slideKey], format in tools/NOTES-SPEC.md); without that file the screen still shows the app's own content.
     The screen and the clipboard are built from the same blocks, so what you see is what you paste. */
  const notesLoad = {};
  // "Why, step by step" reasoning chains (content/solve/<deck>.js → window.LECSOLVE[stepId] = { do: [...], twin: [...] })
  const solveLoad = {};
  async function loadSolve(k) {
    solveLoad[k] ||= loadScript(BASE + "content/solve/" + encodeURIComponent(k) + ".js").catch(() => { delete solveLoad[k]; });
    try { await solveLoad[k]; } catch (e) { }
  }
  const solveFor = (id, w) => { const c = window.LECSOLVE?.[id]?.[w]; return Array.isArray(c) && c.length ? c : null; };
  const solveHtml = (c, open, title) => `<details class="lsolve" ${open ? "open" : ""}><summary>🧭 ${title}</summary><ol>${c.map(x => `<li>${rich(x)}</li>`).join("")}</ol></details>`;
  async function loadNotes(k) {
    if (window.LECNOTES?.[k]) return window.LECNOTES[k];
    notesLoad[k] ||= loadScript(BASE + "content/notes/" + encodeURIComponent(k) + ".js").catch(() => { delete notesLoad[k]; });
    try { await notesLoad[k]; } catch (e) { }
    const n = window.LECNOTES?.[k]; return n && typeof n === "object" ? n : null;
  }
  const SUBD = { 0: "₀", 1: "₁", 2: "₂", 3: "₃", 4: "₄", 5: "₅", 6: "₆", 7: "₇", 8: "₈", 9: "₉", "+": "₊", "-": "₋" }, SUPD = { 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹", "+": "⁺", "-": "⁻", "−": "⁻" };
  const toPlain = h => { const s = String(h ?? "").replace(/<br\s*\/?>/gi, "\n").replace(/\[smiles\]([\s\S]*?)\[\/smiles\]/gi, "(structure: $1)")
      .replace(/<sub>([^<]*)<\/sub>/gi, (m, x) => [...x].every(c => SUBD[c]) ? [...x].map(c => SUBD[c]).join("") : x)
      .replace(/<sup>([^<]*)<\/sup>/gi, (m, x) => [...x].every(c => SUPD[c]) ? [...x].map(c => SUPD[c]).join("") : "^" + x).replace(/<[^>]+>/g, "");
    const t = document.createElement("textarea"); t.innerHTML = s; return t.value.replace(/[ \t]+/g, " ").trim(); };
  const REQTXT = { fin: "You must draw these arrows on the final.", yes: "You must draw these arrows on Exam 2.", e1: "Exam 1 mechanism: fair game.", no: "Not drawn on the exam: shown so it makes sense." };
  // an mcq option as blocks: its caption or text, or the drawn structure when it has no caption
  const optBlocks = (o, label) => isSmi(o) && !smiParts(o).cap ? [{ t: "p", s: label }, { t: "smi", o }] : [{ t: "p", s: label + " " + optText(o) }];
  function qRule(d) {
    if (!d || !d.type) return null; const b = [], Q = s => s && b.push({ t: "p", s: "<b>Question:</b> " + s });
    switch (d.type) {
      case "mcq": Q(d.q); if (d.o?.[d.a] != null) b.push(...optBlocks(d.o[d.a], "<b>Answer:</b>")); break;
      case "tf": Q("True or false: " + (d.q || "")); b.push({ t: "p", s: "<b>Answer:</b> " + (d.a ? "True" : "False") }); break;
      case "fill": b.push({ t: "p", s: "<b>Rule:</b> " + String(d.text || "").replace(/\{\{([^}]+)\}\}/g, (_, k) => `<b>${fillLabel(d, k)}</b>`) }); break;
      case "calc": Q(d.q); b.push({ t: "p", s: `<b>Answer:</b> ${d.answer} ${d.unit || ""}` }); break;
      case "order": Q(d.q); b.push({ t: "p", s: "<b>Correct order:</b>" }, { t: "ol", items: (d.items || []).slice() }); break;
      case "sort": Q(d.q); b.push({ t: "p", s: "<b>Answer:</b>" }, { t: "ul", items: (d.items || []).map(it => `${it[0]} → <b>${d.bins[it[1]]}</b>`) }); break;
      case "match": Q(d.q); b.push({ t: "p", s: "<b>Answer:</b>" }, { t: "ul", items: (d.pairs || []).map(p => `${p[0]} = <b>${p[1]}</b>`) }); break;
      case "predict": Q(d.q); b.push({ t: "p", s: "<b>Answer:</b> " + (d.answer || "") }); break;
      case "explain": Q(d.q); b.push({ t: "p", s: "<b>Model answer:</b> " + (d.model || "") }); break;
      default: return null;
    }
    if (d.why) b.push({ t: "p", s: "<b>Why:</b> " + d.why });
    return b;
  }
  const glossHits = txt => GKEYS.filter(k => new RegExp(`(^|[^\\w-])${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w-])`, ["anti", "syn", "meta", "para", "ortho"].includes(k) ? "" : "i").test(txt));
  const slideTitle = st => (st.find(x => x.kind === "concept" && !x.basic) || st.find(x => !x.basic) || st[0]).title;
  // everything about slide i of deck d, as {title, secs:[{h, cls, b:[blocks]}], imgs, has}
  function notesModel(d, G, i, N) {
    const grp = G[i], st = grp.st, n = N?.[grp.k] || null, secs = [], sec = (h, b, cls) => { if (b.length) secs.push({ h, b, cls }); };
    if (n?.sum) sec("🎯 Summary", [{ t: "p", s: n.sum }], "lnsum");
    for (const s of n?.secs || []) { const pts = (s?.pts || []).filter(Boolean); if (pts.length) sec(s.h || "Notes", [{ t: "ul", items: pts }], "lnsec"); }
    sec("📌 Key points", [{ t: "ol", items: st.map(x => { const b = [{ t: "p", s: `<b>${x.title}</b>${x.basic ? " (basics)" : ""}` }];
      if (x.idea) b.push({ t: "p", s: x.idea });
      const dr = window.LECDRAW?.[x.id]; if (dr) b.push({ t: "draw", x, dr }); else if (x.rxn) b.push({ t: "p", s: `<b>Reaction:</b> ${x.rxn.r || ""} —${x.rxn.c || ""}→ ${x.rxn.p || ""}` });
      if (x.steps?.length) b.push({ t: "p", s: "<b>Steps:</b>" }, { t: "ol", items: x.steps.slice() });
      if (x.plain) b.push({ t: "p", s: "<b>In plain words:</b> " + x.plain });
      if (x.more) b.push({ t: "p", s: "<b>More detail:</b> " + x.more });
      if (x.remedy) b.push({ t: "p", s: "<b>If this feels shaky:</b> " + x.remedy });
      return b; }) }], "lnkey");
    const ms = [...new Map(st.flatMap(x => mechFor(x, null, 2)).map(m => [m.k, m])).values()];
    sec("🏹 Mechanisms (every arrow)", ms.map(m => ({ t: "mech", m })), "lnmechs");
    const qs = [], traps = (n?.traps || []).filter(Boolean).map(s => s);
    for (const x of st) for (const dd of [x.do, x.twin]) { if (!dd) continue; const r = qRule(dd); if (r) { const c = solveFor(x.id, dd === x.twin ? "twin" : "do"); if (c) r.push({ t: "p", s: "<b>Why, step by step:</b>" }, { t: "ol", items: c }); qs.push(r); }
      if (dd.type === "mcq" && dd.whyNot) dd.o.forEach((o, j) => { if (j !== dd.a && dd.whyNot[j]) traps.push([...optBlocks(o, "<b>Wrong answer:</b>"), { t: "p", s: "<b>Why it is wrong:</b> " + dd.whyNot[j] }]); }); }
    sec("❓ Questions on this slide, as rules", qs.length ? [{ t: "ol", items: qs }] : [], "lnqs");
    sec("⚠️ Traps (common mistakes)", traps.length ? [{ t: "ul", items: traps }] : [], "lntraps");
    const terms = (n?.terms || []).filter(t => Array.isArray(t) && t[0]).map(t => [t[0], t[1] || ""]), have = new Set(terms.map(t => String(t[0]).toLowerCase()));
    const pool = toPlain([...st.flatMap(x => [x.title, x.idea, x.plain, x.more, ...(x.steps || []), x.rxn?.r, x.rxn?.c, x.rxn?.p]), n?.sum, ...(n?.secs || []).flatMap(s => [s?.h, ...(s?.pts || [])]), ...(n?.traps || []), n?.exam].filter(Boolean).join(" \n "));
    for (const k of glossHits(pool)) if (!have.has(k.toLowerCase())) { have.add(k.toLowerCase()); terms.push([k, GLOSS[k]]); }
    sec("📖 Terms", terms.length ? [{ t: "ul", items: terms.map(([a, b]) => `<b>${a}:</b> ${b}`) }] : [], "lnterms");
    sec("📇 Your flashcards on this", cardsFor(st.flatMap(x => x.tags || []), 3).map(c => ({ t: "card", c })), "lnfcs");
    if (n?.exam) sec("🎓 Exam focus", [{ t: "p", s: n.exam }], "lnexam");
    return { k: grp.k, title: slideTitle(st), secs, imgs: [...new Set(st.map(x => x.slide).filter(Boolean))], has: !!n, st };
  }
  const drawCap = (x, dr) => `${x.rxn?.r || ""} —${dr.c ?? x.rxn?.c ?? ""}→ ${x.rxn?.p || ""}`;
  // blocks → html. copy=true: plain semantic html for the clipboard (drawings inline as svg, turned into PNGs later)
  function nbHtml(bs, copy) {
    return bs.map(b => { switch (b.t) {
      case "p": return `<p>${rich(b.s)}</p>`;
      case "ul": case "ol": return `<${b.t}>${b.items.map(it => `<li>${typeof it === "string" ? rich(it) : nbHtml(it, copy)}</li>`).join("")}</${b.t}>`;
      case "smi": return `<div class="lnsmi">${optHtml(b.o)}</div>`;
      case "draw": { if (!copy) return `<figure class="ldraw lnd" data-sid="${esc(b.x.id)}"><div class="ldsvg"><span class="faint small">Drawing…</span></div><figcaption class="small">${rich(drawCap(b.x, b.dr))}</figcaption></figure>`;
        let svg = ""; try { if (Chem.rd) svg = Chem.scheme([{ reactants: b.dr.r, above: b.dr.c ?? b.x.rxn?.c ?? "", below: "", products: b.dr.p }], { note: b.dr.note }); } catch (e) { }
        return `${svg ? `<div>${svg}</div>` : ""}<p><i>Reaction: ${rich(drawCap(b.x, b.dr))}</i></p>`; }
      case "mech": { const m = b.m;
        return `<div class="lnmech"><h4>Mechanism: ${rich(m.title)}</h4>${copy ? `<p><i>${REQTXT[m.req] || ""}</i></p>` : `<div>${REQ[m.req] || ""}</div>`}${m.note ? `<p>${rich(m.note)}</p>` : ""}
          ${m.frames.map((f, i) => copy ? `<p><b>Step ${i + 1} of ${m.frames.length}.</b> ${rich(f.say)}</p><div>${f.svg}</div>` : `<figure class="lmf"><div class="lmsvg">${f.svg}</div><figcaption><b>Step ${i + 1} of ${m.frames.length}.</b> ${rich(f.say)}</figcaption></figure>`).join("")}</div>`; }
      case "card": return `<div class="lnfc"><div class="lnfcf"><b>Front:</b> ${b.c.front}</div><div class="lnfcb"><b>Back:</b> ${b.c.back}</div></div>`;
      default: return ""; } }).join("");
  }
  // blocks → structured plain text: "- " bullets, "1. " numbered steps, indented sub-points
  function nbText(bs, ind = "") {
    const out = [], put = (s, first, rest) => String(s).split("\n").forEach((l, j) => out.push((j ? rest : first) + l.trim()));
    for (const b of bs) switch (b.t) {
      case "p": put(toPlain(b.s), ind, ind); break;
      case "ul": case "ol": b.items.forEach((it, j) => { const mk = b.t === "ol" ? `${j + 1}. ` : "- ", pad = ind + " ".repeat(mk.length);
        if (typeof it === "string") put(toPlain(it), ind + mk, pad);
        else { const ls = nbText(it, pad).split("\n"); if (ls.length) ls[0] = ind + mk + ls[0].slice(pad.length); out.push(...ls); } }); break;
      case "smi": put(isSmi(b.o) ? `(drawn structure: ${smiParts(b.o).sm})` : toPlain(b.o), ind, ind); break;
      case "draw": put("Reaction: " + toPlain(drawCap(b.x, b.dr)) + (b.dr.note ? ` (${toPlain(b.dr.note)})` : ""), ind, ind); break;
      case "mech": { const m = b.m; out.push(ind + "Mechanism: " + toPlain(m.title)); if (REQTXT[m.req]) out.push(ind + REQTXT[m.req]); if (m.note) put(toPlain(m.note), ind, ind);
        m.frames.forEach((f, j) => put(`Step ${j + 1}. ${toPlain(f.say)}`, ind + "  ", ind + "  ")); out.push(""); break; }
      case "card": put("Front: " + strip(b.c.front), ind + "- ", ind + "  "); put("Back: " + strip(b.c.back), ind + "  ", ind + "  "); break;
    }
    return out.join("\n");
  }
  // an inline <svg> → a PNG <img> (2× scale, white background, currentColor → #111) so it pastes into any notes app
  async function svgToImg(sv) {
    let src = new XMLSerializer().serializeToString(sv).replace(/currentColor/g, "#111");
    if (!/^<svg[^>]*xmlns=/.test(src)) src = src.replace(/^<svg/, '<svg xmlns="http://www.w3.org/2000/svg"');
    const vb = (sv.getAttribute("viewBox") || "").split(/[\s,]+/).map(Number);
    let w = parseFloat(sv.getAttribute("width")), h = parseFloat(sv.getAttribute("height"));
    if (!(w > 0) || /%/.test(sv.getAttribute("width") || "")) w = vb[2] || 300; if (!(h > 0) || /%/.test(sv.getAttribute("height") || "")) h = vb[3] || 150;
    if (!/^<svg[^>]*\swidth=/.test(src)) src = src.replace(/^<svg/, `<svg width="${w}" height="${h}"`);
    const img = new Image(); img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(src); await img.decode();
    const cv = document.createElement("canvas"); cv.width = Math.ceil(w * 2); cv.height = Math.ceil(h * 2); const cx = cv.getContext("2d");
    cx.fillStyle = "#fff"; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(img, 0, 0, cv.width, cv.height);
    const out = document.createElement("img"); out.src = cv.toDataURL("image/png"); out.width = Math.round(w); out.height = Math.round(h); out.alt = "drawing"; out.style.maxWidth = "100%"; return out;
  }
  async function notesCopyData(d, G, i, N) {
    const m = notesModel(d, G, i, N), M = G.length, head = `${d.title} · Slide ${i + 1} of ${M}: ${m.title}`;
    const html = `<h2>${rich(head)}</h2>${m.secs.map(s => `<h3>${rich(s.h)}</h3>${nbHtml(s.b, true)}`).join("")}`;
    const hp = toPlain(head), text = `${hp}\n${"=".repeat(Math.min(70, hp.length))}\n` + m.secs.map(s => `\n${toPlain(s.h)}\n${"-".repeat(Math.min(60, toPlain(s.h).length))}\n${nbText(s.b)}`).join("\n").replace(/\n{3,}/g, "\n\n");
    return { html, text: text.trim() + "\n", k: m.k };
  }
  async function finishHtml(html) { // svgs → PNG images, structure spans drawn, local pictures inlined (or dropped)
    const box = document.createElement("div"); box.innerHTML = html; await Chem.renderTags(box).catch(() => { });
    for (const sv of [...box.querySelectorAll("svg")].filter(s => !s.parentElement?.closest("svg"))) { try { sv.replaceWith(await svgToImg(sv)); } catch (e) { sv.remove(); } }
    for (const im of [...box.querySelectorAll("img")].filter(x => !/^data:/.test(x.getAttribute("src") || ""))) { try { const j = new Image(); j.src = im.src; await j.decode(); const cv = document.createElement("canvas"); cv.width = j.naturalWidth; cv.height = j.naturalHeight; cv.getContext("2d").drawImage(j, 0, 0); im.src = cv.toDataURL("image/png"); } catch (e) { im.remove(); } }
    return box.innerHTML;
  }
  let lastCopy = null;
  async function clipWrite(text, html) {
    lastCopy = { text, html, how: "" };
    try { await navigator.clipboard.write([new ClipboardItem({ "text/plain": new Blob([text], { type: "text/plain" }), "text/html": new Blob([html], { type: "text/html" }) })]); return lastCopy.how = "rich"; } catch (e) { }
    try { await navigator.clipboard.writeText(text); return lastCopy.how = "text"; } catch (e) { }
    try { const h = ev => { ev.clipboardData.setData("text/plain", text); ev.clipboardData.setData("text/html", html); ev.preventDefault(); }; document.addEventListener("copy", h); const ok = document.execCommand("copy"); document.removeEventListener("copy", h); if (ok) return lastCopy.how = "exec"; } catch (e) { }
    return lastCopy.how = "";
  }
  const openNotes = (k, i, back) => setUI({ mode: "notes", k, i: Math.max(0, i || 0), back });
  async function notesView(root) {
    const u = UI; root.innerHTML = `<div class="panel muted">Loading the notes…</div>`;
    await index(); const d = await deck(u.k).catch(() => null); if (UI !== u) return;
    const exit = () => u.back === "run" && SES ? setUI({ mode: "run" }) : setUI({ mode: "home" });
    if (!d) { toast("That lecture isn't available yet."); return exit(); }
    const N = await loadNotes(u.k); await loadSolve(u.k); try { await Chem.load(); } catch (e) { } if (UI !== u) return;
    const G = slideGroups(d), M = G.length, i = Math.max(0, Math.min(M - 1, u.i || 0)), m = notesModel(d, G, i, N);
    const done = ((L().notesDone ||= {})[u.k] ||= {}), nDone = () => G.filter(g => done[g.k]).length;
    const opt = (g, j) => `${done[g.k] ? "✓ " : ""}${j + 1}. ${toPlain(slideTitle(g.st)).slice(0, 70)}`;
    const copyBtn = `<button class="btn primary lbig" data-ncopy>📋 Copy this slide's notes</button>`;
    root.innerHTML = `<div class="lrun lnotes"><div class="ltop"><button class="btn ghost" id="lnback">${u.back === "run" && SES ? "← Back to my lesson" : "← Back to lectures"}</button>${badge(d.course)}<span class="lprog big"><span class="lnbar" style="width:${Math.round(100 * nDone() / M)}%"></span></span><span class="small mono">${i + 1}/${M}</span></div>
      <article class="panel lcard lslide2 lnote"><header class="lsh"><div class="lshk">📒 Notes · ${esc(d.title)} · Slide ${i + 1} of ${M}</div><h2>${rich(m.title)}</h2><div class="lnprog">✓ <span data-nd>${nDone()}</span> of ${M} copied${done[m.k] ? " · this slide is copied" : ""}</div></header>
      <div class="lncopy">${copyBtn}<button class="btn" data-ncopyall>Copy all ${M} slides</button><span class="lnstat" role="status"></span></div>
      ${m.has ? "" : `<p class="lnmiss small">The detailed notes for this slide are not written yet. Below is everything the app has for it.</p>`}
      ${m.secs.map(s => `<section class="lns ${s.cls || ""}"><h3>${rich(s.h)}</h3>${nbHtml(s.b, false)}</section>`).join("")}
      ${m.imgs.length ? `<details class="lsorig"><summary>🖼 The original lecture slide${m.imgs.length > 1 ? "s" : ""} (click a slide to enlarge it)</summary>${m.imgs.map(f => `<button class="lslidebtn" data-z="${esc(f)}"><img class="lslide" src="${BASE}slides/${esc(f)}" alt="Original lecture slide" loading="lazy"></button>`).join("")}</details>` : ""}
      <div class="lncopy">${copyBtn}<span class="lnstat" role="status"></span></div>
      <div class="lnav lnnav"><button class="btn lbig" id="lnprev" ${i ? "" : "disabled"}>← Previous</button><label class="small lnjump">Jump to slide <select id="lnjump">${G.map((g, j) => `<option value="${j}" ${j === i ? "selected" : ""}>${esc(opt(g, j))}</option>`).join("")}</select></label><button class="btn lbig" id="lnnext" ${i < M - 1 ? "" : "disabled"}>Next →</button></div>
      <div class="faint small lnkeys">Keyboard: ← and → change the slide.</div></article></div>`;
    $$(".lnd", root).forEach(f => { const x = m.st.find(y => y.id === f.dataset.sid); drawInto(f, window.LECDRAW[x.id], x, false, false); });
    $$(".lsorig [data-z]", root).forEach(b => b.onclick = () => zoomSlide(BASE + "slides/" + b.dataset.z));
    Chem.renderTags(root);
    const goto = j => { if (j >= 0 && j < M && j !== i) openNotes(u.k, j, u.back); };
    $("#lnback").onclick = exit; $("#lnprev").onclick = () => goto(i - 1); $("#lnnext").onclick = () => goto(i + 1); $("#lnjump").onchange = e => goto(+e.target.value);
    const said = (msg, ok) => { $$(".lnstat", root).forEach(s => { s.textContent = msg; s.classList.toggle("ok", !!ok); }); toast(msg); };
    const mark = keys => { const t = Date.now(); keys.forEach(k => done[k] = t); save(true);
      $("[data-nd]", root).textContent = nDone(); $(".lnbar", root).style.width = Math.round(100 * nDone() / M) + "%";
      $$("#lnjump option", root).forEach((o, j) => o.textContent = opt(G[j], j)); };
    const run = async (btn, all) => { const bs = $$("[data-ncopy],[data-ncopyall]", root); bs.forEach(b => b.disabled = true); const lbl = btn.textContent; btn.textContent = "Copying…";
      try { let text, html, keys;
        if (all) { const parts = []; for (let j = 0; j < M; j++) parts.push(await notesCopyData(d, G, j, N)); text = parts.map(p => p.text).join("\n\n"); html = `<h1>${rich(d.title)}: notes</h1>` + parts.map(p => p.html).join("<hr>"); keys = parts.map(p => p.k); }
        else { const p = await notesCopyData(d, G, i, N); text = p.text; html = p.html; keys = [p.k]; }
        html = await finishHtml(html);
        if (await clipWrite(text, html)) { mark(keys); said(all ? `✓ Copied all ${M} slides. Paste them into your notes.` : "✓ Copied. Paste it into your notes.", true); }
        else said("Copying did not work. Try again, or select the text with the mouse and press ⌘C.");
      } catch (e) { said("Copying did not work. Try again."); console.warn("notes copy", e); }
      bs.forEach(b => b.disabled = false); btn.textContent = lbl; };
    $$("[data-ncopy]", root).forEach(b => b.onclick = () => run(b, false));
    $("[data-ncopyall]", root).onclick = ev => run(ev.currentTarget, true);
    const art = $(".lnote", root); document.removeEventListener("keydown", window._lecKey);
    window._lecKey = e => { if (!document.body.contains(art)) { document.removeEventListener("keydown", window._lecKey); return; }
      if ($(".scrim") || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "ArrowLeft" && i > 0) { e.preventDefault(); goto(i - 1); } else if (e.key === "ArrowRight" && i < M - 1) { e.preventDefault(); goto(i + 1); } };
    document.addEventListener("keydown", window._lecKey);
    $("[data-ncopy]", root).focus();
  }

  /* ---------- 📇 Learn: flashcards first, practice problems only after a slide's cards are mastered ----------
     Cards: lectures/content/cards/<deck>.js → window.LECCARDS[deck][slideKey] = [{f, b, draw?}] (tools/CARDS-SPEC.md), plus the
     student's own 14D flashcards matched to the slide by topic. SES.kind = "cards"; queue entries:
       {why:"card", k, g, c:cardId, rev?, fill?, again?, relearn?}   one flashcard (front → Show answer → Again / Got it)
       {why:"practice"|"retry", k, id, g, twin?, gate?:[cardIds]}    a practice problem, shown by runView in quiz mode
     Mastery in a session = "Got it" twice with at least 2 other cards in between. Long-term: L().cardSrs[cardId] = {n, streak, ivl, due, last, k, g}
     (ivl 1 day after mastery, then 3, 7, 14, 30 …; "Again" on a review → back to 1 day). Per-deck progress: L().learn[deck] = {slide, done:{slideKey:true}}. */
  const cardsLoad = {};
  async function loadCards(k) {
    if (window.LECCARDS?.[k]) return window.LECCARDS[k];
    const t = cardsLoad[k]; if (t?.fail && Date.now() - t.fail < 60000) return null; // a missing file is not asked for again for a minute
    if (!t?.p) cardsLoad[k] = { p: loadScript(BASE + "content/cards/" + encodeURIComponent(k) + ".js").catch(() => { cardsLoad[k] = { fail: Date.now() }; }) };
    try { await cardsLoad[k].p; } catch (e) { }
    const c = window.LECCARDS?.[k]; return c && typeof c === "object" ? c : null;
  }
  const CSRS = () => (L().cardSrs ||= {});
  const LEARN = k => ((L().learn ||= {})[k] ||= { slide: 0, done: {} });
  const IVL_DAYS = [1, 3, 7, 14, 30, 60, 120];
  const nextIvl = ivl => { const d = (ivl || 0) / DAY_MS; return (IVL_DAYS.find(x => x > d + 0.01) || Math.round(d * 2)) * DAY_MS; };
  const groupsU = d => { const seen = new Set(); return slideGroups(d).filter(g => !seen.has(g.k) && seen.add(g.k)); }; // a slide key can appear twice: use its first group
  // the cards of one slide: the deck's own cards, then (only if it has some) up to 2 of the student's flashcards on the same topics
  function slideCards(k, g, grp) {
    const C = window.LECCARDS?.[k]?.[g], out = Array.isArray(C) ? C.filter(c => c && c.f).map((c, i) => ({ id: `${k}|${g}|${C.indexOf(c)}`, f: c.f, b: c.b, draw: c.draw })) : [];
    if (out.length && grp) for (const c of cardsFor(grp.st.flatMap(x => x.tags || []), 2)) if (c?.id) out.push({ id: "own|" + c.id, own: c });
    return out;
  }
  function cardData(id) {
    if (id.startsWith("own|")) { const c = state.cards?.[id.slice(4)]; return c ? { id, own: c } : null; }
    const [k, g, i] = id.split("|"), c = window.LECCARDS?.[k]?.[g]?.[+i]; return c ? { id, f: c.f, b: c.b, draw: c.draw, fr: c.fr, br: c.br, mech: c.mech } : null;
  }
  const mastered = id => SES?.cs?.[id] ? !!SES.cs[id].m : CSRS()[id]?.ivl > 0;
  const gradable = x => !!x && !["predict", "explain"].includes(x.type); // a twin that is a predict/explain question is not used as a practice version
  const practiceSteps = grp => grp ? grp.st.filter(x => x.do && !x.basic && !["predict", "explain"].includes(x.do.type)) : [];
  function deckCardStats(k) { const C = window.LECCARDS?.[k] || {}; let n = 0, m = 0; for (const [g, a] of Object.entries(C)) (a || []).forEach((c, i) => { n++; if (mastered(`${k}|${g}|${i}`)) m++; }); return { n, m }; }
  const dueCards = keys => Object.entries(CSRS()).filter(([id, r]) => r.ivl > 0 && r.due <= Date.now() && r.k && (!keys || keys.includes(r.k))).sort((a, b) => a[1].due - b[1].due);
  const cardEntry = (id, extra) => { const r = CSRS()[id], [k, g] = id.startsWith("own|") ? [r?.k, r?.g] : id.split("|"); return { why: "card", c: id, k, g, ...extra }; };
  // put this slide's practice problems in the queue (once per session)
  function queuePractice(k, g, grp, at) {
    SES.pq ||= {}; if (SES.pq[k + "|" + g]) return 0; SES.pq[k + "|" + g] = 1; LEARN(k).done[g] = true;
    const ps = practiceSteps(grp).map(x => ({ k, id: x.id, why: "practice", g }));
    SES.q.splice(at ?? SES.q.length, 0, ...ps); return ps.length;
  }
  // next chunk of the Learn session: the next slide's unmastered cards (max 5), or its practice problems once all its cards are mastered
  // the student's own Chem 14D decks: ALL their cards are learned right after the matching lecture (not just keyword matches)
  const OWN_MAP = { alkene: /Exam 2::1\b/, alkyne: /Exam 2::2\b/, eas: /Exam 2::3\b/, easd: /Exam 2::4\b/, bsub: /Exam 2::5\b/, ald: /Exam 2::6\b/, "d-3_alcohols": /Exam 1/ };
  function ownDeckCards(k) {
    const re = OWN_MAP[k]; if (!re) return [];
    /* c.from = the card's original Chem 14D deck (kept when cards were refiled by subject) */
    const dname = c => c.from || state.decks[c.deckId]?.name || "";
    return Object.values(state.cards || {}).filter(c => !c.suspended && /14D/.test(dname(c)) && re.test(dname(c))).sort((a, b) => (a.created || 0) - (b.created || 0)).map(c => ({ id: "own|" + c.id, own: c, dn: dname(c).split("::").pop() }));
  }
  async function learnRefill() {
    if (SES.mode !== "learn") return false;
    for (; SES.di < SES.decks.length; SES.di++) {
      const k = SES.decks[SES.di], d = await deck(k).catch(() => null), C = d ? await loadCards(k) : null; if (!C) continue;
      const G = groupsU(d), P = LEARN(k);
      for (let i = 0; i < G.length; i++) { const grp = G[i]; if (P.done[grp.k]) continue;
        const set = slideCards(k, grp.k, grp), un = set.filter(c => !mastered(c.id) && !SES.q.slice(SES.pos).some(x => x.c === c.id));
        P.slide = i;
        if (un.length) { SES.q.push(...un.slice(0, 5).map(c => ({ why: "card", c: c.id, k, g: grp.k }))); return true; }
        if (set.some(c => !mastered(c.id))) return false; // still being learned further down the queue (should not happen)
        if (queuePractice(k, grp.k, grp)) return true; }
      { const own = ownDeckCards(k), oun = own.filter(c => !mastered(c.id) && !SES.q.slice(SES.pos).some(x => x.c === c.id));
        if (oun.length) { SES.q.push(...oun.slice(0, 5).map(c => ({ why: "card", c: c.id, k, g: "own" }))); return true; } }
      P.slide = G.length;
    }
    return false;
  }
  // a card's "Got it" / "Again"
  function rateCard(e, got) {
    SES.cs ||= {}; SES.cn = (SES.cn || 0) + 1;
    if (SES.mode === "skim") { if (!got && !e.again) SES.q.push({ ...e, again: true }); return false; }
    const id = e.c, cs = SES.cs[id] ||= { s: 0, at: -9, m: mastered(id) }, r = CSRS()[id] ||= { n: 0, streak: 0, ivl: 0, due: 0, last: 0 };
    r.n++; r.last = Date.now(); r.k ||= e.k; r.g ||= e.g;
    if (e.rev || e.fill || (cs.m && !e.again)) { // a card you already know: review it
      if (got) { if (e.rev && !e.again) { r.streak++; r.ivl = nextIvl(r.ivl); r.due = Date.now() + r.ivl; } cs.m = true; }
      else { r.streak = 0; r.ivl = DAY_MS; r.due = Date.now() + DAY_MS; cs.m = false; cs.s = 0; requeue(e, { again: true, review: true }); }
      return false;
    }
    if (e.again && e.review) { if (got) { cs.m = true; } else requeue(e, { again: true, review: true }); return false; }
    if (!got) { cs.s = 0; r.streak = 0; if (r.ivl) { r.ivl = DAY_MS; r.due = Date.now() + DAY_MS; } requeue(e, { again: true }); return false; }
    if (cs.s >= 1 && (SES.cn - cs.at >= 3 || e.relax)) { cs.s = 2; cs.m = true; r.streak = 2; r.ivl ||= DAY_MS; r.due = Date.now() + r.ivl; return true; }
    cs.s = 1; cs.at = SES.cn; requeue(e, { again: true, second: true }); return false;
  }
  // put a card back about 3 cards later; if fewer than 2 other cards would come in between, add known cards from the same deck as fillers
  function requeue(e, extra) {
    const at = Math.min(SES.q.length, SES.pos + 4), between = SES.q.slice(SES.pos + 1, at).filter(x => x.why === "card" && x.c !== e.c).length;
    const ent = { why: "card", c: e.c, k: e.k, g: e.g, relearn: e.relearn, ...extra }, fill = [];
    let need = Math.max(0, 2 - between);
    if (need) { const later = new Set(SES.q.slice(SES.pos + 1).map(x => x.c)), same = id => id.startsWith(`${e.k}|${e.g}|`) ? 0 : 1;
      const pool = Object.keys(CSRS()).filter(id => id !== e.c && id.startsWith(e.k + "|") && mastered(id) && !later.has(id) && cardData(id)).sort((a, b) => same(a) - same(b) || Math.random() - .5);
      for (const id of pool.slice(0, need)) fill.push(cardEntry(id, { fill: true })); }
    if (fill.length < need) ent.relax = true;
    SES.q.splice(at, 0, ...fill, ent);
  }
  // after a card is mastered: if every card of its slide is mastered, that slide's practice problems come next
  async function afterMastery(e) {
    if (SES.mode !== "learn") return 0; const d = await deck(e.k).catch(() => null); if (!d) return 0;
    const grp = groupsU(d).find(x => x.k === e.g); if (!grp) return 0; const set = slideCards(e.k, e.g, grp);
    if (!set.length || set.some(c => !mastered(c.id)) || SES.q.slice(SES.pos + 1).some(x => x.why === "card" && set.some(c => c.id === x.c))) return 0;
    return queuePractice(e.k, e.g, grp, SES.pos + 1);
  }
  // a missed practice problem: the slide's cards (the ones that share the most words with the question, max 5) come back, then the question again
  async function cardsMiss(e, step, doObj) {
    const d = await deck(e.k).catch(() => null), g = e.g || slideKey(step); await loadCards(e.k);
    const grp = d ? groupsU(d).find(x => x.k === g) : null, set = grp ? slideCards(e.k, g, grp) : [];
    const words = s => new Set(toPlain(s).toLowerCase().match(/[a-z₀-₉0-9⁺⁻]{3,}/g) || []), qw = words([doObj.q, doObj.text, doObj.why, doObj.type === "mcq" ? optText(doObj.o[doObj.a]) : "", step.title, step.rxn?.c].filter(Boolean).join(" "));
    const score = c => { const w = words(c.own ? strip(c.own.front) + " " + strip(c.own.back) : c.f + " " + c.b); let n = 0; w.forEach(x => qw.has(x) && n++); return n; };
    let pick = set; if (set.length > 5) { const sc = set.map(c => [c, score(c)]).sort((a, b) => b[1] - a[1]); pick = sc.slice(0, 5).map(x => x[0]); }
    SES.cs ||= {};
    for (const c of pick) { SES.cs[c.id] = { s: 0, at: -9, m: false }; const r = CSRS()[c.id]; if (r?.ivl) { r.ivl = DAY_MS; r.due = Date.now() + DAY_MS; r.streak = 0; } }
    SES.q.splice(SES.pos + 1, 0, ...pick.map(c => ({ why: "card", c: c.id, k: e.k, g, relearn: true })));
    const again = (e.round || 0) < 1;
    if (again) SES.q.splice(SES.pos + 1 + pick.length, 0, { k: e.k, id: e.id, g, twin: gradable(step.twin), why: "retry", round: (e.round || 0) + 1, gate: pick.map(c => c.id) });
    return `<div class="lremedy lgap"><b>Your plan:</b><ol style="margin:4px 0 0">${pick.length ? `<li>📇 ${pick.length} card${pick.length > 1 ? "s" : ""} from this slide again, until you get each one right twice</li>` : ""}${again ? `<li>↻ This question again${gradable(step.twin) ? " (a new version)" : ""}</li>` : ""}</ol>${again ? "" : `<div class="small muted">This question is now on your review list, so it comes back on another day.</div>`}</div>`;
  }
  const EX2 = ["alkene", "alkyne", "eas", "easd", "bsub", "ald"], LATE = ["d-0_refresher", "d-1_subst", "d-2_elim", "d-3_alcohols"];
  async function learnOrder(course) {
    const idx = await index(), keys = idx.decks.filter(d => d.course === course && !isQuizDeck(d) && d.key !== "m2_hour").map(d => d.key); // the 1-hour summary is its own button
    const rank = k => { const i = EX2.indexOf(k); if (i >= 0) return i; if (/^x2-/.test(k)) return 10; if (k === "m2_midterm") return 20; if (k === "rx-all") return 21; const j = LATE.indexOf(k); return j >= 0 ? 30 + j : 40; };
    return keys.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  }
  async function startLearn(keys, title) {
    stashCourse(); await index();
    SES = { title, kind: "cards", mode: "learn", decks: keys, di: 0, q: [], pos: 0, n: 0, right: 0, streak: 0, best: 0, since: 0, pre: [], start: Date.now(), missed: [], cs: {}, pq: {}, cn: 0 };
    for (const k of keys) await loadCards(k);
    SES.q.push(...dueCards(keys).slice(0, 15).filter(([id]) => cardData(id)).map(([id]) => cardEntry(id, { rev: true }))); // due reviews first
    if (!SES.q.length && !await learnRefill()) { SES = null; toast("Everything here is learned. Reviews come back when they are due."); return false; }
    setUI({ mode: "run" }); return true;
  }
  // Quick run-through: every card of these decks once, in order. No brain breaks, no "Got it twice", no questions.
  // "Again" just shows that card once more at the end. Saved after every card, so you can stop and pick up later.
  async function startSkim(keys, title) {
    stashCourse(); await index(); const q = [];
    for (const k of keys) { const d = await deck(k).catch(() => null), C = await loadCards(k); if (!d || !C) continue;
      for (const grp of groupsU(d)) (C[grp.k] || []).forEach((_, i) => q.push(cardEntry(`${k}|${grp.k}|${i}`, { skim: true }))); }
    if (!q.length) { toast("No cards found."); return false; }
    SES = { title, kind: "cards", mode: "skim", decks: keys, di: keys.length, q, pos: 0, n: 0, right: 0, streak: 0, best: 0, since: 0, pre: [], start: Date.now(), missed: [], cs: {}, pq: {}, cn: 0 };
    persist(); setUI({ mode: "run" }); return true;
  }
  async function startReview() {
    stashCourse(); await index(); const due = dueCards(null);
    for (const k of new Set(due.map(([, r]) => r.k))) await loadCards(k);
    const cards = due.filter(([id]) => cardData(id)).slice(0, 40); if (!cards.length) { toast("No cards are due right now."); return false; }
    // practice problems (or their new version) from slides whose cards are all mastered
    const pool = [];
    for (const [k, P] of Object.entries(L().learn || {})) { const d = await deck(k).catch(() => null); if (!d) continue;
      for (const grp of groupsU(d)) if (P.done?.[grp.k]) for (const x of practiceSteps(grp)) { const it = L().items[x.id]; pool.push({ k, id: x.id, why: "practice", g: grp.k, twin: !!(gradable(x.twin) && it?.ok), pr: !it ? 1 : it.due <= Date.now() ? 0 : 2 }); } }
    const probs = shuffle(pool).sort((a, b) => a.pr - b.pr); probs.forEach(p => delete p.pr);
    const q = []; let run = 0, gap = 4;
    for (const [id] of cards) { q.push(cardEntry(id, { rev: true })); if (++run >= gap && probs.length) { q.push(probs.shift()); run = 0; gap = gap === 4 ? 5 : 4; } }
    SES = { title: "Review due cards", kind: "cards", mode: "review", decks: [], di: 0, q, pos: 0, n: 0, right: 0, streak: 0, best: 0, since: 0, pre: [], start: Date.now(), missed: [], cs: {}, pq: {}, cn: 0 };
    setUI({ mode: "run" }); return true;
  }
  async function cardView(root, e) {
    const u = UI, ses = SES; await index(); const d = await deck(e.k).catch(() => null); await loadCards(e.k);
    if (UI !== u || SES !== ses || SES.q[SES.pos] !== e) return;
    const c = cardData(e.c); if (!c) { SES.q.splice(SES.pos, 1); persist(); return runView(root); }
    persist();
    const GS = d ? groupsU(d) : [], gi = GS.findIndex(x => x.k === e.g), all = d ? slideGroups(d) : [], ownSet = e.g === "own" ? ownDeckCards(e.k) : null, set = ownSet || (gi >= 0 ? slideCards(e.k, e.g, GS[gi]) : []);
    const nm = set.filter(x => mastered(x.id)).length, st = deckCardStats(e.k), pct = st.n ? Math.round(100 * st.m / st.n) : 0;
    const kind = e.rev ? "🔁 Review card" : e.fill ? "🔁 A card you know (practice spacing)" : e.relearn ? "↻ From the question you missed" : e.second ? "Once more to master it" : e.again ? "↻ Again" : "New card";
    const dstep = c.draw && window.LECDRAW?.[c.draw] ? await stepById(e.k, c.draw).catch(() => null) : null;
    const face = s => c.own ? s : rich(s);
    // pictures: fr = drawn on the front, br = drawn on the back. {m:[smiles…]} = structures only; {r:[…], c:"reagents", p:[…]|null} = a reaction (p null → "?")
    const picFig = (sp, cls) => sp && (Array.isArray(sp) ? sp.length : (sp.m || sp.r)) ? `<figure class="ldraw lfpic ${cls}"><div class="ldsvg"><span class="faint small">Drawing…</span></div></figure>` : "";
    // curved-arrow mechanism(s) for this card (lectures/cardmech.js picks them); open when the card is about arrows or steps
    // your imported cards are matched on their plain text (front + back, tags removed)
    const plain = h => String(h || "").replace(/<(style|script)[\s\S]*?<\/\1>/gi, " ").replace(/\[smiles\][\s\S]*?\[\/smiles\]/gi, " ").replace(/<sub>(\d+)<\/sub>/gi, (m, d) => [...d].map(x => "₀₁₂₃₄₅₆₇₈₉"[x]).join("")).replace(/<sup>\s*\+\s*<\/sup>/gi, "⁺").replace(/<sup>\s*[−-]\s*<\/sup>/gi, "⁻").replace(/<\/?(sub|sup)[^>]*>/gi, "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ");
    const mechs = (window.cardMech?.(c.own ? { f: plain(c.own.front), b: plain(String(c.own.back || "").split("<hr>")[0]) } : c) || []).map(k => (window.LECMECH || []).find(m => m.k === k)).filter(Boolean);
    const mechBlock = mechs.length ? `<div class="lfmech">${mechHtml(mechs, true)}</div>` : "";
    const slideImgs = c.own || gi < 0 ? [] : [...new Set(GS[gi].st.map(x => x.slide).filter(Boolean))].slice(0, 2);
    root.innerHTML = `<div class="lrun lcards"><div class="ltop"><button class="btn sm ghost" id="lquit">✕ Exit</button>${badge(courseOf(e.k))}<span class="lprog big" title="Cards mastered in this lecture"><span style="width:${pct}%"></span></span><span class="small mono">${st.m}/${st.n}</span></div>
      <article class="panel lcard lflash" data-c="${esc(e.c)}"><div class="lfhead"><span class="small">📇 ${ownSet ? `Your cards: ${esc(ownSet.find(x => x.id === e.c)?.dn || "Chem 14D")} · after ${esc(d?.title || "")}` : `${esc(d?.title || "")} · Slide ${gi + 1} of ${GS.length}`} · ${nm} of ${set.length} cards mastered</span><button class="btn sm ghost" id="lfnotes">📒 Full notes for this slide</button></div>
      <div class="lkind">${kind}</div>
      <div class="lffront">${face(c.own ? c.own.front : c.f)}${picFig(c.fr, "lfpf")}</div>
      <div class="lfback" hidden>${face(c.own ? c.own.back : c.b)}${dstep ? `<figure class="ldraw lfdraw"><div class="ldsvg"><span class="faint small">Drawing…</span></div><figcaption class="small">${rich(drawCap(dstep, window.LECDRAW[c.draw]))}</figcaption></figure>` : ""}${picFig(c.br, "lfpb")}${c.own ? "" : mechBlock}${slideImgs.length ? `<div class="lfslides"><span class="faint small">🖼 From the lecture slide (click to enlarge)</span>${slideImgs.map(f => `<button class="lslidebtn lfsl" data-z="${esc(f)}"><img src="${BASE}slides/${esc(f)}" alt="Lecture slide" loading="lazy"></button>`).join("")}</div>` : ""}</div>
      <div class="lfbtns" data-ph="front"><button class="btn primary lbig" id="lfshow">Show answer <kbd>Space</kbd></button></div>
      <div class="lfbtns" data-ph="back" hidden><button class="btn lbig lfagain" data-r="0">❌ Again <kbd>1</kbd></button><button class="btn lbig lfgot" data-r="1">✅ Got it <kbd>2</kbd></button></div>
      <div class="faint small lfhow">${SES.mode === "skim" ? `Quick run-through: card ${Math.min(SES.pos + 1, SES.q.length)} of ${SES.q.length}. No breaks, no questions. “Again” shows it once more at the end. Saved after every card: close the app anytime and it picks up here.` : SES.mode === "review" ? "Review: one “Got it” is enough." : "A card is mastered after “Got it” twice, with other cards in between. Then the slide's practice questions come."}</div></article></div>`;
    if (c.own) { // your own cards: render them the way the flashcard screen does (their deck style, drawings and media)
      if (typeof faceEl === "function") { try { const [fq, fb] = await Promise.all([faceEl(c.own, "q"), faceEl(c.own, "b")]);
        if (SES?.q[SES.pos] === e) { $(".lffront", root).replaceChildren(fq); $(".lfback", root).replaceChildren(fb); } } catch (err) { } }
      if (mechBlock) $(".lfback", root).insertAdjacentHTML("beforeend", mechBlock);
      Chem.renderTags(root); }
    // on a flashcard, show every step of the mechanism at once (the viewer's "Show all steps")
    $$(".lfmech .lmech", root).forEach(box => { box.querySelectorAll(".lmf").forEach(f => f.hidden = false); const a = box.querySelector("[data-ma]"); if (a) a.textContent = "One step at a time";
      box.querySelectorAll("[data-mp],[data-mn]").forEach(b => b.disabled = true); });
    const drawPic = async (sel, sp) => { const fg = $(sel, root); if (!fg) return; try { await Chem.load(); } catch (err) { fg.remove(); return; } if (!document.body.contains(fg)) return;
      // an array = several reactions, one row each (b = the label under that row's arrow)
      const fmt = t => Chem.format(String(t || "").replace(/\b(SN|E)([12])\b/g, "$1\u2060$2")); // keep SN2 / E1 as plain text, not subscripts
      const svg = Chem.scheme((Array.isArray(sp) ? sp : [sp]).map(x => x.m ? { reactants: [], above: "", below: "", products: x.m, bare: true } : { reactants: x.r, above: fmt(x.c), below: fmt(x.b), products: x.p === undefined ? null : x.p }));
      $(".ldsvg", fg).innerHTML = svg; fg.classList.add("ready"); };
    if (c.fr) drawPic(".lfpf", c.fr);
    $$(".lfsl", root).forEach(b => b.onclick = () => zoomSlide(BASE + "slides/" + b.dataset.z));
    $("#lquit").onclick = () => { persist(); SES = null; setUI({ mode: "home" }); };
    $("#lfnotes").onclick = () => { persist(); openNotes(e.k, Math.max(0, all.findIndex(x => x.k === e.g)), "run"); };
    let shown = false;
    const show = () => { if (shown) return; shown = true; $(".lfback", root).hidden = false; $('[data-ph="front"]', root).hidden = true; $('[data-ph="back"]', root).hidden = false;
      const f = $(".lfdraw", root); if (f) drawInto(f, window.LECDRAW[c.draw], dstep, false, false); if (c.br) drawPic(".lfpb", c.br); $(".lfgot", root).focus(); };
    let done = false;
    const rate = async got => { if (!shown || done) return; done = true; $$("[data-r]", root).forEach(b => b.disabled = true);
      const m = rateCard(e, got); SES.n++; if (got) SES.right++; logToday(); if (G() && got) award(1);
      if (m) await afterMastery(e);
      SES.pos++; SES.since += 0.5; persist(); renderRail();
      const be = SES.mode === "skim" ? 0 : S().breakEvery; if (be && SES.since >= be && SES.pos < SES.q.length) { SES.since = 0; breakModal(false); } else runView(root); $("#main").scrollTop = 0; };
    $("#lfshow").onclick = show; $$("[data-r]", root).forEach(b => b.onclick = () => rate(b.dataset.r === "1"));
    const art = $(".lflash", root); document.removeEventListener("keydown", window._lecKey);
    window._lecKey = ev => { if (!document.body.contains(art)) { document.removeEventListener("keydown", window._lecKey); return; }
      if ($(".scrim") || /^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName) || ev.metaKey || ev.ctrlKey || ev.altKey) return;
      if (!shown && (ev.key === " " || ev.key === "Enter")) { ev.preventDefault(); show(); }
      else if (shown && (ev.key === "1" || ev.key === "2")) { ev.preventDefault(); rate(ev.key === "2"); }
      else if (ev.key === " ") ev.preventDefault(); };
    document.addEventListener("keydown", window._lecKey);
    $("#lfshow").focus();
  }

  /* ---------- interactions ---------- */
  // a fill blank's key can be a short placeholder ("p") with the real answer in alts: show a real answer to the learner
  const fillLabel = (d, k) => k.length <= 2 && d.alts?.[k]?.length ? d.alts[k][0] : k;
  // Each renderer returns html; bindDo wires it and calls done(score, detail) once.
  function doHtml(d) {
    const q = d.q ? `<div class="lxq">${rich(d.q)}</div>` : "";
    switch (d.type) {
      case "mcq": { const ord = shuffle(d.o.map((_, i) => i)), pics = d.o.some(isSmi); return q + `<div class="lxopts${pics ? " lxpics" : ""}">${ord.map((k, j) => `<button class="btn lxo" data-k="${k}"><kbd>${j + 1}</kbd> ${optHtml(d.o[k])}</button>`).join("")}</div>`; }
      case "tf": return q + `<div class="lxopts"><button class="btn lxo" data-k="1"><kbd>T</kbd> True</button><button class="btn lxo" data-k="0"><kbd>F</kbd> False</button></div>`;
      case "fill": { let n = 0; return `<div class="lxq lxfill">${rich(d.text).replace(/\{\{([^}]+)\}\}/g, (_, k) => `<input class="lxin" data-b="${esc(k)}" aria-label="Blank ${++n}" autocomplete="off" size="${Math.max(4, k.length + 2)}">`)}</div><button class="btn primary sm" data-check>Check</button>`; }
      case "order": { const ord = shuffle(d.items.map((_, i) => i)); return q + `<ol class="lxorder">${ord.map(k => `<li data-k="${k}"><span>${rich(d.items[k])}</span><span class="lxmv"><button class="btn sm ghost" data-up aria-label="Move up">↑</button><button class="btn sm ghost" data-dn aria-label="Move down">↓</button></span></li>`).join("")}</ol><button class="btn primary sm" data-check>Check order</button>`; }
      case "sort": return q + `<div class="lxsort">${shuffle(d.items.map((x, i) => i)).map(i => `<div class="lxsi" data-i="${i}"><span>${rich(d.items[i][0])}</span><span class="lxbins">${d.bins.map((b, j) => `<button class="btn sm" data-bin="${j}" aria-pressed="false">${rich(b)}</button>`).join("")}</span></div>`).join("")}</div><button class="btn primary sm" data-check>Check</button>`;
      case "match": { const rights = shuffle(d.pairs.map((p, i) => i)); return q + `<div class="lxmatch">${d.pairs.map((p, i) => `<label class="lxmi"><span>${rich(p[0])}</span><select data-i="${i}"><option value="">choose…</option>${rights.map(r => `<option value="${r}">${esc(String(d.pairs[r][1]).replace(/<[^>]+>/g, ""))}</option>`).join("")}</select></label>`).join("")}</div><button class="btn primary sm" data-check>Check</button>`; }
      case "calc": return q + `<div class="row" style="gap:8px;align-items:center"><input class="lxin" data-calc inputmode="decimal" placeholder="your answer" aria-label="Your answer"> ${d.unit ? `<span class="muted">${rich(d.unit)}</span>` : ""}<button class="btn primary sm" data-check>Check</button></div><div class="faint small">You can type 1.2e-3 or 1.2×10^-3.</div>`;
      case "predict": return q + `<textarea class="lxta" rows="2" placeholder="Make your best guess first (typing is optional, thinking counts)"></textarea><button class="btn primary sm" data-reveal>Reveal</button>`;
      case "explain": return q + `<textarea class="lxta" rows="3" placeholder="Explain it in your own words. Rough is fine."></textarea><button class="btn primary sm" data-reveal>Compare with a model answer</button>`;
      default: return `<div class="muted">(unsupported item)</div>`;
    }
  }
  function bindDo(box, d, done) {
    const fb = $(".lxfb", box.parentElement) || box; let fin = false;
    const finish = (score, html, det) => { if (fin) return; fin = true; box.querySelectorAll("button,input,select,textarea").forEach(x => { if (!x.closest(".lxrate")) x.disabled = true; }); done(score, html, det); };
    const why = (extra) => `${extra || ""}${d.why ? `<div>${rich(d.why)}</div>` : ""}`;
    if ($(".smi", box)) Chem.renderTags(box); // draws structure options into their spans; buttons and handlers stay
    switch (d.type) {
      case "mcq": case "tf": {
        const pick = b => { const k = +b.dataset.k, right = d.type === "tf" ? (d.a ? 1 : 0) : d.a, ok = k === right;
          $$(".lxo", box).forEach(x => { if (+x.dataset.k === right) x.classList.add("lxright"); }); if (!ok) b.classList.add("lxwrong");
          finish(ok ? 1 : 0, ok ? why() : why(d.whyNot?.[k] ? `<div class="lxmis">${rich(d.whyNot[k])}</div>` : ""), { k }); };
        $$(".lxo", box).forEach(b => b.onclick = () => pick(b));
        box._key = e => { const btns = $$(".lxo", box); if (d.type === "tf" && /^[tf]$/i.test(e.key)) { pick(btns[/t/i.test(e.key) ? 0 : 1]); return true; } const j = +e.key - 1; if (j >= 0 && j < btns.length) { pick(btns[j]); return true; } };
        break; }
      case "fill": {
        $("[data-check]", box).onclick = () => { let good = 0; const ins = $$(".lxin", box);
          ins.forEach(i => { const k = i.dataset.b, ok = [k, ...(d.alts?.[k] || [])].some(a => norm(a) === norm(i.value)); i.classList.add(ok ? "lxright" : "lxwrong"); if (!ok) i.title = "Answer: " + fillLabel(d, k); good += ok; });
          finish(good / ins.length, `${good < ins.length ? `<div>Answers: ${ins.map(i => `<b>${esc(fillLabel(d, i.dataset.b))}</b>`).join(", ")}</div>` : ""}${why()}`); };
        box._key = e => { if (e.key === "Enter") { $("[data-check]", box).click(); return true; } };
        break; }
      case "order": {
        const ol = $(".lxorder", box);
        ol.onclick = e => { const li = e.target.closest("li"); if (!li) return; if (e.target.closest("[data-up]") && li.previousElementSibling) ol.insertBefore(li, li.previousElementSibling); if (e.target.closest("[data-dn]") && li.nextElementSibling) ol.insertBefore(li.nextElementSibling, li); };
        $("[data-check]", box).onclick = () => { const got = $$("li", ol).map(li => +li.dataset.k); let right = got.filter((k, i) => k === i).length;
          $$("li", ol).forEach((li, i) => li.classList.add(+li.dataset.k === i ? "lxright" : "lxwrong"));
          finish(right === got.length ? 1 : right >= got.length - 2 && got.length > 3 ? 0.5 : 0, `${right < got.length ? `<div>Correct order:</div><ol>${d.items.map(x => `<li>${rich(x)}</li>`).join("")}</ol>` : ""}${why()}`); };
        break; }
      case "sort": {
        $$(".lxsi", box).forEach(r => $$("[data-bin]", r).forEach(b => b.onclick = () => { $$("[data-bin]", r).forEach(x => x.setAttribute("aria-pressed", x === b)); r.dataset.pick = b.dataset.bin; }));
        $("[data-check]", box).onclick = () => { const rows = $$(".lxsi", box); if (rows.some(r => r.dataset.pick == null)) { toast("Sort every item first."); return; }
          let good = 0; rows.forEach(r => { const it = d.items[+r.dataset.i], ok = +r.dataset.pick === it[1]; good += ok; r.classList.add(ok ? "lxright" : "lxwrong"); if (!ok) r.insertAdjacentHTML("beforeend", `<span class="small">→ ${rich(d.bins[it[1]])}</span>`); });
          finish(good === rows.length ? 1 : good / rows.length >= .7 ? .5 : 0, why()); };
        break; }
      case "match": {
        $("[data-check]", box).onclick = () => { const sel = $$("select", box); if (sel.some(s => !s.value)) { toast("Match every item first."); return; }
          // grade by the matched text, so two pairs with the same right-hand side are both accepted either way round
          const rt = i => norm(String(d.pairs[i][1]).replace(/<[^>]+>/g, ""));
          let good = 0; sel.forEach(s => { const ok = +s.value === +s.dataset.i || rt(+s.value) === rt(+s.dataset.i); good += ok; s.parentElement.classList.add(ok ? "lxright" : "lxwrong"); if (!ok) s.parentElement.insertAdjacentHTML("beforeend", `<span class="small">→ ${rich(d.pairs[+s.dataset.i][1])}</span>`); });
          finish(good === sel.length ? 1 : good / sel.length >= .6 ? .5 : 0, why()); };
        break; }
      case "calc": {
        const go = () => { const v = num($("[data-calc]", box).value); if (isNaN(v)) { toast("Type a number."); return; } const tol = d.tol ?? 0.02, ok = Math.abs(v - d.answer) <= Math.abs(d.answer) * tol + 1e-12;
          $("[data-calc]", box).classList.add(ok ? "lxright" : "lxwrong"); finish(ok ? 1 : 0, `${ok ? "" : `<div>Answer: <b>${esc(String(d.answer))}</b> ${rich(d.unit || "")}</div>`}${why()}`); };
        $("[data-check]", box).onclick = go; box._key = e => { if (e.key === "Enter") { go(); return true; } };
        break; }
      case "predict": case "explain": {
        $("[data-reveal]", box).onclick = () => { const txt = $(".lxta", box).value; $("[data-reveal]", box).disabled = true;
          const keys = (d.keys || []).map(k => `<span class="lxkey ${txt && norm(txt).includes(norm(k)) ? "on" : ""}">${esc(k)}</span>`).join(" ");
          const ans = d.type === "predict" ? `<div class="lxans"><b>Answer:</b> ${rich(d.answer)}</div>` : `<div class="lxans"><b>Model answer:</b> ${rich(d.model)}</div>${keys ? `<div class="small">Key ideas: ${keys}</div>` : ""}`;
          const r = document.createElement("div"); r.className = "lxrate"; r.innerHTML = `${ans}${d.why ? `<div>${rich(d.why)}</div>` : ""}<div class="row" style="gap:6px;margin-top:8px"><span class="small muted">How did you do?</span><button class="btn sm" data-r="1"><kbd>1</kbd> Got it</button><button class="btn sm" data-r=".5"><kbd>2</kbd> Partly</button><button class="btn sm" data-r="0"><kbd>3</kbd> Missed it</button></div>`;
          box.append(r); $$("[data-r]", r).forEach(b => b.onclick = () => { $$("[data-r]", r).forEach(x => x.disabled = true); b.classList.add("primary"); finish(+b.dataset.r, ""); });
          box._key = e => { const v = { 1: "1", 2: ".5", 3: "0" }[e.key]; if (v) { $(`[data-r="${v}"]`, r)?.click(); return true; } }; };
        box._key = e => { if (e.key === "Enter" && e.metaKey) { $("[data-reveal]", box).click(); return true; } };
        break; }
    }
  }

  /* ---------- sessions ---------- */
  // queue entries: { k: deckKey, id, twin?: bool, why?: "retry"|"basics"|"review"|"pre" }
  async function startDeck(key) {
    const d = await deck(key); if (!d) { toast("That lecture isn't available yet."); return; } stashCourse();
    const p = L().decks[key] ||= { at: 0, seen: {} };
    const rest = d.steps.slice(p.at), q = withSlides(rest.map(s => ({ k: key, id: s.id })), d);
    SES = { title: d.title, kind: "deck", key, q, pos: 0, n: 0, right: 0, streak: 0, best: 0, since: 0, pre: p.at === 0 ? (d.pretest || []) : [], start: Date.now(), missed: [] };
    // adaptive pre-check before every lecture (not on practice-exam decks: those are already quizzes)
    const chunks = !d.quiz && realN(rest) >= 6 ? chunkSteps(rest, 7, d) : [];
    if (chunks.length >= 2) { SES.pre = []; SES.chk = { chunks, c: 0, j: 0, asked: 0, run: 0, max: d.checkMax || CHK_MAX, phase: "intro" }; setUI({ mode: "check" }); }
    else if (SES.pre.length) setUI({ mode: "pre", i: 0 }); else setUI({ mode: "run" });
  }

  /* ---------- adaptive pre-check: find out what you already know, then shape the lesson around it ----------
     The lecture is split into topics (by slide section). Each topic gets 1 question (its hardest one), plus a
     second if the first was easy to guess or the topic is big. Right → that topic shrinks to quick-check steps
     (if you miss one, the whole topic is put back). Wrong / "I don't know" → full topic with plain words on.
     3 new topics in a row ends the check early: everything after is taught in full. */
  const GRADE = x => !!x && !["predict", "explain"].includes(x.type);
  const secOf = id => (String(id).match(/-(\d+)[a-z]*$/) || [, id])[1];
  const realN = st => st.filter(s => !s.basic).length;
  const CHK_MAX = 12;
  function chunkSteps(steps, max = 7, d = null) {
    let out = [];
    if (d?.parts?.length) { // the deck says what its topics are: use them
      for (const s of steps) { const pt = partOf(d, s.id), g = out[out.length - 1]; if (g && g.p === pt.p) g.st.push(s); else out.push({ p: pt.p, name: pt.name, st: [s] }); }
      out = out.filter(c => realN(c.st));
    } else {
      const secs = []; for (const s of steps) { const k = secOf(s.id), g = secs[secs.length - 1]; if (g && g.k === k) g.st.push(s); else secs.push({ k, st: [s] }); }
      const target = Math.max(2, Math.ceil(realN(steps) / max)); let cur = null;
      for (const g of secs) { (cur ||= { st: [] }).st.push(...g.st); if (realN(cur.st) >= target) { out.push(cur); cur = null; } }
      if (cur) { if (out.length && realN(cur.st) < target) out[out.length - 1].st.push(...cur.st); else out.push(cur); }
    }
    return out.map(c => {
      const rs = c.st.filter(s => !s.basic), pool = rs.slice().reverse().map(s => GRADE(s.twin) ? { id: s.id, twin: true, x: s.twin } : GRADE(s.do) ? { id: s.id, twin: false, x: s.do } : null).filter(Boolean);
      const p1 = pool[0], p2 = pool[Math.floor(pool.length / 2)] !== p1 ? pool[Math.floor(pool.length / 2)] : pool[1];
      const guessy = p1 && (p1.x.type === "tf" || (p1.x.type === "mcq" && p1.x.o.length <= 3));
      const probes = [p1, (guessy || rs.length >= 4) && p2].filter(Boolean).map(p => ({ id: p.id, twin: p.twin }));
      return { ids: c.st.map(s => s.id), n: c.st.length, name: c.name || rs.slice(0, 2).map(s => s.title).join(" · "), probes, got: [], v: probes.length ? null : "unchecked" };
    });
  }
  const chkLen = K => Math.min(K.max || CHK_MAX, K.chunks.reduce((a, c) => a + c.probes.length, 0));
  function chkAdvance(K) { // move to the next topic that has a question, or finish
    while (K.c < K.chunks.length && K.chunks[K.c].v) K.c++;
    if (K.c >= K.chunks.length || K.asked >= (K.max || CHK_MAX) || K.run >= 3) { K.chunks.forEach(c => { if (!c.v) { c.v = K.run >= 3 ? "new" : "unchecked"; c.skipped = true; } }); K.phase = "result"; }
  }
  function buildLesson(all) {
    const K = SES.chk, q = [];
    for (const ch of K.chunks) {
      if (ch.v === "known" && !all) { const ck = ch.probes.map(p => p.id), skip = ch.ids.filter(id => !ck.includes(id));
        for (const id of ch.ids) { const p = ch.probes.find(x => x.id === id); if (p) q.push({ k: SES.key, id, twin: !p.twin, why: "check", skip }); } }
      else for (const id of ch.ids) q.push(ch.v === "new" && !all ? { k: SES.key, id, plain: true } : { k: SES.key, id });
    }
    SES.q = withSlides(q, window.LECDECKS?.[SES.key]); SES.pos = 0; delete SES.chk;
  }
  const VERD = { known: ["✓", "You know this", "lv-ok"], shaky: ["~", "Partly", "lv-mid"], new: ["✗", "New to you", "lv-new"], unchecked: ["·", "Not checked", "lv-un"] };
  async function checkView(root) {
    if (!window.LECDRAW) await index();
    const K = SES.chk; persist();
    const go = all => { buildLesson(all); setUI({ mode: "run" }); };
    const dots = () => `<div class="lchkdots" aria-hidden="true">${K.chunks.map((c, i) => `<i class="${c.v ? VERD[c.v][2] : i === K.c ? "cur" : ""}"></i>`).join("")}</div>`;
    const exitBtn = `<button class="btn sm ghost" id="lquit">✕ Exit</button>`;
    const bindExit = () => { $("#lquit").onclick = () => { persist(); SES = null; setUI({ mode: "home" }); }; };

    if (K.phase === "intro") {
      root.innerHTML = `<div class="lrun"><div class="ltop">${exitBtn}${badge(courseOf(SES.key))}<span class="small muted">${esc(SES.title)}</span></div>
        <article class="panel lcard lchk"><div class="lkind">Before the lesson</div><h2>⚡ Quick check: what do you already know?</h2>
        <p class="lidea">About <b>${chkLen(K)} questions</b> (≈${Math.max(2, Math.round(chkLen(K) * .35))} min). Then the lesson is rebuilt around your answers.</p>
        <ul class="lchkhow"><li><b>Know a topic?</b> It shrinks to 1–2 quick questions instead of every slide.</li>
          <li><b>Don't know?</b> Press <b>I don't know</b> (or <kbd>?</kbd>). That's a useful answer, not a fail. Guessing makes the lesson skip things you need.</li>
          <li><b>Safety net:</b> miss a quick question later and the full topic comes right back.</li></ul>
        <div class="small muted">Topics in this lecture:</div><ol class="lchktopics">${K.chunks.map(c => `<li>${rich(c.name)} <span class="faint small">(${c.n} steps)</span></li>`).join("")}</ol>
        <div class="lnav"><button class="btn ghost" id="lall">Skip, teach me everything</button><button class="btn primary" id="lnext">▶ Start the check</button></div></article></div>`;
      bindExit();
      $("#lall").onclick = () => { K.chunks.forEach(c => { c.v ||= "unchecked"; }); go(true); };
      $("#lnext").onclick = () => { K.phase = "q"; chkAdvance(K); checkView(root); };
      keyHandler($("#lnext"));
      return;
    }

    if (K.phase === "result") {
      const plan = K.chunks.map((c, i) => { const [ic, lbl, cls] = VERD[c.v];
        const what = c.v === "known" ? `${c.probes.length} quick question${c.probes.length > 1 ? "s" : ""} instead of ${c.n} steps` : c.v === "new" ? `all ${c.n} steps, plain-words explanations on` : `all ${c.n} steps`;
        return `<li class="${cls}"><span class="lvic">${ic}</span><div><b>${rich(c.name)}</b><div class="small"><span class="lvlbl">${lbl}${c.skipped ? " (not asked)" : ""}</span> → ${what}</div></div>${c.v === "known" ? `<button class="btn sm ghost" data-teach="${i}">Teach it anyway</button>` : ""}</li>`; }).join("");
      const lessonN = K.chunks.reduce((a, c) => a + (c.v === "known" ? c.probes.length : c.n), 0), full = K.chunks.reduce((a, c) => a + c.n, 0), nk = K.chunks.filter(c => c.v === "known").length;
      root.innerHTML = `<div class="lrun"><div class="ltop">${exitBtn}${badge(courseOf(SES.key))}<span class="small muted">${esc(SES.title)}</span></div>
        <article class="panel lcard lchk"><div class="lkind">Your lesson plan</div><h2>${nk === K.chunks.length ? "You already know a lot of this 💪" : nk ? "Here's your custom lesson" : "All new: the lesson is built for exactly this"}</h2>
        <p class="lidea"><b>${lessonN} steps</b>${lessonN < full ? ` instead of ${full}` : ""} · about ${Math.max(3, Math.round(lessonN * .4))} min</p>
        <ul class="lplan">${plan}</ul>
        <div class="lnav"><button class="btn ghost" id="lall">Teach me everything anyway</button><button class="btn primary" id="lnext">▶ Start my lesson</button></div></article></div>`;
      bindExit();
      $$("[data-teach]", root).forEach(b => b.onclick = () => { K.chunks[+b.dataset.teach].v = "shaky"; checkView(root); });
      $("#lall").onclick = () => go(true);
      $("#lnext").onclick = () => go(false);
      keyHandler($("#lnext"));
      return;
    }

    // a question
    const ch = K.chunks[K.c], pr = ch.probes[K.j], step = await stepById(SES.key, pr.id);
    if (!step) { ch.v = "unchecked"; chkAdvance(K); return checkView(root); }
    const d = pr.twin && step.twin ? step.twin : step.do, dr = window.LECDRAW?.[step.id];
    root.innerHTML = `<div class="lrun"><div class="ltop">${exitBtn}${badge(courseOf(SES.key))}${dots()}<span class="small mono">${K.asked + 1}/${chkLen(K)}</span></div>
      <article class="panel lcard lchk"><div class="lkind">Quick check · topic ${K.c + 1} of ${K.chunks.length}${K.j ? " · one more to be sure" : ""}</div><h2>${rich(ch.name)}</h2>
        ${dr ? `<figure class="ldraw"><div class="ldsvg" aria-hidden="true"><span class="faint small">Drawing structures…</span></div><figcaption class="small">${rich(step.rxn?.r || "")} <span class="lar">—${rich(step.rxn?.c || "")}→</span> <span class="ldq">?</span></figcaption></figure>`
        : step.rxn ? `<div class="lrx"><b>${rich(step.rxn.r)}</b> <span class="lar">—<span class="ldc">${hideC ? "?" : rich(step.rxn.c)}</span>→</span> <b class="ldq">?</b></div>` : ""}
        <div class="lx">${doHtml(d)}</div><div class="lxfb" role="status"></div>
        <div class="lnav"><button class="btn ghost" id="lidk">🤷 I don't know <kbd>?</kbd></button><button class="btn sm ghost" id="lstop">Stop checking, start the lesson</button><button class="btn primary" id="lnext" disabled>Next →</button></div>
      </article></div>`;
    bindExit();
    const fig = $(".ldraw", root); if (fig) drawInto(fig, dr, step, true);
    const box = $(".lx", root); let done = false;
    const answer = (score, html) => {
      if (done) return; done = true; $("#lidk").disabled = true;
      ch.got.push(score >= 1 ? 1 : 0); K.asked++; tagUpdate(step.tags, score); logToday();
      if (score >= 1 && K.j === 0 && ch.probes[1]) K.j = 1;
      else { ch.v = score >= 1 ? (ch.got.every(Boolean) ? "known" : "shaky") : ch.got[0] ? "shaky" : "new"; K.run = ch.v === "new" ? K.run + 1 : 0; K.c++; K.j = 0; chkAdvance(K); }
      const msg = score >= 1 ? (K.j ? "✓ Right. One more on this topic to make sure it wasn't a lucky guess." : "✓ You know this. It'll be shortened in your lesson.") : "No problem: this topic stays in your lesson, explained step by step.";
      $(".lxfb", root).innerHTML = `<div class="lfb ${score >= 1 ? "ok" : "no"}"><b>${msg}</b> ${html || ""}${K.run === 3 && K.phase === "result" ? `<div class="small muted">Three new topics in a row, so I'll stop quizzing you and just teach the rest.</div>` : ""}</div>`;
      if (G()) { award(1); if (!calm(SES.key)) sfx(score >= 1 ? "right" : "wrong"); }
      persist(); const nx = $("#lnext"); nx.disabled = false; nx.focus();
    };
    bindDo(box, d, answer);
    $("#lidk").onclick = () => { box.querySelectorAll("button,input,select,textarea").forEach(x => x.disabled = true);
      if (d.type === "mcq" || d.type === "tf") { const right = d.type === "tf" ? (d.a ? 1 : 0) : d.a; $$(".lxo", box).forEach(x => { if (+x.dataset.k === right) x.classList.add("lxright"); }); }
      answer(0, d.why ? `<div>${rich(d.why)}</div>` : ""); };
    $("#lstop").onclick = () => { K.chunks.forEach(c => { if (!c.v) { c.v = "unchecked"; c.skipped = true; } }); K.phase = "result"; checkView(root); };
    $("#lnext").onclick = () => { checkView(root); $("#main").scrollTop = 0; };
    const k0 = box._key; box._key = e => { if (e.key === "?" && !done) { $("#lidk").click(); return true; } return k0?.(e); };
    keyHandler(box);
  }
  async function startGrind(focusTag) {
    stashCourse(); const idx = await index(), l = L(), q = [];
    if (focusTag) { // weak-spot drill: basics for this tag, then every step with this tag from loaded/indexed decks
      for (const [k, id] of (idx.basics[focusTag] || []).slice(0, 4)) q.push({ k, id, why: "basics" });
      for (const [id, v] of Object.entries(l.items)) { const s = await stepById(v.k, id).catch(() => null); if (s?.tags?.includes(focusTag)) q.push({ k: v.k, id, twin: !!s.twin, why: "review" }); if (q.length > 16) break; }
    } else {
      // focus course first: its due reviews, its weak spots, its next new lecture
      const fc = S().focus, inF = k => !fc || fc === "all" || courseOf(k) === fc, byF = (a, b) => inF(b) - inF(a);
      for (const [id, v] of dueItems().sort((a, b) => byF(a[1].k, b[1].k)).slice(0, 10)) q.push({ k: v.k, id, twin: Math.random() < .5, why: "review" });
      const tagIn = t => (idx.basics[t] || []).some(([k]) => inF(k));
      const weakTags = Object.entries(l.tags).filter(([, r]) => r.p < .45).sort((a, b) => (tagIn(b[0]) - tagIn(a[0])) || a[1].p - b[1].p).slice(0, 2).map(x => x[0]);
      for (const t of weakTags) for (const [k, id] of (idx.basics[t] || []).slice(0, 2)) q.push({ k, id, why: "basics" });
      const ordered = idx.decks.slice().sort((a, b) => (inF(b.key) - inF(a.key)) || 0);
      const cur = Object.entries(l.decks).filter(([k, v]) => !v.done && inF(k)).sort((a, b) => (b[1].last || 0) - (a[1].last || 0))[0]?.[0] || ordered.find(x => !l.decks[x.key]?.done)?.key;
      if (cur) { const d = await deck(cur), at = l.decks[cur]?.at || 0; d.steps.slice(at, at + 10).forEach(s => q.push({ k: cur, id: s.id, why: "new" })); }
      // interleave reviews among new material (Rohrer & Taylor 2007)
      const rev = shuffle(q.filter(x => x.why !== "new")), nw = q.filter(x => x.why === "new"); q.length = 0;
      while (rev.length || nw.length) { if (nw.length) q.push(nw.shift()); if (rev.length) q.push(rev.shift()); }
    }
    if (!q.length) { toast(focusTag ? "Nothing to drill for that yet: do a lecture that covers it first." : "Nothing due. Start a lecture and it'll fill up."); return; }
    SES = { title: focusTag ? "Weak-spot drill: " + focusTag.replace(/-/g, " ") : "Daily grind", kind: "grind", q, pos: 0, n: 0, right: 0, streak: 0, best: 0, since: 0, pre: [], start: Date.now(), missed: [] };
    setUI({ mode: "run" });
  }

  /* ---------- views ---------- */
  const sprint = window._lecSprint ||= { end: 0, t: null };
  const sprintLeft = () => { const r = sprint.end - Date.now(); return r > 0 ? `${Math.floor(r / MIN)}:${String(Math.floor(r / 1000) % 60).padStart(2, "0")}` : ""; };
  const topbar = () => `<div class="lbar" role="toolbar" aria-label="Focus tools">
    <button class="btn sm ${sprint.end > Date.now() ? "primary" : ""}" id="lspr">${sprint.end > Date.now() ? "⏱ " + sprintLeft() + " · stop" : "⏱ Focus sprint"}</button>
    <select id="lsprlen" aria-label="Sprint length">${[5, 10, 15, 25].map(m => `<option value="${m}" ${S().sprint === m ? "selected" : ""}>${m} min</option>`).join("")}</select>
    <label class="small">Break every <select id="lbrk">${[5, 8, 12, 20, 0].map(n => `<option value="${n}" ${S().breakEvery === n ? "selected" : ""}>${n || "never"}</option>`).join("")}</select> steps</label>
    <label class="small">Basics support <select id="lsup">${[["auto", "adaptive"], ["high", "always on"], ["low", "minimal"]].map(([v, t]) => `<option value="${v}" ${S().support === v ? "selected" : ""}>${t}</option>`).join("")}</select></label>
    <label class="small">Slide pictures <select id="lpics">${[["auto", "on for 14C/14D"], ["on", "always"], ["off", "off"]].map(([v, t]) => `<option value="${v}" ${S().pics === v ? "selected" : ""}>${t}</option>`).join("")}</select></label>
    <label class="small">Sketchpad <select id="lskset">${[["auto", "auto in 14C/14D"], ["on", "always open"], ["off", "only when I ask"]].map(([v, t]) => `<option value="${v}" ${S().sketch === v ? "selected" : ""}>${t}</option>`).join("")}</select></label>
    <button class="btn sm ghost" id="lpt">🧪 Periodic table</button><button class="btn sm ghost" id="larc">🎮 Arcade</button></div>`;

  VIEWS.lectures = () => {
    const head = `<div class="head"><div><h1>Chem Lectures</h1><div class="sub">Every slide from your chem courses, one idea at a time.</div></div></div>${topbar()}`;
    return head + `<div id="lroot"><div class="panel muted">Loading…</div></div>`;
  };
  BIND.lectures = async () => {
    bindTools();
    const root = $("#lroot");
    if (!triedResume) { triedResume = true; if (!SES && UI.mode === "home" && restore()) toast("Picked up right where you left off."); }
    if (["pre", "check", "run", "end", "recall"].includes(UI.mode) && !SES) UI = { mode: "home" }; const m = UI.mode;
    if (m === "home") return homeView(root);
    if (m === "arcade") return arcadeView(root);
    if (m === "notes") return notesView(root);
    if (m === "pre") return preView(root);
    if (m === "check") return SES.chk ? checkView(root) : runView(root);
    if (m === "run") return runView(root);
    if (m === "end") return endView(root);
    if (m === "recall") return recallView(root);
  };

  async function homeView(root) {
    const idx = await index(), l = L(), due = dueItems().length;
    const weakT = Object.entries(l.tags).filter(([, r]) => r.n >= 2).sort((a, b) => a[1].p - b[1].p).slice(0, 6);
    const streakDays = (() => { let n = 0; for (let d = new Date(); l.days[dayKey(d.getTime())]; d.setDate(d.getDate() - 1)) n++; return n; })();
    const byCourse = {}; idx.decks.forEach(d => (byCourse[d.course] ||= []).push(d));
    const fc = S().focus, hasF = fc && fc !== "all" && byCourse[fc];
    const card = d => { const p = l.decks[d.key], pct = p ? Math.round(100 * Math.min(1, (p.at || 0) / d.n)) : 0, dr = Object.keys(window.LECDRAW || {}).filter(id => id.startsWith(d.key + "-")).length;
      return `<div class="ldeckw"><button class="ldeck ${d.course === fc ? "lfoc" : ""}" data-deck="${esc(d.key)}"><span class="ldtop">${badge(d.course)}<span class="faint small">Lecture ${d.order}</span></span><b>${esc(d.title)}</b><span class="faint small">${d.n} steps · ~${Math.max(5, Math.round(d.n * .4))} min${d.basics ? ` · ${d.basics} basics` : ""}${dr ? ` · ${dr} drawn reactions` : ""}</span><span class="lprog"><span style="width:${pct}%"></span></span><span class="small ldstat">${p?.done ? "✓ Done, review keeps it fresh" : pct ? `Continue (${pct}%)` : "Start"}</span></button>${isQuizDeck(d) ? "" : `<div class="ldeckacts"><button class="btn sm ghost llessb" data-lesson="${esc(d.key)}" title="The step-by-step lesson with questions (the old view)">Lesson view</button><button class="btn lnotesb" data-notes="${esc(d.key)}" title="Read and copy detailed notes, one slide per screen">📒 Notes${(() => { const nd = Object.keys(l.notesDone?.[d.key] || {}).length; return nd ? ` <span class="faint small">(✓ ${nd} copied)</span>` : ""; })()}</button></div>`}</div>`; };
    const section = c => `<h2 class="lch">${badge(c)} Chem ${c} <span class="muted small">${COURSES[c]}</span>${c === fc ? ` <span class="lchip hot">★ Your focus</span>` : ""}</h2><div class="ldecks">${byCourse[c].sort((a, b) => a.order - b.order).map(card).join("")}</div>`;
    const others = Object.keys(COURSES).filter(c => byCourse[c] && !(hasF && c === fc));
    const sv = !SES && l.ses?.ses?.q ? l.ses : null;
    const resume = sv ? `<div class="panel lresume"><div><b>Resume “${esc(sv.ses.title)}”</b><div class="muted small">${sv.ui?.mode === "check" ? "Saved during the quick check before the lesson" : `Saved at step ${Math.min(sv.ses.q.length, (sv.ses.answered === sv.ses.pos ? 1 : 0) + sv.ses.pos + 1)} of ${sv.ses.q.length}`} ·${new Date(sv.at).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}</div></div><div class="row" style="gap:6px"><button class="btn ghost sm" id="lresx">Discard</button><button class="btn primary" id="lres">▶ Resume</button></div></div>` : "";
    const nDue = dueCards(null).length;
    const learnCard = byCourse["14D"] ? `<div class="panel llearn14"><div><h2 style="margin:0 0 4px">📇 Chem 14D: learn with flashcards</h2><p class="muted" style="margin:0">Flashcards first, slide by slide (5 new cards at a time). When you know all the cards of a slide, its practice questions come. Exam 2 lectures come first.</p></div>
      <div class="llearnbtns"><button class="btn primary lbig" id="lthink">🧠 Exam Practice: How to Think (98 problems)</button><button class="btn primary lbig" id="lhour">⚡ 1-hour Exam 2 summary</button><button class="btn lbig" id="lskim">👀 Quick run-through (no stops)</button><button class="btn primary lbig" id="llearn14">📇 Learn 14D (cards first)</button><button class="btn lbig" id="lreview" ${nDue ? "" : "disabled"}>🔁 Review due cards (${nDue} due)</button></div></div>` : "";
    const courseCard = byCourse["14D"] ? `<div class="panel lcourse14"><div><h3 style="margin:0 0 4px">🎓 Chem 14D adaptive course (questions only)</h3><p class="muted small" style="margin:0">Starts with exam-level questions from all of 14D. Every miss goes down a level (14D basics → 14C → 14A) with a picture, then climbs back up. A video comes only when you press “I don't know where to start”. Mastered questions are skipped. 20 questions per round.</p></div>${(() => { const c = savedCourse("14D"); return c ? `<div style="display:flex;flex-direction:column;gap:6px;align-items:flex-end"><button class="btn" data-course="14D">▶ Continue the course (step ${c.ses.pos + 1} of ${c.ses.q.length})</button><button class="btn sm ghost" data-course="14D" data-fresh="1">Start a fresh course instead</button></div>` : `<button class="btn" data-course="14D">▶ Start the adaptive course</button>`; })()}</div>` : "";
    root.innerHTML = resume + learnCard + courseCard + `<div class="lhero panel"><div><h2>Sit down and grind</h2><p class="muted" style="margin:0">A mixed session tuned to you: ${due} review${due === 1 ? "" : "s"} due, your weak spots, then new material${hasF ? ` from <b>Chem ${esc(fc)}</b>` : ""}. About 15 minutes.</p>
      <label class="small lfocsel">Focus on <select id="lfocus">${[["all", "all courses"], ...Object.keys(COURSES).filter(c => byCourse[c]).map(c => [c, `Chem ${c} · ${COURSES[c]}`])].map(([v, t]) => `<option value="${v}" ${fc === v ? "selected" : ""}>${t}</option>`).join("")}</select></label></div>
      <button class="btn primary lbig" id="lgrind">▶ Start grinding${hasF ? ` ${esc(fc)}` : ""}</button></div>
      <div class="lstats"><div><b>${streakDays}</b><span>day streak</span></div><div><b>${Object.values(l.items).length}</b><span>steps learned</span></div><div><b>${due}</b><span>due now</span></div><div><b>${Object.values(l.decks).filter(d => d.done).length}/${idx.decks.length}</b><span>lectures done</span></div></div>
      ${weakT.length ? `<div class="panel"><h3 style="margin-top:0">Weak spots</h3><p class="muted small">Your lowest-mastery concepts. A drill rebuilds the basics first, then retests.</p><div class="lweak">${weakT.map(([t, r]) => `<button class="btn sm" data-drill="${esc(t)}">${esc(t.replace(/-/g, " "))} <span class="lmast" style="--p:${Math.round(r.p * 100)}%">${Math.round(r.p * 100)}%</span></button>`).join("")}</div></div>` : ""}
      ${!idx.decks.length ? `<div class="panel muted">No lectures installed yet.</div>`
        : hasF ? `<div class="lfocwrap">${section(fc)}</div><details class="lother" ${S().otherOpen ? "open" : ""}><summary><b>Other courses</b> <span class="muted small">${others.map(c => "Chem " + c).join(", ")}</span></summary>${others.map(section).join("")}</details>`
        : others.map(section).join("")}
      <details class="panel lwhy"><summary><b>Why it's built this way</b> (the research behind it)</summary>${PEDAGOGY}</details>`;
    $("#lgrind").onclick = () => startGrind();
    $$("[data-course]", root).forEach(b => b.onclick = () => startCourse(b.dataset.course, !!b.dataset.fresh));
    $("#lres")?.addEventListener("click", () => { if (restore()) render(); });
    $("#lresx")?.addEventListener("click", () => { dropSaved(); homeView(root); });
    $("#lfocus").onchange = e => { S().focus = e.target.value; save(); homeView(root); };
    $(".lother", root)?.addEventListener("toggle", e => { S().otherOpen = e.target.open; save(); });
    // a lecture with a cards file starts the flashcards-first Learn session; the old lesson stays under "Lesson view"
    $$("[data-deck]", root).forEach(b => b.onclick = async () => { const k = b.dataset.deck, d = idx.decks.find(x => x.key === k); if (!isQuizDeck(d || { key: k }) && await loadCards(k)) startLearn([k], `Learn: ${d?.title || k}`); else startDeck(k); });
    $$("[data-lesson]", root).forEach(b => b.onclick = () => startDeck(b.dataset.lesson));
    $("#llearn14")?.addEventListener("click", async () => startLearn(await learnOrder("14D"), "Learn Chem 14D (cards first)"));
    $("#lskim")?.addEventListener("click", () => startSkim(["m2_hour"], "👀 Quick run-through: Exam 2 summary"));
    $("#lthink")?.addEventListener("click", () => startDeck("p-4_think"));
    $("#lhour")?.addEventListener("click", async () => { if (await loadCards("m2_hour")) startLearn(["m2_hour"], "⚡ 1-hour Exam 2 summary"); });
    $("#lreview")?.addEventListener("click", () => startReview());
    // show which lectures have flashcards (14D and the focus course; other files are only asked for when clicked)
    (async () => { for (const d of idx.decks.filter(x => (x.course === "14D" || x.course === fc) && !isQuizDeck(x))) { const C = await loadCards(d.key); if (!C || !document.body.contains(root)) continue;
      const btn = $(`.ldeck[data-deck="${CSS.escape(d.key)}"]`, root), st = deckCardStats(d.key), lp = l.learn?.[d.key]; if (!btn || !st.n) continue;
      btn.classList.add("lhascards"); $(".ldstat", btn).textContent = `📇 ${lp ? "Continue learning" : "Learn"} · ${st.m} of ${st.n} cards mastered`; } })();
    $$("[data-notes]", root).forEach(b => b.onclick = () => openNotes(b.dataset.notes, 0, "home"));
    $$("[data-drill]", root).forEach(b => b.onclick = () => startGrind(b.dataset.drill));
  }

  function preView(root) {
    const d = SES.pre[UI.i];
    root.innerHTML = `<div class="panel lcard"><div class="lkind">Warm-up guess ${UI.i + 1}/${SES.pre.length}</div><p class="muted small">Guess before the lesson. Getting it wrong is fine and actually helps you remember the answer later.</p><div class="lx">${doHtml(d)}</div><div class="lxfb" role="status"></div><div class="lnav"><button class="btn ghost" id="lskip">Skip warm-up</button><button class="btn primary" id="lnext" disabled>Next →</button></div></div>`;
    persist();
    const box = $(".lx", root); bindDo(box, d, (sc, html) => { $(".lxfb", root).innerHTML = `<div class="lfb ${sc >= 1 ? "ok" : "no"}">${sc >= 1 ? "Nice guess!" : "Good, now you'll notice it in the lesson."} ${html}</div>`; $("#lnext").disabled = false; $("#lnext").focus(); });
    keyHandler(box);
    $("#lnext").onclick = () => UI.i + 1 < SES.pre.length ? setUI({ mode: "pre", i: UI.i + 1 }) : setUI({ mode: "run" });
    $("#lskip").onclick = () => setUI({ mode: "run" });
  }

  async function runView(root) {
    if (!window.LECDRAW) await index(); // a resumed session can open straight into a step: make sure drawings are loaded
    if (SES.kind === "cards") { SES.cs ||= {};
      if (SES.pos >= SES.q.length && await learnRefill()) return runView(root);
      const e0 = SES.q[SES.pos];
      if (e0?.why === "card") return cardView(root, e0);
      // a retry waits until the cards it depends on are mastered again
      if (e0?.gate?.some(id => !SES.cs[id]?.m)) { const last = SES.q.reduce((a, x, j) => j > SES.pos && x.why === "card" && e0.gate.includes(x.c) ? j : a, -1);
        if (last > SES.pos) { SES.q.splice(SES.pos, 1); SES.q.splice(last, 0, e0); return runView(root); } delete e0.gate; } }
    if (SES.pos >= SES.q.length) { const d = SES.kind === "deck" ? await deck(SES.key) : null; return setUI({ mode: d?.recall ? "recall" : "end" }); }
    const e = SES.q[SES.pos], step = await stepById(e.k, e.id);
    if (!step) { SES.pos++; return runView(root); }
    await loadSolve(e.k);
    persist();
    if (e.why === "slide" || (e.read && e.why === "read")) { if (e.read && !e.g) { e.g = slideKey(step); } await slideView(root, e, () => runView(root)); return; }
    if (e.why === "video") { // course loop: watch a video on the topic you missed (it pauses to quiz you), then questions
      const pct0 = Math.round(100 * SES.pos / SES.q.length);
      root.innerHTML = `<div class="lrun"><div class="ltop"><button class="btn sm ghost" id="lquit">✕ Exit</button>${badge(courseOf(e.k))}<span class="lprog big"><span style="width:${pct0}%"></span></span><span class="small mono">${SES.pos + 1}/${SES.q.length}</span></div>
        <article class="panel lcard"><div class="lkind">Watch <span class="lchip basics">🎬 A video on what you missed</span></div><h2>${rich(e.vid[0])}</h2>
        <p class="lidea">This explains the idea behind “${rich(e.back || step.title)}”. The video stops at checkpoints and asks you about what was just said. After the video: a few questions on this topic, then the original question again.</p>
        <div class="lvids lvhost" data-tags="${esc((e.tags || []).join(","))}"></div>
        <div class="lnav"><span class="faint small">Not clicking? The next question will use a different explanation.</span><button class="btn primary" id="lnext">✓ I watched it: quiz me →</button></div></article></div>`;
      playVideo($(".lvhost", root), e.vid[1], e.vid[0], e.tags);
      $("#lquit").onclick = () => { persist(); SES = null; setUI({ mode: "home" }); };
      $("#lnext").onclick = () => { document.querySelectorAll(".lvplay").forEach(x => { clearInterval(x._t); x.remove(); }); SES.pos++; persist(); runView(root); $("#main").scrollTop = 0; };
      return;
    }
    const doObj = e.twin && step.twin ? step.twin : step.do, sup = S().support, showPlain = step.plain && (sup === "high" || (sup === "auto" && (weak(step.tags) || !!e.plain || !!window.LECDECKS?.[e.k]?.explain)));
    // the part schedule belongs to working through a deck in order; in the mixed course it would be wrong (and trigger part breaks at random)
    const D0 = window.LECDECKS?.[e.k], pt = SES.kind === "deck" ? partOf(D0, step.id) : null, isCalm = calm(e.k);
    // visual schedule (structured teaching): every part as a chip, done / now / next, so nothing is a surprise
    const sched = pt ? `<ol class="lsched" aria-label="Lecture schedule">${D0.parts.map(([, nm], j) => `<li class="${j < pt.p ? "done" : j === pt.p ? "now" : ""}" title="${esc(nm)}">${j < pt.p ? "✓" : j + 1}</li>`).join("")}</ol>` : "";
    const partLine = pt ? `${sched}<div class="lpart"><b>Part ${pt.p + 1} of ${pt.n}:</b> ${esc(pt.name)} <span class="faint">· step ${pt.at} of ${pt.len}${pt.at === pt.len && pt.p + 1 < pt.n ? ` · next: Part ${pt.p + 2}, ${esc(D0.parts[pt.p + 1][1])}` : ""}</span></div>`
      : e.why === "gap" && D0?.parts ? `<div class="lpart lpgap"><b>Foundation drill</b> <span class="faint">· then the question “${esc(e.back || "")}” comes back</span></div>` : "";
    const tagLine = e.read ? `<span class="lchip basics">📖 Content: read first</span>` : e.why === "ladder" ? `<span class="lchip basics">🪜 More basic: Chem ${esc(courseOf(e.k))}${e.depth > 1 ? ` · level ${e.depth} down` : ""}</span>` : e.why === "gap" ? `<span class="lchip basics">🧱 Fixing a foundation</span>` : e.why === "check" ? `<span class="lchip hot">⚡ Quick check: you knew this topic</span>` : e.why === "retry" ? `<span class="lchip retry">↻ Second try, a different angle</span>` : e.why === "basics" ? `<span class="lchip basics">🧱 Foundation refresher</span>` : e.why === "review" ? `<span class="lchip">🔁 Review</span>` : e.why === "practice" ? `<span class="lchip basics">✏️ Practice: you mastered this slide's cards</span>` : step.basic ? `<span class="lchip basics">🧱 Basics</span>` : "";
    const kindLbl = { concept: "Idea", worked: "Worked example", faded: "Your turn (with help)", practice: "Practice", basics: "Basics" }[step.kind] || "Idea";
    const pct = Math.round(100 * SES.pos / SES.q.length), course = courseOf(e.k);
    // practice-problem decks, and every exam-level question in the course: the title, key idea, worked steps and product would give the answer away, so they show after answering
    const quiz = !step.basic && !e.read && (!!window.LECDECKS?.[e.k]?.quiz || ((SES.kind === "course" || SES.kind === "cards") && !["gap", "ladder", "basics"].includes(e.why)));
    const dr = window.LECDRAW?.[step.id];
    // slides can contain the answer: on practice questions and in course mode the slide stays hidden until you answer
    const slideLater = !e.read && (SES.kind === "course" || SES.kind === "cards" || ["practice", "faded"].includes(step.kind) || quiz);
    const hideP = !!dr && (doObj.type === "predict" || dr.hide || quiz);
    // "which reagents?" questions: the conditions over the arrow ARE the answer, so they stay hidden too
    const sq = x => strip(String(x || "")).toLowerCase().replace(/[\s,;.]/g, ""), ansT = doObj.type === "mcq" ? sq(optText(doObj.o[doObj.a])) : "";
    const hideC = quiz && !!step.rxn?.c && ansT.length >= 4 && (sq(step.rxn.c).includes(ansT) || ansT.includes(sq(step.rxn.c)));
    const pics = !slideLater && (SES.pics ?? (S().pics === "on" || (S().pics === "auto" && VISUAL(course))));
    const skOpen = S().sketch === "on" || (S().sketch === "auto" && VISUAL(course) && (["predict", "explain"].includes(doObj.type) || step.kind === "practice" || step.kind === "faded"));
    root.innerHTML = `<div class="lrun"><div class="ltop"><button class="btn sm ghost" id="lquit">✕ Exit</button>${badge(course)}<span class="lprog big"><span style="width:${pct}%"></span></span><span class="small mono">${SES.pos + 1}/${SES.q.length}</span>${SES.streak > 1 ? `<span class="lchip hot">🔥 ${SES.streak}</span>` : ""}</div>
      <article class="panel lcard">${partLine}<div class="lkind">${kindLbl} ${tagLine}</div><h2 class="ltitle">${quiz ? `Question <span class="faint small">(${esc(courseOf(e.k))})</span>` : rich(step.title)}</h2>
        ${quiz ? `<p class="faint small lqnote">Answer first. The key idea shows up after.</p>` : ""}<p class="lidea" ${quiz ? "hidden" : ""}>${quiz ? "<b>Key idea:</b> " : ""}${rich(step.idea)}</p>
        ${dr ? `<figure class="ldraw"><div class="ldsvg" aria-hidden="true"><span class="faint small">Drawing structures…</span></div><figcaption class="small">${rich(step.rxn?.r || "")} <span class="lar">—<span class="ldc">${hideC ? "?" : rich(step.rxn?.c || "")}</span>→</span> <span class="ldp" ${hideP ? "hidden" : ""}>${rich(step.rxn?.p || "")}</span>${hideP ? `<span class="ldq">? <i class="faint">(predict it, then reveal)</i></span>` : ""}</figcaption></figure>`
        : step.rxn ? `<div class="lrx"><b>${rich(step.rxn.r)}</b> <span class="lar">—<span class="ldc">${hideC ? "?" : rich(step.rxn.c)}</span>→</span> <b class="ldp" ${quiz ? "hidden" : ""}>${rich(step.rxn.p)}</b>${quiz ? `<b class="ldq">?</b>` : ""}</div>` : ""}
        ${step.steps?.length ? `<ol class="lws" ${quiz ? "hidden" : ""}>${step.steps.map((s, i) => `<li ${i && !quiz ? "hidden" : ""}>${rich(s)}</li>`).join("")}</ol>${step.steps.length > 1 && !quiz ? `<button class="btn sm" id="lwsn">Show next step (1/${step.steps.length})</button>` : ""}` : ""}
        ${step.plain ? `<div class="lplain" ${showPlain && !quiz ? "" : "hidden"}><b>In plain words:</b> ${rich(step.plain)}</div>` : ""}
        <div class="lhelp">${step.plain && !showPlain && !quiz ? `<button class="btn sm ghost" id="lsimp">🪄 Explain simpler</button>` : ""}${step.hint ? `<button class="btn sm ghost" id="lhint">💡 Hint</button>` : ""}${step.slide ? `<button class="btn sm ghost" id="lslide" aria-expanded="${pics}" ${slideLater ? "hidden" : ""}>🖼 ${pics ? "Hide" : "Show"} slide picture</button>` : ""}<button class="btn sm ghost" id="lsk" aria-expanded="${skOpen}">✏️ ${skOpen ? "Hide sketchpad" : "Sketch it"}</button><button class="btn sm ghost" id="lpt2">🧪 Periodic table</button></div>
        <div class="lhintbox" hidden>${rich(step.hint || "")}</div>
        ${!quiz ? mechHtml(mechFor(step, doObj), !!e.read) : ""}
        ${step.more ? `<details class="lmore" ${quiz ? "hidden" : ""}><summary>🔍 Explain every detail (slowly)</summary><div>${rich(step.more)}</div></details>` : ""}
        ${vidsOpt(step)}
        ${step.slide ? `<button class="lslidebtn" ${pics ? "" : "hidden"} title="Click to enlarge"><img class="lslide" src="${BASE}slides/${esc(step.slide)}" alt="Original lecture slide" loading="lazy"></button>` : ""}
        <div class="lskhost" ${skOpen ? "" : "hidden"}></div>
        ${e.read ? `<div class="lremedy">📖 <b>Read this one.</b> No question on this screen. Take notes if you want, then press Next.</div>` : `<div class="lx">${doHtml(doObj)}</div>`}<div class="lxfb" role="status"></div>
        <div class="lnav"><span class="faint small">${esc(SES.title)}</span>${["predict", "explain"].includes(doObj.type) ? "" : `<button class="btn ghost lunsure" id="lunsure" aria-pressed="false" title="Mark this before you answer: even if you get it right, you'll get extra help">🤔 Not sure <kbd>?</kbd></button><button class="btn ghost llost" id="llost" title="Skip guessing: get the answer explained from the start, a video, and easier questions first">🆘 I don't know where to start</button>`}<button class="btn primary" id="lnext" disabled>Next →</button></div>
      </article></div>`;
    // second try: the reasoning from last time comes first (open when this is a new version of the question; tap-to-open when it's the same question)
    if (e.why === "retry" && !e.read) { const c = solveFor(step.id, "do"), tw = doObj === step.twin;
      if (c) $(".lx", root)?.insertAdjacentHTML("beforebegin", solveHtml(c, tw, tw ? "Last time's reasoning. Read it, then try this new version." : "Want last time's reasoning first? (tap to open)")); }
    let hint = false;
    $("#lwsn")?.addEventListener("click", ev => { const hid = $$(".lws li[hidden]", root); hid[0].hidden = false; const n = step.steps.length - hid.length + 1; if (hid.length === 1) ev.target.remove(); else ev.target.textContent = `Show next step (${n}/${step.steps.length})`; });
    $("#lsimp")?.addEventListener("click", ev => { $(".lplain", root).hidden = false; ev.target.remove(); });
    $("#lhint")?.addEventListener("click", ev => { $(".lhintbox", root).hidden = false; hint = true; ev.target.remove(); });
    $("#lslide")?.addEventListener("click", ev => { const im = $(".lslidebtn", root); im.hidden = !im.hidden; SES.pics = !im.hidden; ev.target.setAttribute("aria-expanded", !im.hidden); ev.target.textContent = `🖼 ${im.hidden ? "Show" : "Hide"} slide picture`; });
    $(".lslidebtn", root)?.addEventListener("click", () => zoomSlide(BASE + "slides/" + step.slide));
    $("#lpt2").onclick = ptable;
    const skHost = $(".lskhost", root); if (skOpen) sketchpad(skHost);
    $("#lsk").onclick = ev => { skHost.hidden = !skHost.hidden; if (!skHost.hidden && !skHost.firstChild) sketchpad(skHost); ev.target.setAttribute("aria-expanded", !skHost.hidden); ev.target.textContent = skHost.hidden ? "✏️ Sketch it" : "✏️ Hide sketchpad"; };
    const fig = $(".ldraw", root); if (fig) drawInto(fig, dr, step, hideP, hideC);
    let shown = !hideP && !hideC; const revealDraw = () => {
      if (hideC) $$(".ldc", root).forEach(x => x.innerHTML = rich(step.rxn.c));
      if (quiz) { const li = $(".lidea", root); if (li) li.hidden = false; $(".lqnote", root)?.remove(); $(".ltitle", root).innerHTML = rich(step.title);
        const ws = $(".lws", root); if (ws) { ws.hidden = false; $$("li", ws).forEach(x => x.hidden = false); } const mo = $(".lmore", root); if (mo) mo.hidden = false; const rx = $(".lrx", root); if (rx) { $(".ldp", rx).hidden = false; $(".ldq", rx)?.remove(); } }
      if (shown || !fig) return; shown = true; drawInto(fig, dr, step, false, false); $(".ldp", fig).hidden = false; $(".ldq", fig)?.remove(); };
    $("#lquit").onclick = () => { persist(); SES = null; setUI({ mode: "home" }); };
    if (e.read) { $("#lunsure", root)?.remove(); const nx = $("#lnext"); nx.disabled = false; nx.focus(); SES.seen ||= {}; SES.seen[step.id] = 1;
      nx.onclick = () => { SES.pos++; persist(); runView(root); $("#main").scrollTop = 0; }; keyHandler(nx); return; }
    const box = $(".lx", root);
    const uns = $("#lunsure", root); if (uns) uns.onclick = () => { const on = uns.getAttribute("aria-pressed") !== "true"; uns.setAttribute("aria-pressed", on); uns.classList.toggle("on", on); };
    let answerFn; bindDo(box, doObj, answerFn = async (score, html, det) => {
      $("#llost", root)?.setAttribute("disabled", ""); const lost = !!det?.lost;
      if (uns) uns.disabled = true;
      // "Not sure" + right answer = a lucky or shaky right: treat it as needing help (explanation, drill, comes back later)
      const lucky = uns?.getAttribute("aria-pressed") === "true" && score >= 1; if (lucky) score = 0.5;
      if (hint && score >= 1) score = 0.75;
      revealDraw(); if (slideLater && step.slide) { $("#lslide", root)?.removeAttribute("hidden"); }
      const ok = score >= .75; SES.n++; if (ok) { SES.right++; SES.streak++; SES.best = Math.max(SES.best, SES.streak); } else { SES.streak = 0; SES.missed.push(e); }
      tagUpdate(step.tags, score); if (!step.basic || e.why) schedule(step.id, e.k, score); logToday();
      const p = L().decks[e.k] ||= { at: 0, seen: {} }; p.last = Date.now();
      if (SES.kind === "deck" && (!e.why || e.why === "check")) { const d = await deck(e.k), at = d.steps.findIndex(s => s.id === step.id) + 1; p.at = Math.max(p.at || 0, at); if (p.at >= d.steps.length) p.done = true; }
      // adaptive: wrong → reteach now, retry later with the twin; weak foundations → pull in a basics step
      let extra = "";
      if (!ok) {
        if (step.remedy) extra += `<div class="lremedy"><b>Let's fix the foundation:</b> ${rich(step.remedy)}</div>`;
        if (step.plain && $(".lplain", root)?.hidden) extra += `<div class="lremedy"><b>In plain words:</b> ${rich(step.plain)}</div>`;
        // every wrong answer: a picture; a video (step's own, or the topic's) only inside a closed, optional box
        const right = doObj.type === "mcq" && isSmi(doObj.o[doObj.a]) ? doObj.o[doObj.a] : null;
        const vlist = step.video?.length ? step.video : (window.LECHELP?.vids(step.tags) || []);
        extra += `<div class="lhx"><div class="lhx-h">📷 Picture</div>${right ? `<div class="lhx-right"><span class="small"><b>The correct answer:</b></span> ${optHtml(right)}</div>` : ""}
          ${fig ? `<div class="small">The full reaction is drawn above. Look at what changed from left to right.</div>` : step.slide ? `<img class="lhx-slide" src="${BASE}slides/${esc(step.slide)}" alt="Lecture slide for this idea">` : ""}<div class="lhx-pic"></div>
          ${vlist.length ? vidsOpt({ video: vlist, tags: step.tags }, "🎬 Prefer a video? (optional, plays here in the app)") : ""}${fcHtml(cardsFor(step.tags, 1))}</div>`;
        if (SES.kind === "cards") extra += await cardsMiss(e, step, doObj); else {
        let retryAt = SES.pos + 4, gapped = false, laddered = false;
        // diagnosis: a wrong answer that shows a specific misunderstanding pulls in the drill for exactly that, right now,
        // and the question comes back straight after it (gap: on the step, on the item, or per mcq option)
        const optGap = doObj.type === "mcq" && Array.isArray(doObj.gap) ? doObj.gap[det?.k] : null;
        const firstGap = Array.isArray(doObj.gap) ? doObj.gap.find(Boolean) : null; // for a "not sure" right answer: the step's main foundation
        const gids = [].concat(optGap || (Array.isArray(doObj.gap) ? null : doObj.gap) || step.gap || (lucky || lost ? firstGap : null) || []).filter(Boolean);
        if (lucky) { const mo = $(".lmore", root); if (mo) mo.open = true; }
        SES.gapN ||= {};
        const add = (e.depth || 0) < 2 ? gids.filter(g => g !== step.id && (SES.gapN[g] || 0) < 2 && !SES.q.slice(SES.pos + 1, SES.pos + 6).some(x => x.id === g)) : [];
        if (add.length) {
          const drills = (await Promise.all(add.map(g => stepById(e.k, g)))).filter(Boolean);
          SES.q.splice(SES.pos + 1, 0, ...drills.map(s => ({ k: e.k, id: s.id, why: "gap", depth: (e.depth || 0) + 1, back: step.title })));
          drills.forEach(s => { SES.gapN[s.id] = (SES.gapN[s.id] || 0) + 1; });
          retryAt = SES.pos + 1 + drills.length; gapped = true;
          extra += `<div class="lremedy lgap"><b>What this mistake usually means:</b> ${rich(drills.map(s => s.diag || s.title).join(" Also: "))}<br><b>Next:</b> ${drills.length > 1 ? `${drills.length} short basic drills` : "1 short basic drill"} on ${drills.map(s => `“${rich(s.title)}”`).join(" and ")}. Then this question comes back.</div>`;
        }
        if (e.why === "check" && e.skip?.length) { // the pre-check said you knew this topic, but you missed it: put the whole topic back
          const add = e.skip.filter(id => !SES.q.some(x => x.id === id && x.fill)).map(id => ({ k: e.k, id, plain: true, fill: true }));
          if (add.length) { SES.q.splice(SES.pos + 1, 0, ...add); retryAt = SES.pos + 1 + add.length; extra += `<div class="lremedy"><b>No worries:</b> I put the ${add.length} skipped step${add.length > 1 ? "s" : ""} on this topic back into your lesson, starting now.</div>`; }
        }
        // ladder: in 14D, every miss goes one level MORE basic (same-topic basics → 14C → 14A/14B), until something clicks
        const idx = await index(), remedial = ["gap", "ladder", "basics"].includes(e.why), in14D = courseOf(e.k) === "14D" || remedial || SES.kind === "course";
        // course mode (or "I don't know where to start"): read → topic questions → the question again. A video card is added only for "I don't know where to start".
        // Kept SHORT on purpose: a missed foundation question never starts its own loop (no endless slide down to other courses),
        // a missed retry gets a lighter loop (one new video + one question), and after the third try the question goes to review.
        const isRetry = e.why === "retry", courseLoop = !remedial && (SES.kind === "course" || lost), fullLoop = courseLoop && !isRetry;
        if ((!gapped || courseLoop) && (in14D || lost) && (e.depth || 0) < 2 && (!isRetry || (e.round || 0) < 1) && window.LECHELP) {
          const rank = c => ({ "14D": 3, "14C": 2, "14BE": 1, "14BL": 1, "14AE": 0 })[c] ?? 1, here = rank(courseOf(e.k));
          SES.ladUsed ||= {}; const seen = new Set(), picks = [], want = fullLoop ? 3 : 1; let tags = step.tags || [];
          for (let hop = 0; hop < (courseLoop ? 2 : 3) && picks.length < want; hop++) {
            const cand = hop === 0 && !remedial ? tags : (tags = [...new Set(tags.flatMap(t => LECHELP.pre(t)))]);
            const opts = cand.flatMap(t => (idx.basics[t] || []).map(b => [b[0], b[1], t])).filter(([k, id]) => id !== step.id && !SES.ladUsed[id] && !seen.has(id) && !SES.q.slice(SES.pos + 1).some(x => x.id === id));
            opts.forEach(o => seen.add(o[1]));
            const r = o => rank(courseOf(o[0])); picks.push(...opts.sort((a, b) => ((r(a) > here) - (r(b) > here)) || (r(b) - r(a))).slice(0, want - picks.length));
          }
          const ins = [];
          if (courseLoop) { const dd = await deck(e.k); SES.seen ||= {};
            const isRead = x => x.kind === "concept" && !x.basic && !SES.seen[x.id] && x.id !== step.id && (x.tags || []).some(t => (step.tags || []).includes(t));
            let rk = e.k, rc = dd.steps.find(isRead);
            // practice-exam decks have no content slides: borrow the matching content slide from a 14D lecture (then any course)
            if (!rc) for (const [k2, d2] of Object.entries(window.LECDECKS || {}).sort(([, a], [, b]) => (b.course === "14D") - (a.course === "14D"))) { if (d2.quiz) continue; const f = d2.steps.find(isRead); if (f) { rk = k2; rc = f; break; } }
            if (rc && fullLoop) { SES.seen[rc.id] = 1; ins.push({ k: rk, id: rc.id, why: "read", read: true }); }
            // a video card only when you pressed "I don't know where to start" (videos are rare on purpose).
            // prefer videos with transcript checkpoints, then other videos; never articles
            if (lost) { SES.vSeen ||= {}; const vk = v => window.LECVIDS?.[vidKey(v[1])]?.cps?.length ? 0 : /\/v\/|youtu/.test(v[1]) ? 1 : 9;
            const vl = [...new Map((step.video?.length ? step.video : []).concat(LECHELP.vids(step.tags)).map(v => [v[1], v])).values()].filter(v => !SES.vSeen[v[1]] && vk(v) < 9).sort((a, b) => vk(a) - vk(b));
            if (vl.length) { SES.vSeen[vl[0][1]] = 1; ins.push({ k: e.k, id: step.id, why: "video", vid: vl[0], tags: step.tags || [], back: step.title }); } } }
          picks.forEach(pk => { SES.ladUsed[pk[1]] = 1; ins.push({ k: pk[0], id: pk[1], why: "ladder", depth: (e.depth || 0) + 1, back: step.title, tag: pk[2] }); });
          if (ins.length) {
            const at = gapped ? retryAt : SES.pos + 1; SES.q.splice(at, 0, ...ins); retryAt = at + ins.length; laddered = picks.length > 0 || courseLoop;
            const titles = await Promise.all(picks.map(pk => stepById(pk[0], pk[1]).then(x => x?.title || "")));
            extra += courseLoop
              ? `<div class="lremedy lgap"><b>Your plan for this topic:</b><ol style="margin:4px 0 0">${ins.map((x, i) => `<li>${x.read ? "📖 Read a content slide" : x.why === "video" ? `🎬 Watch “${rich(x.vid[0])}” (it quizzes you while you watch)` : `🪜 Question: “${rich(titles[picks.findIndex(pk => pk[1] === x.id)] || "")}” (Chem ${esc(courseOf(x.k))})`}</li>`).join("")}<li>↻ This question again</li></ol></div>`
              : `<div class="lremedy lgap"><b>🪜 One level more basic.</b> Next: “${rich(titles[0] || "")}” from <b>Chem ${esc(courseOf(picks[0][0]))}</b>${courseOf(picks[0][0]) !== courseOf(e.k) ? " (an earlier course)" : ""}. Then this question comes back.</div>`;
          }
        }
        const again = remedial ? SES.kind !== "course" : (!isRetry || (courseLoop && (e.round || 0) < 1));
        if (!again && isRetry) extra += `<div class="small muted">Still tricky, and that's OK: this question is now on your review list, so it comes back on another day.</div>`;
        if (again) { SES.q.splice(Math.min(SES.q.length, retryAt), 0, { k: e.k, id: e.id, twin: !!step.twin, why: "retry", round: (e.round || 0) + (e.why === "retry" ? 1 : 0) }); if (!gapped && !laddered) extra += `<div class="small muted">This comes back in a few steps, from a different angle.</div>`; }
        if (!gapped && !laddered && !in14D) for (const t of step.tags || []) if (mastery(t) < .45 && !SES.q.some(x => x.why === "basics" && x.tag === t)) { const b = (idx.basics[t] || []).find(([k, id]) => id !== step.id && !SES.q.some(x => x.id === id)); if (b) { SES.q.splice(SES.pos + 1, 0, { k: b[0], id: b[1], why: "basics", tag: t }); extra += `<div class="small muted">Next up: a quick foundation refresher on ${esc(t.replace(/-/g, " "))}.</div>`; break; } }
        }
      }
      // cards mode: a right answer's new version (twin) comes back later in this session
      if (ok && SES.kind === "cards" && e.why === "practice" && !e.twin && gradable(step.twin) && !SES.q.slice(SES.pos + 1).some(x => x.id === step.id)) SES.q.splice(Math.min(SES.q.length, SES.pos + 9), 0, { k: e.k, id: step.id, g: e.g, twin: true, why: "practice" });
      // calm decks use the same plain words every time (predictable), others vary them
      const praise = isCalm ? ["Correct."] : ["Nice!", "Yes!", "Got it.", "Exactly.", "Solid."], comfort = isCalm ? ["Not correct. Here is why:"] : ["Not quite, that's how learning works.", "Close. Here's the idea:", "Good attempt. Look at this:"];
      if (ok && (e.why === "gap" || e.why === "ladder")) extra += `<div class="small">✓ That foundation is solid now. Climbing back up: next, the question you missed comes back.</div>`;
      $(".lxfb", root).innerHTML = `<div class="lfb ${ok ? "ok" : score > 0 ? "part" : "no"}"><b>${lost ? (SES.kind === "cards" ? "No problem. Here is the answer. The cards for this slide come back, then this question again." : "No problem. Here is where to start: the answer, a picture, a video, and a plan that begins easier.") : lucky ? "Correct. You marked “not sure”, so here is extra help to make it solid:" : ok ? praise[Math.floor(Math.random() * praise.length)] : score > 0 ? (isCalm ? "Partly correct." : "Partly there.") : comfort[Math.floor(Math.random() * comfort.length)]}</b> ${html}${extra}</div>`;
      if (isCalm) { if (G()) award(ok ? 2 : 1); } else if (G()) { const xp = ok ? 2 + Math.min(3, Math.floor(SES.streak / 3)) : 1; award(xp); xpPop?.("+" + xp, $("#lnext")); sfx(ok ? (SES.streak > 2 ? "combo" : "right") : "wrong"); if (SES.streak && SES.streak % 10 === 0) burst?.(); }
      { const c = solveFor(step.id, doObj === step.twin ? "twin" : "do"); if (c) $(".lxfb .lfb > b", root)?.insertAdjacentHTML("afterend", solveHtml(c, true, "Why, step by step")); }
      { const ms = quiz ? mechFor(step, doObj) : []; if (ms.length) $(".lxfb .lfb", root).insertAdjacentHTML("beforeend", mechHtml(ms, !ok || lost || lucky)); else if (!ok || lost || lucky) $$(".lmech", root).forEach(x => x.open = true);
        // a reaction with no taught mechanism: say so plainly instead of silently showing no arrows
        if (!ms.length && !$(".lmech", root) && step.rxn && courseOf(e.k) === "14D") $(".lxfb .lfb", root).insertAdjacentHTML("beforeend", `<div class="small muted lnomech">🏹 No curved arrows for this one: your course treats this reaction as <b>product only</b> (know the reagents and the product).</div>`); }
      $(".lxfb", root).insertAdjacentHTML("beforeend", `<button class="btn sm ldeepb" id="ldeep">📚 Explain everything about this question, down to the basics</button><div class="ldeep"></div>`);
      $("#ldeep", root).onclick = ev => { ev.target.disabled = true; deepDive($(".ldeep", root), step, doObj, e); };
      if (lost) $("#ldeep", root)?.click();
      const ph = $(".lhx-pic", root); if (ph && !fig && !step.slide) picInto(ph, window.LECHELP?.pic(step.tags)); if ($(".lhx-right .smi", root)) Chem.renderTags($(".lhx", root));
      SES.answered = SES.pos; persist(); renderRail();
      const nx = $("#lnext"); nx.disabled = false; nx.focus();
    });
    $("[data-reveal]", box)?.addEventListener("click", revealDraw);
    // "I don't know where to start": no guessing. Show the answer, explain everything, then run the help plan (read → video → easier questions → retry)
    const lostB = $("#llost", root); if (lostB) lostB.onclick = () => { if (lostB.disabled) return; lostB.disabled = true; if (uns) uns.disabled = true;
      box.querySelectorAll("button,input,select,textarea").forEach(x => x.disabled = true);
      if (doObj.type === "mcq" || doObj.type === "tf") { const r = doObj.type === "tf" ? (doObj.a ? 1 : 0) : doObj.a; $$(".lxo", box).forEach(x => { if (+x.dataset.k === r) x.classList.add("lxright"); }); }
      const ans = doObj.type === "mcq" ? optText(doObj.o[doObj.a]) : doObj.type === "tf" ? (doObj.a ? "True" : "False") : doObj.type === "fill" ? (doObj.text.match(/\{\{([^}]+)\}\}/g) || []).map(x => fillLabel(doObj, x.slice(2, -2))).join(", ") : doObj.type === "calc" ? String(doObj.answer) : doObj.type === "order" ? doObj.items.join(" → ") : doObj.type === "match" ? doObj.pairs.map(p => p.join(" = ")).join("; ") : doObj.type === "sort" ? doObj.items.map(it => `${it[0]} → ${doObj.bins[it[1]]}`).join("; ") : "";
      answerFn(0, `${ans ? `<div><b>Answer:</b> ${rich(ans)}</div>` : ""}${doObj.why ? `<div>${rich(doObj.why)}</div>` : ""}`, { lost: true }); };
    if (uns) { const k0 = box._key; box._key = e => { if (e.key === "?" && !uns.disabled) { uns.click(); return true; } return k0?.(e); }; }
    keyHandler(box);
    $("#lnext").onclick = async () => { delete SES.answered; SES.pos++; SES.since++; persist(); const be = S().breakEvery;
      // decks with parts: the break comes at the end of a part (a natural stopping point), not mid-topic
      let partEnd = false; if (pt && SES.pos < SES.q.length) { const nx = SES.q[SES.pos], np = partOf(D0, nx.id); partEnd = !!np && np.p > pt.p && (!nx.why || nx.why === "slide"); }
      if (pt ? partEnd : (be && SES.since >= be && SES.pos < SES.q.length)) { SES.since = 0; breakModal(false); } else runView(root); $("#main").scrollTop = 0; };
  }
  /* ---------- "explain everything": one question, broken down level by level to the basics (note-friendly) ---------- */
  async function deepDive(host, step, doObj, e) {
    host.innerHTML = `<div class="faint small">Building the full explanation…</div>`;
    const idx = await index(), H = window.LECHELP, levels = [], used = new Set([step.id]);
    const card = (s, k) => s ? `<h4>${rich(s.title)} <span class="faint small">(Chem ${esc(courseOf(k))})</span></h4><p>${rich(s.idea || "")}</p>${s.plain ? `<p><b>In plain words:</b> ${rich(s.plain)}</p>` : ""}${s.steps?.length ? `<ol>${s.steps.map(x => `<li>${rich(x)}</li>`).join("")}</ol>` : ""}${s.more ? `<div>${rich(s.more)}</div>` : ""}${s.remedy ? `<p><b>Remember:</b> ${rich(s.remedy)}</p>` : ""}` : "";
    // level 1: this question
    const right = doObj.type === "mcq" ? optText(doObj.o[doObj.a]) : doObj.type === "tf" ? (doObj.a ? "True" : "False") : "";
    const wn = doObj.type === "mcq" && doObj.whyNot ? `<p><b>Why each wrong choice is wrong:</b></p><ul>${doObj.o.map((o, i) => i === doObj.a || !doObj.whyNot[i] ? "" : `<li>${rich(optText(o))}: ${rich(doObj.whyNot[i])}</li>`).join("")}</ul>` : "";
    levels.push({ h: "1. This exact question", tags: step.tags, body: `${doObj.q ? `<p><b>Question:</b> ${rich(doObj.q)}</p>` : ""}${right ? `<p><b>Answer:</b> ${rich(right)}</p>` : ""}${doObj.why ? `<p><b>Why:</b> ${rich(doObj.why)}</p>` : ""}${wn}${card(step, e.k)}`, vids: step.video, pic: null });
    const ms = mechFor(step, doObj, 3);
    if (ms.length) levels.push({ h: `${levels.length + 1}. The mechanism: every arrow`, body: ms.map(m => `<h4>${rich(m.title)}</h4>${REQ[m.req] || ""}${m.note ? `<p class="small muted">${rich(m.note)}</p>` : ""}${m.frames.map((f, i) => `<figure class="lmf"><div class="lmsvg">${f.svg}</div><figcaption><b>Step ${i + 1}.</b> ${f.say}</figcaption></figure>`).join("")}`).join("<hr>") });
    // level 2: the specific misunderstandings this question tests (its drills)
    const gaps = [...new Set([].concat(Array.isArray(doObj.gap) ? doObj.gap : doObj.gap || [], step.gap || []).filter(Boolean))];
    const drills = (await Promise.all(gaps.map(g => stepById(e.k, g)))).filter(Boolean); drills.forEach(s => used.add(s.id));
    if (drills.length) levels.push({ h: "2. The skills this question tests", body: drills.map(s => `${s.diag ? `<p class="faint small">Common mistake: ${rich(s.diag)}</p>` : ""}${card(s, e.k)}`).join("<hr>") });
    // levels 3+: same-topic basics, then one course lower each time (via the prerequisite ladder)
    let tags = step.tags || [];
    for (let lvl = 0; lvl < 4 && tags.length; lvl++) {
      const found = []; for (const t of tags) for (const [k, id] of idx.basics[t] || []) { if (used.has(id) || found.length >= 3) continue; const s = await stepById(k, id).catch(() => null); if (s) { used.add(id); found.push([s, k]); } }
      const name = lvl === 0 ? "The basics of this topic" : lvl === 1 ? "One level more basic" : lvl === 2 ? "Even more basic (earlier courses)" : "The very foundations";
      if (found.length || H) levels.push({ h: `${levels.length + 1}. ${name}`, body: (found.length ? found.map(([s, k]) => card(s, k)).join("<hr>") : `<p class="faint">Topics: ${esc(tags.map(t => t.replace(/-/g, " ")).join(", "))}</p>`), vids: H?.vids(tags), pic: H?.pic(tags), tags: tags.slice() });
      tags = [...new Set(tags.flatMap(t => H ? H.pre(t) : []))];
    }
    host.innerHTML = `<div class="ldeepw"><div class="row" style="justify-content:space-between;align-items:center;gap:8px"><b>📚 Everything about this question, from the top down to the basics</b><button class="btn sm ghost" data-copy>📝 Copy all as notes</button></div>
      ${levels.map((L, i) => `<details class="ldl" ${i < 2 ? "open" : ""}><summary>${esc(L.h)}</summary><div>${L.body}<div class="ldpic"></div>${L.vids?.length ? vidsOpt({ video: L.vids, tags: L.tags }) : ""}</div></details>`).join("")}</div>`;
    $$(".ldl", host).forEach((d, i) => { if (levels[i].pic) picInto($(".ldpic", d), levels[i].pic); });
    Chem.renderTags(host);
    $("[data-copy]", host).onclick = () => { const t = levels.map(L => L.h + "\n" + L.body.replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<br\s*\/?>|<\/(p|li|h4|tr)>/gi, "\n").replace(/<[^>]+>/g, "").replace(/\n{3,}/g, "\n\n").trim() + (levels.find(x => x === L)?.pic?.note ? "\nPicture: " + L.pic.note : "")).join("\n\n"); navigator.clipboard.writeText(t).then(() => toast("Copied. Paste it into your notes.")); };
  }

  /* ---------- the Chem 14D course: start at exam level, adapt down on every miss ---------- */
  async function startCourse(course = "14D", fresh = false) {
    const sv = savedCourse(course);
    if (sv && !fresh) { L().ses = sv; restore(); setUI(UI); toast("Back in your course, right where you left off."); return; }
    if (sv && fresh && !confirm(`Start a brand-new course?\n\nThe one you're in (step ${sv.ses.pos + 1} of ${sv.ses.q.length}) will be thrown away. Your answers stay saved either way.`)) return;
    delete L().course;
    const idx = await index(), l = L(), pool = [], EXAM = /^(m2_|x2-7|p-)/;
    for (const dk of idx.decks.filter(d => d.course === course)) { const d = await deck(dk.key);
      for (const s of d.steps) { if (s.basic) continue; const x = s.do; if (!x || ["predict", "explain"].includes(x.type)) continue;
        if (!(EXAM.test(dk.key) || ["practice", "faded"].includes(s.kind))) continue; pool.push({ k: dk.key, id: s.id, fam: (s.tags || [""])[0], it: l.items[s.id] }); } }
    // skip what you've clearly mastered; missed / due / never-seen first
    const score = p => !p.it ? 1 : p.it.due <= Date.now() ? 0 : p.it.ok / p.it.n >= .8 && p.it.ivl >= 3 * DAY_MS ? 9 : 2;
    const ranked = shuffle(pool).sort((a, b) => score(a) - score(b)).filter(p => score(p) < 9);
    const q = [], famN = {}; // interleave topics: at most 2 per topic family per session
    for (const p of ranked) { if ((famN[p.fam] || 0) >= 2) continue; famN[p.fam] = (famN[p.fam] || 0) + 1; q.push({ k: p.k, id: p.id }); if (q.length >= 20) break; }
    if (!q.length) { toast("Everything here is mastered for now. Come back when reviews are due."); return; }
    SES = { title: `Chem ${course} course (adaptive)`, kind: "course", course, q, pos: 0, n: 0, right: 0, streak: 0, best: 0, since: 0, pre: [], start: Date.now(), missed: [] };
    setUI({ mode: "run" });
  }

  /* ---------- drawings ---------- */
  async function drawInto(fig, dr, step, hideP, hideC) {
    const host = $(".ldsvg", fig);
    try { await Chem.load(); } catch (e) { host.remove(); return; }
    if (!document.body.contains(fig)) return;
    const svg = Chem.scheme([{ reactants: dr.r, above: hideC ? "?" : dr.c ?? step.rxn?.c ?? "", below: "", products: hideP ? null : dr.p }], { note: hideP ? "" : dr.note });
    host.innerHTML = svg; fig.classList.add("ready");
  }
  // Periodic tables from Wikimedia Commons:
  //  full:   "Periodic table large.svg" by 2012rc (Robert Campion), CC BY 3.0
  //  simple: "Simple Periodic Table Chart-en.svg" by Offnfopt, public domain
  const PT = {
    full: { src: "ptable-large.svg", alt: "Periodic table with atomic masses, electronegativities, first ionization energies, electron configurations and oxidation states",
      credit: `“Periodic table large” by 2012rc (Robert Campion), <a href="https://commons.wikimedia.org/wiki/File:Periodic_table_large.svg" target="_blank" rel="noopener">Wikimedia Commons</a>, licensed <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a>. Shown unmodified.` },
    simple: { src: "ptable.svg", alt: "Simple periodic table with atomic numbers and symbols",
      credit: `“Simple Periodic Table Chart (en)” by Offnfopt, <a href="https://commons.wikimedia.org/wiki/File:Simple_Periodic_Table_Chart-en.svg" target="_blank" rel="noopener">Wikimedia Commons</a>, public domain.` } };
  function ptable() {
    let which = S().pt || "full", zoom = false;
    modal(`<div class="row" style="justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><h2 style="margin:0">Periodic table</h2>
        <span class="row" style="gap:6px"><button class="btn sm" data-pt="full">Full (masses, EN, configs)</button><button class="btn sm" data-pt="simple">Simple</button><button class="btn sm ghost" data-z>🔍 Zoom in</button><button class="btn primary sm" data-x>Close</button></span></div>
      <div class="lptwrap"><img class="lpt" alt=""></div><div class="faint small lptc"></div>`,
      (m, close) => { m.classList.add("lzoomm");
        const img = $(".lpt", m), wrap = $(".lptwrap", m);
        const paint = () => { const t = PT[which]; img.src = BASE + t.src; img.alt = t.alt; $(".lptc", m).innerHTML = t.credit + " Click the table to zoom. Esc closes.";
          $$("[data-pt]", m).forEach(b => b.classList.toggle("primary", b.dataset.pt === which)); wrap.classList.toggle("z", zoom); $("[data-z]", m).textContent = zoom ? "🔍 Fit to window" : "🔍 Zoom in"; };
        $$("[data-pt]", m).forEach(b => b.onclick = () => { which = S().pt = b.dataset.pt; save(); paint(); });
        img.onclick = $("[data-z]", m).onclick = () => { zoom = !zoom; paint(); };
        $("[data-x]", m).onclick = close; paint(); });
  }
  function zoomSlide(src) {
    modal(`<img src="${esc(src)}" alt="Lecture slide, enlarged" class="lzoom"><div class="row" style="justify-content:flex-end"><button class="btn primary" data-x>Close</button></div>`, (m, close) => { m.classList.add("lzoomm"); $("[data-x]", m).onclick = close; $(".lzoom", m).onclick = close; });
  }
  // Freehand sketchpad: drawing it yourself helps you remember it (drawing effect; Wammes et al., 2016; Fiorella & Zhang, 2018)
  function sketchpad(host) {
    const PENS = [["ink", "Pencil"], ["#e4572e", "Arrows (red)"], ["#2f6fd6", "Blue"], ["#2a9d5c", "Green"]];
    host.innerHTML = `<div class="lsk"><div class="lsktools" role="toolbar" aria-label="Sketch tools">${PENS.map(([c, t], i) => `<button class="btn sm lpen ${i ? "" : "on"}" data-c="${c}" title="${t}" aria-label="${t}"><i style="background:${c === "ink" ? "currentColor" : c}"></i></button>`).join("")}
      <button class="btn sm" data-er title="Eraser">⌫ Eraser</button><button class="btn sm ghost" data-un title="Undo (⌘Z)">↶ Undo</button><button class="btn sm ghost" data-cl>Clear</button></div>
      <canvas class="lskc" aria-label="Sketchpad. Draw the structure or mechanism yourself."></canvas><div class="faint small">Draw it before you answer: the structure, the arrows, the product. Red is for curved arrows.</div></div>`;
    const cv = $("canvas", host), ctx = cv.getContext("2d"), strokes = []; let pen = "ink", er = false, cur = null;
    const ink = () => getComputedStyle(host).color;
    const size = () => { const r = window.devicePixelRatio || 1, w = cv.clientWidth || 600, h = 280; cv.width = w * r; cv.height = h * r; cv.style.height = h + "px"; ctx.setTransform(r, 0, 0, r, 0, 0); paint(); };
    const line = s => { ctx.globalCompositeOperation = s.er ? "destination-out" : "source-over"; ctx.strokeStyle = s.c === "ink" ? ink() : s.c; ctx.lineCap = ctx.lineJoin = "round";
      for (let i = 1; i < s.p.length; i++) { const [x0, y0] = s.p[i - 1], [x1, y1, pr] = s.p[i]; ctx.lineWidth = s.er ? 22 : 1.5 + 2.5 * (pr || .5); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
      if (s.p.length === 1 && !s.er) { ctx.fillStyle = ctx.strokeStyle; ctx.beginPath(); ctx.arc(s.p[0][0], s.p[0][1], 2, 0, 7); ctx.fill(); } };
    const paint = () => { ctx.clearRect(0, 0, cv.width, cv.height); strokes.forEach(line); ctx.globalCompositeOperation = "source-over"; };
    const pt = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top, e.pointerType === "pen" ? e.pressure : .5]; };
    cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); cur = { c: pen, er, p: [pt(e)] }; strokes.push(cur); line(cur); e.preventDefault(); };
    cv.onpointermove = e => { if (!cur) return; cur.p.push(pt(e)); line({ ...cur, p: cur.p.slice(-2) }); ctx.globalCompositeOperation = "source-over"; };
    cv.onpointerup = cv.onpointercancel = () => { cur = null; };
    $$(".lpen", host).forEach(b => b.onclick = () => { pen = b.dataset.c; er = false; $$(".lpen,[data-er]", host).forEach(x => x.classList.toggle("on", x === b)); });
    $("[data-er]", host).onclick = ev => { er = true; $$(".lpen,[data-er]", host).forEach(x => x.classList.toggle("on", x === ev.currentTarget)); };
    $("[data-un]", host).onclick = () => { strokes.pop(); paint(); };
    $("[data-cl]", host).onclick = () => { strokes.length = 0; paint(); };
    host._undo = e => { if (e.key === "z" && (e.metaKey || e.ctrlKey) && !host.hidden && document.body.contains(host)) { strokes.pop(); paint(); return true; } };
    new ResizeObserver(() => { if (cv.clientWidth && Math.abs(cv.width / (window.devicePixelRatio || 1) - cv.clientWidth) > 2) size(); }).observe(cv);
    size();
  }

  function keyHandler(box) {
    document.removeEventListener("keydown", window._lecKey);
    window._lecKey = e => { if (!document.body.contains(box)) { document.removeEventListener("keydown", window._lecKey); return; }
      if ($(".scrim")) return; const tag = e.target.tagName;
      if (tag !== "INPUT" && tag !== "TEXTAREA" && $(".lskhost")?._undo?.(e)) { e.preventDefault(); return; }
      if (e.key === "Enter" && !e.shiftKey && tag !== "TEXTAREA") { const nx = $("#lnext"); if (nx && !nx.disabled) { e.preventDefault(); nx.click(); return; } }
      if ((tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") && !(e.key === "Enter")) return;
      if (box._key?.(e)) e.preventDefault(); };
    document.addEventListener("keydown", window._lecKey);
  }

  function recallView(root) {
    deck(SES.key).then(d => { const r = d.recall;
      root.innerHTML = `<div class="panel lcard"><div class="lkind">Brain dump</div><h2>From memory</h2><p class="lidea">${rich(r.q)}</p><p class="muted small">Pulling things out of memory is what makes them stick. Write anything you remember. No peeking.</p><textarea class="lxta" rows="6" id="lrec"></textarea><button class="btn primary" id="lrecgo">Check what I remembered</button><div id="lrecout"></div></div>`;
      $("#lrecgo").onclick = () => { const t = norm($("#lrec").value), hits = r.keys.filter(k => t.includes(norm(k)));
        $("#lrecout").innerHTML = `<p>You recalled <b>${hits.length}/${r.keys.length}</b>.</p><div class="lweak">${r.keys.map(k => `<span class="lxkey ${hits.includes(k) ? "on" : ""}">${esc(k)}</span>`).join(" ")}</div><button class="btn primary" id="lrecdone" style="margin-top:10px">Finish →</button>`;
        if (G()) award(hits.length); $("#lrecdone").onclick = () => setUI({ mode: "end" }); }; });
  }
  function endView(root) {
    dropSaved(); // finished, nothing to resume
    const acc = SES.n ? Math.round(100 * SES.right / SES.n) : 0, mins = Math.max(1, Math.round((Date.now() - SES.start) / MIN));
    if (G()) { award(10); if (!calm(SES.key)) { burst?.(); sfx("level"); } }
    root.innerHTML = `<div class="panel lcard" style="text-align:center"><h2>🎉 ${SES.kind === "deck" && L().decks[SES.key]?.done ? "Lecture complete!" : "Session complete!"}</h2>
      <div class="lstats"><div><b>${SES.n}</b><span>steps</span></div><div><b>${acc}%</b><span>first-try accuracy</span></div><div><b>${SES.best}</b><span>best streak</span></div><div><b>${mins}</b><span>minutes</span></div></div>
      <p class="muted">Missed steps are scheduled to come back soon. Strong ones come back later. That spacing is what makes it stick.</p>
      <div class="row" style="gap:8px;justify-content:center;flex-wrap:wrap">${SES.missed.length ? `<button class="btn" id="lredo">Redo my ${SES.missed.length} misses</button>` : ""}${SES.kind === "deck" ? `<button class="btn" id="lmk">Make flashcards from this lecture</button>` : ""}<button class="btn" id="lgame">🎮 Chem game break</button><button class="btn primary" id="lhome">Back to lectures</button></div></div>`;
    $("#lhome").onclick = () => { SES = null; dropSaved(); setUI({ mode: "home" }); };
    $("#lgame").onclick = () => setUI({ mode: "arcade" });
    $("#lredo")?.addEventListener("click", () => { SES = { ...SES, q: SES.missed.map(x => ({ ...x, twin: true, why: "retry" })), pos: 0, n: 0, right: 0, streak: 0, missed: [], start: Date.now(), kind: "grind", title: "Redo misses" }; setUI({ mode: "run" }); });
    $("#lmk")?.addEventListener("click", () => makeCards(SES.key));
  }

  async function makeCards(key) {
    const d = await deck(key), dk = makeDeck(`Chem ${d.course}::${d.title}`, { desc: "Made from the interactive lecture." }), have = new Set(cardsIn(dk.id, { all: true }).map(c => c.lecSrc)); let n = 0;
    for (const s of d.steps) { const x = s.do; if (have.has(s.id)) continue; let f, b, ans;
      if (x.type === "mcq") { f = x.q; ans = optText(x.o[x.a]); } else if (x.type === "tf") { f = "True or false: " + x.q; ans = x.a ? "True" : "False"; }
      else if (x.type === "fill") { f = x.text.replace(/\{\{[^}]+\}\}/g, "_____"); ans = [...x.text.matchAll(/\{\{([^}]+)\}\}/g)].map(m => m[1]).join("; "); }
      else if (x.type === "predict") { f = x.q; ans = x.answer; } else if (x.type === "explain") { f = x.q; ans = x.model; } else if (x.type === "calc") { f = x.q; ans = `${x.answer} ${x.unit || ""}`.trim(); }
      else { f = s.title; ans = s.idea; }
      b = `<b>${rich(ans)}</b>${x.why ? `<div class="muted small">${rich(x.why)}</div>` : ""}`;
      makeCard(dk.id, { front: rich(f), back: b, ans: String(ans).replace(/<[^>]+>/g, ""), qtext: String(f).replace(/<[^>]+>/g, ""), lecSrc: s.id, tags: ["chem" + d.course.toLowerCase(), "lecture", ...(s.tags || [])] }); n++; }
    save(); toast(n ? `Added ${n} cards to “${dk.name}”.` : "Those cards are already in your deck.");
  }

  /* ---------- breaks & arcade (chem-only) ---------- */
  function bindTools() {
    $("#lsprlen").onchange = e => { S().sprint = +e.target.value; save(); };
    $("#lbrk").onchange = e => { S().breakEvery = +e.target.value; save(); };
    $("#lsup").onchange = e => { S().support = e.target.value; save(); };
    $("#lpics").onchange = e => { S().pics = e.target.value; if (SES) delete SES.pics; save(); const sb = $(".lslidebtn"); if (sb) sb.hidden = S().pics === "off" || (S().pics === "auto" && !VISUAL(SES?.q[SES.pos] ? courseOf(SES.q[SES.pos].k) : "")); };
    $("#lskset").onchange = e => { S().sketch = e.target.value; save(); };
    $("#larc").onclick = () => setUI({ mode: "arcade" });
    $("#lpt").onclick = ptable;
    $("#lspr").onclick = () => { if (sprint.end > Date.now()) { sprint.end = 0; clearInterval(sprint.t); $("#lspr").textContent = "⏱ Focus sprint"; $("#lspr").classList.remove("primary"); return; }
      sprint.end = Date.now() + S().sprint * MIN; clearInterval(sprint.t); $("#lspr").classList.add("primary");
      sprint.t = setInterval(() => { const b = $("#lspr"); if (Date.now() >= sprint.end) { clearInterval(sprint.t); sprint.end = 0; if (b) { b.textContent = "⏱ Focus sprint"; b.classList.remove("primary"); } if (G()) { award(15); burst?.(); } sfx("level"); breakModal(true); return; } if (b) b.textContent = "⏱ " + sprintLeft() + " · stop"; }, 1000);
      toast(`Focus sprint: ${S().sprint} minutes. Break after.`); };
  }
  function breakModal(sprintDone) {
    const ideas = ["stand up and stretch", "get some water", "walk around the room", "look out a window for 20 seconds", "do 10 jumping jacks"];
    modal(`<h2>${sprintDone ? "🎉 Sprint done! +15 XP" : "🧠 Brain break"}</h2><p class="muted" style="margin:0">You've earned a short break. Either ${ideas[Math.floor(Math.random() * ideas.length)]}, or play a quick chem game:</p>
      <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn" data-g="rush">🧪 Rapid Recall (60 s)</button><button class="btn" data-g="sort">🗂 Speed Sort (45 s)</button><button class="btn" data-g="dash">⚡ Director Dash (30 s)</button><button class="btn" data-g="pick">🔬 Product Pick</button></div>
      <div class="row" style="justify-content:flex-end"><button class="btn primary" data-x>Keep going</button></div>`,
      (m, close) => { $("[data-x]", m).onclick = () => { close(); if (UI.mode === "run") runView($("#lroot")); }; $$("[data-g]", m).forEach(b => b.onclick = () => { close(); setUI({ mode: "arcade", play: b.dataset.g, back: UI.mode === "run" }); }); });
  }
  const SUB = [["−NH₂", "op"], ["−OH", "op"], ["−OCH₃", "op"], ["−NHCOCH₃", "op"], ["−CH₃", "op"], ["−Cl", "op"], ["−Br", "op"], ["−Ph", "op"], ["−CHO", "m"], ["−COCH₃", "m"], ["−COOH", "m"], ["−CO₂CH₃", "m"], ["−SO₃H", "m"], ["−CN", "m"], ["−NO₂", "m"], ["−N(CH₃)₃⁺", "m"], ["−CF₃", "m"]];
  async function pool(types) { // items from lectures the learner has started (fallback: everything indexed)
    const idx = await index(), keys = Object.keys(L().decks).length ? Object.keys(L().decks) : idx.decks.slice(0, 3).map(d => d.key), out = [];
    for (const k of keys) { const d = await deck(k).catch(() => null); d?.steps.forEach(s => [s.do, s.twin].forEach(x => x && types.includes(x.type) && out.push(x))); }
    return out;
  }
  function arcadeView(root) {
    const hi = L().hi;
    root.innerHTML = `<div class="panel"><div class="row" style="justify-content:space-between"><h2 style="margin:0">🎮 Chem Arcade</h2><button class="btn sm" id="lback">${UI.back ? "← Back to my session" : "← Lectures"}</button></div><p class="muted">Every game uses material from your lectures. Best scores are saved.</p>
      <div class="lgames">
        <div class="lgame"><b>🧪 Rapid Recall</b><span class="muted small">60 s of quick questions from lectures you've started. Streaks multiply points.</span><span class="faint small">Best ${hi.rush || 0}</span><button class="btn primary sm" data-game="rush">Play</button></div>
        <div class="lgame"><b>🗂 Speed Sort</b><span class="muted small">Items fly in. Drop each into the right bin, fast. 45 s.</span><span class="faint small">Best ${hi.sort || 0}</span><button class="btn primary sm" data-game="sort">Play</button></div>
        <div class="lgame"><b>⚡ Director Dash</b><span class="muted small">Ortho/para (O) or meta (M)? 30 s.</span><span class="faint small">Best ${hi.dash || 0}</span><button class="btn primary sm" data-game="dash">Play</button></div>
        <div class="lgame"><b>🔬 Product Pick</b><span class="muted small">See the drawn reactants and reagents, pick the drawn product. 10 rounds, your focus course first.</span><span class="faint small">Best ${hi.pick || 0}</span><button class="btn primary sm" data-game="pick">Play</button></div>
        <div class="lgame"><b>🃏 Flip Cards</b><span class="muted small">Your downloaded Chem 14D flashcards.</span><button class="btn primary sm" data-game="flip">Play</button></div>
      </div><div id="lplay"></div></div>`;
    $("#lback").onclick = () => UI.back && SES ? setUI({ mode: "run" }) : setUI({ mode: "home" });
    const G2 = { rush, sort: speedSort, dash, flip, pick };
    $$("[data-game]", root).forEach(b => b.onclick = () => G2[b.dataset.game]($("#lplay")));
    if (UI.play) G2[UI.play]($("#lplay"));
  }
  function finishGame(play, key, score, extra) {
    const hi = L().hi, rec = score > (hi[key] || 0); if (rec) hi[key] = score; save();
    if (G() && score) { award(Math.min(25, Math.ceil(score / 10))); if (rec) burst?.(); }
    play.innerHTML = `<div class="lgameplay" style="text-align:center"><h3>${rec ? "🏆 New best!" : "Time!"} Score ${score}</h3>${extra || ""}<div class="row" style="gap:8px;justify-content:center"><button class="btn" id="lagain">Play again</button>${UI.back && SES ? `<button class="btn primary" id="lresume">Back to my session →</button>` : ""}</div></div>`;
    $("#lagain").onclick = () => ({ rush, sort: speedSort, dash, pick })[key](play); $("#lresume")?.addEventListener("click", () => setUI({ mode: "run" })); renderRail();
  }
  const timer = (play, secs, key, onEnd) => { const end = Date.now() + secs * 1000; const t = setInterval(() => { if (!document.body.contains(play)) return clearInterval(t); const r = Math.max(0, Math.ceil((end - Date.now()) / 1000)); const el = $("#lrt", play); if (el) el.textContent = r + "s"; if (!r) { clearInterval(t); onEnd(); } }, 200); return () => Date.now() < end; };
  async function rush(play) {
    const all = shuffle(await pool(["mcq", "tf"])); if (!all.length) { play.innerHTML = `<p class="muted">Start a lecture first, then this fills with your material.</p>`; return; }
    let k = 0, score = 0, streak = 0; const missed = [];
    const live = timer(play, 60, "rush", () => finishGame(play, "rush", score, missed.length ? `<details style="text-align:left"><summary>Review ${missed.length} missed</summary>${missed.map(q => `<div class="small" style="margin:6px 0"><b>${rich(q.q)}</b><br>${q.type === "tf" ? (q.a ? "True" : "False") : optHtml(q.o[q.a])}${q.why ? ` <span class="muted">· ${rich(q.why)}</span>` : ""}</div>`).join("")}</details>` : ""));
    const show = () => { const q = all[k++ % all.length]; play.innerHTML = `<div class="lgameplay"><div class="row" style="justify-content:space-between"><b id="lrt">60s</b><span>Score <b>${score}</b>${streak > 1 ? ` · 🔥 x${Math.min(5, streak)}` : ""}</span></div><div class="lx">${doHtml(q)}</div></div>`;
      const box = $(".lx", play); bindDo(box, q, sc => { if (sc >= 1) { streak++; score += 10 * Math.min(5, streak); sfx(streak > 2 ? "combo" : "right"); } else { streak = 0; missed.push(q); sfx("wrong"); } setTimeout(() => live() && show(), sc >= 1 ? 250 : 900); }); keyHandler(box); };
    show();
  }
  async function speedSort(play) {
    const sets = (await pool(["sort"])).filter(x => x.bins.length <= 4); if (!sets.length) { play.innerHTML = `<p class="muted">Start a lecture with sorting steps first.</p>`; return; }
    let score = 0, streak = 0, cur, set; const bag = () => { set = sets[Math.floor(Math.random() * sets.length)]; return shuffle(set.items); }; let items = bag();
    const live = timer(play, 45, "sort", () => finishGame(play, "sort", score));
    const next = (msg) => { if (!items.length) items = bag(); cur = items.pop(); play.innerHTML = `<div class="lgameplay" style="text-align:center"><div class="row" style="justify-content:space-between"><b id="lrt">45s</b><span>Score <b>${score}</b>${streak > 1 ? ` · 🔥 ${streak}` : ""}</span></div><div class="faint small">${rich(set.q || "")}</div><div class="ldash">${rich(cur[0])}</div><div class="row" style="gap:8px;justify-content:center;flex-wrap:wrap">${set.bins.map((b, j) => `<button class="btn" data-b="${j}"><kbd>${j + 1}</kbd> ${rich(b)}</button>`).join("")}</div><div class="small muted">${msg || ""}</div></div>`;
      const pick = j => { if (!live()) return; if (j === cur[1]) { streak++; score += 5 + streak; sfx("right"); next(); } else { streak = 0; sfx("wrong"); const w = cur; next(`${w[0].replace(/<[^>]+>/g, "")} → ${set.bins[w[1]]}`); } };
      $$("[data-b]", play).forEach(b => b.onclick = () => pick(+b.dataset.b)); play._k = e => { const j = +e.key - 1; if (j >= 0 && j < set.bins.length) pick(j); }; };
    const kd = e => { if (!document.body.contains(play)) return document.removeEventListener("keydown", kd); play._k?.(e); }; document.addEventListener("keydown", kd);
    next();
  }
  function dash(play) {
    let score = 0, streak = 0, cur;
    const live = timer(play, 30, "dash", () => { document.removeEventListener("keydown", kd); finishGame(play, "dash", score); });
    const next = msg => { cur = SUB[Math.floor(Math.random() * SUB.length)]; play.innerHTML = `<div class="lgameplay" style="text-align:center"><div class="row" style="justify-content:space-between"><b id="lrt">30s</b><span>Score <b>${score}</b>${streak > 1 ? ` · 🔥 ${streak}` : ""}</span></div><div class="ldash">${cur[0]}</div><div class="row" style="gap:10px;justify-content:center"><button class="btn" data-a="op"><kbd>O</kbd> ortho/para</button><button class="btn" data-a="m"><kbd>M</kbd> meta</button></div><div class="small muted">${msg || ""}</div></div>`; $$("[data-a]", play).forEach(b => b.onclick = () => ans(b.dataset.a)); };
    const ans = a => { if (!live()) return; if (cur[1] === a) { streak++; score += 5 + streak; sfx("right"); next(); } else { streak = 0; sfx("wrong"); const w = cur; next(`${w[0]} is ${w[1] === "op" ? "ortho/para" : "meta"}-directing${w[0] === "−Cl" || w[0] === "−Br" ? " (halogens: deactivating but o/p)" : ""}.`); } };
    const kd = e => { if (!document.body.contains(play)) return document.removeEventListener("keydown", kd); if (/^o$/i.test(e.key)) ans("op"); if (/^m$/i.test(e.key)) ans("m"); };
    document.addEventListener("keydown", kd); next();
  }
  // Product Pick: see the drawn reactants + conditions, pick the drawn product (10 rounds)
  async function pick(play) {
    await index(); play.innerHTML = `<div class="lgameplay muted">Drawing structures…</div>`;
    try { await Chem.load(); } catch (e) { play.innerHTML = `<p class="muted">The structure drawer couldn't load.</p>`; return; }
    const org = p => p.filter(s => /c|C(?!l)/.test(s.replace(/\[[^\]]*\]/g, m => /^\[(c|C|CH|C@|nH)/.test(m) ? "C" : "")));
    const fc = S().focus, all = Object.entries(window.LECDRAW || {}).map(([id, v]) => ({ id, ...v, main: org(v.p) })).filter(x => x.main.length);
    // only reactions with reagents written on the arrow; "A → ?" with nothing on the arrow is a guess, not chemistry
    for (const key of new Set(all.map(x => x.id.replace(/-[^-]+$/, "")))) await deck(key).catch(() => null);
    const cond = x => (x.c ?? window.LECDECKS?.[x.id.replace(/-[^-]+$/, "")]?.steps.find(s => s.id === x.id)?.rxn?.c ?? "").trim();
    for (let i = all.length - 1; i >= 0; i--) if (!cond(all[i])) all.splice(i, 1);
    const pref = all.filter(x => !fc || fc === "all" || courseOf(x.id.replace(/-[^-]+$/, "")) === fc), src = pref.length >= 8 ? pref : all;
    if (src.length < 4) { play.innerHTML = `<p class="muted">Not enough drawn reactions yet.</p>`; return; }
    const sig = x => x.main.join("."), rounds = shuffle(src).slice(0, 10); let k = 0, score = 0, streak = 0; const missed = [];
    const optSvg = x => Chem.scheme([{ reactants: [], products: x.main, bare: true }]);
    const next = () => {
      if (k >= rounds.length) return finishGame(play, "pick", score, missed.length ? `<p class="small muted">Missed: ${missed.map(esc).join(", ")}. They're in your lectures.</p>` : "");
      const x = rounds[k++], step = window.LECDECKS?.[x.id.replace(/-[^-]+$/, "")]?.steps.find(s => s.id === x.id);
      const shares = all.filter(y => sig(y) !== sig(x) && y.r.some(s => x.r.includes(s))), rest = shuffle(all.filter(y => sig(y) !== sig(x) && !shares.includes(y)));
      const seen = new Set([sig(x)]), opts = [x]; for (const y of [...shuffle(shares), ...rest]) { if (opts.length >= 4) break; if (!seen.has(sig(y))) { seen.add(sig(y)); opts.push(y); } }
      const ord = shuffle(opts);
      play.innerHTML = `<div class="lgameplay"><div class="row" style="justify-content:space-between"><b>Round ${k}/${rounds.length}</b><span>Score <b>${score}</b>${streak > 1 ? ` · 🔥 ${streak}` : ""}</span></div>
        <div class="ldsvg lpq">${Chem.scheme([{ reactants: x.r, above: x.c ?? step?.rxn?.c ?? "", below: "", products: null }])}</div><p class="small muted" style="text-align:center;margin:4px 0 8px">Which product forms?</p>
        <div class="lpopts">${ord.map((o, i) => `<button class="lpo" data-i="${i}"><kbd>${i + 1}</kbd>${optSvg(o)}</button>`).join("")}</div><div class="lpfb small" role="status"></div></div>`;
      let done = false;
      const choose = i => { if (done) return; done = true; const ok = ord[i] === x; $$(".lpo", play).forEach((b, j) => { b.disabled = true; if (ord[j] === x) b.classList.add("lxright"); else if (j === i) b.classList.add("lxwrong"); });
        if (ok) { streak++; score += 10 * Math.min(4, streak); sfx(streak > 2 ? "combo" : "right"); } else { streak = 0; missed.push(step?.title || x.id); sfx("wrong"); }
        $(".lpfb", play).innerHTML = `<div class="lfb ${ok ? "ok" : "no"}"><b>${ok ? "Yes!" : "Not this time."}</b> ${step?.rxn ? `${rich(step.rxn.r)} → <b>${rich(step.rxn.p)}</b>` : ""}${x.note ? `<div>${rich(x.note)}</div>` : ""}<div class="row" style="justify-content:flex-end;margin-top:6px"><button class="btn primary sm" id="lpn">Next →</button></div></div>`;
        $("#lpn").onclick = next; $("#lpn").focus(); };
      $$(".lpo", play).forEach(b => b.onclick = () => choose(+b.dataset.i)); play._k = e => { const j = +e.key - 1; if (j >= 0 && j < ord.length && !done) choose(j); };
    };
    // the step text (names, conditions) lives in the deck files
    for (const key of new Set(src.map(x => x.id.replace(/-[^-]+$/, "")))) await deck(key).catch(() => null);
    const kd = e => { if (!document.body.contains(play) || !$(".lpo", play)) return document.removeEventListener("keydown", kd); play._k?.(e); }; document.addEventListener("keydown", kd);
    next();
  }
  function flip(play) {
    const sets = { ea: 10, bs: 16, ak: 12 }, pairs = shuffle(Object.entries(sets).flatMap(([p, n]) => [...Array(n / 2)].map((_, i) => [`${BASE}fc/${p}-${String(2 * i + 1).padStart(2, "0")}.png`, `${BASE}fc/${p}-${String(2 * i + 2).padStart(2, "0")}.png`])));
    let k = 0, back = false;
    const paint = () => { play.innerHTML = `<div class="lgameplay" style="text-align:center"><button class="lfcard" aria-label="Flashcard ${k + 1} of ${pairs.length}, ${back ? "answer" : "question"}. Click to flip."><img src="${pairs[k][back ? 1 : 0]}" alt=""></button><div class="row" style="gap:8px;justify-content:center"><button class="btn sm" id="lfp" ${k ? "" : "disabled"}>←</button><span class="faint small">${k + 1}/${pairs.length} · ${back ? "answer" : "say it, then flip (space)"}</span><button class="btn sm" id="lfn" ${k < pairs.length - 1 ? "" : "disabled"}>→</button></div></div>`;
      $(".lfcard", play).onclick = () => { back = !back; paint(); }; $("#lfp").onclick = () => { k--; back = false; paint(); }; $("#lfn").onclick = () => { k++; back = false; paint(); }; };
    const kd = e => { if (!document.body.contains(play) || !$(".lfcard", play)) return document.removeEventListener("keydown", kd); if (e.key === " ") { e.preventDefault(); back = !back; paint(); } if (e.key === "ArrowRight" && k < pairs.length - 1) { k++; back = false; paint(); } if (e.key === "ArrowLeft" && k) { k--; back = false; paint(); } };
    document.addEventListener("keydown", kd); paint();
  }

  const PEDAGOGY = `<ul class="small">
    <li><b>One idea per screen.</b> Breaking material into learner-paced segments lowers cognitive load (Mayer & Moreno, 2003; Mayer, <i>Multimedia Learning</i>, 2009; Sweller, 1988).</li>
    <li><b>An interaction on every screen.</b> Retrieval practice beats rereading (Roediger & Karpicke, 2006). Practice testing and distributed practice are the two techniques Dunlosky et al. (2013) rated "high utility".</li>
    <li><b>Warm-up guesses before a lecture.</b> Pretesting improves later learning even when the guesses are wrong (Richland, Kornell & Kao, 2009).</li>
    <li><b>"Predict, then reveal".</b> Generating an answer yourself is remembered better than reading it (the generation effect: Slamecka & Graf, 1978).</li>
    <li><b>Worked example → your turn with help → practice.</b> Worked examples help novices, and fading the support builds independence (Sweller & Cooper, 1985; Renkl & Atkinson, 2003).</li>
    <li><b>"Explain why" prompts.</b> Self-explanation improves understanding (Chi et al., 1989, 1994).</li>
    <li><b>Feedback that explains each wrong option.</b> Elaborated feedback that targets misconceptions works better than right/wrong alone (Shute, 2008).</li>
    <li><b>Adaptive retry and foundation refreshers.</b> Mastery learning with corrective feedback (Bloom, 1968, 1984) and per-concept mastery estimates in the spirit of knowledge tracing (Corbett & Anderson, 1995). Here it's a simplified version, not a fitted model.</li>
    <li><b>Spaced review with growing gaps, interleaved across lectures.</b> Spacing (Cepeda et al., 2006) and interleaving (Rohrer & Taylor, 2007) improve long-term retention and the ability to pick the right method.</li>
    <li><b>Structure drawings, and a sketchpad to draw them yourself.</b> Drawing what you're learning improves memory and understanding (the drawing effect: Wammes, Meade & Fernandes, 2016; learning by drawing: Van Meter & Garner, 2005; Fiorella & Zhang, 2018). On "predict" steps the product drawing stays hidden until you've guessed.</li>
    <li><b>The original slide next to each idea.</b> Words plus pictures (dual coding: Clark & Paivio, 1991; Mayer's multimedia principle).</li>
    <li><b>Brain dump at the end.</b> Free recall is a strong form of retrieval practice (Karpicke & Blunt, 2011).</li>
    <li><b>Short sprints, frequent small rewards, breaks.</b> Students with ADHD tend to do better with brief tasks and immediate, frequent feedback (e.g., DuPaul & Stoner; Sonuga-Barke's delay-aversion work, 1992). Evidence for specific timers like Pomodoro is thinner, so the length is yours to choose.</li></ul>`;

  // nav + icon
  if (!window.__SL_EMBED && !NAV.some(n => n[0] === "lectures")) { const at = NAV.findIndex(n => n[0] === "notes"); NAV.splice(at + 1, 0, ["lectures", "lectures", "Lectures"]); }
  ICON.lectures = '<path d="M3 6l9-3 9 3-9 3z"/><path d="M7 8v5c0 1.7 2.2 3 5 3s5-1.3 5-3V8"/><path d="M21 6v6"/>';
  // curved-arrow steps for any flashcard (used by the normal Study screen for Chem 14D cards); "" when none fits
  window.lecMechBlock = async c => { try { await index(); } catch (e) { return ""; }
    const plain = h => String(h || "").replace(/<(style|script)[\s\S]*?<\/\1>/gi, " ").replace(/\[smiles\][\s\S]*?\[\/smiles\]/gi, " ").replace(/<sub>(\d+)<\/sub>/gi, (m, d) => [...d].map(x => "₀₁₂₃₄₅₆₇₈₉"[x]).join("")).replace(/<sup>\s*\+\s*<\/sup>/gi, "⁺").replace(/<sup>\s*[−-]\s*<\/sup>/gi, "⁻").replace(/<\/?(sub|sup)[^>]*>/gi, "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ");
    const ms = (window.cardMech?.({ f: plain(c.front), b: plain(String(c.back || "").split("<hr>")[0]) }) || []) /* question + title only: long explanations mention other reactions */.map(k => (window.LECMECH || []).find(m => m.k === k)).filter(Boolean);
    return ms.length ? `<div class="lfmech lstudymech">${mechHtml(ms, true)}</div>` : ""; };
  window.LecDebug = { startLearn, startSkim, startReview, loadCards, learnOrder, dueCards, slideCards, cardData, restore, persist, groupsU, L, UI: () => UI, SES: () => SES, startDeck, startCourse, startGrind, setUI, index, deck, openNotes, loadNotes, slideGroups, lastCopy: () => lastCopy,
    notesCopy: async (k, i) => { const d = await deck(k); await index(); const N = await loadNotes(k); try { await Chem.load(); } catch (e) { } const p = await notesCopyData(d, slideGroups(d), i, N); return { text: p.text, html: await finishHtml(p.html) }; } };
})();
