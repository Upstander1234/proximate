// callerRole.js: who the person who called 911 is, beyond the scenario's label for them
// ("wife", "roommate", "friend"). A few work in health care or hold a first aid certificate;
// most are laypeople. Pure data and one draw, no Babylon, no DOM. family.js reads the traits:
//
//   startPanic     how wound up they are when the crew are with them. Layperson keeps the old 0.55.
//   workingRelief  how much watching the crew work calms them. Layperson keeps the old 0.85.
//   detail         whether their account of what they watched uses a breathing count and plain
//                  color words, built only from the signs they could see (family.js recap).
//   offer, insist  what a trained bystander says to offer help once the crew are with them, and
//                  what they say once more when nobody answers or gives them anything to do.
//
// Prevalence is a gameplay setting [G], not a population survey. Nothing here states a clinical
// fact or tells anyone what to do: the offer is an offer, and the crew decide.
export const ROLE_PREVALENCE = [["layperson", 0.80], ["firstAid", 0.14], ["nurse", 0.04], ["medic", 0.02]];
export const ROLE_IDS = ROLE_PREVALENCE.map(([id]) => id);

export const ROLE_TRAITS = {
  layperson: { id: "layperson", title: "layperson", skill: "lay", startPanic: 0.55, workingRelief: 0.85, detail: false, offer: null, insist: null },
  firstAid: {
    id: "firstAid", title: "first-aid trained", skill: "trained", startPanic: 0.45, workingRelief: 0.78, detail: false,
    offer: "I'm certified in first aid and CPR. Can I help?",
    insist: "I know first aid and CPR. Please, let me help.",
  },
  nurse: {
    id: "nurse", title: "nurse", skill: "clinical", startPanic: 0.35, workingRelief: 0.65, detail: true,
    offer: "I'm a nurse. Tell me what you need.",
    insist: "I'm a nurse. Let me help.",
  },
  medic: {
    id: "medic", title: "off-duty medic", skill: "clinical", startPanic: 0.30, workingRelief: 0.60, detail: true,
    offer: "I'm an EMT, off duty. Tell me what you need.",
    insist: "I'm off duty, but I know what I'm doing. Let me help.",
  },
};

export function roleTraits(role) {
  return ROLE_TRAITS[role] ?? ROLE_TRAITS.layperson;
}

/** Draw who called, from the prevalence table. Injected rng, deterministic by seed. */
export function drawCallerRole(rng = Math.random) {
  const r = rng();
  let acc = 0;
  for (const [id, p] of ROLE_PREVALENCE) { acc += p; if (r < acc) return id; }
  return "layperson";
}

/** FNV-1a over the text, then mulberry32: a small deterministic draw with no dependencies. */
function seededDraw(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  let a = h;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The caller's role for a scenario, the same every time it is played (and changing only when the
 * record of past calls changes, `met`). call/patientRuntime.js uses this when no role is passed.
 */
export function callerRoleForCall(key = "call", met = 0) {
  return drawCallerRole(seededDraw(`${key}:${met}`));
}
