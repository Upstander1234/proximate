// bodycam.js: first person as a camera worn on the chest films it. One full-screen pass (wide lens with
// a little barrel distortion, auto exposure, soft compressed picture, grain), the eye dropped to the
// chest, a little sway from walking, turning and kneeling, and a small timestamp over the picture.
//
// Everything that moves the view is applied to the camera's view matrix, never to its position: walking,
// collisions, sound and the call's rules still use the player's real eye, and picking uses the same view
// matrix as the picture, so what is under the center dot is what is used. Close-ups worked with the mouse
// (interact/*Session.js) get the picture only: no distortion and no chest drop, so the pointer stays true.
// The text on screen is page text over the canvas and is never filtered.
import { Constants, EffectRenderer, EffectWrapper, Matrix, PostProcess, Effect, Texture } from "@babylonjs/core";
import { fovOf } from "../ui/settings.js";
import { WALK_CYCLE_M } from "../people/clipPose.js";
import { sharedLensWeather } from "./lensWeather.js";

export const BODYCAM = {
  widen: 0.24,            // extra vertical field of view, radians (about 92 to 106 degrees across at 16:9)
  maxFov: 1.62,
  lens: 0.1,              // barrel distortion at the corners
  drop: { foot: 0.16, cab: 0.06 }, // m the view sits below the eye
  unit: "NW CHESTCAM 2  X60417", // made-up model and serial
  date: "2031-03-14",     // a made-up day in Northwood
};

/** What the view does at this moment, from how the wearer moves. Pure, so it can be checked without a GPU. */
export function createMotion() {
  let last = null, phase = 0, stride = 0, lean = 0, lag = 0, dip = 0, dipT = 1, t = 0;
  const ease = (now, want, rate, dt) => now + (want - now) * Math.min(1, rate * dt);
  return {
    /** A kneel, a stand, or a change of what the hands are doing: the camera dips and settles. */
    settle(depth = 0.09) { dip = depth; dipT = 0; },
    /** shake 0..1. Returns { x, y, z } (m, world) and { yaw, pitch, roll } (radians, about the camera). */
    step(dt, { x = 0, z = 0, yaw = 0, vehicleMps = 0, shake = 1 }) {
      t += dt;
      let speed = 0, turn = 0;
      if (last && dt > 0) {
        const d = Math.hypot(x - last.x, z - last.z);
        if (d < 1) { speed = d / dt; phase += d / WALK_CYCLE_M; } // a longer jump is a door or a seat, not a step
        turn = Math.atan2(Math.sin(yaw - last.yaw), Math.cos(yaw - last.yaw)) / dt;
      }
      last = { x, z, yaw };
      stride = ease(stride, Math.min(1.7, speed / 1.4), 8, dt); // 1.4 m/s is a walk
      lean = ease(lean, Math.max(-0.03, Math.min(0.03, turn * 0.01)), 7, dt);
      lag = ease(lag, Math.max(-0.035, Math.min(0.035, turn * 0.014)), 9, dt);
      dipT = Math.min(1, dipT + dt / 0.55);
      const kneel = dip * Math.sin(Math.PI * dipT) * (1 - 0.4 * dipT);
      const a = phase * Math.PI * 2;
      // The chest sways once a stride and rises once a step.
      const sway = Math.sin(a) * 0.016 * stride;
      const bob = (Math.abs(Math.cos(a)) - 0.64) * 0.038 * stride;
      const breath = Math.sin(t * 1.55) * 0.003;
      // Nobody stands still: a slow drift of the torso, under 1 Hz, is most of what a chest camera shows.
      const driftYaw = Math.sin(t * 2.5) * 0.006 + Math.sin(t * 4.3 + 1) * 0.0025;
      const driftPitch = Math.sin(t * 1.9 + 2) * 0.0045;
      const jitter = Math.sin(t * 47) * 0.0022 * stride; // the mount rattling on each step
      const road = Math.min(1, Math.abs(vehicleMps) / 18) * (Math.sin(t * 61) * 0.5 + Math.sin(t * 37) * 0.5);
      return {
        x: Math.cos(yaw) * sway * shake,
        y: (bob + breath + road * 0.004 - kneel) * shake,
        z: -Math.sin(yaw) * sway * shake,
        yaw: (lag + driftYaw) * shake,
        pitch: (Math.sin(a * 2) * 0.004 * stride + road * 0.0015 + kneel * 0.35 + driftPitch) * shake,
        roll: (Math.sin(a) * 0.011 * stride - lean + Math.sin(t * 2.2) * 0.003 + jitter) * shake,
        smear: Math.max(-1, Math.min(1, turn / 4)) * shake, // a fast turn blurs sideways
      };
    },
    reset() { last = null; stride = lean = lag = dip = 0; dipT = 1; },
  };
}

/** "2031-03-14 10:32:05" from seconds since midnight of the fictional day. */
export function stampText(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const two = (n) => String(n).padStart(2, "0");
  return `${BODYCAM.date}  ${two(Math.floor(s / 3600) % 24)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
}

const METER = `precision highp float;
varying vec2 vUV;
uniform sampler2D frame;
uniform sampler2D prev;
uniform float rate;
void main(void) {
  float sum = 0.0, weight = 0.0;
  for (int i = 0; i < 6; i++) for (int j = 0; j < 6; j++) {
    vec2 p = (vec2(float(i), float(j)) + 0.5) / 6.0;
    float w = 1.5 - length(p - 0.5); // center weighted, as cameras meter
    sum += w * dot(texture2D(frame, p).rgb, vec3(0.2126, 0.7152, 0.0722));
    weight += w;
  }
  float was = texture2D(prev, vec2(0.5)).r;
  gl_FragColor = vec4(vec3(mix(was, sum / weight, rate)), 1.0);
}`;

const PICTURE = `precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler;
uniform sampler2D meter;
uniform vec2 size;
uniform float seed;
uniform float lens;
uniform float smear;
uniform float fog;
uniform float wet;
uniform float clock;
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
void main(void) {
  vec2 c = vUV - 0.5;
  float aspect = size.x / size.y;
  float r2 = dot(c * vec2(aspect, 1.0), c * vec2(aspect, 1.0)) / (0.25 * (aspect * aspect + 1.0)); // 1 at a corner
  vec2 uv = 0.5 + c * (1.0 + lens * r2) / (1.0 + lens);
  vec2 px = 1.0 / size;
  vec2 fringe = c * r2 * 0.0022;
  vec3 col = vec3(texture2D(textureSampler, uv + fringe).r, texture2D(textureSampler, uv).g, texture2D(textureSampler, uv - fringe).b);
  // A quick turn smears, then the camera's own sharpening rings the edges a little.
  vec2 pan = vec2(smear * 0.009 + px.x, px.y);
  vec3 near = (texture2D(textureSampler, uv + pan).rgb + texture2D(textureSampler, uv - pan).rgb) * 0.5;
  col = mix(col, near, min(0.6, abs(smear) * 1.2));
  col = clamp(col + (col - near) * 0.22 * (1.0 - min(1.0, abs(smear) * 3.0)), 0.0, 1.0);
  // Video compression: color is kept in coarser blocks than brightness.
  vec3 block = texture2D(textureSampler, (floor(uv * size / 4.0) + 0.5) * 4.0 * px).rgb;
  col = mix(col, clamp(block - dot(block, LUMA) + dot(col, LUMA), 0.0, 1.0), 0.45);
  col = mix(vec3(dot(col, LUMA)), col, 0.87) * vec3(1.02, 1.0, 0.965);
  // Auto exposure: opens up in a dark room, closes down in bright sun.
  float gain = clamp(pow(0.42 / max(texture2D(meter, vec2(0.5)).r, 0.03), 0.5), 0.82, 1.6);
  col = col * gain / (1.0 + (gain - 1.0) * col);
  col = mix(col, col * col * (3.0 - 2.0 * col), 0.18); // a narrow sensor range: whites clip, shadows sink
  col *= 1.0 - 0.16 * r2 * r2;
  // Rain on the lens: drops sit, then run down in short trails, bending the picture a little.
  float drops = 0.0;
  if (wet > 0.001) {
    vec2 lp = vUV * vec2(aspect, 1.0);
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      vec2 g = lp * (6.5 + fi * 3.0);
      vec2 id = floor(g), f = fract(g) - 0.5;
      float h = hash(id + fi * 19.0);
      if (h > 0.58) {
        float run = fract(clock * (0.07 + h * 0.11) + h * 5.0);
        float slide = smoothstep(0.25, 0.8, run);
        vec2 off = vec2((h - 0.5) * 0.4, 0.45 - slide * 0.95);
        vec2 d = f - off;
        float rad = 0.08 + 0.08 * h;
        float blob = smoothstep(rad, rad * 0.25, length(d * vec2(1.0, 0.8)));
        float trail = smoothstep(0.045, 0.0, abs(d.x)) * smoothstep(0.0, 0.35, d.y) * smoothstep(rad * 0.8, 0.0, abs(d.x));
        drops = max(drops, max(blob, trail * 0.4));
      }
    }
    drops *= wet;
  }
  col = mix(col, col * 0.84 + vec3(0.08, 0.12, 0.16), drops * 0.55);
  col += drops * 0.07;
  // Cold or a patient's breath fogs the glass: a soft lift, kept light enough to read through.
  float fogAmt = clamp(fog, 0.0, 1.0) * 0.30;
  float lum = dot(col, LUMA);
  col = mix(col, vec3(0.78, 0.82, 0.86) * (0.42 + 0.58 * lum), fogAmt);
  // Sensor grain, coarser than a pixel and stronger in the shadows and at high gain.
  float grain = hash(floor(vUV * size / 1.5) + seed * 17.0) - 0.5;
  col += grain * 0.055 * gain * (1.0 - 0.65 * dot(col, LUMA));
  gl_FragColor = vec4(col, 1.0);
}`;

export function createBodycam(scene, { settings, stampTop = 64, doc = globalThis.document } = {}) {
  const engine = scene.getEngine();
  Effect.ShadersStore.pxBodycamFragmentShader = PICTURE;

  // The exposure meter: the frame's brightness in one pixel, followed over about a second.
  let renderer = null, meterFx = null, meters = null, at = 0, metered = false, rate = 1;
  function makeMeter() {
    const type = engine.getCaps().textureHalfFloatRender ? Constants.TEXTURETYPE_HALF_FLOAT : Constants.TEXTURETYPE_UNSIGNED_BYTE;
    const rt = () => engine.createRenderTargetTexture(1, { generateDepthBuffer: false, generateStencilBuffer: false, generateMipMaps: false, type, samplingMode: Texture.NEAREST_SAMPLINGMODE });
    meters = [rt(), rt()];
    renderer = new EffectRenderer(engine);
    meterFx = new EffectWrapper({ engine, name: "bodycamMeter", fragmentShader: METER, uniformNames: ["rate"], samplerNames: ["frame", "prev"] });
    meterFx.onApplyObservable.add(() => {
      meterFx.effect._bindTexture("frame", pp.inputTexture.texture);
      meterFx.effect._bindTexture("prev", meters[at].texture);
      meterFx.effect.setFloat("rate", rate);
    });
  }

  let pp = null, on = null, time = 0, lens = 0, smear = 0, fogAmt = 0, wetAmt = 0, lensClock = 0;
  function makePass() {
    pp = new PostProcess("bodycam", "pxBodycam", ["size", "seed", "lens", "smear", "fog", "wet", "clock"], ["meter"], 1.0, null, Texture.BILINEAR_SAMPLINGMODE, engine, false);
    pp.onApplyObservable.add((effect) => {
      effect.setFloat2("size", pp.width, pp.height);
      effect.setFloat("seed", Math.floor(time * 30) % 997);
      effect.setFloat("lens", lens);
      effect.setFloat("smear", smear);
      effect.setFloat("fog", fogAmt);
      effect.setFloat("wet", wetAmt);
      effect.setFloat("clock", lensClock);
      effect._bindTexture("meter", meters[at].texture);
    });
    makeMeter();
  }
  const afterRender = scene.onAfterRenderObservable.add(() => {
    if (!on || !pp?.isReady() || !meterFx.effect.isReady()) return;
    renderer.render(meterFx, meters[1 - at]);
    // The meter leaves the frame's texture bound. A material with an unfilled sampler would then read the
    // picture it is being drawn into, and WebGL drops that draw (the road vanished this way).
    engine.unbindAllTextures();
    at = 1 - at; metered = true;
  });

  /** Keep the pass on the camera in use, and last, so it films the finished picture. */
  function filter(camera) {
    if (on && on !== camera) on.detachPostProcess(pp);
    on = camera;
    if (!camera) return;
    const chain = camera._postProcesses.filter(Boolean);
    if (chain[chain.length - 1] !== pp) {
      if (chain.includes(pp)) camera.detachPostProcess(pp);
      camera.attachPostProcess(pp);
    }
    // First in the chain, it is what the 3D picture is drawn into: keep the edges smooth.
    pp.samples = camera._postProcesses.find(Boolean) === pp ? 4 : 1;
  }

  // The view: each camera's own view matrix, moved and turned by what the rig says this frame.
  const shift = Matrix.Identity(), turn = Matrix.Identity(), half = Matrix.Identity();
  const wrapped = new WeakMap();
  let moved = null;
  function move(camera, m) {
    if (moved && moved !== camera) { const was = moved; moved = null; was.getViewMatrix(true); }
    if (!wrapped.has(camera)) {
      const plain = camera._getViewMatrix, out = Matrix.Identity();
      wrapped.set(camera, plain);
      camera._getViewMatrix = function view() {
        const v = plain.call(this);
        if (moved !== this) return v;
        shift.multiplyToRef(v, half);
        half.multiplyToRef(turn, out);
        return out;
      };
    }
    if (m) {
      Matrix.TranslationToRef(-m.x, -m.y, -m.z, shift);
      Matrix.RotationYawPitchRollToRef(m.yaw, m.pitch, m.roll, turn);
      moved = camera;
    } else moved = null;
    camera.getViewMatrix(true);
  }

  const motion = createMotion();
  let stamp = null, stampSecond = "";
  function showStamp(seconds, scale) {
    if (!stamp) {
      stamp = doc.createElement("div");
      stamp.dataset.bodycamStamp = "";
      stamp.style.cssText = `position:fixed;right:12px;top:${stampTop}px;z-index:9;pointer-events:none;white-space:pre;text-align:right;`
        + "font:700 13px ui-monospace,Consolas,monospace;letter-spacing:.04em;line-height:1.35;color:#fff;"
        + "text-shadow:1px 0 #000c,-1px 0 #000c,0 1px #000c,0 -1px #000c";
      doc.body.append(stamp);
    }
    const text = `${stampText(seconds)}\n${BODYCAM.unit}`;
    if (text !== stampSecond) { stampSecond = text; stamp.textContent = text; }
    stamp.style.zoom = String(scale);
    stamp.style.display = "block";
  }

  let kneeling = false, seen = null;
  const fovSet = new Map(); // camera -> its own base, to put back
  function off() {
    filter(null);
    if (moved) move(moved, null);
    const v = settings.get();
    for (const [camera, base] of fovSet) camera.fov = fovOf(base, v);
    fovSet.clear();
    if (stamp) stamp.style.display = "none";
    motion.reset(); seen = null; kneeling = false;
  }

  // Turned off in the pause menu, it goes at once, not at the next frame of play.
  const unsubscribe = settings.subscribe((v) => { if (!v.bodyCam) off(); });

  return {
    motion, off,
    get active() { return !!on; },
    /**
     * Each frame, before the scene is drawn.
     * camera: the first-person camera in use. mode: "foot" | "cab" | "close" | null (not first person).
     * base: that camera's own field of view. x, z, yaw: the wearer. busy: hands working at the patient.
     * vehicleMps: the truck's speed in the cab. seconds: time of day for the stamp.
     */
    update(dt, { camera, mode, base = null, x = 0, z = 0, yaw = 0, busy = false, vehicleMps = 0, seconds = 0 }) {
      const v = settings.get();
      if (!v.bodyCam || !mode || !camera) { if (on || moved || fovSet.size || stamp?.style.display === "block") off(); return; }
      dt = Math.max(0, Math.min(0.1, dt));
      time += dt;
      const wx = sharedLensWeather.update(dt, { mode, vehicleMps });
      fogAmt = wx.fog; wetAmt = wx.wet; lensClock = wx.clock;
      if (!pp) makePass();
      rate = metered ? Math.min(1, dt * 3.5) : 1;
      const close = mode === "close";
      if (seen !== camera) { if (seen) { motion.reset(); motion.settle(close ? 0.05 : 0.09); } seen = camera; }
      if (!!busy !== kneeling) { kneeling = !!busy; motion.settle(); }
      lens = close ? 0 : BODYCAM.lens;
      if (base !== null && !close) { fovSet.set(camera, base); camera.fov = Math.min(BODYCAM.maxFov, fovOf(base, v) + BODYCAM.widen); }
      const shake = v.reducedMotion ? 0 : v.bodyCamShake;
      const m = motion.step(dt, { x, z, yaw, vehicleMps, shake });
      smear = close ? 0 : m.smear;
      if (close) {
        // Only the settling dip, and only while it lasts.
        const still = Math.abs(m.pitch) < 0.0005;
        move(camera, still ? null : { x: 0, y: m.y, z: 0, yaw: 0, pitch: m.pitch, roll: 0 });
      } else move(camera, { ...m, y: m.y - BODYCAM.drop[mode] });
      filter(camera);
      showStamp(seconds, v.textSize);
    },
    dispose() {
      unsubscribe(); off();
      scene.onAfterRenderObservable.remove(afterRender);
      pp?.dispose(); meterFx?.dispose(); renderer?.dispose();
      for (const m of meters ?? []) m.dispose();
      pp = null; meters = null;
      stamp?.remove(); stamp = null;
    },
  };
}
