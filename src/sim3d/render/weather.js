// weather.js: rain, fog, snow and heat over the 3D world: the light, the haze, the sky and what
// falls. It dims what render/photoreal.js and render/daylight.js set up, and puts it back for a
// clear day. The numbers are in ./weatherTable.js. Nothing here touches the patient.
import { Color3, Color4, DynamicTexture, ParticleSystem, Vector3 } from "@babylonjs/core";
import { fallAround, weatherOf } from "./weatherTable.js";

const FALLS = {
  rain: { count: 4000, rate: 4000, life: [0.7, 0.9], speed: [9, 11], size: [0.018, 0.028], long: [14, 22], high: [2, 8],
    color: [0.82, 0.86, 0.94, 0.75], streak: true },
  snow: { count: 3000, rate: 600, life: [3.5, 5], speed: [0.9, 1.5], size: [0.025, 0.05], long: [1, 1], high: [1, 5],
    color: [0.96, 0.97, 1, 0.9], streak: false },
  // [G] Wind-blown dust: fine, fast and low, plus the heavy haze in weatherTable.js.
  dust: { count: 2600, rate: 1200, life: [1.2, 2.4], speed: [2.5, 5], size: [0.03, 0.07], long: [1, 1], high: [0.3, 4],
    color: [0.72, 0.62, 0.45, 0.5], streak: false },
};
const between = ([a, b]) => a + Math.random() * (b - a);

function dot(scene) {
  const tex = new DynamicTexture("weatherDot", 16, scene, false);
  const c = tex.getContext();
  const g = c.createRadialGradient(8, 8, 0, 8, 8, 8);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = g; c.fillRect(0, 0, 16, 16);
  tex.hasAlpha = true; tex.update();
  return tex;
}

/**
 * createWeather(scene, look, { lite }) -> { set(kind), update(at, room), kind, dispose() }
 * look: what installPhotoreal returned. lite: a phone or tablet draws a third as much.
 */
export function createWeather(scene, look, { lite = false } = {}) {
  let kind = "clear", base = null, falls = null, fallKind = null, ring = null;
  const center = new Vector3();
  const skyPaint = () => look?.sky ?? null;

  function remember() {
    const paint = skyPaint();
    base ??= { sun: look.sun.intensity, env: scene.environmentIntensity, fog: scene.fogColor.clone(), density: scene.fogDensity,
      sky: paint?.emissiveTexture ?? null, skyColor: paint?.emissiveColor?.clone() ?? null };
  }

  function light(w) {
    remember();
    // photoreal.js keeps rescaling these (ceiling, shadows), so it takes the weather as a factor.
    if (look.setWeather) look.setWeather({ sun: w.sun, env: w.env });
    else {
      look.sun.intensity = base.sun * w.sun;
      scene.environmentIntensity = base.env * w.env;
    }
    scene.fogDensity = w.fog;
    // Gray of the haze's own brightness, so night stays night.
    const gray = (base.fog.r * 0.3 + base.fog.g * 0.55 + base.fog.b * 0.15) * 0.92;
    const mix = (c) => c + (gray - c) * w.overcast;
    const haze = w.haze ?? [1, 1, 1];
    scene.fogColor.set(mix(base.fog.r) * haze[0], mix(base.fog.g) * haze[1], mix(base.fog.b) * haze[2]);
    const paint = skyPaint();
    if (!paint) return;
    const flat = w.overcast > 0.5; // the photograph has a sun and blue sky in it
    paint.emissiveTexture = flat ? null : base.sky;
    paint.emissiveColor = flat ? scene.fogColor.clone() : base.skyColor?.clone() ?? new Color3(0, 0, 0);
  }

  function stopFalling() {
    falls?.dispose();
    falls = null; fallKind = null;
  }

  function startFalling(name) {
    stopFalling();
    fallKind = name;
    const f = FALLS[name];
    try {
      const ps = new ParticleSystem(name, Math.round(f.count / (lite ? 3 : 1)), scene);
      ps.particleTexture = dot(scene);
      ps.emitter = center;
      ps.updateSpeed = 1 / 60; // so lives are in seconds, speeds in m/s and rates per second
      ps.isLocal = true; // it travels with the listener, so driving does not sweep it into the cab
      ps.startPositionFunction = (_, position) => {
        const { from, to } = ring ?? { from: 1, to: 22 };
        const a = Math.random() * Math.PI * 2, r = Math.sqrt(from * from + Math.random() * (to * to - from * from));
        position.set(Math.cos(a) * r, between(f.high), Math.sin(a) * r);
      };
      ps.startDirectionFunction = (_, direction) => {
        const drift = f.streak ? 0 : 0.35;
        direction.set((Math.random() - 0.5) * drift, -1, (Math.random() - 0.5) * drift);
      };
      ps.minEmitPower = f.speed[0]; ps.maxEmitPower = f.speed[1];
      ps.minLifeTime = f.life[0]; ps.maxLifeTime = f.life[1];
      ps.minSize = f.size[0]; ps.maxSize = f.size[1];
      if (f.streak) {
        ps.minScaleY = f.long[0]; ps.maxScaleY = f.long[1];
        ps.billboardMode = ParticleSystem.BILLBOARDMODE_STRETCHED;
      }
      const color = new Color4(...f.color);
      ps.color1 = color; ps.color2 = color; ps.colorDead = new Color4(f.color[0], f.color[1], f.color[2], 0);
      ps.blendMode = ParticleSystem.BLENDMODE_STANDARD;
      ps.emitRate = 0;
      ps.start();
      falls = ps;
    } catch { falls = null; /* no 2D canvas (a headless check): the light and grip still change */ }
  }

  return {
    get kind() { return kind; },
    set(next) {
      if (next === kind || !look) return;
      kind = next;
      const w = weatherOf(kind);
      light(w);
      if (w.falls) { if (w.falls !== fallKind) startFalling(w.falls); } else stopFalling();
    },
    /** Each frame. at: the listener's eye; room: where they are (audio/rooms.js). */
    update(at, room) {
      if (!falls || !at) return;
      const next = fallAround(room);
      if (!next) { if (ring) { falls.reset(); ring = null; } falls.emitRate = 0; return; }
      if (next.from !== ring?.from) falls.reset(); // into or out of the cab: none left in the seats
      ring = next;
      center.copyFrom(at);
      falls.emitRate = FALLS[fallKind].rate / (lite ? 3 : 1);
    },
    dispose() { stopFalling(); },
  };
}
