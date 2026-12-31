// emergencyControls.js: the cab's siren and light control head. Buttons are the
// Ctl_<NAME> meshes from the Blender models (vehicle_common.py CONTROL_BUTTONS);
// the player reaches them through the held interaction menu (../ui/interact.js),
// from the driver's seat or looking at the head itself. Drives the light bar's
// lamp materials and a synthesized siren (../audio/siren.js).
import { Color3 } from "@babylonjs/core";
import { createSiren } from "../audio/siren.js";

export const SIREN_KEYS = ["WAIL", "YELP", "PHASER", "HILO"];
/** What a control head's buttons are called in words, for the interaction menu. */
export const SIREN_LABELS = { WAIL: "Wail", YELP: "Yelp", PHASER: "Phaser", HILO: "Hi-lo", OFF: "off" };
// An air-horn blast from the interaction menu: one press of the horn button is
// about a second on a real head, and the menu cannot hold a button down. [A]
const BLAST_S = 1.2;

/** Name of the control a picked mesh belongs to (walks up to the Ctl_ node), or null. */
export function controlNameOf(mesh) {
  for (let n = mesh; n; n = n.parent) {
    const m = /^Ctl_([A-Z]+)/.exec(n.name);
    if (m) return m[1];
  }
  return null;
}

/**
 * materials: the toon material cache from applyToon (keyed by source material
 * name). Returns { state, press(name), release(name), update(dt), audioStart() }.
 */
export function createEmergencyControls(materials) {
  const state = { lights: false, siren: "OFF", rumbler: false, horn: false, t: 0, blastLeft: 0, offLeft: 0, inCab: true };
  const lamp = { red: materials.get("Lamp_Red"), white: materials.get("Lamp_White"), amber: materials.get("Lamp_Amber") };
  const lampBase = Object.fromEntries(Object.entries(lamp).filter(([, m]) => m).map(([k, m]) => [k, m.metadata?.base?.clone?.() ?? new Color3(1, 1, 1)]));
  const btn = new Map();
  for (const [name, m] of materials) {
    const k = /^Btn_([A-Z]+)/.exec(name);
    if (k) btn.set(k[1], { m, base: m.metadata?.base?.clone?.() ?? new Color3(0.2, 0.2, 0.2) });
  }
  let ctx = null, siren = null, echoPlan = null;
  // Loudness at the listener. A 100 W horn on the roof reads about 110 dB at
  // 3 m in front of the truck and the cab is behind the firewall and closed
  // windows, so standing outside is far louder than sitting in it. Neither
  // figure is a measurement of this mix: set by ear. [A]
  const VOLUME = { cab: 0.22, outside: 0.5 };
  let userVolume = 1; // the player's setting
  const volumeNow = () => (state.inCab ? VOLUME.cab : VOLUME.outside) * userVolume;
  function setVolume(v) { userVolume = v; siren?.setVolume(volumeNow()); }

  /** Where the player's ears are: in the cab or the module, or out on the street. */
  function setListener({ inCab = true } = {}) {
    state.inCab = !!inCab;
    siren?.setVolume(volumeNow());
  }

  /** The building echo plan for the siren's current place (../audio/sirenEcho.js). */
  function setEcho(plan) {
    echoPlan = plan;
    siren?.setEcho(plan);
  }

  function audioStart() {
    if (ctx) return;
    try {
      ctx = new AudioContext();
      // Created inside a key press, so it starts running; resume() covers a
      // context the browser suspended while the tab was in the background.
      ctx.resume?.();
      siren = createSiren(ctx);
      siren.setVolume(volumeNow()); // see VOLUME
      if (echoPlan) siren.setEcho(echoPlan);
    } catch { ctx = null; }
  }

  function press(name) {
    audioStart();
    if (name === "LIGHTS") {
      state.lights = !state.lights;
      if (!state.lights) state.siren = "OFF"; // a control head cuts the siren with the lights
    } else if (SIREN_KEYS.includes(name)) {
      state.siren = state.siren === name ? "OFF" : name;
      if (state.siren !== "OFF") state.lights = true;
    } else if (name === "RUMBLER") {
      state.rumbler = !state.rumbler;
    } else if (name === "AIRHORN") {
      state.horn = true;
    } else if (name === "OFF") {
      state.siren = "OFF"; state.rumbler = false; state.lights = false;
      state.offLeft = 0.25; // a momentary button: down for a moment
    }
    siren?.setMode(state.siren);
    siren?.setRumbler(state.rumbler);
    siren?.setHorn(state.horn);
  }

  /** One blast of the air horn, for a press the player cannot hold (the menu). */
  function blast(seconds = BLAST_S) {
    audioStart();
    state.horn = true; state.blastLeft = seconds;
    siren?.setHorn(true);
  }

  function release(name) {
    if (name === "AIRHORN") { state.horn = false; siren?.setHorn(false); }
  }

  /** Whether a console switch is engaged (lit). */
  const isOn = (k) => (k === "LIGHTS" && state.lights) || k === state.siren || (k === "RUMBLER" && state.rumbler) || (k === "AIRHORN" && state.horn);
  /** Whether a console button sits pressed in: engaged, or the momentary Off just pushed. */
  const isDown = (k) => (k === "OFF" ? state.offLeft > 0 : isOn(k));

  function setLamp(key, on) {
    const m = lamp[key];
    if (!m) return;
    m.setFloat("emissive", on ? 1 : 0);
    m.setColor3("base", on ? lampBase[key] : lampBase[key].scale(0.35));
  }

  function update(dt) {
    state.t += dt;
    if (state.offLeft > 0) state.offLeft -= dt;
    if (state.blastLeft > 0) {
      state.blastLeft -= dt;
      if (state.blastLeft <= 0) { state.blastLeft = 0; state.horn = false; siren?.setHorn(false); }
    }
    // Flash pattern: red quad-flash alternating with white, about 75 flashes a
    // minute per lamp group (NFPA 1917 asks for 75 or more; no single pattern
    // is required). Amber rear steady-flashes at half rate.
    if (state.lights) {
      const ph = (state.t * 1.25) % 1;
      const quad = (p) => p < 0.5 && Math.floor(p * 16) % 2 === 0;
      setLamp("red", quad(ph));
      setLamp("white", quad((ph + 0.5) % 1));
      setLamp("amber", (state.t * 0.625) % 1 < 0.5);
    } else {
      setLamp("red", false); setLamp("white", false); setLamp("amber", false);
    }
    for (const [k, b] of btn) {
      const on = isOn(k);
      b.m.setColor3("base", on ? new Color3(0.2, 0.85, 0.35) : b.base);
      b.m.setFloat("emissive", on ? 1 : 0);
    }
    siren?.update(dt, 1);
  }

  return { state, isDown, press, release, blast, setListener, setVolume, setEcho, update, audioStart, get audioCtx() { return ctx; } };
}
