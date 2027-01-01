// immersion.js: the senses round the player, in one place so a call (call3d.js) and the life
// mode (life3d.js) wire them the same way with a few lines each:
//   - the time of day: the sun's place and the light it gives (render/daylight.js);
//   - the sound stage: the mixer with the room the player is in (audio/mixer.js, audio/acoustics.js),
//     footsteps that follow the floor, voices that sound in the room, beds that dip under speech;
//   - the radio's own sound: static, squelch and other units (audio/radio.js);
//   - music: background music when the player turns it on, and music from things in the world
//     (audio/music.js);
//   - captions for every spoken line (ui/captions.js);
//   - the weather the player picked: light, haze, rain or snow, and the sound of rain
//     (render/weather.js, audio/rain.js);
//   - its change through a shift (render/weatherCycle.js, on unless `weatherCycle` is false): the
//     spell moves on every few minutes, the road settles wet or snowy and dries after, a caption
//     says when the weather turns, and the world's ambient conditions (world/ambientConditions.js)
//     pass the settled grip and pace to traffic.
// Nothing here touches the physiology or the call's rules.
import { applyDaylight } from "../render/daylight.js";
import { weatherOf } from "../render/weatherTable.js";
import { createWeatherCycle, nextKind as drawNextKind } from "../render/weatherCycle.js";
import { randomWeatherKind } from "../../weather/hazards.js";
import { createWeatherReadout } from "../../weather/readout.js";
import { setAmbientConditions } from "../world/ambientConditions.js";
import { createMixer } from "../audio/mixer.js";
import { setHandStage } from "../audio/handSounds.js";
import { createAcoustics } from "../audio/acoustics.js";
import { createMusic } from "../audio/music.js";
import { createRadio } from "../audio/radio.js";
import { createCaptions } from "../ui/captions.js";
import { createWeather } from "../render/weather.js";
import { createRain } from "../audio/rain.js";
import { sharedLensWeather } from "../render/lensWeather.js";
import { ambientGain } from "../ui/settings.js";

/**
 * createImmersion({ scene, look, world, third, settings, date, hour })
 * look: what installPhotoreal returned. third: the player body (player/thirdPerson.js), whose meshes
 * are not walls. settings: the 3D settings store. hour: local clock hours for the light.
 * skyLook: installPhotoreal's result for the weather, where `look` is left out to keep the light.
 * weatherCycle: let the weather change through the shift (render/weatherCycle.js), starting from
 * the player's weather setting; on by default, and the "Weather changes during a shift" setting
 * can hold it still. weatherRng: the draw for the spells (injected for tests).
 */
export function createImmersion({ scene, look, skyLook = look, world = null, third = null, settings = null, date = new Date(), hour = 12, lite = false, weatherCycle = true, weatherRng = Math.random }) {
  const sun = look ? applyDaylight(scene, look, { date, hour }) : null;
  const captions = createCaptions();
  const acoustics = createAcoustics(scene, {
    groundAt: world ? (x, z, feet) => world.groundAt(x, z, feet) : null,
    // People (skinned) and the player's own body are not walls.
    ignore: (m) => !!m.skeleton || !!third?.owns?.(m),
  });
  let mixer = null, music = null, radio = null, rain = null;
  const weather = skyLook ? createWeather(scene, skyLook, { lite }) : null; // after the daylight it dims
  // The weather through the shift, and the road's settled grip. Without a cycle, the player's
  // setting is the weather and its table values are the road.
  const startPick = settings?.get().weather ?? "clear";
  const cycle = weatherCycle ? createWeatherCycle({ rng: weatherRng, start: startPick, hour }) : null;
  const fixedKind = (pick) => (pick === "random" ? randomWeatherKind({ rng: weatherRng, hour }) : pick);
  // pickedWeather is the last weather the player chose in the settings; the cycle's own kind moves
  // on from it, and only a new pick from the settings resets the cycle.
  let pickedWeather = startPick, fixedWeather = cycle ? cycle.kind : fixedKind(pickedWeather), pendingWeather = null;
  const conditions = () => {
    if (cycle) return cycle.conditions();
    const w = weatherOf(fixedWeather);
    const wet = /rain|flood|lightning|snow|ice/.test(fixedWeather) ? 1 : 0;
    return { kind: fixedWeather, grip: w.grip, drive: w.drive, wet, snowCover: fixedWeather === "snow" ? 1 : 0, iceCover: fixedWeather === "ice" ? 1 : 0 };
  };
  // Traffic reads the ambient conditions each step (world/ambientConditions.js).
  setAmbientConditions(conditions());
  const readout = createWeatherReadout({ mount: globalThis.document?.body ?? null });
  const drawReadout = () => {
    if (cycle) readout.update(cycle.state(), { nextKind: cycle.next });
    else readout.update({ kind: fixedWeather, name: fixedWeather, intensity: 1, level: weatherOf(fixedWeather).grip < 0.6 ? "high" : "moderate",
      remainingS: null, effects: { calls: [] } }, { nextKind: drawNextKind(fixedWeather, { rng: weatherRng, hour }) });
  };
  drawReadout();
  const offs = [];
  // The buses whose level nothing else sets from the master volume (the street, engine, siren and monitor do).
  const setVolumes = (v) => {
    for (const bus of ["voice", "patient", "equipment", "radio", "music", "worldMusic"]) mixer?.setLevel(bus, v.masterVolume ?? 1);
  };
  if (settings) offs.push(settings.subscribe((v) => {
    setVolumes(v);
    captions.setEnabled(v.captions !== false);
    captions.setScale(v.textSize ?? 1);
    // A new pick from the settings starts a fresh spell from that weather. Other settings changing
    // (volume, captions) leave the weather where the cycle has taken it.
    if ((v.weather ?? "clear") !== pickedWeather) {
      pickedWeather = v.weather ?? "clear";
      if (cycle) cycle.reset(pickedWeather);
      else fixedWeather = fixedKind(pickedWeather);
      setAmbientConditions(conditions());
      weather?.set(cycle ? cycle.kind : fixedWeather);
      drawReadout();
    }
    if (!cycle) weather?.set(fixedWeather);
    else if (weather?.kind !== cycle.kind) weather?.set(cycle.kind);
    music?.setBackground(!!v.backgroundMusic, v.musicVolume ?? 0.5);
  }));

  return {
    sun, captions,
    get mixer() { return mixer; },
    get music() { return music; },
    get radio() { return radio; },
    /** Once there is an AudioContext (the first key press): build the sound stage on it. */
    start(ctx) {
      if (mixer) return mixer;
      mixer = createMixer(ctx);
      setHandStage(ctx, mixer.bus("equipment"));
      music = createMusic(ctx, mixer, { blocked: acoustics.lineBlocked });
      radio = createRadio(ctx, mixer.bus("radio"));
      const v = settings?.get();
      if (v) setVolumes(v);
      if (v) music.setBackground(!!v.backgroundMusic, v.musicVolume ?? 0.5);
      return mixer;
    },
    /** Where the street bed and engine go, and where footsteps and doors go. */
    ambientOut: () => (mixer ? [mixer.bus("ambience"), { foley: mixer.bus("foley") }] : []),
    /** For dialogue/voice/speaker.js: play into the voice bus once the mixer exists. */
    voiceOutput: () => (mixer ? { ctx: mixer.ctx, node: mixer.bus("voice") } : null),
    onLine: (part, who) => captions.show(who, part),
    onSpeak: (on) => mixer?.speaking(on),
    /** What to drive and how the road grips now: { kind, grip, drive, intensity, visibilityM, windMps, floodDepthM }. */
    conditions,
    /** The full hazard state (kind, intensity, risk, effects, remainingS) for the scene panel and HUD. */
    hazardState: () => (cycle ? cycle.state() : { kind: fixedWeather, name: fixedWeather, intensity: 1, level: "moderate", risk: "moderate",
      durationS: 0, remainingS: null, summary: "", advice: "", effects: { calls: [] } }),
    /** The kind expected when the spell ends (or after it for a fixed weather). */
    nextWeatherKind: () => (cycle ? cycle.next : drawNextKind(fixedWeather, { rng: weatherRng, hour })),
    /** The weather changed since the last call: { kind, note, intensity } | null (also shown as a caption). */
    takeWeatherChange() { const p = pendingWeather; pendingWeather = null; return p; },
    /**
     * Each frame. at: the listener's eye; forward: where they face (unit vector);
     * vehicle: "cab" | "box" | null. Returns { room, surface } for the footsteps.
     */
    update(dt, at, { vehicle = null, forward = null, feet = null } = {}) {
      // The weather moves on unless the player turned changing weather off. Done before the rain
      // sound is set below, so rain starts and stops on the frame the spell changes.
      if (cycle && dt > 0 && dt < 5 && settings?.get().changingWeather !== false) {
        const ev = cycle.update(dt);
        if (ev.changed) {
          weather?.set(ev.kind);
          pendingWeather = { kind: ev.kind, note: ev.note, intensity: ev.intensity };
          captions.show("Weather", ev.note);
        }
      }
      // The road settles every frame: traffic picks the new grip and pace up on its next step.
      if (cycle) setAmbientConditions(cycle.conditions());
      drawReadout();
      const heard = acoustics.update(dt, at, { vehicle, feet });
      mixer?.setRoom(heard.room);
      weather?.update(at, heard.room);
      sharedLensWeather.setWeather(weather?.kind ?? conditions().kind);
      if (mixer && weather?.kind === "rain") rain ??= createRain(mixer.ctx, mixer.bus("ambience"));
      if (rain) {
        const inside = heard.room !== "open" && heard.room !== "street";
        const loud = weather.kind === "rain" ? (inside ? 0.35 : 1) * (settings ? ambientGain(settings.get()) : 1) : 0;
        rain.set(loud, inside);
      }
      music?.update(dt, at, forward);
      return heard;
    },
    setPaused(v) { mixer?.setPaused(v); },
    dispose() {
      for (const off of offs) { try { off(); } catch { /* gone */ } }
      try { readout.dispose(); } catch { /* gone */ }
      try { weather?.dispose(); rain?.dispose(); } catch { /* gone */ }
      try { music?.dispose(); } catch { /* gone */ }
      setHandStage();
      try { mixer?.dispose(); } catch { /* gone */ }
      captions.dispose();
    },
  };
}
