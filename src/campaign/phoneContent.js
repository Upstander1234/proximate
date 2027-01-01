// phoneContent.js: small generated content for the in-game phone apps. Pure data and
// arithmetic (no React, no Babylon), so the screens stay simple and Node can check them.

const dayOf = (g) => g?.life?.day ?? 1;
const hourOf = (g) => g?.life?.hour ?? 8;

/** A role label for a contact, so partner, supervisor and dispatch are easy to find. */
export function contactRole(contact) {
  if (!contact) return "Contact";
  if (contact.id === "partner" || contact.relationship === "partner") return "Partner";
  if (contact.id === "boss" || /supervisor/i.test(contact.name ?? "")) return "Supervisor";
  if (contact.id === "dispatch" || /dispatch/i.test(contact.name ?? "")) return "Dispatch";
  if (contact.relationship === "coworker") return "Crew";
  if (contact.relationship === "family") return "Family";
  if (contact.relationship === "friend") return "Friend";
  return contact.relationship ? contact.relationship[0].toUpperCase() + contact.relationship.slice(1) : "Contact";
}

/** A short crew text thread, always available beside the ordinary inbox. */
export function crewThread(g) {
  const day = dayOf(g), hour = hourOf(g);
  return [
    { id: "crew_1", from: "County Dispatch", role: "Dispatch", day, hour: Math.max(0, hour - 1.4), text: "Unit check. Call the desk when you are back in service." },
    { id: "crew_2", from: "Dana", role: "Supervisor", day, hour: Math.max(0, hour - 1.1), text: "Bags are restocked at the station. Sign the board before your next shift." },
    { id: "crew_3", from: "Riley", role: "Partner", day, hour: Math.max(0, hour - 0.6), text: "I have the airway bag and the monitor. Meet me by the truck." },
    { id: "crew_4", from: "You", role: "You", day, hour: Math.max(0, hour - 0.2), text: "On my way. Give me two minutes." },
  ];
}

/** Call notes kept in the Notes app, built from the life log with useful fallbacks. */
export function callNotes(g) {
  const day = dayOf(g), hour = hourOf(g);
  const log = (g?.life?.log || []).filter((line) => /call|shift|patient|cpr|handover|dispatch|ride/i.test(line.text || ""));
  const recent = log.slice(-6).reverse().map((line, idx) => ({
    id: `log_${idx}`, title: idx === 0 ? "Latest call note" : `Call note ${idx + 1}`,
    day: line.day ?? day, hour: line.hour ?? hour, tag: "Call", body: line.text,
  }));
  if (recent.length) return recent;
  return [
    { id: "note_1", title: "Call notes", day, hour: Math.max(0, hour - 2), tag: "Call", body: "First collapse drill: call 911, keep the patient still, move them out of the sun, and stay on the line with dispatch." },
    { id: "note_2", title: "Shift checklist", day, hour: Math.max(0, hour - 3), tag: "Shift", body: "Gloves, airway bag, monitor, and the radio check before leaving quarters." },
    { id: "note_3", title: "Handover wording", day, hour: Math.max(0, hour - 4), tag: "Study", body: "Give age, what happened, what was found, what changed, and what was done." },
  ];
}

/** Mail screen content when the digital history is empty. */
export function mailItems(g) {
  const day = dayOf(g), hour = hourOf(g);
  const loc = String(g?.life?.location ?? "home").replace(/^./, (c) => c.toUpperCase());
  return [
    { kind: "schedule", day, hour: Math.max(0, hour - 1), subject: "This week at Northwood", text: `Your next stop is ${loc}. Check the calendar for shifts, classes and rent.` },
    { kind: "crew", day, hour: Math.max(0, hour - 2), subject: "Crew notice", text: "Station bags were checked this morning. Restock anything you used on your last call." },
    { kind: "training", day, hour: Math.max(0, hour - 3), subject: "First aid refresher", text: "Open the Study app for short review cards on heat stroke, CPR and handover notes." },
  ];
}

/** Short training videos with simple generated thumbnail colors. */
export function videoItems(g) {
  const day = dayOf(g);
  return [
    { id: "heat", title: "Heat stroke on scene", channel: "Northwood Training", minutes: 4, progress: day > 2 ? 1 : 0.35, color: "#d97706", motif: "sun" },
    { id: "cpr", title: "Compressions that count", channel: "County EMS", minutes: 6, progress: day > 3 ? 0.8 : 0.15, color: "#2563eb", motif: "pulse" },
    { id: "handover", title: "Giving a clear handover", channel: "PATROL Volunteers", minutes: 3, progress: 0.55, color: "#0f766e", motif: "clipboard" },
    { id: "scene", title: "Approaching a call safely", channel: "Northwood Education", minutes: 5, progress: 0, color: "#7c3aed", motif: "road" },
  ];
}

/** Fitness screen numbers from the save's own condition values. */
export function fitnessData(g) {
  const day = dayOf(g);
  const fitness = Math.max(0, Math.min(100, Math.round(g?.fitness ?? 10)));
  const fatigue = Math.max(0, Math.min(100, Math.round(g?.fatigue ?? 0)));
  const base = 3200 + fitness * 85 + day * 110;
  const steps = base - fatigue * 22;
  const weekly = Array.from({ length: 7 }, (_, i) => Math.max(400, Math.round(steps * (0.72 + 0.08 * ((i * 3 + day) % 5) / 4))));
  return {
    steps, activeMinutes: Math.max(8, Math.round(18 + fitness * 0.9)), streak: Math.min(12, Math.max(1, day % 9 || 3)),
    readiness: Math.max(10, Math.min(100, Math.round(72 + fitness * 0.2 - fatigue * 0.55))), weekly,
  };
}

/** Cloud backup status from the installed apps and the save day. */
export function backupData(g) {
  const day = dayOf(g);
  const apps = g?.life?.digital?.apps || [];
  const used = apps.reduce((total, app) => total + (app.storage || 0), 0);
  return {
    lastDay: Math.max(1, day - 1), usedMb: used, totalMb: 5000,
    items: [
      { label: "Phone settings", detail: "Always on", sizeMb: 12 },
      { label: "Contacts and messages", detail: "Every night", sizeMb: 48 },
      { label: "Photos and videos", detail: "Wi-Fi only", sizeMb: 320 },
      { label: "App data", detail: `${apps.length} app${apps.length === 1 ? "" : "s"}`, sizeMb: used },
    ],
  };
}

/** Generated camera gallery tiles. No image downloads: the screen draws simple SVG art. */
export function cameraShots(g) {
  const day = dayOf(g);
  return [
    { id: "quad", title: "Campus quad", day, motif: "tree", sky: ["#8ec5e8", "#d7eefb"], ground: "#6f9f64" },
    { id: "street", title: "Street corner", day, motif: "blocks", sky: ["#f2b880", "#f8e4c8"], ground: "#5c6470" },
    { id: "station", title: "PATROL station", day, motif: "building", sky: ["#69a7d8", "#c6e1f4"], ground: "#7d8b7e" },
    { id: "truck", title: "Truck bay", day, motif: "truck", sky: ["#8ba2b5", "#dce7ef"], ground: "#4a5058" },
    { id: "sunset", title: "Evening call", day, motif: "sun", sky: ["#d77b5a", "#f6d6a8"], ground: "#463f4a" },
    { id: "night", title: "Station at night", day, motif: "night", sky: ["#17233f", "#354b78"], ground: "#1d2430" },
  ];
}

/** Saved places for the Maps screen, with fixed normalized positions for a simple map drawing. */
export function savedPlaces(g) {
  const here = g?.life?.location;
  const rows = [
    ["home", "Apartment", 0.31, 0.58], ["station", "PATROL Station", 0.28, 0.33], ["hospital", "Northwood General", 0.66, 0.42],
    ["college", "Community College", 0.52, 0.7], ["dispatch", "County Dispatch", 0.47, 0.22], ["gym", "Rec Center", 0.4, 0.46],
  ];
  return rows.map(([id, name, x, y]) => ({ id, name, x, y, here: id === here }));
}
