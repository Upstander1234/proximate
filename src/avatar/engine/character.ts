// Appearance -> ordered Part list (renderer-agnostic). Pipeline: parameters -> canonical rig -> component meshes ->
// materials. Draw order is fixed here so every character layers the same way.
import type { Appearance, OutfitItem } from '../model';
import { DEFAULT_APPEARANCE, colorOf } from '../model';
import { ramp } from './color';
import { buildBody } from './body';
import { buildFace } from './face';
import { buildHair } from './hair';
import { buildGarments } from './garments';
import { buildRig, type Rig } from './rig';
import type { Part } from './parts';

export interface Built { rig: Rig; parts: Part[] }
const GLASS = new Set(['lens', 'frame', 'temple', 'bridge']);

export function buildCharacter(input: Appearance, opts: { outfit?: OutfitItem[]; expression?: string } = {}): Built {
  const a: Appearance = { ...DEFAULT_APPEARANCE, ...input, body: { ...DEFAULT_APPEARANCE.body, ...input.body }, face: { ...DEFAULT_APPEARANCE.face, ...input.face }, skin: { ...DEFAULT_APPEARANCE.skin, ...input.skin }, hair: { ...DEFAULT_APPEARANCE.hair, ...input.hair }, makeup: { ...DEFAULT_APPEARANCE.makeup, ...(input.makeup ?? {}) } };
  const r = buildRig(a);
  const skin = ramp(colorOf.skin(a), 1, { shade: 0.3, deep: 0.5, hi: 0.3 });
  const body = buildBody(r, skin); const face = buildFace(a, r, skin, opts.expression); const hair = buildHair(a, r);
  const g = buildGarments(a, r, opts.outfit ?? a.outfit ?? []);
  const isSleeve = (p: Part) => p.tag === 'sleeve' || p.tag === 'cuff';
  const isCoatSleeve = (p: Part) => p.tag === 'coatSleeve';
  const glasses = face.features.filter((p) => GLASS.has(p.tag ?? '')), features = face.features.filter((p) => !GLASS.has(p.tag ?? ''));
  const parts: Part[] = [
    ...hair.back,
    ...body.back, ...face.under,
    ...g.legwear, ...body.feet, ...g.feet,
    ...g.lower,
    ...g.upper.filter((p) => !isSleeve(p)), ...g.acc.filter((p) => p.tag === 'belt' || p.tag === 'buckle'),
    ...g.outer.filter((p) => !isCoatSleeve(p)),
    ...body.front, ...g.upper.filter(isSleeve), ...g.outer.filter(isCoatSleeve),
    ...g.acc.filter((p) => p.tag !== 'belt' && p.tag !== 'buckle'),
    ...body.hands,
    ...face.ears, ...face.head, ...features,
    ...hair.front, ...g.head, ...glasses, ...g.face,
  ];
  return { rig: r, parts };
}
