// readiness.js: the station readiness board (wishlist W168): what the crew signed on as, the unit
// they ride and whether the bags and the truck are stocked for the shift, as plain rows the wall
// board (./readinessBoard.js) draws. Pure text: no Babylon, no DOM, no setup store, so the Node
// check runs it.

/** Row states: stocked, short in the bags (spares on the truck), out, or not counted. */
export const ROW_STATES = ["ok", "low", "out", "off"];

/**
 * The board's content from what the crew signed on with.
 *   input: {
 *     station:  name on the wall under the title,
 *     levelName, rigName, department,
 *     limited:  true when the bags are counted and can run out,
 *     items: [{ name, bags, truck, carried }]  each tracked supply: left in the bags, spares on the
 *                                               truck, and whether this unit carries it at all
 *   }
 * Returns { title, sub, rows: [{ label, value, state }], footer: { text, state }, ready, short }.
 * ready is true when nothing is short in the bags; short lists what to top up or restock.
 */
export function readinessReport({ station = "", levelName = "", rigName = "", department = "", limited = false, items = [], equipment = [], fluids = [], vehicle = [], blockers = [] } = {}) {
  const rows = [
    { label: "Certification", value: levelName, state: "ok" },
    { label: "Unit", value: rigName, state: "ok" },
    { label: "Department", value: department, state: "ok" },
  ];
  const short = [];
  if (!limited) {
    rows.push({ label: "Supplies", value: "Not counted for this shift", state: "off" });
  } else {
    for (const it of items) {
      if (!it.carried) { rows.push({ label: it.name, value: "Not carried on this unit", state: "off" }); continue; }
      const bags = Math.max(0, Math.floor(Number(it.bags) || 0)), truck = Math.max(0, Math.floor(Number(it.truck) || 0));
      const state = bags > 0 ? "ok" : truck > 0 ? "low" : "out";
      const spare = `${truck} ${truck === 1 ? "spare" : "spares"} on the truck`;
      const value = state === "ok" ? `${bags} in bags, ${spare}` : state === "low" ? `0 in bags, ${spare}` : "None left";
      rows.push({ label: it.name, value, state });
      if (state !== "ok") short.push(it.name);
    }
  }
  // The ambulance's extrication equipment (ems/extrication/devices.js) is listed when supplied.
  if (equipment.length) {
    rows.push({ label: "Extrication equipment", value: equipment.map((e) => e.name ?? e).join(", "), state: "ok" });
  }
  // The IV fluid bags, tubing and pressure bag (ems/fluids/devices.js) are listed when supplied.
  if (fluids.length) {
    rows.push({ label: "IV fluids", value: fluids.map((f) => f.name ?? f).join(", "), state: "ok" });
  }
  for (const row of vehicle) rows.push(row);
  const out = rows.some((r) => r.state === "out"), low = rows.some((r) => r.state === "low");
  const footer = blockers.length ? { text: `NOT READY: ${blockers[0]}`, state: "out" }
    : out ? { text: "NOT READY: restock at the supply shelves", state: "out" }
      : low ? { text: "NOT READY: top up the bags from the truck", state: "low" }
        : { text: "READY FOR THE SHIFT", state: "ok" };
  return { title: "NORTHWOOD EMS READINESS", sub: station, rows, footer, ready: footer.state === "ok", short };
}
