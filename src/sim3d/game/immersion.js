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
//     (render/weather.js, audio/rain.js).
// Nothing here touches the physiology or the call's rules.
import { applyDaylight } from "../render/daylight.js";
import { createMixer } from "../audio/mixer.js";
import { setHandStage } from "../audio/handSounds.js";
import { createAcoustics } from "../audio/acoustics.js";
import { createMusic } from "../audio/music.js";
import { createRadio } from "../audio/radio.js";
import { createCaptions } from "../ui/captions.js";
import { createWeather } from "../render/weather.js";
import { createRain } from "../audio/rain.js";
import { ambientGain } from "../ui/settings.js";

/**
 * createImmersion({ scene, look, world, third, settings, date, hour })
 * look: what installPhotoreal returned. third: the player body (player/thirdPerson.js), whose meshes
 * are not walls. settings: the 3D settings store. hour: local clock hours for the light.
 * skyLook: installPhotoreal's result for the weather, where `look` is left out to keep the light.
 */
export function createImmersion({ scene, look, skyLook = look, world = null, third = null, settings = null, date = new Date(), hour = 12, lite = false }) {
  const sun = look ? applyDaylight(scene, look, { date, hour }) : null;
  const captions = createCaptions();
  const acoustics = createAcoustics(scene, {
    groundAt: world ? (x, z, feet) => world.groundAt(x, z, feet) : null,
    // People (skinned) and the player's own body are not walls.
    ignore: (m) => !!m.skeleton || !!third?.owns?.(m),
  });
  let mixer = null, music = null, radio = null, rain = null;
  const weather = skyLook ? createWeather(scene, skyLook, { lite }) : null; // after the daylight it dims
  const offs = [];
  // The buses whose level nothing else sets from the master volume (the street, engine, siren and monitor do).
  const setVolumes = (v) => {
    for (const bus of ["voice", "patient", "equipment", "radio", "music", "worldMusic"]) mixer?.setLevel(bus, v.masterVolume ?? 1);
  };
  if (settings) offs.push(settings.subscribe((v) => {
    setVolumes(v);
    captions.setEnabled(v.captions !== false);
    captions.setScale(v.textSize ?? 1);
    weather?.set(v.weather ?? "clear");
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
    /**
     * Each frame. at: the listener's eye; forward: where they face (unit vector);
     * vehicle: "cab" | "box" | null. Returns { room, surface } for the footsteps.
     */
    update(dt, at, { vehicle = null, forward = null, feet = null } = {}) {
      const heard = acoustics.update(dt, at, { vehicle, feet });
      mixer?.setRoom(heard.room);
      weather?.update(at, heard.room);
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
      try { weather?.dispose(); rain?.dispose(); } catch { /* gone */ }
      try { music?.dispose(); } catch { /* gone */ }
      setHandStage();
      try { mixer?.dispose(); } catch { /* gone */ }
      captions.dispose();
    },
  };
}
