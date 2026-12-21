// footing.js: what the player is standing on, read from the name of the surface under
// their feet, and how a footstep on it sounds. No Babylon and no Web Audio.
//
// A step is two short filtered noise bursts, heel then toe (or one soft thud on grass and
// carpet), shaped per surface. All tones, levels and gaps are [G], set by ear; nothing is a
// measurement of a real floor.

export const SURFACES = ["carpet", "wood", "tile", "vinyl", "concrete", "asphalt", "grass", "dirt", "metal", "stairs", "hard"];

/** Surface kind from a material or mesh name (world materials are named w_<key>, e.g. w_floor_tile). */
export function surfaceOf(name = "") {
  const n = String(name).toLowerCase();
  if (/carpet|rug|mat_soft/.test(n)) return "carpet";
  if (/tile|bath|ceramic/.test(n)) return "tile";
  if (/wood|plank|parquet|deck/.test(n)) return "wood";
  if (/vinyl|linoleum|lino/.test(n)) return "vinyl";
  if (/grass|lawn|park|leaf|field/.test(n)) return "grass";
  if (/dirt|gravel|sand|trail|beach/.test(n)) return "dirt";
  if (/metal|steel|diamond|tread|ambul|chassis|box_floor|step/.test(n)) return "metal";
  if (/asphalt|road|apron|intersection|stall|lot/.test(n)) return "asphalt";
  if (/concrete|sidewalk|sw\b|curb|plaza|slab|stair|ground|platform/.test(n)) return "concrete";
  return "hard";
}

// Each burst: [filter type, centre Hz, level, seconds, delay seconds].
const STEPS = {
  carpet:   [["lowpass", 260, 0.16, 0.07, 0]],
  grass:    [["lowpass", 900, 0.10, 0.09, 0], ["bandpass", 2600, 0.04, 0.06, 0.02]],
  dirt:     [["lowpass", 700, 0.16, 0.06, 0], ["bandpass", 3000, 0.07, 0.05, 0.03]],
  wood:     [["lowpass", 420, 0.26, 0.06, 0], ["bandpass", 1400, 0.10, 0.04, 0.05]],
  vinyl:    [["lowpass", 600, 0.18, 0.05, 0], ["highpass", 3500, 0.06, 0.02, 0.045]],
  tile:     [["bandpass", 1800, 0.20, 0.035, 0], ["highpass", 4000, 0.09, 0.02, 0.05]],
  concrete: [["lowpass", 650, 0.22, 0.05, 0], ["bandpass", 2200, 0.08, 0.03, 0.05]],
  asphalt:  [["lowpass", 550, 0.20, 0.06, 0], ["bandpass", 1800, 0.06, 0.04, 0.05]],
  metal:    [["bandpass", 900, 0.24, 0.12, 0], ["bandpass", 2400, 0.10, 0.08, 0.04]],
  stairs:   [["lowpass", 380, 0.30, 0.07, 0], ["bandpass", 1600, 0.08, 0.04, 0.03]],
  hard:     [["lowpass", 550, 0.22, 0.09, 0]],
};

/** The bursts for one step on a surface; hurrying is a little louder and tighter. */
export function stepRecipe(surface = "hard", { hurry = false } = {}) {
  const list = STEPS[surface] ?? STEPS.hard;
  return list.map(([type, hz, level, seconds, delay]) => ({
    type, hz, level: level * (hurry ? 1.25 : 1), seconds, delay: delay * (hurry ? 0.8 : 1),
  }));
}
