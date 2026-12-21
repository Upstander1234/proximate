# Life-sim content packs

Each file in this folder (except `index.js`) is one content pack for Zero-To-Hero's open week. `life.js` merges every
pack listed in `index.js` into its own tables, so a pack never edits `life.js`, `LifeHub.jsx` or `App.jsx`.

A pack's default export:

```js
export default {
  id: "nightlife",
  // New places. Same shape as life.js LOCATIONS minus `travel` (trip time comes from transport.js GEO, so also
  // export `geo: { placeId: { x, y, district } }` for every new place, km on the town map, districts:
  // campus | downtown | riverside | eastside | industrial).
  locations: { club: { name, hours: [open, close], blurb, access: (g) => null | "reason it is hidden" } },
  geo: { club: { x: 2.3, y: -1.0, district: "downtown" } },
  // Same shape as life.js ACTIVITIES ({ id, at:[placeIds], name, hours, needs, effects, days, from, social,
  // reputation, desc, cooldownDays, substance }) plus two optional functions:
  //   block(g) -> null | reason      extra condition, checked after life.js's own blockedReason
  //   run(g, rng) -> g               custom result, applied AFTER the clock moved and `effects` landed
  activities: [],
  jobs: {},            // same shape as life.js JOBS; set `ems: false` for non-EMS work
  events: [],          // story events built with E() from ../events/dsl.js
  // Hooks: pure functions g -> g, called by life.js. Each must tolerate missing state (old saves).
  hooks: {
    hour(g, rng) {},          // after every in-game hour passes (awake or asleep; check g.life.hour)
    day(g, rng) {},           // once at each midnight
    week(g, rng) {},          // Sunday night, after rent
    callDone(g, info, rng) {},// after any call the player ran: info = { scen, source: "shift"|"bystander", jobId, correct, died }
    shiftDone(g, jobId, rng) {}, // after any shift is paid
  },
  status(g) { return []; },   // HUD chips: [{ label, tone: "good" | "warn" | "bad" }]
  panels: {},                 // optional: { panelId: ReactComponent({ g, set, onClose }) } opened by an activity with `panel: "panelId"`
};
```

Rules:
- State lives under `g.life.<packId>` and defaults safely when missing. Pure functions: never mutate input.
- Randomness only through the `rng` argument. Player log lines: `g.life.log.push`-style copies of `{ day, hour, text }`.
- Never import `life.js` at module top level for values used at load time (life.js imports the packs, so its
  bindings are not ready yet). Calling life.js functions inside your functions is fine.
- Every field written must be read; every number gets a comment saying where it comes from or "no anchor".
- American English, no em or en dashes in player-facing text, nothing sexual or graphic.
- Each pack has a test `src/scripts/verifyPack_<id>.mjs` (PASS/FAIL lines, `N passed, M failed`, exit 1 on failure).
