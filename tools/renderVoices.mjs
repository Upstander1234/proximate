// renderVoices.mjs: record, ahead of time, what patients and bystanders are likely to say, so the game
// plays it at once instead of generating it on the player's machine.
//   node tools/renderVoices.mjs            the scenarios playable in 3D
// Writes public/voice/<key>.mp3 and manifest.json. Needs ffmpeg. Lines already recorded are skipped.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { KokoroTTS } from "kokoro-js";
import { interview } from "../src/sim3d/call/interview.js";
import { PLAYABLE, loadScenario } from "../src/sim3d/call/scenario3d.js";
import { LIKELY_QUESTIONS } from "../src/sim3d/call/likelyQuestions.js";
import { spokenPart, chunks, voiceFor, lineKey, FILLERS, STOCK } from "../src/dialogue/voice/lines.js";

const OUT = "public/voice";
mkdirSync(OUT, { recursive: true });
const jobs = new Map();
for (const key of PLAYABLE) {
  const sc = loadScenario(key);
  for (const who of ["patient", "bystander"]) {
    const profile = voiceFor(key, who, who === "bystander" ? "male" : sc.sex);
    const lines = [...STOCK, ...FILLERS].map((l) => `"${l}"`);
    const state = { patientName: sc.name, t: 0 }, asked = {};
    // Each question fresh (the answer to a first ask) and in sequence (what is left on a later one).
    for (const q of [...LIKELY_QUESTIONS, ...LIKELY_QUESTIONS]) {
      for (const n of [{ ...state }, asked]) {
        Object.assign(n, { ...state, ...n });
        for (const h of interview(n, { _cons: "awake", rr: 16, spo2: 98, hr: 80, sbp: 120 }, q, sc, { toBystander: who === "bystander" })) lines.push(h.say);
      }
    }
    for (const line of lines) {
      const text = spokenPart(line);
      // Names are drawn per call, so those are generated in the game.
      if (!text || text.includes(sc.name)) continue;
      for (const part of [...chunks(text), ...chunks(text, { breathless: true })]) jobs.set(lineKey(profile, part), { part, profile });
    }
  }
}

const todo = [...jobs].filter(([k]) => !existsSync(join(OUT, `${k}.mp3`)));
console.log(`${jobs.size} lines, ${todo.length} to record`);
if (todo.length) {
  const tts = await KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", { dtype: "fp32", device: "cpu" });
  const wav = join(tmpdir(), `proximate-voice-${process.pid}.wav`);
  let done = 0;
  for (const [key, { part, profile }] of todo) {
    await (await tts.generate(part, profile)).save(wav);
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", wav, "-ac", "1", "-b:a", "64k", join(OUT, `${key}.mp3`)]);
    if (++done % 25 === 0) console.log(`${done}/${todo.length}`);
  }
  rmSync(wav, { force: true });
}
// Recordings of lines that have since changed are removed with them.
for (const f of readdirSync(OUT)) if (f.endsWith(".mp3") && !jobs.has(f.slice(0, -4))) rmSync(join(OUT, f));
writeFileSync(join(OUT, "manifest.json"), JSON.stringify({ lines: [...jobs.keys()] }));
console.log("done");
