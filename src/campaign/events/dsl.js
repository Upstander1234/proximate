// Compact authoring format for story events (storyEvents.js runs the full format).
//   E({ id, t: title, at: where, i: interrupt, c: daily chance 0..1, once, cd: cooldown days, w: when(g),
//       l: lines, ch: choices, go: goto after, bg: backdrop name in public/assets/backgrounds/events/<bg>.jpg,
//       scen: scenario key })
// Lines are strings. "dana: Hi." is spoken by cast id dana, "you: Hi." by the player, anything else is narration.
// Choices: { x: text, r: reply lines, e: effects, rel: {id: friendship}, rom: {id: romance}, date: {id: bool},
//            f: flags, rep: reputation, go: location, en: course id, call: create a bystander call,
//            minigame: "cpr" or "bp", played by the hub before the choice resolves }
// Dialogue rule: no dashes in anything a player reads.
const WHO = /^([a-z_]+): (.*)$/s;
export const line = (s) => { const m = WHO.exec(s); return m ? { who: m[1], text: m[2] } : { who: "", text: s }; };

function choice(c) {
  const rel = {};
  for (const [id, v] of Object.entries(c.rel || {})) {
    if (v && typeof v === "object") rel[id] = { ...(rel[id] || {}), ...v };
    else rel[id] = { ...(rel[id] || {}), friendship: v };
  }
  for (const [id, v] of Object.entries(c.rom || {})) rel[id] = { ...(rel[id] || {}), romance: v };
  for (const [id, v] of Object.entries(c.date || {})) rel[id] = { ...(rel[id] || {}), dating: v };
  const choiceObj = { text: c.x, reply: (c.r || []).map(line), effects: c.e, flags: c.f, reputation: c.rep,
    rel: Object.keys(rel).length ? rel : undefined, goto: c.go, enroll: c.en, call: c.call, setAsideRent: c.setAsideRent,
    compass: c.compass || undefined, secret: c.secret || undefined, leakAfterDays: c.leakAfterDays, guardsSecret: c.guardsSecret, forceLeak: c.forceLeak };
  if (c.minigame != null) choiceObj.minigame = c.minigame;
  return choiceObj;
}

export const E = (o) => ({ id: o.id, title: o.t, where: o.at ?? "any", interrupt: !!o.i,
  chance: o.c, once: o.once, cooldown: o.cd, when: o.w, lines: (o.l || []).map(line),
  choices: (o.ch || []).map(choice), after: o.go ? { goto: o.go } : undefined, kind: o.kind, bg: o.bg, scen: o.scen });

// ── Conditions ───────────────────────────────────────────────────────────
const LV = { layperson: 0, emr: 1, emt: 2, aemt: 3, paramedic: 4 };
export const lvl = (g) => LV[g.level] ?? 0;
export const job = (g, id) => (g.life.jobs || []).includes(id);
export const anyJob = (g) => (g.life.jobs || []).length > 0;
export const cert = (g, id) => (g.life.certs || []).includes(id);
export const flag = (g, k) => !!g.life.flags?.[k];
// A follow-up beat ("yesterday", "the other night") waits for a later day than the one it follows.
export const seen = (g, id) => g.life.seen?.[id] != null && g.life.seen[id] < g.life.day;
export const met = (g, id) => !!g.relationships?.[id]?.met;
export const fr = (g, id) => g.relationships?.[id]?.friendship ?? 0;
export const rom = (g, id) => g.relationships?.[id]?.romance ?? 0;
export const dating = (g, id) => !!g.relationships?.[id]?.dating;
export const datingAnyone = (g) => Object.values(g.relationships || {}).some((r) => r.dating);
export const hr = (g, a, b) => g.life.hour >= a && g.life.hour < b;
export const season = (g) => Math.floor(((g.life.day - 1) % 112) / 28); // 0 spring .. 3 winter
export const wd = (g) => (g.life.day - 1) % 7; // 0 Monday
export const weekend = (g) => wd(g) >= 5;
export const broke = (g) => (g.money || 0) < 100;
export const flush = (g) => (g.money || 0) >= 800;
export const year = (g) => Math.floor((g.life.day - 1) / 112) + 1;
export const after = (g, d) => g.life.day >= d;
export const tired = (g) => (g.fatigue || 0) >= 60;
export const sad = (g) => (g.life.mood ?? 60) < 35;
export const happy = (g) => (g.life.mood ?? 60) >= 70;
export const burnt = (g) => (g.life.burnout || 0) >= 50;
export const calls = (g) => g.life.callsRun || 0;
