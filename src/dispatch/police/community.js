// community.js: small positive police community contacts (talking to a shopkeeper, a school visit,
// a park walk) that raise trust in a district. Higher trust changes how people answer the police
// later: they give more help and are easier to calm at a call or a crowd.
// Plain data and functions; every number is a game value [G].

export const CONTACTS = [
  {
    id: "shopkeeper", label: "Talk to a shopkeeper", place: "store", trust: 4,
    text: "You talk with a shopkeeper on the beat. They say people are glad to see the same faces.",
    radio: "Community contact: talked with a shopkeeper on the beat.",
  },
  {
    id: "schoolVisit", label: "School visit", place: "school", trust: 5,
    text: "You visit a school and answer questions from a class. The staff thank you for coming.",
    radio: "Community contact: school visit.",
  },
  {
    id: "parkWalk", label: "Park walk", place: "park", trust: 3,
    text: "You walk through the park and greet people. A few stop to talk.",
    radio: "Community contact: park walk.",
  },
];

const TRUST_RESPONSE = {
  low: { peopleTalk: "few", cooperation: "low", escalationRisk: "high", text: "People are slow to talk and quick to push back." },
  steady: { peopleTalk: "some", cooperation: "steady", escalationRisk: "steady", text: "People answer and mostly go along." },
  high: { peopleTalk: "most", cooperation: "high", escalationRisk: "low", text: "People know the officers, talk freely and settle down when asked." },
};

/** How people in a district with this trust score respond to the police now. */
export function trustResponse(trust = 50) {
  const band = trust >= 65 ? "high" : trust >= 35 ? "steady" : "low";
  return { band, ...TRUST_RESPONSE[band] };
}

/** Trust after a contact, clamped to 0 to 100. */
export function trustAfter(trust, amount) {
  return Math.max(0, Math.min(100, Math.round((Number(trust) || 0) + amount)));
}

/**
 * attachCommunity: community contacts on the patrol shift.
 * contact(districtId, contactId, t) -> { ok, districtId, contact, trustBefore, trustAfter, text, radio } or { ok: false, error }.
 */
export function attachCommunity(dispatch, { shift, saved = null } = {}) {
  const history = saved?.history ? structuredClone(saved.history) : [];

  function contact(districtId, contactId, t = dispatch.time) {
    const d = shift?.districts?.find((x) => x.id === districtId);
    if (!d) return { ok: false, error: "No such patrol district." };
    const c = CONTACTS.find((x) => x.id === contactId);
    if (!c) return { ok: false, error: "No such community contact." };
    const trustBefore = d.trust;
    const trustAfterNow = shift.addTrust(d.id, c.trust, c.label, t);
    d.contacts = (d.contacts ?? 0) + 1;
    const response = trustResponse(trustAfterNow);
    const line = `${c.radio} ${d.beatName} (${d.name}) trust is now ${trustAfterNow} of 100.`;
    dispatch.radio({ from: "dispatch", kind: "info", text: line }, t);
    const entry = {
      districtId: d.id, contact: c.id, t, trustBefore, trustAfter: trustAfterNow, text: c.text, radio: c.radio,
      people: response.peopleTalk,
    };
    history.push(entry);
    if (history.length > 200) history.shift();
    return { ok: true, ...entry, response };
  }

  const list = () => history.map((h) => ({ ...h }));
  const save = () => structuredClone({ history });
  return { contact, list, save, dispose() {} };
}
