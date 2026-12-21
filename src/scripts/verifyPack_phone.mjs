import phone, {
  addContact,
  contactsOf,
  doomscroll,
  ghostContact,
  hooks,
  ignoreText,
  markPhoneRead,
  replyText,
  sendText,
  shiftOffersOf,
  status,
  textEx,
} from "../campaign/content/phone.js";
import { isDeepStrictEqual } from "node:util";

let passed = 0;
let failed = 0;
const check = (condition, name) => {
  if (condition) passed += 1;
  else failed += 1;
  console.log(`${condition ? "PASS" : "FAIL"} ${name}`);
};
const base = (overrides = {}) => ({
  fatigue: 10,
  money: 300,
  reputation: 0,
  life: { day: 1, hour: 12, mood: 60, jobs: ["ems911"], log: [] },
  ...overrides,
});
const seeded = (values) => {
  let index = 0;
  return () => values[index++ % values.length];
};
const messageOf = (g, type) => g.life.phone.inbox.find((message) => message.type === type);
const contactOf = (g, id) => contactsOf(g).find((contact) => contact.id === id);
const clone = (value) => structuredClone(value);
const containsText = (node, text) => (typeof node === "string" && node.includes(text)) || (Array.isArray(node)
  ? node.some((child) => containsText(child, text))
  : Boolean(node?.props && containsText(node.props.children, text)));

function testHook(name, hook, args = []) {
  const oldSave = base({ life: { day: 2, hour: 0, mood: 60, jobs: [], log: [] } });
  const before = clone(oldSave);
  const result = hook(oldSave, ...args);
  check(result !== oldSave && isDeepStrictEqual(oldSave, before),
    `${name} returns a new object without mutating input`);
  const withoutPhone = base({ life: { day: 2, hour: 0, mood: 60, jobs: [], log: [] } });
  const missingBefore = clone(withoutPhone);
  const missingResult = hook(withoutPhone, ...args);
  check(missingResult !== withoutPhone && isDeepStrictEqual(withoutPhone, missingBefore) &&
    Array.isArray(missingResult.life.phone.contacts), `${name} tolerates saves without phone state`);
}

const contactInput = base();
const contactCopy = clone(contactInput);
const added = addContact(contactInput, { id: "new_friend", name: "Morgan", relationship: "friend", closeness: 40 });
check(contactOf(added, "new_friend")?.closeness === 40 &&
  JSON.stringify(contactInput) === JSON.stringify(contactCopy), "addContact stores a contact without mutating input");
const invalidContact = addContact(contactInput, { name: "Bad type", relationship: "stranger", closeness: 40 });
check(!contactsOf(invalidContact).some((contact) => contact.name === "Bad type"), "addContact rejects unsupported relationship types");

const outgoing = hooks.day(base({ life: { day: 2, hour: 0, mood: 80, jobs: [], log: [] } }), seeded([0, 0]));
check(outgoing.life.phone.inbox.length > 0, "day hook sends a personal text when seeded chance succeeds");
const quiet = hooks.day(base({ life: { day: 2, hour: 0, mood: 0, jobs: [], log: [] } }), seeded([1, 1, 1, 1, 1]));
check(quiet.life.phone.inbox.length === 0, "day hook sends no personal text when seeded chances fail");
const chanceRoll = [1, 1, 0.32, 0];
const highMood = hooks.day(base({ life: { day: 2, hour: 0, mood: 100, jobs: [], log: [] } }), seeded(chanceRoll));
const lowMood = hooks.day(base({ life: { day: 2, hour: 0, mood: 0, jobs: [], log: [] } }), seeded(chanceRoll));
const recentCall = hooks.day(base({
  life: { day: 2, hour: 0, mood: 0, jobs: [], log: [{ text: "A difficult call ended." }] },
}), seeded(chanceRoll));
check(messageOf(highMood, "personal") && !messageOf(lowMood, "personal") &&
  messageOf(recentCall, "personal"), "message chances respond to mood and recent call events");
const personal = sendText(base(), { type: "personal", contactId: "friend" }, seeded([0]));
const personalMessage = messageOf(personal, "personal");
const answered = replyText(personal, personalMessage.id, "warm");
check(contactOf(answered, "friend").closeness > contactOf(personal, "friend").closeness &&
  answered.life.mood > personal.life.mood, "warm reply improves closeness and mood");
const noReply = replyText(personal, personalMessage.id, "missing");
check(contactOf(noReply, "friend").closeness === contactOf(personal, "friend").closeness,
  "unknown reply option has no relationship effect");
const oldText = sendText(base(), { type: "personal", contactId: "friend" }, seeded([0]));
const ignored = hooks.day({ ...oldText, life: { ...oldText.life, day: 3 } }, seeded([1, 1, 1, 1, 1]));
check(contactOf(ignored, "friend").closeness < contactOf(oldText, "friend").closeness,
  "unanswered text loses closeness after becoming overdue");
const repliedBeforeDay = replyText(oldText, messageOf(oldText, "personal").id, "brief");
const repliedDay = hooks.day({ ...repliedBeforeDay, life: { ...repliedBeforeDay.life, day: 3 } }, seeded([1, 1, 1, 1, 1]));
check(contactOf(repliedDay, "friend").closeness === contactOf(repliedBeforeDay, "friend").closeness,
  "replied text does not decay at day change");

const checkActivity = phone.activities.find((activity) => activity.id === "checkPhone");
check(checkActivity.hours === 0.1 && checkActivity.panel === "phone" &&
  phone.activities.every((activity) => activity.at.every((place) => phone.locations[place] || [
    "home", "station", "library", "gym", "diner", "park", "arena", "dispatch", "hospital", "crosswind",
    "ems4", "lecture", "college", "rescue", "thrift", "mall", "coffee", "grocery", "bar", "dealership",
    "bikeshop",
  ].includes(place))), "phone activity opens its panel anywhere and all activities use known locations");
const unreadGame = sendText(base(), { type: "scam" }, seeded([0]));
check(!phone.panels.phone, "phone pack has no panel (handled by PhoneUI)");
check(!phone.panels.apps, "phone pack has no apps panel (handled by PhoneUI)");
check(status(unreadGame).some((chip) => chip.label.startsWith("Unread texts")), "status shows unread texts");
check(status(markPhoneRead(unreadGame)).length === 0, "markPhoneRead clears unread status");

const boss = sendText(base(), { type: "shift_offer", jobId: "ems911" }, seeded([0]));
const acceptedShift = replyText(boss, messageOf(boss, "shift_offer").id, "accept");
const declinedShift = replyText(boss, messageOf(boss, "shift_offer").id, "decline");
check(shiftOffersOf(acceptedShift).some((offer) => offer.status === "accepted"),
  "accepting an open shift creates a finance-readable offer");
check(shiftOffersOf(declinedShift).length === 0, "declining an open shift creates no offer");
const schedule = sendText(base(), { type: "schedule_change" }, seeded([0]));
const confirmed = replyText(schedule, messageOf(schedule, "schedule_change").id, "accept");
const notConfirmed = replyText(schedule, messageOf(schedule, "schedule_change").id, "decline");
check(confirmed.life.phone.scheduleChanges.length === 1 && notConfirmed.life.phone.scheduleChanges.length === 0,
  "schedule reply records confirmation only when accepted");
const callIn = sendText(base(), { type: "call_in" }, seeded([0]));
const missedCallIn = hooks.day({ ...callIn, life: { ...callIn.life, day: 2 } }, seeded([1, 1, 1, 1, 1]));
check(missedCallIn.reputation < callIn.reputation, "ignoring a late call-in costs standing");
const answeredCall = replyText(callIn, messageOf(callIn, "call_in").id, "accept");
const ignoredCall = replyText(callIn, messageOf(callIn, "call_in").id, "decline");
check(shiftOffersOf(answeredCall).length === 1 && shiftOffersOf(ignoredCall).length === 0,
  "late call-in creates an accepted offer only when accepted");
const answeredCallDay = hooks.day({ ...answeredCall, life: { ...answeredCall.life, day: 2 } }, seeded([1, 1, 1, 1, 1]));
check(answeredCallDay.reputation === answeredCall.reputation,
  "answering a late call-in avoids the standing penalty");

const request = sendText(base(), { type: "family_request", contactId: "mom", request: "move" }, seeded([0]));
const commitment = replyText(request, messageOf(request, "family_request").id, "accept");
const familyActivity = phone.activities.find((activity) => activity.id === "familyObligation");
const completed = familyActivity.run({ ...commitment, life: { ...commitment.life, hour: 14 } });
const declinedFamily = replyText(request, messageOf(request, "family_request").id, "decline");
check(commitment.life.phone.commitments.some((entry) => entry.status === "accepted") &&
  completed.money < commitment.money && completed.life.hour === 16 &&
  completed.life.phone.commitments.some((entry) => entry.status === "completed"),
  "accepting and completing a family obligation costs time and money");
check(declinedFamily.life.phone.commitments.length === 0 &&
  contactOf(declinedFamily, "mom").closeness < contactOf(request, "mom").closeness,
  "declining a family obligation avoids commitment but costs closeness");
const missedRequest = hooks.day({ ...request, life: { ...request.life, day: 6 } }, seeded([1, 1, 1, 1, 1]));
check(contactOf(missedRequest, "mom").closeness < contactOf(request, "mom").closeness &&
  missedRequest.life.mood < request.life.mood, "missing a family deadline costs closeness and mood");

const scroll = doomscroll(base());
const scrollActivity = phone.activities.find((activity) => activity.id === "doomscroll");
check(scroll.life.mood > base().life.mood && scroll.fatigue > base().fatigue &&
  scrollActivity.hours > 0, "doomscrolling lifts mood now and costs sleep");
const spam = sendText(base(), { type: "scam" }, seeded([0]));
const spamMessage = messageOf(spam, "scam");
const tapped = replyText(spam, spamMessage.id, "tap");
const reported = replyText(spam, spamMessage.id, "report");
check(tapped.money < spam.money && tapped.life.phone.spamBlockedUntil > spam.life.day,
  "tapping scam link costs money and blocks later spam");
check(reported.money === spam.money && reported.life.phone.spamBlockedUntil > spam.life.day,
  "reporting scam blocks later spam without losing money");
const ghosted = ghostContact(base(), "friend");
const untouched = ghostContact(base(), "missing_contact");
check(contactOf(ghosted, "friend").closeness < contactOf(base(), "friend").closeness &&
  contactsOf(untouched).every((contact) => contact.closeness === contactOf(base(), contact.id).closeness),
  "ghosting a contact reduces closeness and missing contact is a no-op");
const withEx = (g) => ({ ...g, life: { ...g.life, romance: { relationships: { nora: { name: "Nora", stage: -1 } } } } });
const ex = textEx(withEx(base()), seeded([0]));
const exDown = textEx(withEx(base()), seeded([1]));
const exOf = (g) => g.life.phone.contacts.find((contact) => contact.relationship === "ex");
check(ex.life.flags.lifeline && exOf(ex) && exOf(ex).name === "Nora" && exOf(ex).closeness > 24 &&
  ex.life.mood > base().life.mood && exDown.life.mood < base().life.mood,
  "texting an ex sets lifeline, increases closeness, and swings mood either way");
check(!contactsOf(base()).some((contact) => contact.relationship === "ex"), "a new life has no ex contact");
const noEx = textEx(base(), seeded([0]));
check(!noEx.life.flags?.lifeline && noEx.life.mood === base().life.mood, "texting an ex with no past relationship does nothing");
const exAct = phone.activities.find((a) => a.id === "textEx");
check(exAct.block(base()) && !exAct.block(withEx(base())), "Text your ex is blocked until a relationship has ended");

const asleep = sendText(base({ life: { day: 1, hour: 23, mood: 60, jobs: [], log: [] } }),
  { type: "family_request", contactId: "mom", request: "ride" }, seeded([0]));
const awake = sendText(base({ life: { day: 1, hour: 12, mood: 60, jobs: [], log: [] } }),
  { type: "family_request", contactId: "mom", request: "ride" }, seeded([0]));
const nonWake = sendText(base({ life: { day: 1, hour: 23, mood: 60, jobs: [], log: [] } }),
  { type: "personal", contactId: "friend" }, seeded([0]));
const bossWake = sendText(base({ life: { day: 1, hour: 23, mood: 60, jobs: [], log: [] } }),
  { type: "shift_offer" }, seeded([0]));
const bossDay = sendText(base({ life: { day: 1, hour: 12, mood: 60, jobs: [], log: [] } }),
  { type: "shift_offer" }, seeded([0]));
check(asleep.fatigue > 10 && bossWake.fatigue > 10 && awake.fatigue === 10 &&
  nonWake.fatigue === 10 && bossDay.fatigue === 10,
  "do not disturb wakes close family and the boss at night, but not during the day or for friends");

const overdue = { ...base(), life: { ...base().life, phone: {
  ...base().life.phone,
  inbox: ["one", "two", "three"].map((id) => ({
    id, day: 1, hour: 12, sender: "Jules", body: "Checking in", type: "personal",
    contactId: "friend", options: [], unread: false, replied: false, overdue: true,
  })),
} } };
check(status(overdue).some((chip) => chip.label === "Left on read") &&
  !status(base()).some((chip) => chip.label === "Left on read"), "left on read chip appears only with three overdue replies");

const allHooks = [
  ["hour hook", hooks.hour],
  ["day hook", hooks.day, [seeded([1, 1, 1, 1, 1])]],
  ["week hook", hooks.week],
  ["callDone hook", hooks.callDone, [{ correct: true }, seeded([0])]],
  ["shiftDone hook", hooks.shiftDone, ["ems911", seeded([0])]],
];
for (const [name, hook, args = []] of allHooks) testHook(name, hook, args);

const sampleMessages = [
  sendText(base(), { type: "shift_offer" }, seeded([0])),
  sendText(base(), { type: "schedule_change" }, seeded([0])),
  sendText(base(), { type: "call_in" }, seeded([0])),
  sendText(base(), { type: "family_request", contactId: "mom", request: "move" }, seeded([0])),
  sendText(base(), { type: "scam" }, seeded([0])),
  sendText(base(), { type: "personal", contactId: "friend" }, seeded([0])),
].flatMap((game) => game.life.phone.inbox);
const playerFacing = JSON.stringify({
  activities: phone.activities,
  locations: phone.locations,
  status: status(unreadGame),
  panelLabels: ["Mark all read", "Close", "No new texts."],
  text: sampleMessages,
});
check(!/[—–]/u.test(playerFacing), "player-facing text contains no em or en dash");

// Leaving someone on read needs a message waiting on a reply (the player had been "ghosting" Mom with an empty inbox).
{
  const act = phone.activities.find((a) => a.id === "ghostContact");
  check(act.block(base()) === "Nobody is waiting on a reply.", "ghostContact is blocked with no message waiting");
  const withMsg = sendText(base(), { type: "personal", contactId: "friend" }, seeded([0.5]));
  check(act.block(withMsg) === null, "ghostContact is allowed once a personal message is waiting");
  const before = contactOf(withMsg, "friend").closeness;
  const after = act.run(withMsg);
  check(contactOf(after, "friend").closeness < before, "ghosting lowers closeness of the person who wrote, not the closest contact");
  const answered = replyText(withMsg, messageOf(withMsg, "personal").id, "warm");
  check(act.block(answered) === "Nobody is waiting on a reply.", "a replied message is no longer waiting");
}

const createdLocations = Object.keys(phone.locations);
const geo = phone.geo || {};
check(createdLocations.every((place) => Object.hasOwn(geo, place)), "every added location has a geo entry");
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
