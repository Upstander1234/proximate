// Every authored event file, merged into storyEvents.js EVENTS.
import { HOME } from "./home.js";
import { TOWN } from "./town.js";
import { DINER } from "./diner.js";
import { CAMPUS } from "./campus.js";
import { PATROL } from "./patrol.js";
import { RESCUE } from "./rescue.js";
import { WORK } from "./work.js";
import { SCHOOL } from "./school.js";
import { CAST_ARCS } from "./cast.js";
import { ROMANCE } from "./romance.js";
import { SEASONS } from "./seasons.js";
import { LIFE } from "./life.js";
import { CALLS } from "./calls.js";
import { ARCS } from "./arcs.js";
import { COMMUNITY } from "./community.js";
import { CREW } from "./crew.js";
import { FRIENDS } from "./friends.js";
import { EMERGENCIES } from "./emergencies.js";
import { MOMENTS } from "./moments.js";
import { LEVELS } from "./levels.js";
import { BACKDROP } from "./backdrops.js";
import { DEPTH } from "./depth.js";
const bgOf = Object.fromEntries(Object.entries(BACKDROP).flatMap(([bg, ids]) => ids.map((id) => [id, bg])));
const ALL = [...HOME, ...TOWN, ...DINER, ...CAMPUS, ...PATROL, ...RESCUE, ...WORK, ...SCHOOL,
  ...CAST_ARCS, ...ROMANCE, ...SEASONS, ...LIFE, ...CALLS, ...ARCS, ...COMMUNITY, ...CREW, ...FRIENDS, ...EMERGENCIES, ...MOMENTS, ...LEVELS, ...DEPTH];
export const EXTRA_EVENTS = ALL.map((ev) => (ev.bg || !bgOf[ev.id] ? ev : { ...ev, bg: bgOf[ev.id] }));
