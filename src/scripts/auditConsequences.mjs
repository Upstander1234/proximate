// Consequence audit script for life-sim content packs.
// Run: node src/scripts/auditConsequences.mjs
// Exits 1 if any activity/event choice changes no state field.

import { readFileSync, readdirSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const CONTENT_DIR = join(__dirname, "../campaign/content/");
const ALLOWLIST_PATH = join(__dirname, "consequenceAllowlist.json");
function makeRng(seed = 1) {
  let s = seed;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 0xffffffff; };
}

function base(o = {}) {
  return {
    level: "layperson", fatigue: 10, money: 250, reputation: 0, morale: 50,
    fitness: 10, knowledge: 10, confidence: 10, ambition: 10,
    debt: 0, life: { ...o.life, day: o.life?.day ?? 1, hour: o.life?.hour ?? 7 },
    ...o,
  };
}

function deepEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function keysChanged(before, after) {
  const allKeys = new Set([...Object.keys(before), ...Object.keys(after)]);
  const changed = [];
  for (const k of allKeys) {
    if (!deepEqual(before[k], after[k])) changed.push(k);
  }
  return changed;
}

function loadAllowlist() {
  try {
    return JSON.parse(readFileSync(ALLOWLIST_PATH, "utf8"));
  } catch {
    return [];
  }
}

function isAllowed(packId, itemId, allowlist) {
  return allowlist.some((a) => a.pack === packId && a.id === itemId);
}

async function loadPack(packId) {
  const mod = await import(join(CONTENT_DIR, `${packId}.js`));
  return mod.default || mod;
}

function applyEffects(g, effects) {
  if (!effects) return g;
  if (effects.money != null) g.money = (g.money || 0) + effects.money;
  if (effects.reputation != null) g.reputation = Math.max(-100, Math.min(100, (g.reputation || 0) + effects.reputation));
  if (effects.mood != null) g.life.mood = Math.max(0, Math.min(100, (g.life.mood ?? 60) + effects.mood));
  if (effects.fatigue != null) g.fatigue = Math.max(0, Math.min(100, (g.fatigue ?? 0) + effects.fatigue));
  if (effects.satiety != null) g.life.satiety = Math.max(0, Math.min(100, (g.life.satiety ?? 70) + effects.satiety));
  if (effects.stamina != null) g.life.stamina = Math.max(0, Math.min(100, (g.life.stamina ?? 40) + effects.stamina));
  if (effects.burnout != null) g.life.burnout = Math.max(0, Math.min(100, (g.life.burnout ?? 0) + effects.burnout));
  if (effects.knowledge != null) g.knowledge = Math.round(((g.knowledge ?? 10) + effects.knowledge) * 10) / 10;
  if (effects.confidence != null) g.confidence = Math.round(((g.confidence ?? 10) + effects.confidence) * 10) / 10;
  if (effects.fitness != null) g.fitness = Math.round(((g.fitness ?? 10) + effects.fitness) * 10) / 10;
  if (effects.debt != null) g.debt = (g.debt || 0) + effects.debt;
  return g;
}

async function runAudit() {
  const allowlist = loadAllowlist();
  let totalCosmetic = 0;
  let totalChecked = 0;

  const packs = readdirSync(CONTENT_DIR)
    .filter((f) => f.endsWith(".js") && f !== "index.js")
    .map((f) => f.slice(0, -3));

  for (const packId of packs) {
    const pack = await loadPack(packId);
    if (!pack) continue;

    const rng = makeRng(packs.indexOf(packId) + 1);
    let g = base({ life: { difficulty: { id: "normal" } } });

    // Check activities
    for (const act of pack.activities || []) {
      totalChecked++;
      const before = JSON.parse(JSON.stringify(g));
      try {
        const blocked = act.block ? act.block(g) : null;
        if (!blocked) {
          if (act.sleep) {
            const toMorning = (24 - g.life.hour + 7) % 24 || 24;
            g = { ...g, life: { ...g.life, hour: (g.life.hour + toMorning) % 24, day: g.life.day + Math.floor((g.life.hour + toMorning) / 24) } };
          } else {
            g = { ...g, life: { ...g.life, hour: g.life.hour + (act.hours || 0) } };
            if (g.life.hour >= 24) { g.life.hour -= 24; g.life.day++; }
          }
          g = applyEffects(g, act.effects);
        }
      } catch (e) {
        // skip
      }
      const changed = keysChanged(before, g);
      const cosmetic = changed.length === 0;
      if (cosmetic && !isAllowed(packId, act.id, allowlist)) {
        console.log(`COSMETIC  ${packId}.activities.${act.id}  (no state changed)`);
        totalCosmetic++;
      } else if (cosmetic) {
        console.log(`ALLOWED   ${packId}.activities.${act.id}  (on allowlist)`);
      }
      g = base({ life: { difficulty: { id: "normal" } } });
    }

    // Check events (story events)
    for (const ev of pack.events || []) {
      for (let ci = 0; ci < (ev.choices?.length || 0); ci++) {
        totalChecked++;
        const choice = ev.choices[ci];
        const before = JSON.parse(JSON.stringify(g));
        try {
          g = applyEffects(g, choice.effects);
        } catch (e) {
          // skip
        }
        const changed = keysChanged(before, g);
        const cosmetic = changed.length === 0;
        if (cosmetic && !isAllowed(packId, `${ev.id}:choice${ci}`, allowlist)) {
          console.log(`COSMETIC  ${packId}.events.${ev.id}:choice${ci}  (no state changed)`);
          totalCosmetic++;
        } else if (cosmetic) {
          console.log(`ALLOWED   ${packId}.events.${ev.id}:choice${ci}  (on allowlist)`);
        }
        g = base({ life: { difficulty: { id: "normal" } } });
      }
    }
  }

  console.log(`\nChecked ${totalChecked} activities/events across ${packs.length} packs.`);
  console.log(`Cosmetic (no state change): ${totalCosmetic}`);
  if (totalCosmetic > 0) {
    console.log("FAIL: Found cosmetic choices. Add to allowlist if justified.");
    process.exit(1);
  } else {
    console.log("PASS: All choices have measurable consequences.");
    process.exit(0);
  }
}

runAudit().catch((e) => { console.error(e); process.exit(1); });