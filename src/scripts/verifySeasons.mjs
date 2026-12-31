// verifySeasons.mjs: the world's season rules (src/sim3d/world/seasons.js, trees, sidewalk dressing).
//   node src/scripts/verifySeasons.mjs
import { DEFAULT_SEASON, SEASONS, bareInWinter, seasonLook, seasonOf, sidewalkDress } from "../sim3d/world/seasons.js";
import { treePieces, shrubPieces } from "../sim3d/world/trees.js";
import { propPieces } from "../sim3d/world/streetscape.js";

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : "  " + detail}`); };
const seeded = (seed) => { let rs = seed >>> 0; return () => { rs = (rs + 0x6d2b79f5) >>> 0; let t = rs; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// Season names, defaults and URL aliases.
check("summer is the default season", DEFAULT_SEASON === "summer" && SEASONS.includes(DEFAULT_SEASON));
for (const s of SEASONS) check(`seasonOf reads ${s}`, seasonOf(s) === s && seasonOf(` ${s.toUpperCase()} `) === s);
check("fall is an alias for autumn", seasonOf("fall") === "autumn");
for (const bad of [null, undefined, "", "wet", 7]) check(`bad season ${JSON.stringify(bad)} falls back to the default`, seasonOf(bad) === DEFAULT_SEASON);

// Lawns and tree palettes differ with the season.
const spring = seasonLook("spring"), summer = seasonLook("summer"), autumn = seasonLook("autumn"), winter = seasonLook("winter");
check("spring and summer lawns differ", spring.lawnFilter.join() !== summer.lawnFilter.join());
check("autumn lawn is warmer than summer", autumn.lawnFilter[0] > summer.lawnFilter[0] && autumn.lawnFilter[2] < summer.lawnFilter[2]);
check("winter lawn is duller than summer", winter.lawnFilter[1] < summer.lawnFilter[1]);
check("park grass colour changes in autumn and winter", autumn.parkGrass !== summer.parkGrass && winter.parkGrass !== summer.parkGrass);
check("only winter is bare", bareInWinter("winter") === true && spring.bare === false && summer.bare === false && autumn.bare === false);
check("leaf tints differ in spring, summer and autumn", new Set([spring.leafTints.join(), summer.leafTints.join(), autumn.leafTints.join()]).size === 3);

// Trees: leaf colour changes, broadleaf is bare in winter, pine keeps needles, shrubs go bare.
{
  const summerTree = treePieces("maple", seeded(7), { season: "summer" });
  const autumnTree = treePieces("maple", seeded(7), { season: "autumn" });
  const springTree = treePieces("maple", seeded(7), { season: "spring" });
  const winterTree = treePieces("maple", seeded(7), { season: "winter" });
  const leaf = (pieces) => pieces.find((p) => p.k === "fx_leaf");
  check("a summer broadleaf has bark and leaves", !!summerTree.find((p) => p.k === "fx_bark") && !!leaf(summerTree));
  check("an autumn broadleaf has leaves", !!leaf(autumnTree));
  check("autumn leaf colour differs from summer", leaf(autumnTree).c !== leaf(summerTree).c);
  check("spring leaf colour differs from summer", leaf(springTree).c !== leaf(summerTree).c);
  check("a winter broadleaf has no leaf cards", !leaf(winterTree));
  check("a winter broadleaf still has bark branches", !!winterTree.find((p) => p.k === "fx_bark" && p.mesh.i.length > 0));
  check("a winter broadleaf has more branch geometry than its summer trunk", winterTree[0].mesh.i.length > summerTree[0].mesh.i.length);
  const pine = treePieces("pine", seeded(11), { season: "winter" });
  check("a pine keeps its needles in winter", !!pine.find((p) => p.k === "fx_needle" && p.mesh.i.length > 0));
  const palm = treePieces("palm", seeded(13), { season: "winter" });
  check("a palm keeps its fronds in winter", !!palm.find((p) => p.k === "fx_frond" && p.mesh.i.length > 0));
  const shrubSummer = shrubPieces(seeded(17), 0, 0, 0, 0.4, "summer");
  const shrubWinter = shrubPieces(seeded(17), 0, 0, 0, 0.4, "winter");
  check("a shrub has leaves in summer", shrubSummer.k === "fx_leaf");
  check("a shrub is bare twigs in winter", shrubWinter.k === "fx_bark" && shrubWinter.mesh.i.length > 0);
  const treeDefault = treePieces("maple", seeded(7));
  check("a tree with no season still looks like summer", !!leaf(treeDefault));
}

// Street trees go through propPieces, where the tree's scale variable is also called `s`.
{
  const streetTree = (season) => propPieces({ k: "tree", sp: "maple", v: 5, s: 1 }, season);
  const leaf = (pieces) => pieces.find((p) => p.k === "fx_leaf");
  const winterStreet = streetTree("winter"), summerStreet = streetTree("summer");
  check("a street tree has leaves in summer", !!leaf(summerStreet));
  check("a street tree is bare in winter", !leaf(winterStreet) && !!winterStreet.find((p) => p.k === "fx_bark" && p.mesh.i.length > 0));
}

// Sidewalk dressing: leaves in autumn, snow in winter, nothing in spring or summer.
{
  const bounds = (d, length, width) => d.every((p) => p.x0 >= -width / 2 && p.x1 <= width / 2 && p.z0 >= -length / 2 && p.z1 <= length / 2 && p.x1 > p.x0 && p.z1 > p.z0);
  const autumnLeaves = sidewalkDress("autumn", 20, 2.5, seeded(3));
  const winterSnow = sidewalkDress("winter", 20, 2.5, seeded(3));
  check("autumn puts leaves on the sidewalk", autumnLeaves.length > 0 && autumnLeaves.every((p) => /^#(?:C98A3A|B87333|D9A441|A65D2E|E0B256)$/.test(p.color)));
  check("autumn leaves stay on the sidewalk", bounds(autumnLeaves, 20, 2.5));
  check("winter puts snow on the sidewalk", winterSnow.length > 0 && winterSnow.every((p) => /^#(?:E8EEF4|DCE6EF|F2F5F8)$/.test(p.color)));
  check("winter snow stays on the sidewalk", bounds(winterSnow, 20, 2.5));
  check("spring leaves the sidewalk clean", sidewalkDress("spring", 20, 2.5, seeded(3)).length === 0);
  check("summer leaves the sidewalk clean", sidewalkDress("summer", 20, 2.5, seeded(3)).length === 0);
  check("winter paving gets a wet sheen", winter.sidewalkRoughness < summer.sidewalkRoughness && winter.sidewalkTint[2] >= winter.sidewalkTint[0]);
  check("autumn paving is warmer than summer", autumn.sidewalkTint[0] > summer.sidewalkTint[0] && autumn.sidewalkTint[2] < summer.sidewalkTint[2]);
  check("autumn leaves are seeded, so the same run repeats", JSON.stringify(autumnLeaves) === JSON.stringify(sidewalkDress("autumn", 20, 2.5, seeded(3))));
  check("a zero-length run adds nothing", sidewalkDress("autumn", 0, 2.5, seeded(3)).length === 0);
  check("the dressing uses the vertex-coloured trim material", [...autumnLeaves, ...winterSnow].every((p) => p.k === "fx_trim"));
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
