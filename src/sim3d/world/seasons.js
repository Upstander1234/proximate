// seasons.js: the world's seasons as plain data and rules. No Babylon, no DOM, so the palette and
// the sidewalk dressing can be checked in Node. buildWorld and trees read these colours; the ground
// and sidewalk materials get one tint, and trees change their leaf tints or drop their leaves.
//
// The default is summer, which keeps the world looking as it did before seasons existed. A call can
// pass a season (params.season) or fix it with ?season=winter for screenshots.

export const SEASONS = ["spring", "summer", "autumn", "winter"];
export const DEFAULT_SEASON = "summer";

const ALIAS = { fall: "autumn", wintertime: "winter", summertime: "summer" };

/** A season name from a URL or params, or the sane default for anything else. */
export function seasonOf(value) {
  const s = String(value ?? "").trim().toLowerCase();
  const name = ALIAS[s] ?? s;
  return SEASONS.includes(name) ? name : DEFAULT_SEASON;
}

// Linear multipliers for the material colours, and hex colours for vertex-coloured pieces.
// The leaf texture is green, so autumn uses a warm filter over it as well as warm vertex tints.
const LOOKS = {
  spring: {
    leafTints: ["#F2FFE4", "#E2F4C8", "#D4EAB8", "#FFF5D2", "#E8F8D8"],
    needleTints: ["#FFFFFF", "#E4F2D0"],
    frondTints: ["#FFFFFF"],
    leafFilter: [0.96, 1.04, 0.9],
    needleFilter: [1, 1, 1],
    frondFilter: [1, 1, 1],
    lawnFilter: [0.97, 1.04, 0.88],
    parkGrass: "#6F9854",
    field: "#7FA653",
    fallow: "#A59B73",
    sidewalkTint: [1.02, 1.03, 1.0],
    sidewalkRoughness: 1,
    bare: false,
  },
  summer: {
    leafTints: ["#FFFFFF", "#E4F2D0", "#FFF2C8", "#D6EADA", "#F2FFE0"],
    needleTints: ["#FFFFFF", "#E4F2D0"],
    frondTints: ["#FFFFFF"],
    leafFilter: [1, 1, 1],
    needleFilter: [1, 1, 1],
    frondFilter: [1, 1, 1],
    lawnFilter: [1, 1, 1],
    parkGrass: "#6F8F55",
    field: "#7F9450",
    fallow: "#9C8763",
    sidewalkTint: [1, 1, 1],
    sidewalkRoughness: 1,
    bare: false,
  },
  autumn: {
    leafTints: ["#FFD27A", "#FFB35C", "#F39A4A", "#E57A3C", "#FFE0A0"],
    needleTints: ["#E8F0D8", "#DCE8CC"],
    frondTints: ["#E8E8D0"],
    leafFilter: [1.5, 0.9, 0.48],
    needleFilter: [0.94, 0.94, 0.86],
    frondFilter: [0.92, 0.92, 0.82],
    lawnFilter: [1.12, 0.95, 0.64],
    parkGrass: "#9A8A52",
    field: "#A89A58",
    fallow: "#A8845A",
    sidewalkTint: [1.07, 0.98, 0.87],
    sidewalkRoughness: 1,
    bare: false,
  },
  winter: {
    leafTints: [],
    needleTints: ["#D8E8E2", "#C8DCD8"],
    frondTints: ["#D4E0D0"],
    leafFilter: [1, 1, 1],
    needleFilter: [0.84, 0.92, 0.96],
    frondFilter: [0.82, 0.88, 0.86],
    lawnFilter: [0.8, 0.78, 0.72],
    parkGrass: "#7C806B",
    field: "#80836F",
    fallow: "#898275",
    sidewalkTint: [0.82, 0.86, 0.92],
    sidewalkRoughness: 0.55, // wet sheen: the paved surface picks up the sky
    bare: true,
  },
};

/** The colours and material values for a season. */
export function seasonLook(season) {
  return LOOKS[seasonOf(season)];
}

/** Whether broadleaf trees and shrubs are bare in this season. */
export const bareInWinter = (season) => seasonOf(season) === "winter";

const AUTUMN_LEAVES = ["#C98A3A", "#B87333", "#D9A441", "#A65D2E", "#E0B256"];
const WINTER_SNOW = ["#E8EEF4", "#DCE6EF", "#F2F5F8"];

/**
 * What lies on top of a sidewalk in a season, as thin flat pieces in the sidewalk's own frame:
 * x across its width, z along its length, both centered on zero. Autumn drops leaves near the
 * edges; winter leaves snow patches and a wet sheen on the paving itself. Spring and summer add
 * nothing. Returns [] for those seasons.
 */
export function sidewalkDress(season, length, width, rnd = Math.random) {
  const s = seasonOf(season);
  if (!(length > 0) || !(width > 0)) return [];
  const out = [];
  if (s === "autumn") {
    const count = Math.max(1, Math.round(length / 1.5));
    for (let i = 0; i < count; i++) {
      const z = (rnd() - 0.5) * Math.max(0.1, length - 0.3);
      const edge = rnd() < 0.5 ? 1 : -1;
      const w = 0.09 + rnd() * 0.12, l = 0.11 + rnd() * 0.14;
      const x = edge * (width / 2 - 0.12 - rnd() * 0.38);
      const x0 = Math.max(-width / 2 + 0.04, x - w / 2), x1 = Math.min(width / 2 - 0.04, x + w / 2);
      const z0 = Math.max(-length / 2, z - l / 2), z1 = Math.min(length / 2, z + l / 2);
      if (x1 > x0 && z1 > z0) out.push({ k: "fx_trim", color: AUTUMN_LEAVES[Math.floor(rnd() * AUTUMN_LEAVES.length)], x0, x1, z0, z1 });
    }
  } else if (s === "winter") {
    const count = Math.max(1, Math.round(length / 2.3));
    for (let i = 0; i < count; i++) {
      const z = (rnd() - 0.5) * Math.max(0.1, length - 0.8);
      const long = Math.min(length, 0.8 + rnd() * 1.0), w = Math.min(width * 0.55, 0.42 + rnd() * 0.34);
      const edge = rnd() < 0.65 ? 1 : -1;
      const x = edge * (width / 2 - w / 2 - 0.04);
      const x0 = Math.max(-width / 2 + 0.02, x - w / 2), x1 = Math.min(width / 2 - 0.02, x + w / 2);
      const z0 = Math.max(-length / 2, z - long / 2), z1 = Math.min(length / 2, z + long / 2);
      if (x1 > x0 && z1 > z0) out.push({ k: "fx_trim", color: WINTER_SNOW[Math.floor(rnd() * WINTER_SNOW.length)], x0, x1, z0, z1 });
    }
  }
  return out;
}
