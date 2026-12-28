export default {
  id: "addiction",
  locations: {
    rehab: { name: "New Leaf Recovery Center", hours: [8, 18], blurb: "Recovery programs.", access: null },
    casino: { name: "Silver Heron Casino", hours: [20, 24], blurb: "Gambling venue.", access: null }
  },
  activities: [
    { id: "use_alcohol", at: ["bar"], name: "Use alcohol", hours: 2, needs: { energy: 10 }, effects: { money: -8, mood: 6, fatigue: -5 }, substance: "alcohol", cooldownDays: 0 },
    { id: "gamble_casino", at: ["casino"], name: "Gamble at casino", hours: 3, effects: { money: -10, mood: 5 }, substance: null, cooldownDays: 7 }
  ],
  events: [],
  hooks: { hour: (g) => g, day: (g) => g, week: (g) => g, callDone: (g) => g, shiftDone: (g) => g },
  status(g) {
    if (!g.life.addiction) return [];
    const a = g.life.addiction;
    const chips = [];
    if (a.craving) chips.push({ label: "Craving", tone: "warn" });
    if (a.soberStreak >= 30) chips.push({ label: "In recovery 30 days", tone: "good" });
    if (a.behavioural.addictionType === "gambling" && a.behavioural.hiddenDebt > 0) chips.push({ label: "Gambling debt", tone: "warn" });
    return chips;
  },
  geo: { rehab: { x: 2.5, y: 1.5, district: "eastside" }, casino: { x: 3.8, y: -1.2, district: "downtown" } }
};