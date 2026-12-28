// verifyImmersion.mjs: the logic under the 3D game's senses, in Node: room reverb and how a
// room is told from a probe, footsteps by surface, the sun's position and light, the mixer
// (against a stand-in audio context), and music track picking. Nothing here checks how
// anything sounds or looks; that needs a browser and ears.
import { ROOMS, impulseResponse, classifyRoom } from "../sim3d/audio/rooms.js";
import { surfaceOf, stepRecipe, SURFACES } from "../sim3d/audio/footing.js";
import { sunPosition, sunVector, lightFor } from "../sim3d/render/daylight.js";
import { createMixer, BUSES } from "../sim3d/audio/mixer.js";
import { createRadio } from "../sim3d/audio/radio.js";
import { pickNext, sourceGain } from "../sim3d/audio/music.js";
import { createCitySound, soundMix, pickSound, nextGap, dayPart, placeKind, KINDS } from "../sim3d/audio/citySound.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const near = (a, b, tol) => Math.abs(a - b) <= tol;

// Rooms: each impulse response decays at its room's rate (Schroeder backward integration, -5 to -25 dB fit).
const SR = 24000;
for (const kind of Object.keys(ROOMS)) {
  const { left, right } = impulseResponse(kind, SR);
  let e = 0; for (const ch of [left, right]) for (const v of ch) e += v * v;
  const ok = left.length === right.length && near(e, 1, 1e-3) && left.every(Number.isFinite);
  // Energy decay curve of the left channel.
  const edc = new Float64Array(left.length);
  let acc = 0; for (let i = left.length - 1; i >= 0; i--) { acc += left[i] * left[i]; edc[i] = acc; }
  const db = (i) => 10 * Math.log10(edc[i] / edc[0]);
  const at = (target) => { let i = 0; while (i < edc.length - 1 && db(i) > target) i++; return i / SR; };
  const rt = (at(-25) - at(-5)) * 3; // T20 extrapolated to 60 dB
  check(`room ${kind}: normalized, decays at about its RT60`, ok && rt > ROOMS[kind].rt60 * 0.7 && rt < ROOMS[kind].rt60 * 1.3, `RT ${rt.toFixed(2)} s vs ${ROOMS[kind].rt60}`);
}
const a1 = impulseResponse("room", SR), a2 = impulseResponse("room", SR);
check("an impulse response is the same every time", a1.left.every((v, i) => v === a2.left[i]));
check("a stairwell rings longer than a room, a cab least", ROOMS.stairwell.rt60 > ROOMS.room.rt60 && ROOMS.room.rt60 > ROOMS.cab.rt60);

// Telling the room from a probe.
const ring = (d) => Array(8).fill(d);
check("open sky, nothing near: open", classifyRoom({ up: Infinity, spans: ring(Infinity) }) === "open");
check("open sky between facades: street", classifyRoom({ up: Infinity, spans: [8, Infinity, 9, Infinity, 8, Infinity, 10, Infinity] }) === "street");
check("a ceiling and walls a few meters off: room", classifyRoom({ up: 1.0, spans: ring(2.5), floor: "wood" }) === "room");
check("small with a tiled floor: bathroom", classifyRoom({ up: 1.0, spans: ring(1.2), floor: "tile" }) === "bathroom");
check("narrow and long: corridor", classifyRoom({ up: 1.0, spans: [6, 0.8, 6, 0.8, 6, 0.8, 6, 0.8] }) === "corridor");
check("wide or tall: hall", classifyRoom({ up: 1.0, spans: ring(14) }) === "hall" && classifyRoom({ up: 7, spans: ring(4) }) === "hall");
check("on a flight of stairs: stairwell", classifyRoom({ up: 2, spans: ring(2), stairs: true }) === "stairwell");
check("inside the ambulance: cab or box", classifyRoom({ vehicle: "cab" }) === "cab" && classifyRoom({ vehicle: "box", up: Infinity }) === "box");

// Footing.
const want = { w_floor_tile: "tile", w_floor_wood: "wood", w_floor_vinyl: "vinyl", w_floor_concrete: "concrete", w_asphalt: "asphalt",
  w_sidewalk: "concrete", w_grass: "grass", w_dirt: "dirt", w_plaza: "concrete", w_apron: "asphalt", ground: "concrete", "": "hard", w_roof_tar: "hard" };
const wrong = Object.entries(want).filter(([n, k]) => surfaceOf(n) !== k);
check("surfaces from world material names", !wrong.length, wrong.map(([n]) => `${n}->${surfaceOf(n)}`).join(", "));
check("every surface has a step", SURFACES.every((s) => stepRecipe(s).length > 0));
check("hurrying is louder", stepRecipe("wood", { hurry: true })[0].level > stepRecipe("wood")[0].level);
check("carpet is softer than tile", stepRecipe("carpet")[0].level < stepRecipe("tile")[0].level);

// Sun. Northwood takes Los Angeles's latitude (34.05 N): noon elevation is 90 - lat + declination.
const dec = new Date(2026, 11, 21), jun = new Date(2026, 5, 21), mar = new Date(2026, 2, 20);
const noonOf = (d) => { let best = { elevation: -99 }, h = 0; for (let t = 10; t <= 14; t += 1 / 60) { const p = sunPosition(d, t); if (p.elevation > best.elevation) { best = p; h = t; } } return { ...best, hour: h }; };
const nd = noonOf(dec), nj = noonOf(jun), nm = noonOf(mar);
check("winter solstice noon elevation about 32.5 degrees", near(nd.elevation, 32.5, 1), nd.elevation.toFixed(1));
check("summer solstice noon elevation about 79.4 degrees", near(nj.elevation, 79.4, 1), nj.elevation.toFixed(1));
check("equinox noon elevation about 56 degrees", near(nm.elevation, 56, 1.2), nm.elevation.toFixed(1));
check("the sun is due south at solar noon", near(nd.azimuth, 180, 2), nd.azimuth.toFixed(1));
check("solar noon falls near 11:50 standard time (longitude and the equation of time)", near(nd.hour, 11.87, 0.15), nd.hour.toFixed(2));
check("morning sun in the east, afternoon in the west", sunPosition(dec, 9).azimuth < 180 && sunPosition(dec, 15).azimuth > 180);
let rise = 0; for (let t = 5; t < 9; t += 1 / 60) if (sunPosition(dec, t).elevation > -0.83) { rise = t; break; }
check("December sunrise about 6:55 (Los Angeles)", near(rise, 6.92, 0.15), `${Math.floor(rise)}:${String(Math.round((rise % 1) * 60)).padStart(2, "0")}`);
check("midnight is dark", sunPosition(dec, 0).elevation < -20);
const v = sunVector({ elevation: 0, azimuth: 90 });
check("sun vector: on the horizon due east is +x", near(v.x, 1, 1e-9) && near(v.y, 0, 1e-9) && near(v.z, 0, 1e-9));
const hi = lightFor(60), lo = lightFor(5), dark = lightFor(-10);
check("high sun keeps the old fixed lighting", near(hi.sun, 2.2, 1e-9) && near(hi.bounce, 1, 1e-9) && near(hi.env, 0.85, 1e-9));
check("low sun is dimmer and warmer, night is dark", lo.sun < hi.sun && lo.sunColor[2] < hi.sunColor[2] && dark.sun === 0 && dark.env < 0.1);
const call = sunPosition(dec, 10.5);
check("the first call's 10:30 in December is daylight", call.elevation > 20, call.elevation.toFixed(1));

// Mixer, against a stand-in audio context.
const targets = [];
const param = (owner, name) => ({ value: 1, setTargetAtTime(v) { this.value = v; targets.push([owner, name, v]); } });
const nodeOf = (kind) => () => { const n = { kind, connect() {}, disconnect() {} }; n.gain = param(n, "gain"); n.threshold = param(n); n.knee = param(n); n.ratio = param(n); n.attack = param(n); n.release = param(n); return n; };
const stub = { currentTime: 0, sampleRate: 8000, destination: {}, createGain: nodeOf("gain"), createDynamicsCompressor: nodeOf("comp"),
  createConvolver: () => ({ kind: "conv", buffer: null, connect() {}, disconnect() {} }),
  createBuffer: (ch, n) => { const data = [new Float32Array(n), new Float32Array(n)]; return { getChannelData: (c) => data[c] }; } };
const mx = createMixer(stub);
check("every bus exists", BUSES.every((b) => mx.bus(b) && mx.bus(b) !== mx.bus(b === "voice" ? "foley" : "voice")));
mx.setRoom("bathroom");
check("entering a room sets it", mx.room === "bathroom");
mx.setRoom("stairwell");
const wets = targets.filter(([, , val]) => val === ROOMS.stairwell.wet || val === 0);
check("a change of room crossfades the two reverbs", mx.room === "stairwell" && wets.length >= 2);
mx.setRoom("nowhere");
check("an unknown room is ignored", mx.room === "stairwell");
targets.length = 0; mx.speaking(true);
check("speech dips the street and the music", targets.some(([, , val]) => val === 0.6) && targets.some(([, , val]) => val === 0.5));
targets.length = 0; mx.speaking(false);
check("and they come back when it stops", targets.length > 0 && targets.every(([, , val]) => val === 1));
mx.speaking(false);
targets.length = 0; mx.speaking(true);
check("an extra stop does not leave the beds stuck", targets.some(([, , val]) => val === 0.6));

// The radio: keyed up and let go, other units, and two people over each other.
const made = [];
const aparam = () => ({ value: 1, log: [], setValueAtTime(v, t) { this.log.push(["set", v, t]); }, setTargetAtTime(v, t) { this.log.push(["to", v, t]); }, linearRampToValueAtTime(v, t) { this.log.push(["ramp", v, t]); } });
const anode = (kind) => () => { const n = { kind, started: null, stopped: null, connect() {}, disconnect() {}, start(t) { n.started = t ?? 0; }, stop(t) { n.stopped = t ?? 0; },
  gain: aparam(), frequency: aparam(), Q: aparam() }; made.push(n); return n; };
const air = { currentTime: 10, sampleRate: 8000, createGain: anode("gain"), createBiquadFilter: anode("filter"), createWaveShaper: anode("shaper"),
  createOscillator: anode("osc"), createBufferSource: anode("noise"), createBuffer: (ch, n) => { const d = new Float32Array(n); return { getChannelData: () => d }; } };
const fresh = (rng) => { const radio = createRadio(air, air.createGain(), { rng }); made.length = 0; return radio; };
const srcs = (kind) => made.filter((n) => n.kind === kind);
let radio = fresh(() => 0.9);
const tx = radio.transmission({ stepOn: 0 });
tx.start(); tx.start();
const open = srcs("noise");
check("keying up: one click and one bed of static, however often start is called", open.length === 2 && open[0].stopped != null && open[1].stopped == null);
tx.end(); tx.end();
check("letting go stops the static and sounds one squelch tail", open[1].stopped != null && srcs("noise").length === 3);
radio = fresh(() => 0.1);
radio.transmission({ stepOn: 0.4 }).start();
check("another unit can key over a transmission: a second voice and the whistle", srcs("osc").length === 2);
radio = fresh(() => 0.9);
check("other units' traffic has a length and a voice", radio.chatter() > 1 && srcs("osc").length === 1 && srcs("osc")[0].stopped != null);
radio = fresh(() => 0.1);
radio.chatter();
check("sometimes two of them talk at once", srcs("osc").length === 3);
radio = fresh(() => 0.9);
for (let i = 0; i < 100; i++) radio.update(1, { quiet: true });
check("nothing comes over while the player is on the air", made.length === 0);
for (let i = 0; i < 4; i++) radio.update(1);
check("nor in the seconds right after", made.length === 0);
for (let i = 0; i < 60; i++) radio.update(1);
check("left alone, traffic comes over", srcs("osc").length >= 1);
radio = fresh(() => 0.9);
for (let i = 0; i < 100; i++) radio.update(1, { level: 0 });
check("with the volume at zero there is no traffic", made.length === 0);

// Music.
const tracks = [{ file: "a.mp3", use: ["radio"] }, { file: "b.mp3", use: ["radio", "store"] }, { file: "c.mp3", use: ["background"] }];
let r = 0; const seq = () => (r = (r + 0.37) % 1);
const picks = Array.from({ length: 10 }, () => pickNext(tracks, "radio", "a.mp3", seq).file);
check("a radio does not repeat the track it just played when it has another", picks.every((f) => f === "b.mp3"));
check("a use with one track plays it again", pickNext(tracks, "background", "c.mp3").file === "c.mp3");
check("no track for a use: silence", pickNext(tracks, "tv") === null && pickNext([], "radio") === null);
check("a world source fades with distance and stops far away", sourceGain(1) === 1 && sourceGain(15) < sourceGain(3) && sourceGain(60) === 0);

// City sounds: what is heard where and when, and that every sound asks Web Audio for legal values.
const zones = ["downtown", "commercial", "residential", "industrial", "campus", "medical", "park", "tokyo", "nyWalkup", "la", "suburb"];
check("every map zone sounds like something, night and day", zones.every((z) => [3, 7, 12].every((h) => Object.keys(soundMix(z, h)).length > 2 && Object.keys(soundMix(z, h)).every((k) => KINDS.includes(k)))));
check("an unknown zone sounds residential", placeKind(null) === "residential" && placeKind("tokyo") === "commercial");
check("day, dawn and night by the clock", dayPart(12) === "day" && dayPart(6) === "dawn" && dayPart(23) === "night" && dayPart(27) === "night");
check("birds by day, crickets by night", soundMix("park", 12).bird > 0 && !soundMix("park", 12).cricket && soundMix("park", 23).cricket > 0 && !soundMix("park", 23).bird);
check("a park is birdier than downtown, downtown busier with cars", soundMix("park", 12).bird > soundMix("downtown", 12).bird && soundMix("downtown", 12).car > soundMix("park", 12).car);
check("downtown is busier than a residential street, and nights are quieter", nextGap("downtown", 12, () => 0.5) < nextGap("residential", 12, () => 0.5) && nextGap("downtown", 23, () => 0.5) > nextGap("downtown", 12, () => 0.5));
check("picking by weight reaches both ends of a mix", pickSound({ a: 1, b: 3 }, () => 0) === "a" && pickSound({ a: 1, b: 3 }, () => 0.99) === "b");
const bad = [];
const strict = () => { const p = { value: 0 }; for (const m of ["setValueAtTime", "setTargetAtTime", "linearRampToValueAtTime", "exponentialRampToValueAtTime"]) p[m] = (val, t) => { if (!Number.isFinite(val) || !(t >= 0) || (m.startsWith("exp") && !(val > 0))) bad.push([m, val, t]); }; return p; };
let nodes = 0;
const snode = () => { nodes++; return { connect() {}, disconnect() {}, start() {}, stop(t) { if (!(t >= 0)) bad.push(["stop", t]); }, gain: strict(), frequency: strict(), Q: strict(), pan: strict() }; };
const sky = { currentTime: 0, createGain: snode, createBiquadFilter: snode, createOscillator: snode, createBufferSource: snode, createStereoPanner: snode };
let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const city = createCitySound(sky, {}, { noise: {}, rnd });
let lengths = true;
for (let i = 0; i < 40; i++) for (const k of KINDS) { sky.currentTime += 1; const len = city.play(k); if (!(len > 0 && len <= 12)) lengths = false; }
check("every city sound plays with legal values and ends", lengths && !bad.length, JSON.stringify(bad.slice(0, 3)));
const heard = [];
for (let t = 0; t < 120; t += 0.1) { sky.currentTime = 1000 + t; const k = city.update({ zone: () => "downtown", hour: 12 }); if (k) heard.push(k); }
check("left walking downtown, sounds come every few seconds", heard.length > 25 && heard.length < 90 && new Set(heard).size >= 4, `${heard.length} in two minutes`);
nodes = 0; sky.currentTime = 1200.01;
city.update({ zone: "downtown" });
check("after a long gap one sound comes, not a backlog", nodes < 60, `${nodes} nodes`);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
