// shiftTexts.js: short texts from friends and family about a shift, and about wearing out.
// Pure rules. The phone pack calls these from its callDone and shiftDone hooks and stores
// the small "last text" record in g.life.shiftTexts so the same event is never texted twice.
// The text is a game, not advice: no diagnosis, no instructions, no em dashes.

const MEMORY = { lastDay: null, calledAt: null, overtime: false, longRun: false, wornOut: false, hardCallAt: null };

/** Nothing in the memory yet, or the saved one with every field present. */
export function readMemory(g) {
  return { ...MEMORY, ...(g?.life?.shiftTexts || {}) };
}

/** Why a text is due right now, or null. Ordered by what matters most. */
export function shiftTextReason(g, info = {}, memory = readMemory(g)) {
  const life = g?.life || {};
  const now = { day: life.day ?? 1, hour: life.hour ?? 0 };
  const source = info.source || null;
  const hard = !!info.scen && (info.died || info.correct === false);
  const overtime = !!(info.overtime || life.onShift?.overtime > 0) || !!(life.payStub?.overtimeHours > 0 && !memory.overtime);
  const longRun = source === "shift" && (life.callsRun || 0) >= 5 && !memory.longRun;
  const worn = (g?.fatigue ?? 0) >= 75 || (life.burnout ?? 0) >= 60;
  if (hard && memory.hardCallAt !== `${now.day}:${now.hour}`) return "hardCall";
  if (overtime && !memory.overtime) return "overtime";
  if (worn && now.day - (memory.lastDay ?? -99) >= 2 && !memory.wornOut) return "wornOut";
  if (longRun) return "longRun";
  if (info.scen && info.correct === true && !memory.goodCall) return "goodCall";
  return null;
}

const WHO = {
  hardCall: ["mom", "friend"],
  overtime: ["friend", "mom"],
  wornOut: ["mom", "sister", "friend"],
  longRun: ["friend", "sister"],
  goodCall: ["friend", "mom"],
};

const BODY = {
  hardCall: [
    "Heard it was a rough one. I am up if you want to talk.",
    "That sounds heavy. Text me when you are home.",
    "I know you do not want to talk about it. I am here anyway.",
  ],
  overtime: [
    "Still on the clock? Eat something when you get out.",
    "You are past your shift again. They noticed, I noticed too.",
    "Another late one. Save me a seat at dinner next week.",
  ],
  wornOut: [
    "You sound flat in your texts. Go to bed, not the group chat.",
    "You have had a long stretch. Take a day. I mean it.",
    "You are running on empty. Come over and let somebody feed you.",
  ],
  longRun: [
    "How many calls is that today? Your thumbs are probably tired too.",
    "You have been running all shift. Is it slowing down at all?",
  ],
  goodCall: [
    "Good day on shift? You sound a little lighter in your text.",
    "I heard you had a good one. Nice. Do not forget it.",
  ],
};

/** Which contact gets it: whoever has the highest closeness among the people fit for this reason. */
export function chooseContact(g, reason, phoneContacts) {
  const wants = WHO[reason] || ["friend"];
  const list = (phoneContacts || []).filter((c) => wants.includes(c.id) && c.relationship !== "dealer");
  if (!list.length) return null;
  return [...list].sort((a, b) => (b.closeness ?? 0) - (a.closeness ?? 0))[0];
}

/** The text body for this reason and that person. Deterministic, so a save reloads the same line. */
export function shiftTextBody(reason, contactId, hour = 0) {
  const list = BODY[reason] || [];
  if (!list.length) return null;
  let h = 0;
  for (const c of `${reason}:${contactId}:${hour}`) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return list[h % list.length];
}

/** The memory after sending this reason. */
export function remember(g, reason, memory = readMemory(g), info = {}) {
  const life = g?.life || {};
  const next = { ...memory, lastDay: life.day ?? 1 };
  if (reason === "hardCall") next.hardCallAt = `${life.day ?? 1}:${life.hour ?? 0}`;
  if (reason === "overtime") next.overtime = true;
  if (reason === "wornOut") next.wornOut = true;
  if (reason === "longRun") next.longRun = true;
  if (reason === "goodCall") next.goodCall = true;
  if (info.source === "shift") next.calledAt = `${life.day ?? 1}:${life.hour ?? 0}`;
  return next;
}

/** The whole decision for one hook call: { reason, contact, body, memory } or null. */
export function planShiftText(g, info = {}, phoneContacts = [], memory = readMemory(g)) {
  const reason = shiftTextReason(g, info, memory);
  if (!reason) return null;
  const contact = chooseContact(g, reason, phoneContacts);
  if (!contact) return null;
  const body = shiftTextBody(reason, contact.id, g?.life?.hour ?? 0);
  if (!body) return null;
  return { reason, contact, body, memory: remember(g, reason, memory, info) };
}
