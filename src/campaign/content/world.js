const ZERO = 0; // Zero is the neutral value for counts, bounds, and weekday indexing.
const ONE = 1; // One is one unit, one person, or one day.
const TWO = 2; // Two is used for paired schedule boundaries and small daily changes.
const THREE = 3; // Three is the Wednesday weekday index.
const FOUR = 4; // Four is the Friday weekday index.
const FIVE = 5; // Five is a weekday index and a modest life-stage threshold.
const SIX = 6; // Six is the last weekday index.
const SEVEN = 7; // Seven days form the game's week.
const EIGHT = 8; // Eight is the daytime work start hour.
const NINE = 9; // Nine is the daytime business start hour.
const EIGHTEEN = 18; // Eighteen is the end of several neighborhood business hours.
const SEVENTEEN = 17; // Seventeen is the start of evening routines.
const TWENTY = 20; // Twenty is a common evening schedule boundary.
const TWENTY_TWO = 22; // Twenty-two is the end of evening routines.
const TWENTY_FOUR = 24; // Twenty-four hours form a day.
const DAYS_PER_YEAR = 112; // Four 28-day seasons form one game year.
const INITIAL_DAY = 1; // New campaign saves begin on day one.
const INITIAL_HOUR = 0; // Midnight is the clock fallback for older saves.
const INITIAL_POPULATION = 30; // The initial resident registry contains thirty people.
const HISTORY_LIMIT = 100; // Keep the most recent one hundred major town events.
const MOOD_MIN = 0; // Moods use a bounded simulation scale.
const MOOD_MAX = 100; // Moods use a bounded simulation scale.
const NEED_MIN = 0; // Needs use a bounded simulation scale.
const NEED_MAX = 100; // Needs use a bounded simulation scale.
const HEALTH_MIN = 0; // Health uses a bounded simulation scale.
const HEALTH_MAX = 100; // Health uses a bounded simulation scale.
const BUSINESS_MAX = 100; // Business health starts at one hundred.
const BUSINESS_CLOSE_AT = 0; // A business closes when its health reaches zero.
const MIN_OPINION = -100; // Opinion is clamped to a readable range.
const MAX_OPINION = 100; // Opinion is clamped to a readable range.
const HIGH_OPINION = 20; // Positive dialogue threshold is a game tuning value: no anchor.
const LOW_OPINION = -15; // Negative dialogue threshold is a game tuning value: no anchor.
const MOOD_SWING = 4; // A small daily mood variation is a game tuning value: no anchor.
const DAILY_HUNGER = 5; // Hunger rises by five points per day as a game tuning value: no anchor.
const DAILY_REST = 3; // Rest debt rises by three points per day as a game tuning value: no anchor.
const DAILY_INCOME_DIVISOR = 7; // Weekly earnings are spread evenly across seven days.
const ILLNESS_CHANCE = 0.008; // Daily illness chance is a game tuning value: no anchor.
const RECOVERY_CHANCE = 0.12; // Daily recovery chance is a game tuning value: no anchor.
const ACCIDENT_CHANCE = 0.002; // Daily minor accident chance is a game tuning value: no anchor.
const ACCIDENT_HEALTH_LOSS = 8; // Minor accident health effect is a game tuning value: no anchor.
const ILLNESS_HEALTH_LOSS = 2; // Daily illness health effect is a game tuning value: no anchor.
const ILLNESS_MOOD_LOSS = 3; // Daily illness mood effect is a game tuning value: no anchor.
const LOW_CASH = 100; // Low cash threshold for business strain: no anchor.
const BUSINESS_WEEKLY_RECOVERY = 2; // Weekly health improvement for a stable business: no anchor.
const BUSINESS_WEEKLY_STRAIN = 5; // Weekly health loss for a cash-strapped business: no anchor.
const BUSINESS_WEEKLY_SURPLUS = 100; // Weekly cash flow in ordinary conditions: no anchor.
const BUSINESS_DOWNTURN_CHANCE = 0.12; // Weekly downturn chance is a game tuning value: no anchor.
const BUSINESS_DOWNTURN_LOSS = 1000; // Reserve loss during a bad week is a game tuning value: no anchor.
const BUSINESS_REOPEN_RESERVE = 3000; // Reserve needed for a reopening: no anchor.
const BUSINESS_REOPEN_CHANCE = 0.03; // Reopening chance is a game tuning value: no anchor.
const MOVE_IN_CHANCE = 0.08; // Weekly move-in chance is a game tuning value: no anchor.
const MOVE_OUT_CHANCE = 0.04; // Weekly move-out chance is a game tuning value: no anchor.
const MOVE_OUT_MIN_RESIDENTS = 12; // Preserve a viable town population: no anchor.
const GRADUATION_AGE = 22; // Typical early adult graduation threshold is a game tuning value: no anchor.
const MARRIAGE_AGE = 23; // Marriage eligibility threshold is a game tuning value: no anchor.
const CHILD_AGE = 25; // Parent eligibility threshold is a game tuning value: no anchor.
const CHILD_AGE_LIMIT = 43; // Parent age limit is a game tuning value: no anchor.
const RETIREMENT_AGE = 65; // Standard retirement age anchor: Social Security full retirement age.
const ELDER_AGE = 80; // Late-life mortality eligibility threshold: no anchor.
const GRADUATION_CHANCE = 0.15; // Annual graduation chance is a game tuning value: no anchor.
const MARRIAGE_CHANCE = 0.025; // Annual marriage chance is a game tuning value: no anchor.
const CHILD_CHANCE = 0.02; // Annual parenthood chance is a game tuning value: no anchor.
const CAREER_CHANGE_CHANCE = 0.03; // Annual career-change chance is a game tuning value: no anchor.
const RETIREMENT_CHANCE = 0.08; // Annual retirement chance is a game tuning value: no anchor.
const ELDER_DEATH_CHANCE = 0.025; // Annual late-life mortality chance is a game tuning value: no anchor.
const RUMOR_DECAY = 0.72; // Base rumor retention per tie is a game tuning value: no anchor.
const RUMOR_VARIANCE = 0.12; // Rumor retention variation is a game tuning value: no anchor.
const RUMOR_MIN_WEIGHT = 0.05; // Stop propagation below this relevance: no anchor.
const FACT_WEIGHT = 12; // Initial rumor opinion effect is a game tuning value: no anchor.
const MEMORY_LIMIT = 40; // Keep the most recent forty interactions per person: no anchor.
const MEMORY_WEIGHT_LIMIT = 100; // Interaction weights are bounded for stable opinion: no anchor.
const MEMORY_DECAY_DAYS = 112; // Memory influence fades over one game year: no anchor.
const FAVOR_WEIGHT = 5; // Favor opinion effect is a game tuning value: no anchor.
const PROMISE_WEIGHT = 8; // Promise opinion effect is a game tuning value: no anchor.
const PROMISE_BROKEN_WEIGHT = -12; // Broken promise opinion effect is a game tuning value: no anchor.
const WORK_START = 8; // Standard workday start hour: no anchor.
const WORK_END = 16; // Standard workday end hour: no anchor.
const SLEEP_START = 0; // Sleep schedule starts at midnight.
const SLEEP_END = 7; // Typical sleep schedule end is a game tuning value: no anchor.
const HOME_START = 17; // Evening at home starts after standard work hours: no anchor.
const HALF = 0.5; // Half is used for probability centering and schedule midpoint.
const NEW_RESIDENT_AGE = 27; // Default age for generated arrivals: no anchor.
const NPC_INITIAL_NEED = 20; // Baseline hunger and rest need is a game tuning value: no anchor.
const NPC_INITIAL_HEALTH = 90; // Baseline health is a game tuning value: no anchor.
const NPC_INITIAL_MOOD = 60; // Baseline mood is a game tuning value: no anchor.
const CAFE_PRICE = 4; // A cafe visit cost is a game tuning value: no anchor.
const LOW_NEED_DIALOGUE = 70; // Dialogue threshold for hunger or rest: no anchor.

const WEEKDAYS = [ZERO, ONE, TWO, THREE, FOUR]; // Game weekday indexes start at Monday.
const ALL_DAYS = [ZERO, ONE, TWO, THREE, FOUR, FIVE, SIX]; // Complete game week indexes.
const DISTRICTS = {
  downtown: "downtown",
  riverside: "riverside",
  eastside: "eastside",
  industrial: "industrial",
};

const makeSchedule = (workplace, eveningPlace) => [
  { days: ALL_DAYS, start: SLEEP_START, end: SLEEP_END, place: "home" },
  { days: WEEKDAYS, start: WORK_START, end: WORK_END, place: workplace },
  { days: ALL_DAYS, start: HOME_START, end: TWENTY_TWO, place: eveningPlace },
  { days: ALL_DAYS, start: ZERO, end: TWENTY_FOUR, place: "home" },
];

const makeNpc = (person) => {
  const { cash, income, costs, workplace, eveningPlace, ...profile } = person;
  return {
    ...profile,
    resident: true,
    alive: true,
    money: { cash, weeklyIncome: income, weeklyCosts: costs },
    needs: { hunger: NPC_INITIAL_NEED, rest: NPC_INITIAL_NEED, health: NPC_INITIAL_HEALTH, illness: false, accidents: ZERO },
    mood: NPC_INITIAL_MOOD,
    memories: [],
    lifeStage: {
      graduated: person.age >= GRADUATION_AGE,
      married: false,
      children: ZERO,
      retired: person.job.startsWith("retired "),
    },
    schedule: makeSchedule(workplace, eveningPlace),
    ambitions: [...person.ambitions],
  };
};

const PEOPLE = [
  { id: "mara_chen", name: "Mara Chen", age: 24, job: "bakery owner", cash: 6800, income: 720, costs: 610, workplace: "bakery", eveningPlace: "park", ambitions: ["Keep the bakery open", "Finish a business certificate"], problem: "Rising ingredient costs are squeezing her savings." }, // Personal and financial figures: no anchor.
  { id: "leon_brooks", name: "Leon Brooks", age: 31, job: "paramedic", cash: 4200, income: 980, costs: 760, workplace: "hospital", eveningPlace: "cafe", ambitions: ["Train new EMTs", "Spend more time with family"], problem: "Rotating shifts make it hard to keep plans." }, // Personal and financial figures: no anchor.
  { id: "imani_price", name: "Imani Price", age: 19, job: "college student", cash: 850, income: 180, costs: 260, workplace: "college", eveningPlace: "library", ambitions: ["Complete nursing prerequisites", "Help her younger brother"], problem: "She is balancing classes with a part-time job." }, // Personal and financial figures: no anchor.
  { id: "rafael_ortiz", name: "Rafael Ortiz", age: 45, job: "auto mechanic", cash: 7400, income: 850, costs: 680, workplace: "garage", eveningPlace: "diner", ambitions: ["Hire an apprentice", "Repair his old house"], problem: "A shoulder injury limits the heavier repair work." }, // Personal and financial figures: no anchor.
  { id: "dana_mills", name: "Dana Mills", age: 28, job: "clinic nurse", cash: 5600, income: 900, costs: 730, workplace: "clinic", eveningPlace: "cafe", ambitions: ["Become a charge nurse", "Take a real vacation"], problem: "She has been covering open shifts for coworkers." }, // Personal and financial figures: no anchor.
  { id: "owen_reed", name: "Owen Reed", age: 63, job: "retired teacher", cash: 18200, income: 520, costs: 490, workplace: "townhall", eveningPlace: "park", ambitions: ["Keep the garden thriving", "Record local history"], problem: "His pension does not stretch as far as it used to." }, // Personal and financial figures: no anchor.
  { id: "sasha_kim", name: "Sasha Kim", age: 22, job: "market clerk", cash: 1250, income: 420, costs: 390, workplace: "market", eveningPlace: "library", ambitions: ["Apply to nursing school", "Save for a reliable car"], problem: "An unexpected rent increase delayed her savings goal." }, // Personal and financial figures: no anchor.
  { id: "caleb_wright", name: "Caleb Wright", age: 37, job: "town planner", cash: 9100, income: 1050, costs: 790, workplace: "townhall", eveningPlace: "park", ambitions: ["Improve the bus routes", "Coach youth baseball"], problem: "A delayed grant has stalled a neighborhood project." }, // Personal and financial figures: no anchor.
  { id: "nina_patel", name: "Nina Patel", age: 52, job: "cafe owner", cash: 11200, income: 780, costs: 700, workplace: "cafe", eveningPlace: "home", ambitions: ["Keep staff benefits affordable", "Visit her sister"], problem: "Several regular customers have moved away." }, // Personal and financial figures: no anchor.
  { id: "eli_morgan", name: "Eli Morgan", age: 18, job: "high school senior", cash: 340, income: 120, costs: 190, workplace: "college", eveningPlace: "park", ambitions: ["Graduate high school", "Earn an EMT certificate"], problem: "He is unsure whether he can afford training after graduation." }, // Personal and financial figures: no anchor.
  { id: "grace_wilson", name: "Grace Wilson", age: 71, job: "retired librarian", cash: 22500, income: 610, costs: 550, workplace: "library", eveningPlace: "home", ambitions: ["Keep the book club running", "Stay close to her grandchildren"], problem: "A recent fall made her cautious about winter sidewalks." }, // Personal and financial figures: no anchor.
  { id: "malik_johnson", name: "Malik Johnson", age: 34, job: "firefighter", cash: 6100, income: 960, costs: 770, workplace: "rescue", eveningPlace: "gym", ambitions: ["Pass the captain's exam", "Coach at the rec center"], problem: "He is deciding whether promotion is worth more overnight calls." }, // Personal and financial figures: no anchor.
  { id: "tess_harper", name: "Tess Harper", age: 26, job: "baker", cash: 2300, income: 560, costs: 470, workplace: "bakery", eveningPlace: "cafe", ambitions: ["Learn pastry production", "Move into her own apartment"], problem: "Her car needs repairs she cannot comfortably afford." }, // Personal and financial figures: no anchor.
  { id: "victor_santos", name: "Victor Santos", age: 58, job: "bus driver", cash: 8900, income: 830, costs: 690, workplace: "townhall", eveningPlace: "diner", ambitions: ["Mentor new drivers", "See his daughter more often"], problem: "A route change cut into his time with family." }, // Personal and financial figures: no anchor.
  { id: "jules_bennett", name: "Jules Bennett", age: 21, job: "college student", cash: 920, income: 250, costs: 310, workplace: "college", eveningPlace: "library", ambitions: ["Finish an associate degree", "Start a neighborhood art club"], problem: "A scholarship application is missing one required reference." }, // Personal and financial figures: no anchor.
  { id: "aisha_hassan", name: "Aisha Hassan", age: 40, job: "pharmacist", cash: 12400, income: 1120, costs: 850, workplace: "clinic", eveningPlace: "park", ambitions: ["Open a medication counseling service", "Help her parents"], problem: "A long commute is taking time from her family." }, // Personal and financial figures: no anchor.
  { id: "ben_carter", name: "Ben Carter", age: 29, job: "market manager", cash: 5100, income: 790, costs: 650, workplace: "market", eveningPlace: "gym", ambitions: ["Reduce food waste", "Buy a home"], problem: "A supplier has raised prices without warning." }, // Personal and financial figures: no anchor.
  { id: "lucia_vega", name: "Lucia Vega", age: 33, job: "social worker", cash: 4800, income: 870, costs: 720, workplace: "townhall", eveningPlace: "cafe", ambitions: ["Build a stronger referral network", "Make time for music"], problem: "Her caseload has grown faster than available support." }, // Personal and financial figures: no anchor.
  { id: "peter_novak", name: "Peter Novak", age: 67, job: "retired mechanic", cash: 15800, income: 570, costs: 530, workplace: "garage", eveningPlace: "diner", ambitions: ["Teach a repair class", "Keep up with his walking group"], problem: "He misses the routine of working with a crew." }, // Personal and financial figures: no anchor.
  { id: "zoe_tanaka", name: "Zoe Tanaka", age: 25, job: "EMT", cash: 3200, income: 740, costs: 600, workplace: "hospital", eveningPlace: "gym", ambitions: ["Qualify for paramedic school", "Pay down student loans"], problem: "She worries that one mistake could set back her training." }, // Personal and financial figures: no anchor.
  { id: "harper_cole", name: "Harper Cole", age: 48, job: "town clerk", cash: 7600, income: 820, costs: 680, workplace: "townhall", eveningPlace: "home", ambitions: ["Modernize public records", "Spend more weekends outdoors"], problem: "A new software rollout has added work to an already full week." }, // Personal and financial figures: no anchor.
  { id: "devon_price", name: "Devon Price", age: 30, job: "bike courier", cash: 2100, income: 640, costs: 550, workplace: "garage", eveningPlace: "park", ambitions: ["Open a repair co-op", "Build an emergency fund"], problem: "A damaged wheel has kept his bicycle off the road." }, // Personal and financial figures: no anchor.
  { id: "mabel_green", name: "Mabel Green", age: 76, job: "retired nurse", cash: 19300, income: 620, costs: 590, workplace: "clinic", eveningPlace: "home", ambitions: ["Stay independent", "Share family recipes"], problem: "She is arranging rides to appointments after giving up driving." }, // Personal and financial figures: no anchor.
  { id: "andre_bell", name: "Andre Bell", age: 42, job: "custodian", cash: 3700, income: 690, costs: 610, workplace: "college", eveningPlace: "gym", ambitions: ["Earn a building maintenance certificate", "Help his son with school"], problem: "His hours were reduced during a campus renovation." }, // Personal and financial figures: no anchor.
  { id: "sofia_ramos", name: "Sofia Ramos", age: 23, job: "clinic receptionist", cash: 1450, income: 510, costs: 460, workplace: "clinic", eveningPlace: "cafe", ambitions: ["Train as a medical assistant", "Move closer to work"], problem: "She is waiting to hear whether tuition support is available." }, // Personal and financial figures: no anchor.
  { id: "gerald_foster", name: "Gerald Foster", age: 55, job: "building contractor", cash: 17300, income: 1260, costs: 960, workplace: "garage", eveningPlace: "diner", ambitions: ["Pass the business to a trusted worker", "Restore a vacant house"], problem: "An overdue invoice is putting pressure on payroll." }, // Personal and financial figures: no anchor.
  { id: "maya_ellis", name: "Maya Ellis", age: 20, job: "bakery apprentice", cash: 780, income: 350, costs: 290, workplace: "bakery", eveningPlace: "library", ambitions: ["Become a head baker", "Finish her diploma"], problem: "She is helping support a sibling while saving for classes." }, // Personal and financial figures: no anchor.
  { id: "samir_khan", name: "Samir Khan", age: 39, job: "family doctor", cash: 20100, income: 1450, costs: 1080, workplace: "clinic", eveningPlace: "park", ambitions: ["Expand preventive care", "Take his children camping"], problem: "Insurance paperwork is delaying some patient visits." }, // Personal and financial figures: no anchor.
  { id: "ellen_ross", name: "Ellen Ross", age: 61, job: "market bookkeeper", cash: 10400, income: 710, costs: 620, workplace: "market", eveningPlace: "home", ambitions: ["Train her replacement", "Visit the coast"], problem: "She is uncertain when she can afford to retire." }, // Personal and financial figures: no anchor.
  { id: "noah_davis", name: "Noah Davis", age: 27, job: "library assistant", cash: 2900, income: 660, costs: 560, workplace: "library", eveningPlace: "cafe", ambitions: ["Earn a library science degree", "Organize a community reading day"], problem: "A temporary contract has no guarantee of renewal." }, // Personal and financial figures: no anchor.
];

const NPC_REGISTRY = PEOPLE.map(makeNpc);

const EDGE_STRENGTH = 0.8; // A tie retains most gossip before general decay: no anchor.
const FRIEND_STRENGTH = 0.9; // Friend ties carry more context: no anchor.
const TIES = [
  ["mara_chen", "tess_harper", "coworker", EDGE_STRENGTH],
  ["mara_chen", "maya_ellis", "coworker", EDGE_STRENGTH],
  ["mara_chen", "nina_patel", "friend", FRIEND_STRENGTH],
  ["leon_brooks", "zoe_tanaka", "coworker", EDGE_STRENGTH],
  ["leon_brooks", "dana_mills", "lover", FRIEND_STRENGTH],
  ["imani_price", "sasha_kim", "friend", FRIEND_STRENGTH],
  ["rafael_ortiz", "peter_novak", "friend", FRIEND_STRENGTH],
  ["rafael_ortiz", "gerald_foster", "coworker", EDGE_STRENGTH],
  ["dana_mills", "aisha_hassan", "coworker", EDGE_STRENGTH],
  ["dana_mills", "sofia_ramos", "coworker", EDGE_STRENGTH],
  ["owen_reed", "grace_wilson", "friend", FRIEND_STRENGTH],
  ["owen_reed", "harper_cole", "coworker", EDGE_STRENGTH],
  ["sasha_kim", "ben_carter", "coworker", EDGE_STRENGTH],
  ["caleb_wright", "lucia_vega", "coworker", EDGE_STRENGTH],
  ["malik_johnson", "andre_bell", "friend", FRIEND_STRENGTH],
  ["victor_santos", "ellen_ross", "friend", FRIEND_STRENGTH],
  ["jules_bennett", "eli_morgan", "friend", FRIEND_STRENGTH],
  ["zoe_tanaka", "samir_khan", "coworker", EDGE_STRENGTH],
  ["devon_price", "ben_carter", "friend", FRIEND_STRENGTH],
  ["mabel_green", "grace_wilson", "friend", FRIEND_STRENGTH],
  ["mabel_green", "samir_khan", "family", FRIEND_STRENGTH],
  ["aisha_hassan", "samir_khan", "coworker", EDGE_STRENGTH],
  ["noah_davis", "grace_wilson", "coworker", EDGE_STRENGTH],
  ["noah_davis", "imani_price", "friend", FRIEND_STRENGTH],
  ["harper_cole", "lucia_vega", "coworker", EDGE_STRENGTH],
  ["gerald_foster", "andre_bell", "rival", EDGE_STRENGTH],
  ["nina_patel", "mara_chen", "friend", FRIEND_STRENGTH],
  ["eli_morgan", "maya_ellis", "friend", FRIEND_STRENGTH],
  ["sasha_kim", "jules_bennett", "friend", FRIEND_STRENGTH],
  ["victor_santos", "caleb_wright", "coworker", EDGE_STRENGTH],
].map(([from, to, type, strength]) => ({ from, to, type, strength }));

const STARTING_CASH = 8000; // Business reserve is a game tuning value: no anchor.
const INITIAL_BUSINESSES = [
  { id: "mara_bakery", name: "Mara's Bakery", placeId: "bakery", owner: "mara_chen", health: BUSINESS_MAX, open: true },
  { id: "valley_market", name: "Beacon Street Grocery", placeId: "market", owner: "ben_carter", health: BUSINESS_MAX, open: true },
  { id: "ortiz_garage", name: "Ortiz Repair", placeId: "garage", owner: "rafael_ortiz", health: BUSINESS_MAX, open: true },
  { id: "northwood_clinic", name: "Northwood Family Clinic", placeId: "clinic", owner: "dana_mills", health: BUSINESS_MAX, open: true },
  { id: "town_hall", name: "Northwood Town Hall", placeId: "townhall", owner: "caleb_wright", health: BUSINESS_MAX, open: true },
  { id: "corner_cafe", name: "Patel's Cafe", placeId: "cafe", owner: "nina_patel", health: BUSINESS_MAX, open: true },
].map((business) => ({ ...business, reserve: STARTING_CASH }));

const MOVERS = [
  { id: "rowan_lee", name: "Rowan Lee", age: NEW_RESIDENT_AGE, job: "home health aide", cash: 1850, income: 620, costs: 510, workplace: "clinic", eveningPlace: "park", ambitions: ["Build a local support network"], problem: "They are settling in after a long-distance move." }, // Personal and financial figures: no anchor.
  { id: "camila_diaz", name: "Camila Diaz", age: 32, job: "school counselor", cash: 4200, income: 880, costs: 720, workplace: "college", eveningPlace: "library", ambitions: ["Help students stay in school"], problem: "She is learning the town's bus routes." }, // Personal and financial figures: no anchor.
  { id: "marcus_hill", name: "Marcus Hill", age: 41, job: "electrician", cash: 6300, income: 940, costs: 760, workplace: "garage", eveningPlace: "diner", ambitions: ["Start a small contracting crew"], problem: "He is rebuilding his client list after moving." }, // Personal and financial figures: no anchor.
  { id: "priya_shah", name: "Priya Shah", age: 26, job: "dental assistant", cash: 2750, income: 690, costs: 560, workplace: "clinic", eveningPlace: "cafe", ambitions: ["Train as a dental hygienist"], problem: "She has not found an affordable apartment yet." }, // Personal and financial figures: no anchor.
];

const cloneNpc = (npc) => ({
  ...npc,
  money: { ...npc.money },
  needs: { ...npc.needs },
  lifeStage: { ...npc.lifeStage },
  schedule: npc.schedule.map((shift) => ({ ...shift, days: [...shift.days] })),
  ambitions: [...npc.ambitions],
  memories: (npc.memories || []).map((memory) => ({ ...memory })),
});

const initialWorld = (day) => ({
  day,
  week: Math.floor((day - ONE) / SEVEN) + ONE,
  npcs: NPC_REGISTRY.map(cloneNpc),
  businesses: INITIAL_BUSINESSES.map((business) => ({ ...business })),
  graph: TIES.map((edge) => ({ ...edge })),
  rumors: [],
  history: [],
  population: INITIAL_POPULATION,
  arrivals: ZERO,
  playerVisits: {},
});

const lifeOf = (g) => g?.life || {};
const worldOf = (g) => {
  const defaults = initialWorld(g?.life?.day ?? INITIAL_DAY);
  const existing = g?.life?.world;
  if (!existing) return defaults;
  return {
    ...defaults,
    ...existing,
    npcs: existing.npcs || defaults.npcs,
    businesses: existing.businesses || defaults.businesses,
    graph: existing.graph || defaults.graph,
    rumors: existing.rumors || defaults.rumors,
    history: existing.history || defaults.history,
    playerVisits: existing.playerVisits || defaults.playerVisits,
  };
};

function installWorld(g, world) {
  const life = lifeOf(g);
  return { ...g, life: { ...life, world } };
}

function logPlayer(g, text) {
  const life = lifeOf(g);
  return {
    ...g,
    life: {
      ...life,
      log: [...(life.log || []), {
        day: life.day ?? INITIAL_DAY,
        hour: life.hour ?? INITIAL_HOUR,
        text,
      }],
    },
  };
}

function addHistory(world, day, text) {
  return { ...world, history: [...world.history, { day, text }].slice(-HISTORY_LIMIT) };
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function safeRoll(rng) {
  return typeof rng === "function" ? clamp(rng(), ZERO, ONE) : ONE;
}

function findNpc(world, npcId) {
  return world.npcs.find((npc) => npc.id === npcId);
}

function updateNpc(world, npcId, update) {
  return {
    ...world,
    npcs: world.npcs.map((npc) => npc.id === npcId ? update(npc) : npc),
  };
}

function locationAt(npc, day, hour) {
  if (!npc?.resident || !npc?.alive) return "away";
  const weekday = ((day - ONE) % SEVEN + SEVEN) % SEVEN;
  const match = npc.schedule.find((shift) => shift.days.includes(weekday) && hour >= shift.start && hour < shift.end);
  return match?.place || "home";
}

function recordWorldEvent(world, day, text) {
  return addHistory(world, day, text);
}

function breakPromises(world, day) {
  let next = world;
  for (const npc of world.npcs) {
    const memories = npc.memories || [];
    const hasBroken = memories.some((memory) => memory.type === "promise" &&
      !memory.fulfilled && !memory.broken && memory.deadline != null && day > memory.deadline);
    if (!hasBroken) continue;
    const updatedMemories = memories.map((memory) => memory.type === "promise" &&
      !memory.fulfilled && !memory.broken && memory.deadline != null && day > memory.deadline
      ? { ...memory, broken: true }
      : memory);
    next = updateNpc(next, npc.id, (current) => ({ ...current, memories: updatedMemories }));
    next = recordWorldEvent(next, day, `${npc.name} remembered a promise that was not kept.`);
  }
  return next;
}

function updateDailyNpc(npc, day, rng) {
  if (!npc.resident || !npc.alive) return npc;
  const cash = npc.money.cash + (npc.money.weeklyIncome - npc.money.weeklyCosts) / DAILY_INCOME_DIVISOR;
  const hunger = clamp(npc.needs.hunger + DAILY_HUNGER, NEED_MIN, NEED_MAX);
  const rest = clamp(npc.needs.rest + DAILY_REST, NEED_MIN, NEED_MAX);
  let health = npc.needs.health;
  let illness = npc.needs.illness;
  let mood = clamp(npc.mood + (safeRoll(rng) - HALF) * MOOD_SWING, MOOD_MIN, MOOD_MAX);
  let accidents = npc.needs.accidents;
  if (illness) {
    health = clamp(health - ILLNESS_HEALTH_LOSS, HEALTH_MIN, HEALTH_MAX);
    mood = clamp(mood - ILLNESS_MOOD_LOSS, MOOD_MIN, MOOD_MAX);
    if (safeRoll(rng) < RECOVERY_CHANCE) illness = false;
  } else if (safeRoll(rng) < ILLNESS_CHANCE) {
    illness = true;
  }
  if (safeRoll(rng) < ACCIDENT_CHANCE) {
    health = clamp(health - ACCIDENT_HEALTH_LOSS, HEALTH_MIN, HEALTH_MAX);
    mood = clamp(mood - ILLNESS_MOOD_LOSS, MOOD_MIN, MOOD_MAX);
    accidents += ONE;
  }
  return {
    ...npc,
    money: { ...npc.money, cash },
    needs: { ...npc.needs, hunger, rest, health, illness, accidents },
    mood,
    age: npc.age + (day % DAYS_PER_YEAR === ZERO ? ONE : ZERO),
  };
}

function yearlyChanges(world, day, rng) {
  if (day % DAYS_PER_YEAR !== ZERO) return world;
  let next = world;
  for (const npc of world.npcs) {
    if (!npc.resident || !npc.alive) continue;
    let updated = findNpc(next, npc.id);
    let stage = { ...updated.lifeStage };
    const addStage = (key, chance, text) => {
      if (stage[key] || safeRoll(rng) >= chance) return;
      stage = { ...stage, [key]: true };
      next = recordWorldEvent(next, day, `${updated.name} ${text}.`);
    };
    if (updated.age >= GRADUATION_AGE) addStage("graduated", GRADUATION_CHANCE, "graduated from a training program");
    if (updated.age >= MARRIAGE_AGE) addStage("married", MARRIAGE_CHANCE, "got married");
    if (updated.age >= CHILD_AGE && updated.age < CHILD_AGE_LIMIT && stage.children === ZERO &&
      safeRoll(rng) < CHILD_CHANCE) {
      stage = { ...stage, children: ONE };
      next = recordWorldEvent(next, day, `${updated.name} welcomed a child.`);
    }
    if (!updated.lifeStage.retired && safeRoll(rng) < CAREER_CHANGE_CHANCE) {
      const oldJob = updated.job;
      updated = { ...updated, job: `new role in ${updated.job}` };
      next = recordWorldEvent(next, day, `${updated.name} changed careers from ${oldJob}.`);
    }
    if (updated.age >= RETIREMENT_AGE) addStage("retired", RETIREMENT_CHANCE, "retired");
    if (updated.age >= ELDER_AGE && safeRoll(rng) < ELDER_DEATH_CHANCE) {
      updated = { ...updated, alive: false, resident: false };
      next = recordWorldEvent(next, day, `${updated.name}'s funeral brought neighbors together.`);
      next = recordWorldEvent(next, day, `A memorial entry was added for ${updated.name}.`);
    }
    updated = { ...updated, lifeStage: stage };
    next = updateNpc(next, npc.id, () => updated);
  }
  return next;
}

function incrementVisit(world, placeId) {
  const visits = world.playerVisits[placeId] || ZERO;
  return {
    ...world,
    playerVisits: { ...world.playerVisits, [placeId]: visits + ONE },
  };
}

function interaction(g, placeId, rng) {
  const world = worldOf(g);
  const day = lifeOf(g).day ?? INITIAL_DAY;
  const hour = lifeOf(g).hour ?? INITIAL_HOUR;
  const business = world.businesses.find((entry) => entry.placeId === placeId);
  const ownerId = business?.owner;
  const available = world.npcs.filter((npc) => npc.resident && npc.alive &&
    locationAt(npc, day, hour) === placeId);
  const chosen = available.length
    ? available[Math.floor(safeRoll(rng) * available.length)]
    : findNpc(world, ownerId);
  let nextWorld = incrementVisit(world, placeId);
  if (chosen) {
    const memory = {
      type: "conversation",
      day,
      weight: ZERO,
      text: "Shared a conversation.",
    };
    nextWorld = updateNpc(nextWorld, chosen.id, (npc) => ({
      ...npc,
      memories: [...npc.memories, memory].slice(-MEMORY_LIMIT),
    }));
  }
  let next = installWorld(g, nextWorld);
  const line = chosen ? dialogue(next, chosen.id, rng) : "The place is quiet today.";
  return logPlayer(next, line);
}

export function whereIs(g, npcId, day = worldOf(g).day ?? INITIAL_DAY, hour = lifeOf(g).hour ?? INITIAL_HOUR) {
  return locationAt(findNpc(worldOf(g), npcId), day, hour);
}

export function remember(g, npcId, entry = {}) {
  const world = worldOf(g);
  const npc = findNpc(world, npcId);
  if (!npc) return g;
  const day = entry.day ?? lifeOf(g).day ?? INITIAL_DAY;
  const defaultWeight = entry.type === "favor" ? FAVOR_WEIGHT :
    entry.type === "promise" ? PROMISE_WEIGHT : ZERO;
  const memory = {
    type: entry.type || "conversation",
    day,
    weight: clamp(entry.weight ?? defaultWeight, -MEMORY_WEIGHT_LIMIT, MEMORY_WEIGHT_LIMIT),
    text: entry.text || "",
    ...(entry.deadline == null ? {} : { deadline: entry.deadline }),
    ...(entry.fulfilled ? { fulfilled: true } : {}),
  };
  const updated = updateNpc(world, npcId, (current) => ({
    ...current,
    memories: [...current.memories, memory].slice(-MEMORY_LIMIT),
  }));
  return installWorld(g, updated);
}

export function opinionOf(g, npcId) {
  const world = worldOf(g);
  const npc = findNpc(world, npcId);
  if (!npc) return ZERO;
  const day = lifeOf(g).day ?? INITIAL_DAY;
  const memoryOpinion = (npc.memories || []).reduce((total, memory) => {
    if (memory.type === "promise" && memory.broken) return total + PROMISE_BROKEN_WEIGHT;
    const remaining = clamp(ONE - (day - memory.day) / MEMORY_DECAY_DAYS, ZERO, ONE);
    return total + memory.weight * remaining;
  }, ZERO);
  const rumorOpinion = world.rumors.filter((rumor) => rumor.recipient === npcId && rumor.day <= day)
    .reduce((total, rumor) => {
      const remaining = clamp(ONE - (day - rumor.day) / MEMORY_DECAY_DAYS, ZERO, ONE);
      return total + rumor.weight * remaining;
    }, ZERO);
  const relationshipOpinion = g?.relationships?.[npcId]?.friendship || ZERO;
  return clamp(memoryOpinion + rumorOpinion + relationshipOpinion, MIN_OPINION, MAX_OPINION);
}

export function graphOf(g) {
  return worldOf(g).graph.map((edge) => ({ ...edge }));
}

export function rumorSpread(g, fromNpc, fact, rng = Math.random) {
  const world = worldOf(g);
  const graph = world.graph;
  const pending = [{ id: fromNpc, weight: FACT_WEIGHT }];
  const strongest = new Map([[fromNpc, FACT_WEIGHT]]);
  while (pending.length) {
    const current = pending.shift();
    for (const edge of graph.filter((item) => item.from === current.id || item.to === current.id)) {
      const recipient = edge.from === current.id ? edge.to : edge.from;
      const weight = current.weight * edge.strength * (RUMOR_DECAY + safeRoll(rng) * RUMOR_VARIANCE);
      if (weight < RUMOR_MIN_WEIGHT || weight <= (strongest.get(recipient) ?? ZERO)) continue;
      strongest.set(recipient, weight);
      pending.push({ id: recipient, weight });
    }
  }
  const day = lifeOf(g).day ?? INITIAL_DAY;
  const rumors = [...world.rumors];
  for (const [recipient, weight] of strongest) {
    if (recipient === fromNpc) continue;
    rumors.push({ from: fromNpc, recipient, fact, weight, day });
  }
  return installWorld(g, { ...world, rumors });
}

function opinionPhrase(score) {
  if (score >= HIGH_OPINION) return "glad to see you";
  if (score <= LOW_OPINION) return "still disappointed";
  return "taking things one day at a time";
}

export function dialogue(g, npcId, rng = Math.random) {
  const world = worldOf(g);
  const npc = findNpc(world, npcId);
  if (!npc) return "You do not recognize anyone here.";
  if (!npc.alive) return `${npc.name}'s neighbors still share stories about them.`;
  const templates = [];
  if (npc.needs.illness) templates.push(`${npc.name} says they have been under the weather and are taking it slowly.`);
  if (npc.money.cash < LOW_CASH) templates.push(`${npc.name} says money has been tight lately.`);
  if (npc.lifeStage.retired) templates.push(`${npc.name} talks about retirement and keeping a steady routine.`);
  if (npc.lifeStage.children > ZERO) templates.push(`${npc.name} tells you a little about family life.`);
  if (npc.lifeStage.married) templates.push(`${npc.name} mentions making plans with their spouse.`);
  const visits = Object.values(world.playerVisits).reduce((total, count) => total + count, ZERO);
  if (visits > ZERO) templates.push(`${npc.name} recognizes you from around town.`);
  const lastMemory = npc.memories.at(-ONE);
  if (npc.needs.hunger >= LOW_NEED_DIALOGUE || npc.needs.rest >= LOW_NEED_DIALOGUE) {
    templates.push(`${npc.name} looks tired and says it has been a long week.`);
  }
  if (npc.needs.health < NPC_INITIAL_NEED * TWO) {
    templates.push(`${npc.name} is taking things slowly while recovering.`);
  }
  if (npc.needs.accidents > ZERO) templates.push(`${npc.name} mentions recovering from a recent mishap.`);
  if (lastMemory?.type === "promise" && lastMemory.broken) {
    templates.push(`${npc.name} remembers that you did not keep your promise.`);
  } else if (lastMemory?.type === "favor") {
    templates.push(`${npc.name} remembers the favor you did.`);
  }
  if (lastMemory?.text && lastMemory.type !== "conversation") {
    templates.push(`${npc.name} remembers: ${lastMemory.text}`);
  }
  if (lastMemory?.text && lastMemory.type === "conversation") {
    templates.push(`${npc.name} remembers you shared a conversation.`);
  }
  const latestRumor = world.rumors.filter((rumor) => rumor.recipient === npcId).at(-ONE);
  if (latestRumor) {
    const source = findNpc(world, latestRumor.from);
    templates.push(`${npc.name} heard from ${source?.name || "a neighbor"} that ${latestRumor.fact}`);
  }
  if (npc.ambitions.length) templates.push(`${npc.name} hopes to ${npc.ambitions[ZERO].toLowerCase()}.`);
  templates.push(`${npc.name} is ${opinionPhrase(opinionOf(g, npcId))} and says ${npc.problem.toLowerCase()}`);
  const index = Math.floor(safeRoll(rng) * templates.length);
  return templates[index];
}

export function history(g) {
  return worldOf(g).history.map((event) => ({ ...event }));
}

export function placeOpen(g, id) {
  const business = worldOf(g).businesses.find((entry) => entry.placeId === id || entry.id === id);
  return business ? Boolean(business.open) : true;
}

function dailyHook(g, rng = Math.random) {
  const day = lifeOf(g).day ?? INITIAL_DAY;
  let world = worldOf(g);
  const previousEvents = new Set(world.history);
  world = { ...world, day, npcs: world.npcs.map((npc) => updateDailyNpc(npc, day, rng)) };
  world = breakPromises(world, day);
  world = yearlyChanges(world, day, rng);
  let next = installWorld(g, world);
  for (const event of world.history) {
    if (!previousEvents.has(event)) next = logPlayer(next, event.text);
  }
  return next;
}

function weeklyHook(g, rng = Math.random) {
  const day = lifeOf(g).day ?? INITIAL_DAY;
  let world = worldOf(g);
  const previousBusinesses = world.businesses;
  const businesses = previousBusinesses.map((business) => {
    const owner = findNpc(world, business.owner);
    const downturn = safeRoll(rng) < BUSINESS_DOWNTURN_CHANCE;
    const reserve = Math.max(ZERO, (business.reserve ?? STARTING_CASH) +
      (downturn ? -BUSINESS_DOWNTURN_LOSS : BUSINESS_WEEKLY_SURPLUS));
    const strain = !owner || owner.money.cash < LOW_CASH || reserve < BUSINESS_REOPEN_RESERVE;
    const health = clamp(business.health + (strain ? -BUSINESS_WEEKLY_STRAIN : BUSINESS_WEEKLY_RECOVERY),
      BUSINESS_CLOSE_AT, BUSINESS_MAX);
    const reopening = !business.open && reserve >= BUSINESS_REOPEN_RESERVE &&
      owner?.money.cash >= BUSINESS_REOPEN_RESERVE && safeRoll(rng) < BUSINESS_REOPEN_CHANCE;
    const open = reopening || (business.open && health > BUSINESS_CLOSE_AT);
    return { ...business, reserve, health: reopening ? Math.max(BUSINESS_WEEKLY_RECOVERY, health) : health, open };
  });
  world = { ...world, day, week: Math.floor((day - ONE) / SEVEN) + ONE, businesses };
  for (const business of businesses) {
    const previous = previousBusinesses.find((entry) => entry.id === business.id);
    if (previous?.open && !business.open) {
      world = recordWorldEvent(world, day, `${business.name} closed after its finances became unsustainable.`);
    }
    if (!previous?.open && business.open) {
      world = recordWorldEvent(world, day, `${business.name} reopened after its finances improved.`);
    }
  }
  const residents = world.npcs.filter((npc) => npc.resident && npc.alive);
  if (residents.length > MOVE_OUT_MIN_RESIDENTS && safeRoll(rng) < MOVE_OUT_CHANCE) {
    const candidate = residents[Math.floor(safeRoll(rng) * residents.length)];
    world = updateNpc(world, candidate.id, (npc) => ({ ...npc, resident: false }));
    world = recordWorldEvent(world, day, `${candidate.name} moved away from Northwood.`);
  }
  if (world.arrivals < MOVERS.length && safeRoll(rng) < MOVE_IN_CHANCE) {
    const mover = makeNpc(MOVERS[world.arrivals]);
    world = { ...world, npcs: [...world.npcs, mover], arrivals: world.arrivals + ONE };
    world = recordWorldEvent(world, day, `${mover.name} moved to Northwood.`);
  }
  world = { ...world, population: world.npcs.filter((npc) => npc.resident && npc.alive).length };
  return installWorld(g, world);
}

const locations = {
  bakery: {
    name: "Mara's Bakery",
    hours: [SIX, EIGHTEEN],
    blurb: "A neighborhood bakery balancing regular customers and rising ingredient costs.",
    access: (g) => placeOpen(g, "bakery") ? null : "The bakery is closed.",
  },
  market: {
    name: "Beacon Street Grocery",
    hours: [SEVEN, TWENTY_TWO],
    blurb: "A local grocery with familiar faces and a careful eye on prices.",
    access: (g) => placeOpen(g, "market") ? null : "The market is closed.",
  },
  garage: {
    name: "Ortiz Repair",
    hours: [EIGHT, EIGHTEEN],
    blurb: "A small repair shop trying to keep work steady through a slow season.",
    access: (g) => placeOpen(g, "garage") ? null : "The repair shop is closed.",
  },
  clinic: {
    name: "Northwood Family Clinic",
    hours: [EIGHT, TWENTY],
    blurb: "A busy community clinic with limited appointment slots.",
    access: (g) => placeOpen(g, "clinic") ? null : "The clinic is closed.",
  },
  townhall: {
    name: "Northwood Town Hall",
    hours: [NINE, SEVENTEEN],
    blurb: "Public counters, local meetings, and a steady stream of small-town concerns.",
    access: (g) => placeOpen(g, "townhall") ? null : "Town Hall is closed.",
  },
  cafe: {
    name: "Patel's Cafe",
    hours: [SEVEN, TWENTY],
    blurb: "A cafe where residents catch up between shifts and errands.",
    access: (g) => placeOpen(g, "cafe") ? null : "The cafe is closed.",
  },
};

const geo = {
  bakery: { x: 2.1, y: -0.4, district: DISTRICTS.downtown }, // Map coordinates: no anchor.
  market: { x: 1.2, y: -1.1, district: DISTRICTS.downtown }, // Map coordinates: no anchor.
  garage: { x: 4.8, y: 0.3, district: DISTRICTS.industrial }, // Map coordinates: no anchor.
  clinic: { x: -0.2, y: 2.1, district: DISTRICTS.riverside }, // Map coordinates: no anchor.
  townhall: { x: 2.8, y: 0.6, district: DISTRICTS.downtown }, // Map coordinates: no anchor.
  cafe: { x: 1.8, y: -0.2, district: DISTRICTS.downtown }, // Map coordinates: no anchor.
};

const activities = [
  { id: "visit_bakery", at: ["bakery"], name: "Talk with the bakery crew", hours: HALF, effects: { mood: ONE }, desc: "Catch up with the people keeping the bakery going.", block: (g) => placeOpen(g, "bakery") ? null : "The bakery is closed.", run: (g, rng) => interaction(g, "bakery", rng) },
  { id: "visit_market", at: ["market"], name: "Check in at the market", hours: HALF, effects: { mood: ONE }, desc: "Ask how the market is handling the week.", block: (g) => placeOpen(g, "market") ? null : "The market is closed.", run: (g, rng) => interaction(g, "market", rng) },
  { id: "visit_garage", at: ["garage"], name: "Stop by the repair shop", hours: HALF, effects: { mood: ONE }, desc: "Hear what work has been coming through the shop.", block: (g) => placeOpen(g, "garage") ? null : "The repair shop is closed.", run: (g, rng) => interaction(g, "garage", rng) },
  { id: "visit_clinic", at: ["clinic"], name: "Visit the clinic lobby", hours: HALF, effects: { mood: ONE }, desc: "Say hello to the clinic staff between appointments.", block: (g) => placeOpen(g, "clinic") ? null : "The clinic is closed.", run: (g, rng) => interaction(g, "clinic", rng) },
  { id: "visit_townhall", at: ["townhall"], name: "Ask about town plans", hours: HALF, effects: { mood: ONE }, desc: "Hear what local projects are moving forward.", block: (g) => placeOpen(g, "townhall") ? null : "Town Hall is closed.", run: (g, rng) => interaction(g, "townhall", rng) },
  { id: "visit_cafe", at: ["cafe"], name: "Talk over a coffee", hours: HALF, effects: { money: -CAFE_PRICE, mood: TWO }, desc: "Make time for a conversation at the neighborhood cafe.", block: (g) => placeOpen(g, "cafe") ? null : "The cafe is closed.", run: (g, rng) => interaction(g, "cafe", rng) },
];

const status = () => {
  return [
  ];
};

const hooks = {
  day: dailyHook,
  week: weeklyHook,
};

export default {
  id: "world",
  locations,
  geo,
  activities,
  jobs: {},
  events: [],
  hooks,
  status,
  panels: {},
};
