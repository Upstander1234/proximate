// monitor.js: the crew's portable monitor/defibrillator, as a thing in the world. It rides in the
// ambulance apart from the jump bag, is carried to the patient and set on the floor at their side,
// and its sensors trail back to it on cables once they are on the patient. Its screen is drawn
// every frame from monitorLogic.js (what the sensors picked up), never from the physiology, and
// its tones are synthesized here. Original design: no maker's layout, label or sound is copied.
// Spec: src/assets/equipment/monitor.md.
import "@babylonjs/loaders/glTF";
import { MeshBuilder, TransformNode, Color3, Vector3, DynamicTexture, StandardMaterial, ImportMeshAsync } from "@babylonjs/core";
import { toonMaterial, applyToon } from "../render/toon.js";
import { publicUrl } from "../../publicUrl.js";
import { createMonitorLogic, ecgSample, plethSample, capnoSample, bagCapnoSample, pacedSample } from "./monitorLogic.js";
import { TONE_CUES } from "./monitorSelfTest.js";
import { CHARGE_S, PACE_RATE, hasRWave } from "./cardiacLogic.js";
import { METRONOME_RATE } from "../call/cprFeedback.js";
import { LOOSE, RELEASE_M } from "../../world/gravity.js";
import { MONITOR_SIZE } from "../world/dimensions.js";
import { CARRIED, HANDLE_Y } from "../people/holdCase.js";

const STOWED = { x: -0.72, y: 0.86, z: 0.32 }; // on the curb-side shelf, aft of the jump bag
const W = 512, H = 320;                          // screen texture, pixels
const SWEEP_S = 4;                               // seconds across the trace area (25 mm/s on a 10 cm trace)
const TRACE_W = 380;                             // pixels of trace; the numbers sit to the right

/** Toon-shaded case, built from primitives. Origin at the floor under the middle of the case; front is +z. */
function buildModel(scene, root) {
  const mat = (name, hex, opts) => toonMaterial(scene, `mon_${name}`, Color3.FromHexString(hex), opts);
  const charcoal = mat("case", "#2E3236"), bumper = mat("bumper", "#D9772B"), bezel = mat("bezel", "#4A5056");
  const black = mat("black", "#141618"), knobM = mat("knob", "#C9CDD1"), pouchM = mat("pouch", "#23282C");
  const red = mat("shock", "#B3261E"), green = mat("power", "#3E8E4E");
  const shell = []; // the primitive case; replaced by public/models/monitor.glb when that loads (the screen and the ports stay)
  const box = (name, w, h, d, x, y, z, m) => {
    const b = MeshBuilder.CreateBox(`mon_${name}`, { width: w, height: h, depth: d }, scene);
    b.parent = root; b.position.set(x, y, z); b.material = m; shell.push(b); return b;
  };
  const cyl = (name, dia, h, x, y, z, m, rotX = Math.PI / 2) => {
    const c = MeshBuilder.CreateCylinder(`mon_${name}`, { diameter: dia, height: h, tessellation: 14 }, scene);
    c.parent = root; c.position.set(x, y, z); c.rotation.x = rotX; c.material = m; shell.push(c); return c;
  };
  // [A] a transport monitor/defibrillator is about 33 x 28 x 25 cm without pouches.
  box("body", MONITOR_SIZE.width, MONITOR_SIZE.height, MONITOR_SIZE.depth, 0, 0.145, 0, charcoal);
  box("base", 0.35, 0.03, 0.24, 0, 0.015, 0, bumper);                 // rubber foot ring
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(`corner${sx}${sz}`, 0.03, 0.26, 0.03, sx * 0.165, 0.14, sz * 0.11, bumper);
  box("bezel", 0.31, 0.2, 0.012, 0, 0.155, 0.114, bezel);
  box("screenwell", 0.205, 0.135, 0.006, -0.035, 0.175, 0.121, black);
  // The screen itself: unlit, its own light.
  const scr = MeshBuilder.CreatePlane("mon_screen", { width: 0.195, height: 0.122 }, scene);
  scr.parent = root; scr.position.set(-0.035, 0.175, 0.1245); scr.rotation.y = Math.PI;
  const tex = new DynamicTexture("mon_screen_tex", { width: W, height: H }, scene, false);
  const sm = new StandardMaterial("mon_screen_mat", scene);
  sm.diffuseColor = Color3.Black(); sm.specularColor = Color3.Black();
  sm.emissiveTexture = tex; sm.disableLighting = true; sm.backFaceCulling = true;
  scr.material = sm;
  // Beside the screen (on the viewer's left): the energy selector knob, and below it a column of soft keys.
  cyl("knob", 0.05, 0.025, 0.105, 0.215, 0.125, knobM);
  box("knobpointer", 0.006, 0.02, 0.004, 0.105, 0.228, 0.139, black);
  const keys = {};
  [["silence", 0.165], ["nibp", 0.145], ["menu", 0.125]].forEach(([k, y]) => { keys[k] = box(`key_${k}`, 0.04, 0.014, 0.008, 0.105, y, 0.12, bezel); });
  keys.charge = box("key_charge", 0.022, 0.022, 0.008, 0.085, 0.085, 0.12, mat("charge", "#E0B63A"));
  keys.shock = cyl("key_shock", 0.026, 0.01, 0.125, 0.085, 0.122, red);
  keys.power = cyl("key_power", 0.016, 0.008, -0.13, 0.075, 0.122, green);
  // Below the screen: a strip of trend keys.
  for (let i = 0; i < 4; i++) box(`soft${i}`, 0.036, 0.012, 0.006, -0.11 + i * 0.05, 0.088, 0.12, bezel);
  // Carry handle across the top on two posts.
  box("postL", 0.025, 0.07, 0.03, -0.12, 0.3, 0, charcoal);
  box("postR", 0.025, 0.07, 0.03, 0.12, 0.3, 0, charcoal);
  box("handle", 0.27, 0.025, 0.035, 0, 0.335, 0, black);
  // Pouch on the -x side (spare pads, electrodes, razor) with a zip line; +x side: the cable ports.
  box("pouch", 0.06, 0.2, 0.2, -0.195, 0.13, 0, pouchM);
  box("zip", 0.002, 0.18, 0.004, -0.2255, 0.13, 0.05, bezel);
  box("pouchFlap", 0.065, 0.03, 0.205, -0.195, 0.235, 0, pouchM);
  const ports = {
    ecg: cyl("port_ecg", 0.022, 0.012, 0.171, 0.2, 0.05, mat("port_ecg", "#3C6E9E"), 0),
    spo2: cyl("port_spo2", 0.018, 0.012, 0.171, 0.15, 0.05, mat("port_spo2", "#6A6F75"), 0),
    nibp: cyl("port_nibp", 0.016, 0.012, 0.171, 0.1, 0.05, mat("port_nibp", "#2F5D8A"), 0),
    pads: cyl("port_pads", 0.026, 0.012, 0.171, 0.2, -0.04, mat("port_pads", "#D9772B"), 0),
    capno: cyl("port_capno", 0.014, 0.012, 0.171, 0.15, -0.04, mat("port_capno", "#E0B63A"), 0),
  };
  for (const p of Object.values(ports)) { p.rotation.z = Math.PI / 2; shell.splice(shell.indexOf(p), 1); } // the ports stay: cables start there
  // Printer slot on the top front edge.
  box("printer", 0.12, 0.006, 0.03, -0.035, 0.272, 0.085, black);
  return { tex, keys, ports, shell };
}

/** Synthesized tones: one short tone per pulse, and the medium-priority alarm burst. */
function createTones({ getCtx, gain }) {
  let nextAlarm = 0, nextMetronome = 0;
  function tone(hz, start, dur, level) {
    const ctx = getCtx();
    if (!ctx || ctx.state === "closed") return;
    const g = level * gain();
    if (g <= 0.0005) return;
    const o = ctx.createOscillator(), a = ctx.createGain(), t0 = ctx.currentTime + start;
    o.type = "sine"; o.frequency.value = hz;
    a.gain.setValueAtTime(0.0001, t0);
    a.gain.exponentialRampToValueAtTime(g, t0 + 0.008);
    a.gain.setValueAtTime(g, t0 + dur - 0.02);
    a.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(a).connect(ctx.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }
  return {
    pulse(hz) { tone(hz, 0, 0.09, 0.22); },
    /** A self-test tick or a tone cue. */
    test(hz, level = 0.24, dur = 0.14) { tone(hz, 0, dur, level); },
    /** Two notes at the end of the self-test: up for pass, down for fail. */
    testResult(passed) { (passed ? [880, 1320] : [330, 220]).forEach((hz, i) => tone(hz, i * 0.18, 0.24, 0.3)); },
    /** The capacitor filling: a tone that climbs for the whole charge. */
    charge() { for (let i = 0; i < CHARGE_S * 4; i++) tone(420 + i * 30, i * 0.25, 0.2, 0.12); },
    ready() { [0, 0.18, 0.36, 0.54].forEach((s) => tone(1320, s, 0.12, 0.35)); },
    /** The CPR metronome: a short click at METRONOME_RATE a minute while `on`. */
    metronome(on, t) {
      if (!on) { nextMetronome = 0; return; }
      if (t < nextMetronome) return;
      nextMetronome = t + 60 / METRONOME_RATE;
      tone(1000, 0, 0.035, 0.14);
    },
    /** Call every frame with sim time; sounds three rising tones every 7 s while `on`. */
    alarm(on, t) {
      if (!on) { nextAlarm = 0; return; }
      if (t < nextAlarm) return;
      nextAlarm = t + 7;
      [0, 0.22, 0.44].forEach((s, i) => tone(523 * Math.pow(2, (i * 4) / 12), s, 0.16, 0.3));
    },
  };
}

/**
 * @param {Scene} scene
 * @param {TransformNode} host   the ambulance body it is stowed in
 * @param {object} o.audio       { getCtx: () => AudioContext|null, gain: () => 0..1 }
 */
export function createMonitor(scene, host, { audio = null, rng = Math.random, physics = null } = {}) {
  const root = new TransformNode("monitor", scene);
  const { tex, ports, shell } = buildModel(scene, root);
  // The modeled case (tools/blender/monitor.py) takes over from the primitive one once it has loaded; if it cannot load the primitives stay.
  ImportMeshAsync(publicUrl("/models/monitor.glb"), scene).then((res) => {
    const m = res.meshes[0];
    m.parent = root; m.position.set(0, 0, 0);
    applyToon(m, scene);
    for (const b of shell) b.setEnabled(false);
  }).catch(() => {});
  const logic = createMonitorLogic({ rng });
  const tones = audio ? createTones(audio) : null;
  let where = "stowed", listener = null, wasCharging = false, wasReady = false;
  let lastTestPhase = "idle", lastTestTone = -1;

  // Put down, it has weight: it drops the last bit and rests on whatever is there (world/physics.js).
  const weight = physics?.item(root, LOOSE.monitor) ?? null;
  function stow() { weight?.take(); where = "stowed"; root.parent = host; root.position.set(STOWED.x, STOWED.y, STOWED.z); root.rotation.set(0, Math.PI / 2, 0); root.setEnabled(true); }
  stow();

  // Cables: one tube per sensor from its port to where it is on the patient, sagging to the floor.
  const cables = {};
  const cableColor = { ecg: "#D8D8D2", spo2: "#5A5F64", nibp: "#2F5D8A", pads: "#D9772B", capno: "#E0B63A" };
  let targets = {}; // sensor -> () => world point on the patient
  const pathFor = (a, b, floorY) => {
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const u = i / 10, p = Vector3.Lerp(a, b, u);
      const sag = Math.sin(u * Math.PI);
      p.y = Math.max(floorY + 0.01, p.y - sag * Math.max(0.05, Math.min(a.y, b.y) - floorY));
      pts.push(p);
    }
    return pts;
  };
  function drawCables() {
    for (const id of Object.keys(cableColor)) {
      const on = logic.isAttached(id) && targets[id] && where === "down";
      if (!on) { cables[id]?.setEnabled(false); continue; }
      ports[id].computeWorldMatrix(true);
      const a = ports[id].getAbsolutePosition(), b = targets[id]();
      if (!b) { cables[id]?.setEnabled(false); continue; }
      const path = pathFor(a, b, root.position.y);
      if (!cables[id]) {
        cables[id] = MeshBuilder.CreateTube(`mon_cable_${id}`, { path, radius: id === "nibp" ? 0.006 : 0.004, tessellation: 6, updatable: true }, scene);
        cables[id].material = toonMaterial(scene, `mon_cable_${id}`, Color3.FromHexString(cableColor[id]));
        cables[id].isPickable = false;
      } else {
        MeshBuilder.CreateTube(`mon_cable_${id}`, { path, instance: cables[id] });
      }
      cables[id].setEnabled(true);
    }
  }

  // ---- defib pads ----
  // Two adhesive pads, riding the patient's chest. Offsets are in the spine joint's frame (y up the
  // trunk, z out of the front, the patient's own left +x), as people/handsOn.js places hands.
  // [A] adult pads are about 10 x 13 cm; placements are the two standard ones.
  const PAD_SPOTS = {
    al: [{ at: [-0.09, 0.32, 0.11], turn: 0 }, { at: [0.155, 0.14, 0.04], turn: Math.PI / 2 }],
    ap: [{ at: [0.04, 0.2, 0.128], turn: 0 }, { at: [0.05, 0.22, -0.115], turn: 0 }],
  };
  let pads = [];
  function showPads(joint, place) {
    for (const p of pads) p.dispose();
    pads = !joint || !PAD_SPOTS[place] ? [] : PAD_SPOTS[place].map(({ at, turn }, i) => {
      const m = MeshBuilder.CreateBox(`mon_pad_${i}`, { width: 0.09, height: 0.12, depth: 0.004 }, scene);
      m.material = toonMaterial(scene, "mon_pad", Color3.FromHexString("#BDB6A6"));
      m.parent = joint; m.position.set(...at); m.rotation.y = turn; m.isPickable = false;
      // The lead's snap, in the pad's own color so it reads as a pad and not a patch of paper.
      const snap = MeshBuilder.CreateCylinder(`mon_snap_${i}`, { diameter: 0.03, height: 0.008, tessellation: 12 }, scene);
      snap.material = toonMaterial(scene, "mon_pad_snap", Color3.FromHexString("#D9772B"));
      snap.parent = m; snap.position.set(0, -0.03, 0); snap.rotation.x = Math.PI / 2; snap.isPickable = false;
      return m;
    });
  }

  // ---- screen ----
  const ctx2d = tex.getContext();
  const ecgBuf = new Float32Array(TRACE_W).fill(NaN), plBuf = new Float32Array(TRACE_W).fill(NaN);
  let limbGains = null;
  const coBuf = new Float32Array(TRACE_W).fill(NaN), marks = new Uint8Array(TRACE_W);
  let sweep = 0, simT = 0, lastFrame = null;
  /** The power-on self-test screen (equipment/monitorSelfTest.js): sweep, tones, then the line. */
  function drawSelfTest(ts) {
    const c = ctx2d;
    c.fillStyle = "#041014"; c.fillRect(0, 0, W, H);
    c.strokeStyle = "#244C58"; c.lineWidth = 2; c.strokeRect(10, 10, W - 20, H - 20);
    c.textBaseline = "top";
    c.fillStyle = "#9FD8E8"; c.font = "bold 22px monospace"; c.fillText("MONITOR SELF-TEST", 28, 28);
    c.font = "bold 14px monospace"; c.fillStyle = "#5E8C9A";
    c.fillText(ts.phase === "sweep" ? "SCREEN SWEEP" : ts.phase === "tones" ? "TONE CHECK" : "RESULT", 28, 58);
    if (ts.phase === "sweep") {
      c.fillStyle = "#0B1A1E"; c.fillRect(28, 88, W - 56, 136);
      c.strokeStyle = "#17323A"; c.lineWidth = 1;
      for (let x = 28; x <= W - 28; x += 32) { c.beginPath(); c.moveTo(x, 88); c.lineTo(x, 224); c.stroke(); }
      for (let y = 88; y <= 224; y += 34) { c.beginPath(); c.moveTo(28, y); c.lineTo(W - 28, y); c.stroke(); }
      const x = 28 + Math.max(0, Math.min(1, ts.sweep)) * (W - 56);
      c.fillStyle = "#38E06A"; c.fillRect(x - 2, 88, 4, 136);
      c.strokeStyle = "#2AA856"; c.lineWidth = 2; c.beginPath();
      for (let i = 0; i <= 120; i++) { const px = 28 + (i / 120) * (W - 56); const py = 156 + Math.sin(i * 0.3 + simT * 6) * 18 * Math.sin((i / 120) * Math.PI); if (i) c.lineTo(px, py); else c.moveTo(px, py); }
      c.stroke();
    } else if (ts.phase === "tones") {
      for (let i = 0; i < TONE_CUES.length; i++) {
        const on = i === ts.tone, bx = 54 + i * 100;
        c.fillStyle = on ? "#38E06A" : "#16323A"; c.fillRect(bx, 132, 72, 44);
        c.fillStyle = on ? "#041014" : "#6C99A6"; c.font = "bold 16px monospace"; c.fillText(String(i + 1), bx + 28, 146);
        c.fillStyle = on ? "#9FE8B6" : "#3E606A"; c.font = "12px monospace"; c.fillText(`${TONE_CUES[i]} Hz`, bx + 6, 188);
      }
    } else if (ts.phase === "result") {
      const pass = ts.passed !== false;
      c.fillStyle = pass ? "#38E06A" : "#E05245";
      c.font = "bold 34px monospace"; c.fillText(ts.label || (pass ? "SELF-TEST PASS" : "SELF-TEST FAIL"), 54, 134);
      c.fillStyle = "#9CC3CF"; c.font = "14px monospace";
      c.fillText(pass ? "All checks passed." : "Service before use.", 54, 190);
    }
  }
  function draw(sc, extra) {
    const c = ctx2d;
    c.fillStyle = "#03080A"; c.fillRect(0, 0, W, H);
    if (extra.selfTest?.active) { drawSelfTest(extra.selfTest); tex.update(); return; }
    if (!sc.on) { tex.update(); return; }
    c.font = "bold 16px monospace"; c.textBaseline = "top";
    // Alarm band.
    if (sc.alarms.length) {
      const flash = Math.floor(simT * 2) % 2 === 0;
      c.fillStyle = flash ? "#C0392B" : "#5A1A14"; c.fillRect(0, 0, W, 24);
      c.fillStyle = "#FFFFFF"; c.fillText(sc.alarms.join("   "), 8, 4);
    }
    // The defibrillator's and pacer's own line.
    if (extra.status) { c.fillStyle = "#E0B63A"; c.fillText(extra.status, 8, 26); }
    if (sc.paused != null) {
      c.fillStyle = "#E0B63A";
      c.fillText(`PAUSED ${Math.floor(sc.paused / 60)}:${String(sc.paused % 60).padStart(2, "0")}`, 400, 26);
    }
    const trace = (buf, y0, h, color, scale, base) => {
      c.strokeStyle = color; c.lineWidth = 2; c.beginPath();
      let pen = false;
      for (let x = 0; x < TRACE_W; x++) {
        const v = buf[x];
        if (!Number.isFinite(v) || Math.abs(x - sweep) < 6) { pen = false; continue; }
        const y = Math.max(y0, Math.min(y0 + h, y0 + base - v * scale));
        if (pen) c.lineTo(x + 4, y); else c.moveTo(x + 4, y);
        pen = true;
      }
      c.stroke();
    };
    const label = (text, x, y, size = 14) => { c.font = `bold ${size}px monospace`; c.fillText(text, x, y); };
    // ECG band.
    if (sc.ecg) {
      c.fillStyle = "#38E06A"; label(sc.ecg.lead, 6, 46);
      // An upside down lead gets a higher baseline, so its complexes stay in the band.
      trace(ecgBuf, 46, 78, "#38E06A", 44, sc.ecg.lead === "II" && limbGains?.qrs < 0 ? 30 : 52);
      label("HR", 400, 46);
      label(String(sc.ecg.live ? sc.ecg.hr ?? "---" : "---"), 396, 62, 48);
      c.fillStyle = "#FFFFFF";
      for (let x = 0; x < TRACE_W; x++) if (marks[x] && Math.abs(x - sweep) >= 6) { c.beginPath(); c.moveTo(x, 46); c.lineTo(x + 8, 46); c.lineTo(x + 4, 53); c.fill(); }
    }
    // Pleth band.
    if (sc.spo2) {
      c.fillStyle = "#3FD4E8"; label("Pleth", 6, 128);
      trace(plBuf, 126, 52, "#3FD4E8", 40, 46);
      label("SpO2", 400, 124);
      label(String(sc.spo2.live ? sc.spo2.spo2 ?? "--" : "--"), 404, 138, 38);
      label(`PR ${sc.spo2.live ? sc.spo2.pr ?? "--" : "--"}`, 404, 172);
    }
    // Capnography band.
    if (sc.capno) {
      c.fillStyle = "#E8D44A";
      trace(coBuf, 184, 56, "#E8D44A", 0.8, 52);
      label("EtCO2", 400, 188);
      label(String(sc.capno.live ? sc.capno.etco2 ?? "--" : "--"), 404, 202, 34);
      label(`RR ${sc.capno.live ? sc.capno.rr ?? "--" : "--"}`, 404, 234);
    }
    // Cuff line.
    if (sc.nibp) {
      c.fillStyle = "#F2F2F2"; label("NIBP", 8, 248);
      const r = sc.nibp.reading;
      let text = "---/---";
      if (sc.nibp.inflating) text = "inflating";
      else if (r?.failed) text = "---/---";
      else if (r) text = `${r.sys}/${r.dia}`;
      label(text, 8, 266, 40);
      c.font = "bold 14px monospace";
      if (r && !r.failed && !sc.nibp.inflating) c.fillText(`(${r.map})`, 230, 286);
      if (sc.nibp.every) c.fillText(`every ${sc.nibp.every} min`, 60, 252);
    }
    // CPR readout (W030): depth and rate, the metronome state, and the total time hands were
    // off the chest, once the pads are on and compressions are under way.
    if (extra.cpr?.active) {
      const cp = extra.cpr;
      c.fillStyle = "#0B1A12"; c.fillRect(298, 240, 208, 60);
      c.strokeStyle = "#38E06A"; c.lineWidth = 1; c.strokeRect(298, 240, 208, 60);
      c.fillStyle = "#38E06A"; label("CPR", 304, 244, 15);
      c.fillStyle = cp.metronome ? "#E0B63A" : "#8A8F94";
      label(cp.metronome ? "METRO ON" : "METRO OFF", 408, 246, 13);
      c.fillStyle = "#FFFFFF";
      const d = cp.depthCm == null ? "--" : cp.depthCm.toFixed(1);
      const r = cp.rateMin == null ? "--" : String(Math.round(cp.rateMin));
      label(`D ${d}cm  R ${r}/min`, 304, 262, 13);
      const h = Math.max(0, Math.round(cp.handsOffS ?? 0));
      label(`Hands off ${Math.floor(h / 60)}:${String(h % 60).padStart(2, "0")}`, 304, 278, 13);
    }
    tex.update();
  }

  function advanceTraces(dt, v, sc, extra) {
    const px = (TRACE_W / SWEEP_S) * dt;
    const cols = Math.min(TRACE_W, Math.round(sweep + px) - Math.round(sweep));
    const hr = Math.max(0, v?.hr ?? 0), rr = Math.max(0, v?.rr ?? 0), st = logic.state;
    const co2 = Number(sc.capno?.etco2) || 0;
    const wrap = (p) => ((p % 1) + 1) % 1;
    for (let i = 0; i < cols; i++) {
      const x = (Math.round(sweep) + i + 1) % TRACE_W;
      const back = (cols - 1 - i) * (SWEEP_S / TRACE_W);
      const ph = wrap(st.beat - back * hr / 60), at = wrap(st.atrial - back * 80 / 60);
      let ecg = NaN;
      // Wires on the wrong limbs change what lead II records; the pads are their own lead.
      const gains = sc.ecg?.lead === "II" ? limbGains : null;
      if (sc.ecg?.live) {
        ecg = ecgSample(v?.rhythm, { phase: ph, atrial: at, t: simT - back, hr, qrs: v?.qrsWidth ?? 0.08, noise: (Math.random() - 0.5) * 0.02, gains });
        // The pacer's spikes, and a paced complex after each one that captures.
        if (extra.paceMa > 0) {
          ecg = pacedSample(ecg, { rate: PACE_RATE, captured: extra.captured,
            pacePhase: extra.captured ? ph : wrap((simT - back) * PACE_RATE / 60) });
          if (extra.captured && gains) ecg *= gains.qrs;
        }
      } else if (sc.ecg) ecg = (Math.random() - 0.5) * 0.3; // electrodes settling: noise until it locks
      ecgBuf[x] = ecg;
      // A sync mark over each R wave the device has found.
      const dPh = hr / 60 * (SWEEP_S / TRACE_W), rAt = hr > 0 ? 0.16 * hr / 60 : 0;
      marks[x] = extra.sync && sc.ecg?.live && hr > 0 && hasRWave(v?.rhythm) && wrap(ph - rAt) < dPh ? 1 : 0;
      plBuf[x] = sc.spo2?.live ? plethSample(ph) : sc.spo2 ? 0 : NaN;
      coBuf[x] = !sc.capno ? NaN : !sc.capno.live || !co2 ? 0 : co2 * (extra.bag
        ? bagCapnoSample(extra.bag.squeezing, st.bag.exhaleAt == null ? null : simT - back - st.bag.exhaleAt)
        : capnoSample(wrap(st.breath - back * rr / 60)));
    }
    sweep = (sweep + px) % TRACE_W;
  }

  return {
    root, logic,
    get where() { return where; },
    stow,
    carry() { weight?.take(); where = "carried"; root.parent = null; root.setEnabled(false); drawCables(); },
    /** Carried by somebody whose body is `person` (the partner): it hangs from their right hand. */
    carryBy(node) { weight?.take(); where = "carried"; root.parent = node; root.position.set(CARRIED.x, CARRIED.gripY - HANDLE_Y, CARRIED.z); root.rotation.set(0, Math.PI / 2, 0); root.setEnabled(true); },
    /** The middle of the carry handle in the world: where a hand holding it has to be. */
    handlePoint() { root.computeWorldMatrix(true); return root.getAbsolutePosition().add(new Vector3(0, HANDLE_Y, 0)); },
    /** On the floor at (x, z), its screen turned toward `face` (a world point). */
    setDown(x, z, y = 0, face = null) {
      weight?.take(); where = "down"; root.parent = null; root.position.set(x, y + (weight ? RELEASE_M : 0), z);
      root.rotation.set(0, face ? Math.atan2(face.x - x, face.z - z) : 0, 0);
      root.setEnabled(true);
      weight?.drop();
    },
    position() { root.computeWorldMatrix(true); return root.getAbsolutePosition(); },
    /** Where a sensor's far end is: a function returning a world point, or null. */
    setTarget(id, fn) { targets[id] = fn; },
    setListener(fn) { listener = fn; },
    /** What the limb wires' places do to lead II (twelveLeadElectrodes.js monitorGains), or null. */
    setLimbGains(gains) { limbGains = gains; },
    showPads,
    /**
     * One frame: t is sim time. `v` is the engine's vitals (read only). `extra` is what the
     * defibrillator and pacer add (call/cardiac.js update()).
     */
    update(t, v, extra = {}) {
      const dt = lastFrame == null ? 0 : Math.max(0, Math.min(0.25, t - lastFrame));
      lastFrame = t; simT = t;
      const f = logic.tick(t, dt, v, { bag: extra.bag });
      const st = extra.selfTest;
      const testOn = !!st?.active;
      if (testOn) {
        if (tones) {
          if (st.phase === "sweep" && lastTestPhase !== "sweep") tones.test(660, 0.1, 0.09);
          if (st.phase === "tones" && st.tone >= 0 && st.tone !== lastTestTone) tones.test(TONE_CUES[st.tone] ?? 880);
          if (st.phase === "result" && lastTestPhase !== "result") tones.testResult(st.passed !== false);
        }
        lastTestPhase = st.phase; lastTestTone = st.tone;
      } else { lastTestPhase = "idle"; lastTestTone = -1; }
      if (f.screen.on && !testOn) advanceTraces(dt, v, f.screen, extra);
      draw(f.screen, extra);
      drawCables();
      if (tones) {
        for (const b of f.beats) tones.pulse(b.hz);
        if (extra.charging && !wasCharging) tones.charge();
        if (extra.ready && !wasReady) tones.ready();
        wasCharging = !!extra.charging; wasReady = !!extra.ready;
        if (extra.cpr) tones.metronome(!!(extra.cpr.metronome && extra.cpr.active), t);
        tones.alarm(f.audible, t);
      }
      return f;
    },
    /** Loudness falls off with the listener's distance (the device is a small speaker on the floor). */
    distanceGain() {
      if (!listener) return 1;
      const p = listener(), q = this.position();
      if (!p) return 1;
      const d = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
      return 1 / (1 + Math.max(0, d - 1) / 2.5);
    },
    dispose() { showPads(null); root.dispose(false, true); for (const c of Object.values(cables)) c.dispose(); tex.dispose(); },
  };
}
