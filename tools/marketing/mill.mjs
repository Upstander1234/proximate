// mill.mjs: a local content mill for Proximate videos. The person on the mic reads the scripts; the tool does the rest.
// It never publishes anything: it writes files under marketing_out/<slug>/ and stops there.
//
//   node tools/marketing/mill.mjs list
//   node tools/marketing/mill.mjs new <episode> [slug]     copy an episode (tools/marketing/episodes/<episode>.json) into marketing_out/<slug>/
//   node tools/marketing/mill.mjs capture <slug>           record the game once while each scene's steps run (needs the dev server: npm run dev)
//   node tools/marketing/mill.mjs script <slug>            script.md: what to read, scene by scene, with a time estimate
//   node tools/marketing/mill.mjs voice <slug>             teleprompter at http://localhost:5600: read a scene, it records and saves voice/<scene>.webm
//   node tools/marketing/mill.mjs assemble <slug> [--draft]   captions + clips + voice -> out.mp4 (--draft: no voice yet, scenes last as long as the estimate)
//
// Environment: PROXIMATE_URL (default http://localhost:5173), PROXIMATE_CHROMIUM (a browser to use), HEADED=1 to watch the capture.
import { chromium } from "playwright";
import { execFileSync, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync, createWriteStream } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..");
const OUT = join(ROOT, "marketing_out");
const BASE = process.env.PROXIMATE_URL || "http://localhost:5173";
const WPM = 150;                                   // reading speed for estimates, words per minute
const FORMATS = { vertical: { w: 720, h: 1280 }, landscape: { w: 1280, h: 720 } };
const px = (f) => ({ width: f.w, height: f.h });
const [cmd, a1, a2] = process.argv.slice(2);
const flag = (f) => process.argv.includes(f);

const dir = (slug) => join(OUT, slug);
const load = (slug) => {
  const p = join(dir(slug), "episode.json");
  if (!existsSync(p)) { console.error(`no project ${slug}; run: new <episode> ${slug}`); process.exit(1); }
  return JSON.parse(readFileSync(p, "utf8"));
};
const words = (t) => (t.match(/\S+/g) || []).length;
const estimate = (scene) => Math.max(scene.seconds || 0, (words(scene.say || "") / WPM) * 60 + 0.6);
const probe = (f) => parseFloat(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString());
const ff = (...args) => { const r = spawnSync("ffmpeg", ["-y", "-v", "error", ...args], { stdio: "inherit" }); if (r.status) { console.error("ffmpeg failed"); process.exit(1); } };
const voiceFile = (slug, id) => ["webm", "m4a", "mp3", "wav", "ogg"].map((e) => join(dir(slug), "voice", `${id}.${e}`)).find(existsSync);

if (cmd === "list") {
  for (const f of readdirSync(join(HERE, "episodes")).filter((n) => n.endsWith(".json"))) {
    const e = JSON.parse(readFileSync(join(HERE, "episodes", f), "utf8"));
    console.log(`${f.replace(/\.json$/, "").padEnd(22)} ${e.title}  (${e.format}, ${e.scenes.length} scenes)`);
  }
} else if (cmd === "new") {
  const src = join(HERE, "episodes", `${a1}.json`);
  if (!existsSync(src)) { console.error(`no episode ${a1}; try: list`); process.exit(1); }
  const slug = a2 || a1;
  mkdirSync(join(dir(slug), "voice"), { recursive: true });
  copyFileSync(src, join(dir(slug), "episode.json"));
  console.log(`created ${dir(slug)}; edit episode.json to change the scenes or the words`);
} else if (cmd === "script") {
  const e = load(a1);
  let total = 0;
  const lines = [`# ${e.title}`, "", `Read each scene on its own. About ${WPM} words a minute. The picture follows what you say, so pause between scenes.`, ""];
  e.scenes.forEach((s, i) => {
    const sec = estimate(s); total += sec;
    lines.push(`## ${i + 1}. ${s.id}  (about ${sec.toFixed(0)} s, ${words(s.say || "")} words)`, "", s.say || "(no narration)", "");
  });
  lines.push(`Total about ${Math.round(total)} s.`, "");
  writeFileSync(join(dir(a1), "script.md"), lines.join("\n"));
  console.log(lines.join("\n"));
} else if (cmd === "capture") {
  const e = load(a1);
  const fmt = FORMATS[e.format || "vertical"];
  const vdir = join(dir(a1), "rec"); rmSync(vdir, { recursive: true, force: true }); mkdirSync(vdir, { recursive: true });
  const browser = await chromium.launch({ headless: !process.env.HEADED, executablePath: process.env.PROXIMATE_CHROMIUM || undefined,
    args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
  const ctx = await browser.newContext({ viewport: px(fmt), recordVideo: { dir: vdir, size: px(fmt) } });
  const page = await ctx.newPage();
  const t0 = Date.now();
  await page.goto(BASE + e.url);
  const marks = [];
  for (const s of e.scenes) {
    const start = (Date.now() - t0) / 1000;
    for (const st of s.steps || []) {
      if (st.wait) await page.waitForTimeout(st.wait);
      if (st.js) await page.evaluate(st.js);
      if (st.click) await page.getByText(st.click, { exact: false }).first().click();
      if (st.key) await page.keyboard.press(st.key);
    }
    const spent = (Date.now() - t0) / 1000 - start;
    await page.waitForTimeout(Math.max(0, ((s.seconds || 4) - spent) * 1000));
    marks.push({ id: s.id, start, seconds: (Date.now() - t0) / 1000 - start });
  }
  await ctx.close(); await browser.close();
  const vid = readdirSync(vdir).find((n) => n.endsWith(".webm"));
  renameSync(join(vdir, vid), join(dir(a1), "recording.webm"));
  writeFileSync(join(dir(a1), "marks.json"), JSON.stringify(marks, null, 2));
  console.log(`recorded ${marks.length} scenes -> ${join(dir(a1), "recording.webm")}`);
} else if (cmd === "voice") {
  const e = load(a1);
  const page = `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>${e.title}</title>
<style>body{margin:0;background:#101214;color:#f3f1ea;font:28px/1.5 system-ui,sans-serif}main{max-width:900px;margin:0 auto;padding:24px}
h1{font-size:18px;color:#9aa3ab;margin:0 0 12px}.scene{padding:18px;border-radius:12px;margin:12px 0;background:#1a1e22}.scene.on{outline:3px solid #e3b93c}
.say{font-size:40px}button{font:inherit;font-size:20px;padding:8px 16px;margin:8px 8px 0 0;border-radius:8px;border:0;background:#2d333a;color:#fff}.rec{background:#b3261e}.ok{color:#6ecb7f;font-size:18px}</style>
<main><h1>${e.title}: click Record, read the scene, click Stop. It saves into voice/.</h1><div id=list></div></main>
<script>const scenes=${JSON.stringify(e.scenes.map((s) => ({ id: s.id, say: s.say || "" })))};let cur=null,rec=null,chunks=[];
const list=document.getElementById('list');scenes.forEach(s=>{const d=document.createElement('div');d.className='scene';d.id='s_'+s.id;
d.innerHTML='<div class=say></div><button class=r>Record</button><span class=ok></span>';d.querySelector('.say').textContent=s.say||'(no narration)';list.appendChild(d);
const b=d.querySelector('.r'),ok=d.querySelector('.ok');b.onclick=async()=>{if(rec){rec.stop();return}
const st=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});chunks=[];rec=new MediaRecorder(st);
rec.ondataavailable=e=>chunks.push(e.data);rec.onstop=async()=>{st.getTracks().forEach(t=>t.stop());const blob=new Blob(chunks,{type:'audio/webm'});
await fetch('/voice/'+s.id,{method:'POST',body:blob});rec=null;b.textContent='Record again';b.classList.remove('rec');d.classList.remove('on');ok.textContent=' saved '+(blob.size/1024|0)+' kB'};
rec.start();b.textContent='Stop';b.classList.add('rec');d.classList.add('on')}});</script>`;
  const server = createServer((req, res) => {
    const m = req.url.match(/^\/voice\/([\w-]+)$/);
    if (req.method === "POST" && m) {
      mkdirSync(join(dir(a1), "voice"), { recursive: true });
      const f = join(dir(a1), "voice", `${m[1]}.webm`);
      req.pipe(createWriteStream(f)).on("finish", () => { res.end("ok"); console.log("saved", f); });
    } else { res.setHeader("content-type", "text/html"); res.end(page); }
  });
  server.listen(5600, "127.0.0.1", () => console.log("teleprompter: http://localhost:5600  (Ctrl-C to stop)"));
} else if (cmd === "assemble") {
  const e = load(a1);
  const D = dir(a1), fmt = FORMATS[e.format || "vertical"];
  const rec = join(D, "recording.webm");
  if (!existsSync(rec)) { console.error("no recording.webm; run capture first"); process.exit(1); }
  const marks = JSON.parse(readFileSync(join(D, "marks.json"), "utf8"));
  const work = join(D, "work"); rmSync(work, { recursive: true, force: true }); mkdirSync(work, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.PROXIMATE_CHROMIUM || undefined });
  const cap = await (await browser.newContext({ viewport: { width: fmt.w, height: 220 }, deviceScaleFactor: 1 })).newPage();
  const segs = [];
  for (let i = 0; i < e.scenes.length; i++) {
    const s = e.scenes[i], mk = marks.find((m) => m.id === s.id) || marks[i];
    const vf = voiceFile(a1, s.id);
    if (!vf && !flag("--draft")) { console.error(`no voice for scene ${s.id}; record it (voice) or use --draft`); process.exit(1); }
    const dur = vf ? probe(vf) + 0.4 : estimate(s);
    // captions: short phrases, timed by their share of the characters
    const phrases = (s.say || "").split(/(?<=[.,;:!?])\s+/).flatMap((p) => { const w = p.split(/\s+/); const out = []; for (let k = 0; k < w.length; k += 7) out.push(w.slice(k, k + 7).join(" ")); return out; }).filter(Boolean);
    const chars = phrases.reduce((n, p) => n + p.length, 0) || 1;
    let t = 0; const overlays = [];
    for (let k = 0; k < phrases.length; k++) {
      const span = ((dur - 0.4) * phrases[k].length) / chars;
      await cap.setContent(`<body style="margin:0;background:transparent;display:flex;align-items:flex-end;justify-content:center;height:220px"><div style="margin:0 24px 28px;padding:10px 18px;border-radius:14px;background:rgba(16,18,20,.78);color:#fff;font:700 ${Math.round(fmt.w / 20)}px/1.25 system-ui,sans-serif;text-align:center"></div></body>`);
      await cap.evaluate((txt) => { document.querySelector("div").textContent = txt; }, phrases[k]);
      const png = join(work, `${s.id}_${k}.png`); await cap.screenshot({ path: png, omitBackground: true });
      overlays.push({ png, a: t, b: t + span }); t += span;
    }
    const seg = join(work, `${i}_${s.id}.mp4`);
    const src = Math.min(mk.seconds, dur);
    const args = ["-ss", String(mk.start), "-t", String(src), "-i", rec];
    overlays.forEach((o) => args.push("-i", o.png));
    if (vf) args.push("-i", vf); else args.push("-f", "lavfi", "-t", String(dur), "-i", "anullsrc=r=44100:cl=mono");
    let g = `[0:v]fps=30,scale=${fmt.w}:${fmt.h}:force_original_aspect_ratio=increase,crop=${fmt.w}:${fmt.h},tpad=stop_mode=clone:stop_duration=${Math.max(0, dur - src + 0.1).toFixed(2)}[v0]`;
    overlays.forEach((o, k) => { g += `;[v${k}][${k + 1}:v]overlay=0:${fmt.h - 240}:enable='between(t,${o.a.toFixed(2)},${o.b.toFixed(2)})'[v${k + 1}]`; });
    args.push("-filter_complex", g, "-map", `[v${overlays.length}]`, "-map", `${overlays.length + 1}:a`, "-af", "apad,aresample=44100", "-ac", "1", "-t", dur.toFixed(2),
      "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "fast", "-crf", "20", "-c:a", "aac", "-b:a", "128k", seg);
    ff(...args);
    segs.push(seg);
    console.log(`scene ${s.id}: ${dur.toFixed(1)} s${vf ? "" : " (draft)"}`);
  }
  await browser.close();
  writeFileSync(join(work, "list.txt"), segs.map((f) => `file '${f}'`).join("\n"));
  const out = join(D, flag("--draft") ? "draft.mp4" : "out.mp4");
  ff("-f", "concat", "-safe", "0", "-i", join(work, "list.txt"), "-c", "copy", out);
  console.log(`wrote ${out}  (nothing is published; that stays with you)`);
} else {
  console.log(readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(0, 14).join("\n"));
}
