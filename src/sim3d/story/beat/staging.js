// staging.js: what each fully staged story beat puts in its 3D room and what the people do as
// the lines play. Pure data and small helpers, so the Node checks can read the same plan the
// stage uses. Actions: sit, stand, walk, kneel, compress, hold, point, lying.

export const BEAT_STAGING = {
  diner_collapse: {
    place: "diner",
    title: "The Corner Diner",
    props: ["diner counter", "stools", "coffee cup", "tipped cup", "diner floor"],
    cast: [
      { id: "sal", key: "sal", name: "Sal", gender: "male", role: "Cook at the Corner Diner", action: "stand", holds: "coffee pot" },
      { id: "collapsed_man", key: "collapsed_man", name: "Man in work jacket", gender: "male", action: "sit" },
      { id: "dana", key: "dana", name: "Dana", gender: "female", role: "Paramedic and CPR instructor", uniform: true, action: "walk" },
    ],
    lines: [
      { actions: { sal: "stand", collapsed_man: "sit", dana: "walk" }, holds: { sal: "coffee pot" } },
      { actions: { sal: "stand", collapsed_man: "lying", dana: "walk" }, holds: { sal: "coffee pot" } },
      { actions: { sal: "hold", collapsed_man: "lying", dana: "walk" }, holds: { sal: "phone" } },
      { actions: { sal: "hold", collapsed_man: "lying", dana: "kneel" }, holds: { sal: "phone" } },
      { actions: { sal: "stand", collapsed_man: "lying", dana: "compress" }, holds: {} },
    ],
  },
  flyer: {
    place: "apartment",
    title: "A flyer on your door",
    props: ["apartment door", "yellow flyer", "handwritten note"],
    cast: [],
    lines: [
      { actions: {}, props: ["apartment door", "yellow flyer"] },
      { actions: {}, props: ["apartment door", "yellow flyer", "handwritten note"] },
    ],
  },
  firstaid_course: {
    place: "rec_center",
    title: "First Aid and CPR course",
    props: ["training manikin", "gym mat", "AED trainer", "water bottle"],
    cast: [
      { id: "dana", key: "dana", name: "Dana", gender: "female", role: "Paramedic and CPR instructor", uniform: true, action: "kneel" },
      { id: "student", key: "student", name: "Student", gender: "female", action: "kneel" },
      { id: "student_two", key: "student_two", name: "Student two", gender: "male", action: "stand" },
    ],
    lines: [
      { actions: { dana: "stand", student: "stand", student_two: "stand" }, props: ["training manikin", "gym mat", "AED trainer"] },
      { actions: { dana: "kneel", student: "kneel", student_two: "stand" }, props: ["training manikin", "gym mat", "AED trainer"] },
      { actions: { dana: "kneel", student: "compress", student_two: "stand" }, props: ["training manikin", "gym mat", "AED trainer"] },
    ],
  },
};

/** The plan for one line of a beat, with any known cast merged in at their staged spots. */
export function beatPlan(beatId, step = 0, cast = []) {
  const beat = BEAT_STAGING[beatId];
  if (!beat) return null;
  const line = beat.lines[Math.min(Math.max(0, step | 0), beat.lines.length - 1)] ?? { actions: {} };
  const byKey = new Map();
  for (const m of beat.cast) {
    const action = line.actions?.[m.key] ?? line.actions?.[m.id] ?? m.action;
    const holds = line.holds?.[m.key] ?? line.holds?.[m.id] ?? m.holds ?? null;
    byKey.set(m.key, { ...m, action, holds });
  }
  for (const m of cast ?? []) {
    const key = m.key ?? m.name;
    if (!key) continue;
    const staged = beat.cast.find((b) => b.key === m.key || b.id === m.key || b.name.toLowerCase() === String(m.name ?? "").toLowerCase())
      ?? beat.cast.find((b) => b.name.toLowerCase().split(/\s+/)[0] === String(m.name ?? "").toLowerCase().split(/\s+/)[0]);
    if (staged) {
      const action = line.actions?.[staged.key] ?? line.actions?.[staged.id] ?? staged.action;
      const holds = line.holds?.[staged.key] ?? line.holds?.[staged.id] ?? staged.holds ?? null;
      byKey.set(staged.key, { ...staged, ...m, key: staged.key, id: staged.id, action, holds, talking: !!m.talking });
    } else if (!byKey.has(key)) {
      byKey.set(key, { ...m, action: m.action ?? "stand" });
    }
  }
  return {
    beatId, place: beat.place, title: beat.title,
    props: line.props ?? beat.props,
    cast: [...byKey.values()],
  };
}

export const BEAT_ACTIONS = ["sit", "stand", "walk", "kneel", "compress", "hold", "point", "lying"];
