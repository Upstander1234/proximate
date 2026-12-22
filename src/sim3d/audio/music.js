// music.js: music in the 3D game, two kinds.
//   - Background music: a score under everything, off unless the player turns it on in the
//     settings (owner, 2026-12-21: background music is a setting).
//   - Music in the world: a car radio, a shop's ceiling speakers, a radio or TV in a home.
//     It comes from a place, is heard through the walls and in the room, and stops when the
//     player is far away.
// Tracks are CC0 only, listed with their sources in public/music/manifest.json and
// src/assets/audio/music.md. With no tracks in the manifest everything here stays silent.

const BASE = import.meta.env?.BASE_URL ?? "/";
const START_M = 40, STOP_M = 55;   // a source plays within START_M and pauses beyond STOP_M [G]
const CHECK_S = 0.3;               // how often a source checks for a wall in the way [G]
// How each kind of speaker sounds [G]: a small radio or TV speaker has little bass and top.
const SPEAKERS = {
  radio: { hp: 180, lp: 5500, level: 0.35 },
  tv:    { hp: 150, lp: 7000, level: 0.3 },
  store: { hp: 90,  lp: 9000, level: 0.25 },
  car:   { hp: 70,  lp: 8000, level: 0.4 },
};
const WALL = { lp: 700, gain: 0.35 }; // through a wall or a shut door [G]

/** The next track for a use, not the one just played when there is a choice. */
export function pickNext(tracks, use, lastFile = null, rnd = Math.random) {
  const fit = tracks.filter((t) => (t.use ?? []).includes(use));
  const pool = fit.length > 1 ? fit.filter((t) => t.file !== lastFile) : fit;
  return pool.length ? pool[Math.floor(rnd() * pool.length)] : null;
}

/** Loudness of a world source at a distance, 0..1, before walls: inverse distance from 1.5 m [G]. */
export function sourceGain(distance) {
  if (!(distance < STOP_M)) return 0;
  return Math.min(1, 1.5 / Math.max(1.5, distance));
}

/**
 * createMusic(ctx, mixer, { manifestUrl, blocked }) -> { setBackground, addSource, update, dispose }
 * blocked(from, to): true when a wall stands between two points (audio/acoustics.js lineBlocked).
 */
export function createMusic(ctx, mixer, { manifestUrl = `${BASE}music/manifest.json`, blocked = () => false } = {}) {
  let tracks = [];
  const ready = fetch(manifestUrl).then((r) => (r.ok ? r.json() : { tracks: [] })).then((m) => { tracks = m.tracks ?? []; }).catch(() => {});
  const canPlay = typeof globalThis.Audio === "function";
  const url = (t) => `${BASE}music/${t.file}`;

  /** One element playing a list of tracks for a use, into a node. */
  function player(use, into) {
    if (!canPlay) return null;
    const el = new Audio();
    el.crossOrigin = "anonymous"; el.preload = "none";
    const src = ctx.createMediaElementSource(el);
    src.connect(into);
    let last = null, wanted = false;
    const next = () => {
      const t = pickNext(tracks, use, last);
      if (!t) return false;
      last = t.file; el.src = url(t);
      return true;
    };
    el.addEventListener("ended", () => { if (wanted && next()) el.play().catch(() => {}); });
    return {
      async play() {
        wanted = true; await ready;
        if (!wanted) return;
        if (!el.src && !next()) return;
        el.play().catch(() => {});
      },
      pause() { wanted = false; el.pause(); },
      get playing() { return wanted; },
      dispose() { wanted = false; el.pause(); el.removeAttribute("src"); src.disconnect(); },
    };
  }

  // Background music.
  const bgGain = ctx.createGain(); bgGain.gain.value = 0; bgGain.connect(mixer.bus("music"));
  const bg = player("background", bgGain);
  function setBackground(on, volume = 0.5) {
    bgGain.gain.setTargetAtTime(on ? Math.max(0, Math.min(1, volume)) : 0, ctx.currentTime, 0.4);
    if (on) bg?.play(); else bg?.pause();
  }

  // Music in the world.
  const sources = new Map();
  /** A speaker at a place: { id, at: {x, y, z}, kind: "radio"|"tv"|"store"|"car", use (track use, default by kind) }. */
  function addSource({ id, at, kind = "radio", use = kind === "store" ? "store" : "radio" }) {
    if (sources.has(id)) return sources.get(id);
    const spk = SPEAKERS[kind] ?? SPEAKERS.radio;
    const pan = ctx.createPanner();
    pan.panningModel = "equalpower"; pan.distanceModel = "inverse"; pan.refDistance = 1.5; pan.maxDistance = STOP_M; pan.rolloffFactor = 1;
    if (pan.positionX) { pan.positionX.value = at.x; pan.positionY.value = at.y; pan.positionZ.value = at.z; } else pan.setPosition(at.x, at.y, at.z);
    const wall = ctx.createBiquadFilter(); wall.type = "lowpass"; wall.frequency.value = 20000;
    const wallGain = ctx.createGain();
    const level = ctx.createGain(); level.gain.value = spk.level;
    const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = spk.hp;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = spk.lp;
    hp.connect(lp); lp.connect(level); level.connect(wall); wall.connect(wallGain); wallGain.connect(pan); pan.connect(mixer.bus("worldMusic"));
    const s = { id, at, use, p: player(use, hp), wall, wallGain, nodes: [pan, wall, wallGain, level, hp, lp], wait: 0 };
    sources.set(id, s);
    return s;
  }
  function removeSource(id) {
    const s = sources.get(id);
    if (!s) return;
    s.p?.dispose(); for (const n of s.nodes) { try { n.disconnect(); } catch { /* gone */ } }
    sources.delete(id);
  }

  /** Each frame: the listener's eye and facing (unit vector), so sources start, stop and pan. */
  function update(dt, at, forward = null) {
    if (!at) return;
    const L = ctx.listener;
    if (L.positionX) { L.positionX.value = at.x; L.positionY.value = at.y; L.positionZ.value = at.z; } else L.setPosition?.(at.x, at.y, at.z);
    if (forward) {
      if (L.forwardX) { L.forwardX.value = forward.x; L.forwardY.value = forward.y; L.forwardZ.value = forward.z; L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; }
      else L.setOrientation?.(forward.x, forward.y, forward.z, 0, 1, 0);
    }
    for (const s of sources.values()) {
      const d = Math.hypot(s.at.x - at.x, s.at.y - at.y, s.at.z - at.z);
      if (d < START_M && !s.p?.playing) s.p?.play();
      else if (d > STOP_M && s.p?.playing) s.p.pause();
      if (!s.p?.playing) continue;
      s.wait -= dt;
      if (s.wait > 0) continue;
      s.wait = CHECK_S;
      const shut = blocked(at, s.at);
      s.wall.frequency.setTargetAtTime(shut ? WALL.lp : 20000, ctx.currentTime, 0.1);
      s.wallGain.gain.setTargetAtTime(shut ? WALL.gain : 1, ctx.currentTime, 0.1);
    }
  }

  return {
    setBackground, addSource, removeSource, update,
    get tracks() { return tracks; },
    dispose() { bg?.dispose(); for (const id of [...sources.keys()]) removeSource(id); bgGain.disconnect(); },
  };
}
