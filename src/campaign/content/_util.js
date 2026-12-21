// Small pure helpers shared by content packs. Not a pack itself (not listed in index.js).
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Append a player log line.
export const say = (g, text) => ({
  ...g,
  life: { ...g.life, log: [...(g.life.log || []), { day: g.life.day, hour: g.life.hour, text }] },
});

// Merge a patch into g.life[key] (defaults to {} when missing).
export const put = (g, key, patch) => ({ ...g, life: { ...g.life, [key]: { ...(g.life[key] || {}), ...patch } } });

// Add to a top-level money-like number, floored at 0.
export const addMoney = (g, d) => ({ ...g, money: Math.max(0, (g.money || 0) + d) });
export const addMood = (g, d) => ({ ...g, life: { ...g.life, mood: clamp((g.life.mood ?? 50) + d, 0, 100) } });
export const addMorale = (g, d) => ({ ...g, morale: clamp((g.morale ?? 50) + d, 0, 100) });
export const addFatigue = (g, d) => ({ ...g, fatigue: clamp((g.fatigue ?? 0) + d, 0, 100) });
