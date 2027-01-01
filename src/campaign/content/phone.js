
import { planShiftText } from "../shiftTexts.js";

const INITIAL_DAY = 1; // The campaign begins on day 1.
const INITIAL_HOUR = 0; // Midnight is the safe fallback for old saves.
const INITIAL_MOOD = 60; // life.js initializes mood to 60.
const INITIAL_FATIGUE = 0; // A missing fatigue value means rested.
const INITIAL_MONEY = 0; // Missing cash means no cash is available.
const INITIAL_REPUTATION = 0; // Missing reputation means no standing has been earned.
const MIN_STAT = 0; // Mood, fatigue, and closeness cannot fall below zero.
const MAX_STAT = 100; // Mood, fatigue, and closeness cannot exceed 100.
const HOURS_PER_DAY = 24; // Campaign clock uses 24 hours per day.
const NIGHT_START_HOUR = 22; // no anchor
const NIGHT_END_HOUR = 6; // no anchor
const MIN_CONTACT_WEIGHT = 1; // no anchor
const RECENT_LOG_COUNT = 5; // no anchor
const NEUTRAL_MOOD = 50; // no anchor
const LOW_MOOD_THRESHOLD = 35; // no anchor
const EX_UPBEAT_CHANCE = 0.5; // no anchor
const CALL_IN_CHANCE = 0.34; // no anchor
const SCHEDULE_CHANGE_CHANCE = 0.5; // no anchor
const MAX_REPLY_OPTIONS = 3; // The task brief caps each message at three replies.
const FIRST_INDEX = 0; // JavaScript arrays start at index zero.
const LAST_INDEX_OFFSET = 1; // The final array index is length minus one.
const MESSAGE_ID_INCREMENT = 1; // Message IDs advance by one per text.
const LEFT_ON_READ_THRESHOLD = 3; // The task brief sets the chip threshold at three replies.
const MIN_REPUTATION = -100; // life.js reputation lower bound.
const MAX_REPUTATION = 100; // life.js reputation upper bound.
const DAILY_BASE_CHANCE = 0.18; // no anchor
const CLOSENESS_CHANCE = 0.004; // no anchor
const MOOD_CHANCE = 0.002; // no anchor
const RECENT_EVENT_CHANCE = 0.1; // no anchor
const DAILY_CHANCE_MAX = 0.8; // no anchor
const CLOSE_WAKE_THRESHOLD = 65; // no anchor
const WAKE_FATIGUE = 3; // no anchor
const OVERDUE_DAYS = 1; // no anchor
const OVERDUE_CLOSENESS_LOSS = 2; // no anchor
const OBLIGATION_CLOSENESS_LOSS = 5; // no anchor
const OBLIGATION_MOOD_LOSS = 4; // no anchor
const FAMILY_DEADLINE_DAYS = 3; // no anchor
const FAMILY_MOVE_COST = 25; // no anchor
const FAMILY_RIDE_COST = 12; // no anchor
const FAMILY_GRADUATION_COST = 35; // no anchor
const FAMILY_MOVE_HOURS = 4; // no anchor
const FAMILY_RIDE_HOURS = 2; // no anchor
const FAMILY_GRADUATION_HOURS = 5; // no anchor
const FAMILY_MOOD_GAIN = 4; // no anchor
const FAMILY_CLOSENESS_GAIN = 8; // no anchor
const SHIFT_DEADLINE_DAYS = 1; // no anchor
const SHIFT_FATIGUE_COST = 8; // no anchor
const SHIFT_MOOD_GAIN = 3; // no anchor
const LATE_CALL_STANDING_LOSS = 6; // no anchor
const SCAM_COST = 85; // no anchor
const SCAM_BLOCK_DAYS = 28; // no anchor
const SCAM_CHANCE = 0.025; // no anchor
const BOSS_TEXT_CHANCE = 0.08; // no anchor
const FAMILY_TEXT_CHANCE = 0.05; // no anchor
const GHOST_CLOSENESS_LOSS = 12; // no anchor
const GHOST_MOOD_CHANGE = -2; // no anchor
const DOOMSCROLL_HOURS = 1; // no anchor
const DOOMSCROLL_MOOD = 5; // no anchor
const DOOMSCROLL_FATIGUE = 7; // no anchor
const EX_CLOSENESS_GAIN = 8; // no anchor
const EX_MOOD_SWING = 8; // no anchor
const EX_MOOD_DOWN = -8; // no anchor
const PHONE_HOURS = 0.1; // The task brief specifies a 0.1 hour phone activity.
const FAMILY_ACTIVITY_HOURS = 2; // no anchor
const FAMILY_ACTIVITY_FATIGUE = 4; // no anchor
const EXTRA_FAMILY_FATIGUE_PER_HOUR = 2; // no anchor

const RELATIONSHIPS = ["family", "friend", "coworker", "partner", "roommate", "dealer", "ex"];
const LOCATIONS = ["home", "station", "library", "gym", "diner", "park", "arena", "dispatch", "hospital",
  "crosswind", "ems4", "lecture", "college", "rescue", "thrift", "mall", "coffee", "grocery", "bar",
  "dealership", "bikeshop"];

const STARTING_CONTACTS = [
  { id: "mom", name: "Mom", relationship: "family", closeness: 72 }, // no anchor
  { id: "sister", name: "Tess", relationship: "family", closeness: 61 }, // no anchor
  { id: "cousin", name: "Nina", relationship: "family", closeness: 48 }, // no anchor
  { id: "friend", name: "Jules", relationship: "friend", closeness: 52 }, // no anchor
  { id: "boss", name: "Supervisor", relationship: "coworker", closeness: 38 }, // no anchor
  { id: "partner", name: "Riley", relationship: "coworker", closeness: 45 }, // no anchor
  { id: "dispatch", name: "County Dispatch", relationship: "coworker", closeness: 30 }, // no anchor
];

const emptyPhone = (day = INITIAL_DAY) => ({
  contacts: STARTING_CONTACTS.map((contact) => ({ ...contact, lastContactDay: day })),
  inbox: [],
  shiftOffers: [],
  scheduleChanges: [],
  commitments: [],
  lastDay: day - INITIAL_DAY, // Keep new saves eligible for their first daily hook.
  nextMessageId: MESSAGE_ID_INCREMENT,
  spamBlockedUntil: MIN_STAT, // No spam block is active in a new save.
});

function dayOf(g) {
  return g?.life?.day ?? INITIAL_DAY;
}

export function phoneOf(g) {
  const day = dayOf(g);
  const saved = g?.life?.phone;
  const base = emptyPhone(day);
  const savedContacts = (saved?.contacts || base.contacts).map((contact) => ({ ...contact }));
  const contacts = [...savedContacts,
    ...base.contacts.filter((contact) => !savedContacts.some((own) => own.id === contact.id)).map((contact) => ({ ...contact }))];
  return {
    ...base,
    ...(saved || {}),
    contacts,
    inbox: (saved?.inbox || []).map((message) => ({
      ...message,
      options: (message.options || []).map((option) => ({ ...option })),
    })),
    shiftOffers: (saved?.shiftOffers || []).map((offer) => ({ ...offer })),
    scheduleChanges: (saved?.scheduleChanges || []).map((change) => ({ ...change })),
    commitments: (saved?.commitments || []).map((commitment) => ({ ...commitment })),
  };
}

function withPhone(g, phone) {
  return { ...g, life: { ...(g.life || {}), phone } };
}

function clamp(value, min = MIN_STAT, max = MAX_STAT) {
  return Math.max(min, Math.min(max, value));
}

function moodOf(g) {
  return g.life?.mood ?? INITIAL_MOOD;
}

function updateContact(phone, contactId, changes) {
  return {
    ...phone,
    contacts: phone.contacts.map((contact) => contact.id === contactId ? { ...contact, ...changes } : contact),
  };
}

function option(id, label, kind, changes = {}) {
  return { id, label, kind, ...changes };
}

function appendMessage(phone, g, { type, contactId, body, options, deadlineDay }) {
  const contact = phone.contacts.find((entry) => entry.id === contactId);
  const message = {
    id: `phone_${phone.nextMessageId}`,
    type,
    contactId: contact?.id || null,
    sender: contact?.name || "Unknown number",
    body,
    day: dayOf(g),
    hour: g.life?.hour ?? INITIAL_HOUR,
    options: options.slice(FIRST_INDEX, MAX_REPLY_OPTIONS).map((entry) => ({ ...entry })),
    unread: true,
    replied: false,
    overdue: false,
    deadlineDay,
  };
  return {
    ...phone,
    inbox: [...phone.inbox, message],
    nextMessageId: phone.nextMessageId + MESSAGE_ID_INCREMENT,
  };
}

function applyWake(g, phone, message) {
  const hour = message.hour;
  const asleep = hour >= NIGHT_START_HOUR || hour < NIGHT_END_HOUR;
  const contact = phone.contacts.find((entry) => entry.id === message.contactId);
  const wakes = asleep && (message.type === "call_in" || contact?.id === "boss" ||
    (contact?.relationship === "family" && contact.closeness >= CLOSE_WAKE_THRESHOLD));
  if (!wakes) return withPhone(g, phone);
  return {
    ...withPhone(g, phone),
    fatigue: clamp((g.fatigue ?? INITIAL_FATIGUE) + WAKE_FATIGUE),
  };
}

function makeMessage(g, phone, specification) {
  const next = appendMessage(phone, g, specification);
  const message = next.inbox[next.inbox.length - LAST_INDEX_OFFSET];
  return applyWake(g, next, message);
}

function dailyMessageChance(g, phone) {
  const contacts = phone.contacts;
  const closeness = contacts.reduce((sum, contact) => sum + contact.closeness, MIN_STAT) /
    Math.max(contacts.length, MIN_CONTACT_WEIGHT);
  const recent = (g.life?.log || []).slice(-RECENT_LOG_COUNT).some((entry) => /call|shift|family/i.test(entry.text || ""));
  return clamp(DAILY_BASE_CHANCE + closeness * CLOSENESS_CHANCE +
    (moodOf(g) - NEUTRAL_MOOD) * MOOD_CHANCE + (recent ? RECENT_EVENT_CHANCE : MIN_STAT),
  MIN_STAT, DAILY_CHANCE_MAX);
}

function chooseContact(contacts, rng, day) {
  if (!contacts.length) return null;
  const notContactedToday = contacts.filter((contact) => contact.lastContactDay < day);
  const available = notContactedToday.length ? notContactedToday : contacts;
  const total = available.reduce((sum, contact) => sum + Math.max(MIN_CONTACT_WEIGHT, contact.closeness), MIN_STAT);
  let choice = rng() * total;
  for (const contact of available) {
    choice -= Math.max(MIN_CONTACT_WEIGHT, contact.closeness);
    if (choice < MIN_STAT) return contact;
  }
  return available[available.length - LAST_INDEX_OFFSET];
}

function jobIdOf(g) {
  return (g.life?.jobs || [])[FIRST_INDEX] || "ems911";
}

function jobName(id) {
  return ({
    patrol: "PATROL",
    volunteerRescue: "Volunteer Rescue",
    fleetPorter: "Crosswind",
    cprAide: "the CPR class",
    eventMedic: "EventMed",
    callTaker: "County Dispatch",
    edTech: "Northwood General",
    ift: "your transfer crew",
    ems911: "County EMS",
    medic911: "County EMS",
  })[id] || "work";
}

export function contactsOf(g) {
  return phoneOf(g).contacts.map((contact) => ({ ...contact }));
}

export function addContact(g, contact) {
  if (!contact || typeof contact.name !== "string" ||
      !RELATIONSHIPS.includes(contact.relationship) || !Number.isFinite(contact.closeness)) {
    return withPhone(g, phoneOf(g));
  }
  const phone = phoneOf(g);
  const id = contact.id || contact.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "_");
  const existing = phone.contacts.find((entry) => entry.id === id);
  const added = {
    id,
    name: contact.name,
    relationship: contact.relationship,
    closeness: clamp(contact.closeness),
    lastContactDay: contact.lastContactDay ?? dayOf(g),
  };
  const contacts = existing
    ? phone.contacts.map((entry) => entry.id === id ? { ...entry, ...added } : entry)
    : [...phone.contacts, added];
  return withPhone(g, { ...phone, contacts });
}

export function sendText(g, specification, rng = Math.random) {
  const phone = phoneOf(g);
  const type = specification?.type;
  const contactId = specification?.contactId;
  if (type === "shift_offer") {
    const jobId = specification.jobId || jobIdOf(g);
    return makeMessage(g, phone, {
      type, contactId: "boss", body: `A shift opened at ${jobName(jobId)} tomorrow. Can you cover?`,
      deadlineDay: dayOf(g) + SHIFT_DEADLINE_DAYS,
      options: [
        option("accept", "Take the shift", "shift_accept", { jobId, mood: SHIFT_MOOD_GAIN }),
        option("decline", "Decline", "standard", { closeness: -1, mood: MIN_STAT }), // no anchor
      ],
    });
  }
  if (type === "schedule_change") {
    return makeMessage(g, phone, {
      type, contactId: "boss", body: "Your start time changed next week. Can you work with the new schedule?",
      options: [
        option("accept", "Confirm the change", "schedule_accept", { mood: -2 }), // no anchor
        option("decline", "Say you cannot", "standard", { closeness: -1, mood: -1 }), // no anchor
      ],
    });
  }
  if (type === "call_in") {
    return makeMessage(g, phone, {
      type, contactId: "boss", body: "We are short on the next shift. Can you come in?",
      deadlineDay: dayOf(g),
      options: [
        option("accept", "Go in", "call_accept", { jobId: jobIdOf(g), fatigue: SHIFT_FATIGUE_COST }),
        option("decline", "Decline the call", "standard", { closeness: -1, mood: -2 }), // no anchor
      ],
    });
  }
  if (type === "family_request") {
    const contact = phone.contacts.find((entry) => entry.id === contactId) ||
      phone.contacts.find((entry) => entry.relationship === "family");
    const request = specification.request || "move";
    const requests = {
      move: { body: "Could you help me move some boxes this weekend?", cost: FAMILY_MOVE_COST, hours: FAMILY_MOVE_HOURS },
      ride: { body: "I need a ride across town on Thursday. Could you help?", cost: FAMILY_RIDE_COST, hours: FAMILY_RIDE_HOURS },
      graduation: { body: "My graduation is coming up. Can you make it?", cost: FAMILY_GRADUATION_COST, hours: FAMILY_GRADUATION_HOURS },
    };
    const selected = requests[request] || requests.move;
    return makeMessage(g, phone, {
      type, contactId: contact?.id, body: selected.body,
      deadlineDay: dayOf(g) + FAMILY_DEADLINE_DAYS,
      options: [
        option("accept", "I will be there", "family_accept", { request, cost: selected.cost, hours: selected.hours }),
        option("decline", "I cannot make it", "standard", { closeness: -3, mood: -2 }), // no anchor
        option("later", "I will let you know", "standard", { closeness: -1, mood: MIN_STAT }), // no anchor
      ],
    });
  }
  if (type === "scam") {
    return makeMessage(g, phone, {
      type, body: "Your bank account is locked. Tap here to verify your details.",
      options: [
        option("tap", "Tap the link", "scam_tap", { cost: SCAM_COST }),
        option("report", "Report as spam", "scam_report"),
        option("ignore", "Ignore", "standard"),
      ],
    });
  }
  const contact = phone.contacts.find((entry) => entry.id === contactId) ||
    chooseContact(phone.contacts.filter((entry) => entry.relationship !== "dealer"), rng, dayOf(g));
  if (!contact) return withPhone(g, phone);
  const sad = moodOf(g) < LOW_MOOD_THRESHOLD;
  const recent = (g.life?.log || []).slice(-RECENT_LOG_COUNT).some((entry) => /call|shift/i.test(entry.text || ""));
  const body = sad
    ? "You have been quiet lately. Want to talk?"
    : recent
      ? "Hope the shift went okay. Get some food and try to sleep."
      : "Just checking in. How is the new routine treating you?";
  return makeMessage(g, phone, {
    type: "personal", contactId: contact.id, body,
    options: [
      option("warm", "Tell them you are glad they checked in", "standard", { closeness: 5, mood: 3 }), // no anchor
      option("brief", "Send a quick reply", "standard", { closeness: 2, mood: 1 }), // no anchor
      option("ghost", "Leave them on read", "ghost", { closeness: GHOST_CLOSENESS_LOSS, mood: GHOST_MOOD_CHANGE }),
    ],
  });
}

export function ignoreText(g, messageId) {
  const phone = phoneOf(g);
  const inbox = phone.inbox.map((message) => message.id === messageId
    ? { ...message, unread: false }
    : message);
  return withPhone(g, { ...phone, inbox });
}

export function replyText(g, messageId, optionId) {
  const phone = phoneOf(g);
  const message = phone.inbox.find((entry) => entry.id === messageId);
  const selected = message?.options.find((entry) => entry.id === optionId);
  if (!message || message.replied || !selected) return withPhone(g, phone);
  let nextPhone = {
    ...phone,
    inbox: phone.inbox.map((entry) => entry.id === messageId
      ? { ...entry, unread: false, replied: true, overdue: false }
      : entry),
  };
  if (message.contactId) {
    const contact = nextPhone.contacts.find((entry) => entry.id === message.contactId);
    if (contact) nextPhone = updateContact(nextPhone, contact.id, {
      closeness: clamp(contact.closeness + (selected.closeness ?? MIN_STAT)),
      lastContactDay: dayOf(g),
    });
  }
  let next = withPhone(g, nextPhone);
  const life = next.life;
  if (selected.mood) next = { ...next, life: { ...life, mood: clamp(moodOf(next) + selected.mood) } };
  if (selected.fatigue) next = { ...next, fatigue: clamp((next.fatigue ?? INITIAL_FATIGUE) + selected.fatigue) };
  if (selected.cost) next = { ...next, money: (next.money ?? INITIAL_MONEY) - selected.cost };
  if (selected.kind === "scam_tap") {
    nextPhone = { ...phoneOf(next), spamBlockedUntil: dayOf(g) + SCAM_BLOCK_DAYS };
    next = withPhone(next, nextPhone);
  }
  if (selected.kind === "scam_report") {
    nextPhone = { ...phoneOf(next), spamBlockedUntil: dayOf(g) + SCAM_BLOCK_DAYS };
    next = withPhone(next, nextPhone);
  }
  if (selected.kind === "shift_accept" || selected.kind === "call_accept") {
    const offer = { jobId: selected.jobId, day: dayOf(g), status: "accepted", callIn: selected.kind === "call_accept" };
    nextPhone = phoneOf(next);
    nextPhone = { ...nextPhone, shiftOffers: [...nextPhone.shiftOffers, offer] };
    next = withPhone(next, nextPhone);
  }
  if (selected.kind === "schedule_accept") {
    nextPhone = phoneOf(next);
    next = withPhone(next, { ...nextPhone, scheduleChanges: [...nextPhone.scheduleChanges, {
      day: dayOf(g), status: "confirmed",
    }] });
  }
  if (selected.kind === "family_accept") {
    const commitment = {
      request: selected.request,
      contactId: message.contactId,
      deadlineDay: message.deadlineDay,
      cost: selected.cost,
      hours: selected.hours,
      status: "accepted",
    };
    nextPhone = phoneOf(next);
    next = withPhone(next, { ...nextPhone, commitments: [...nextPhone.commitments, commitment] });
  }
  if (selected.kind === "ghost") {
    nextPhone = phoneOf(next);
    nextPhone = updateContact(nextPhone, message.contactId, {
      closeness: Math.max(MIN_STAT, (nextPhone.contacts.find((entry) => entry.id === message.contactId)?.closeness ?? MIN_STAT) +
        selected.closeness),
    });
    next = withPhone(next, nextPhone);
  }
  return next;
}

// A personal message that is still waiting on a reply: the only thing a player can leave on read.
const waitingPersonal = (phone) => phone.inbox.filter((m) => m.type === "personal" && m.contactId && !m.replied && !m.missed);

export function ghostContact(g, contactId) {
  const phone = phoneOf(g);
  const waiting = waitingPersonal(phone);
  const contact = contactId
    ? phone.contacts.find((entry) => entry.id === contactId)
    : phone.contacts.find((entry) => entry.id === waiting[FIRST_INDEX]?.contactId);
  if (!contact) return withPhone(g, phone);
  return withPhone(g, updateContact(phone, contact.id, {
    closeness: clamp(contact.closeness - GHOST_CLOSENESS_LOSS),
  }));
}

// Move closeness with the first contact of a relationship kind (family, friend, roommate...). Other packs call this
// so a hangout or a missed call changes the same number the Phone app shows.
export function adjustCloseness(g, relationship, delta, day = null) {
  const phone = phoneOf(g);
  const contact = phone.contacts.find((entry) => entry.relationship === relationship);
  if (!contact) return withPhone(g, phone);
  const changes = { closeness: clamp(contact.closeness + delta) };
  if (day !== null && delta > 0) changes.lastContactDay = day;
  return withPhone(g, updateContact(phone, contact.id, changes));
}

// An ex exists only once a relationship with someone has ended (romance state, stage below zero).
export function exesOf(g) {
  const rels = g.life?.romance?.relationships || {};
  return Object.entries(rels).filter(([, r]) => r && r.stage < 0).map(([id, r]) => ({ id: "ex_" + id, name: r.name || "Your ex" }));
}

export function textEx(g, rng = Math.random) {
  let phone = phoneOf(g);
  const found = exesOf(g)[0];
  if (!found) return withPhone(g, phone);
  if (!phone.contacts.some((contact) => contact.id === found.id)) {
    phone = { ...phone, contacts: [...phone.contacts, { id: found.id, name: found.name, relationship: "ex", closeness: 24, lastContactDay: dayOf(g) }] }; // no anchor
  }
  const ex = phone.contacts.find((contact) => contact.id === found.id);
  const upbeat = rng() < EX_UPBEAT_CHANCE;
  const nextPhone = updateContact(phone, ex.id, {
    closeness: clamp(ex.closeness + EX_CLOSENESS_GAIN),
    lastContactDay: dayOf(g),
  });
  const next = withPhone({
    ...g,
    life: { ...(g.life || {}), flags: { ...(g.life?.flags || {}), lifeline: true } },
  }, nextPhone);
  return {
    ...next,
    life: { ...next.life, mood: clamp(moodOf(g) + (upbeat ? EX_MOOD_SWING : EX_MOOD_DOWN)) },
  };
}

export function doomscroll(g) {
  return {
    ...g,
    fatigue: clamp((g.fatigue ?? INITIAL_FATIGUE) + DOOMSCROLL_FATIGUE),
    life: { ...(g.life || {}), mood: clamp(moodOf(g) + DOOMSCROLL_MOOD) },
  };
}

function completeFamilyObligation(g) {
  const phone = phoneOf(g);
  const commitment = phone.commitments.find((entry) => entry.status === "accepted");
  if (!commitment) return withPhone(g, phone);
  const contact = phone.contacts.find((entry) => entry.id === commitment.contactId);
  const commitments = phone.commitments.map((entry) => entry === commitment
    ? { ...entry, status: "completed" }
    : entry);
  const nextPhone = contact
    ? updateContact({ ...phone, commitments }, contact.id, {
      closeness: clamp(contact.closeness + FAMILY_CLOSENESS_GAIN),
      lastContactDay: dayOf(g),
    })
    : { ...phone, commitments };
  const extraHours = Math.max(MIN_STAT, commitment.hours - FAMILY_ACTIVITY_HOURS);
  const elapsed = (dayOf(g) - INITIAL_DAY) * HOURS_PER_DAY + (g.life?.hour ?? INITIAL_HOUR) + extraHours;
  const day = Math.floor(elapsed / HOURS_PER_DAY) + INITIAL_DAY;
  const hour = elapsed % HOURS_PER_DAY;
  return {
    ...withPhone(g, nextPhone),
    money: (g.money ?? INITIAL_MONEY) - commitment.cost,
    fatigue: clamp((g.fatigue ?? INITIAL_FATIGUE) + FAMILY_ACTIVITY_FATIGUE +
      extraHours * EXTRA_FAMILY_FATIGUE_PER_HOUR),
    life: { ...g.life, phone: nextPhone, day, hour, mood: clamp(moodOf(g) + FAMILY_MOOD_GAIN) },
  };
}

export function markPhoneRead(g) {
  const phone = phoneOf(g);
  return withPhone(g, { ...phone, inbox: phone.inbox.map((message) => ({ ...message, unread: false })) });
}

export function shiftOffersOf(g) {
  return phoneOf(g).shiftOffers.map((offer) => ({ ...offer }));
}

function settleDay(g, phone, day) {
  let nextPhone = { ...phone, lastDay: day };
  let next = withPhone(g, nextPhone);
  const inbox = nextPhone.inbox.map((message) => {
    if (message.replied || message.day >= day || day - message.day < OVERDUE_DAYS) return message;
    const due = message.deadlineDay != null && day > message.deadlineDay;
    return { ...message, overdue: true, missed: due || message.missed };
  });
  nextPhone = { ...nextPhone, inbox };
  for (const message of inbox) {
    const newlyMissed = message.missed && !phone.inbox.find((entry) => entry.id === message.id)?.missed;
    if (!newlyMissed) continue;
    if (message.type === "call_in") {
      next = { ...next, reputation: clamp((next.reputation ?? INITIAL_REPUTATION) - LATE_CALL_STANDING_LOSS,
        MIN_REPUTATION, MAX_REPUTATION) };
    } else if (message.type === "family_request" && message.contactId) {
      const contact = nextPhone.contacts.find((entry) => entry.id === message.contactId);
      if (contact) nextPhone = updateContact(nextPhone, contact.id, {
        closeness: clamp(contact.closeness - OBLIGATION_CLOSENESS_LOSS),
      });
      next = { ...next, life: { ...next.life, mood: clamp(moodOf(next) - OBLIGATION_MOOD_LOSS) } };
    }
  }
  for (const message of inbox) {
    const becameOverdue = message.overdue && !phone.inbox.find((entry) => entry.id === message.id)?.overdue;
    if (!becameOverdue || message.replied || !message.contactId) continue;
    const contact = nextPhone.contacts.find((entry) => entry.id === message.contactId);
    if (contact) nextPhone = updateContact(nextPhone, contact.id, {
      closeness: clamp(contact.closeness - OVERDUE_CLOSENESS_LOSS),
    });
  }
  const commitments = nextPhone.commitments.map((entry) => {
    if (entry.status !== "accepted" || day <= entry.deadlineDay) return entry;
    const contact = nextPhone.contacts.find((person) => person.id === entry.contactId);
    if (contact) nextPhone = updateContact(nextPhone, contact.id, {
      closeness: clamp(contact.closeness - OBLIGATION_CLOSENESS_LOSS),
    });
    next = { ...next, life: { ...next.life, mood: clamp(moodOf(next) - OBLIGATION_MOOD_LOSS) } };
    return { ...entry, status: "missed" };
  });
  nextPhone = { ...nextPhone, commitments };
  return withPhone(next, nextPhone);
}

function dailySend(g, phone, rng) {
  const contacts = phone.contacts.filter((contact) => contact.relationship !== "dealer");
  const jobs = g.life?.jobs || [];
  if (jobs.length && rng() < BOSS_TEXT_CHANCE) {
    const jobId = jobIdOf(g);
    const type = rng() < CALL_IN_CHANCE ? "call_in" :
      rng() < SCHEDULE_CHANGE_CHANCE ? "schedule_change" : "shift_offer";
    return sendText(g, { type, jobId }, rng);
  }
  if (rng() < FAMILY_TEXT_CHANCE) {
    const family = contacts.filter((contact) => contact.relationship === "family");
    if (family.length) {
      const requests = ["move", "ride", "graduation"];
      const request = requests[Math.floor(rng() * requests.length)];
      const requestContact = { move: "mom", ride: "sister", graduation: "cousin" }[request];
      const contact = family.find((entry) => entry.id === requestContact) || family[Math.floor(rng() * family.length)];
      return sendText(g, { type: "family_request", contactId: contact.id, request }, rng);
    }
  }
  const day = dayOf(g);
  if (day > phone.spamBlockedUntil && rng() < SCAM_CHANCE) return sendText(g, { type: "scam" }, rng);
  if (rng() < dailyMessageChance(g, phone)) return sendText(g, { type: "personal" }, rng);
  return withPhone(g, phone);
}

export const hooks = {
  hour(g) {
    const phone = phoneOf(g);
    return withPhone(g, phone);
  },
  day(g, rng = Math.random) {
    const day = dayOf(g);
    const phone = phoneOf(g);
    if (day <= phone.lastDay) return withPhone(g, phone);
    const next = settleDay(g, phone, day);
    return dailySend(next, phoneOf(next), rng);
  },
  week(g) {
    return withPhone(g, phoneOf(g));
  },
  callDone(g, info) {
    const phone = phoneOf(g);
    const plan = planShiftText(g, { ...(info || {}), source: info?.source || null }, phone.contacts);
    if (!plan) return withPhone(g, phone);
    const next = makeMessage(g, phone, {
      type: "shift_text", contactId: plan.contact.id, body: plan.body,
      options: [
        option("thanks", "Send a quick thanks", "standard", { closeness: 2, mood: 1 }),
        option("later", "Say you will text later", "standard", { closeness: 0, mood: 0 }),
        option("ghost", "Leave them on read", "ghost", { closeness: GHOST_CLOSENESS_LOSS, mood: GHOST_MOOD_CHANGE }),
      ],
    });
    const kept = withPhone(next, phoneOf(next));
    return { ...kept, life: { ...kept.life, shiftTexts: plan.memory } };
  },
  shiftDone(g, jobId) {
    const phone = phoneOf(g);
    const plan = planShiftText(g, { source: "shift", jobId, overtime: (g.life?.onShift?.overtime || 0) > 0 || !!g.life?.payStub?.overtimeHours }, phone.contacts);
    if (!plan) return withPhone(g, phone);
    const next = makeMessage(g, phone, {
      type: "shift_text", contactId: plan.contact.id, body: plan.body,
      options: [
        option("thanks", "Send a quick thanks", "standard", { closeness: 2, mood: 1 }),
        option("later", "Say you will text later", "standard", { closeness: 0, mood: 0 }),
        option("ghost", "Leave them on read", "ghost", { closeness: GHOST_CLOSENESS_LOSS, mood: GHOST_MOOD_CHANGE }),
      ],
    });
    const kept = withPhone(next, phoneOf(next));
    return { ...kept, life: { ...kept.life, shiftTexts: plan.memory } };
  },
};

export function status(g) {
  const phone = phoneOf(g);
  const unread = phone.inbox.filter((message) => message.unread).length;
  const overdue = phone.inbox.filter((message) => message.overdue && !message.replied).length;
  const chips = [];
  if (unread) chips.push({ label: `Unread texts: ${unread}`, tone: "warn" });
  if (overdue >= LEFT_ON_READ_THRESHOLD) chips.push({ label: "Left on read", tone: "bad" });
  return chips;
}

const activities = [
  {
    id: "checkPhone",
    at: LOCATIONS,
    name: "Check your phone",
    hours: PHONE_HOURS,
    panel: "phone",
    desc: "Catch up on texts and check in with your contacts.",
  },
  {
    id: "doomscroll",
    at: LOCATIONS,
    name: "Doomscroll",
    hours: DOOMSCROLL_HOURS,
    effects: { mood: DOOMSCROLL_MOOD, fatigue: DOOMSCROLL_FATIGUE },
    desc: "Lose an hour to bad news. It feels like a break until it is time to sleep.",
  },
  {
    id: "ghostContact",
    at: LOCATIONS,
    name: "Leave someone on read",
    hours: PHONE_HOURS,
    block: (g) => waitingPersonal(phoneOf(g)).length ? null : "Nobody is waiting on a reply.",
    run: (g) => ghostContact(g),
    desc: "Avoid the person you know you should answer.",
  },
  {
    id: "textEx",
    at: LOCATIONS,
    name: "Text your ex",
    hours: PHONE_HOURS,
    block: (g) => (exesOf(g).length ? null : "You have no ex to text."),
    run: textEx,
    desc: "Send a late check-in and see what comes back.",
  },
  {
    id: "familyObligation",
    at: LOCATIONS,
    name: "Handle a family obligation",
    hours: FAMILY_ACTIVITY_HOURS,
    block: (g) => phoneOf(g).commitments.some((entry) => entry.status === "accepted")
      ? null
      : "No family obligation is waiting.",
    run: completeFamilyObligation,
    desc: "Make time for the family commitment you accepted.",
  },
];

export default {
  id: "phone",
  locations: {},
  geo: {},
  activities,
  jobs: {},
  events: [],
  hooks,
  status,
  panels: {},
};
