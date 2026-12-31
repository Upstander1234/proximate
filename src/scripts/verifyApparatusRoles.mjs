// verifyApparatusRoles.mjs: apparatus roles per kind (src/dispatch/fireground/roles.js): role,
// crew seats, capacity and the jobs each kind can do on a scene. Pure data checks.
// node src/scripts/verifyApparatusRoles.mjs
import { APPARATUS, GAL_TO_L } from "../dispatch/fireground/apparatus.js";
import { APPARATUS_ROLES, ROLE_ALIASES, roleForKind, resolveKind, hasRole, isPumpingKind, capacityText } from "../dispatch/fireground/roles.js";
import { KINDS } from "../fleet.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

// 1. Every role named in the wishlist has a role entry: engine, ladder, rescue, brush, tender, hazmat.
{
  const wanted = ["engine", "ladder", "rescue", "brush", "tender", "hazmat"];
  check("every listed apparatus kind resolves to a role", wanted.every((k) => hasRole(k)), wanted.filter((k) => !hasRole(k)).join(","));
  check("the map keys are the UNIT_KINDS keys: engine, truck, rescue, brush, waterTender, hazmat",
    ["engine", "truck", "rescue", "brush", "waterTender", "hazmat"].every((k) => APPARATUS_ROLES[k]));
  check("ladder maps to the truck kind and tender to the water tender kind", ROLE_ALIASES.ladder === "truck" && ROLE_ALIASES.tender === "waterTender" && resolveKind("ladder") === "truck" && resolveKind("tender") === "waterTender");
  check("the ladder truck's role is named Ladder", roleForKind("truck").role === "Ladder" && roleForKind("ladder").role === "Ladder");
  check("the water tender's role is named Tender", roleForKind("waterTender").role === "Tender" && roleForKind("tender").role === "Tender");
  check("every role has a role name, seats, capacity and a job list", Object.values(APPARATUS_ROLES).every((r) => r.role && Number.isInteger(r.seats) && r.seats > 0 && r.capacity && typeof r.capacity === "object" && r.jobs.length > 0 && r.jobs.every((j) => typeof j === "string" && j.length > 0)));
  check("no two roles share a role name", new Set(Object.values(APPARATUS_ROLES).map((r) => r.role)).size === Object.values(APPARATUS_ROLES).length);
}

// 2. Seats match the crew generator's vehicle seats where fleet.js defines the kind.
{
  check("engine seats 4, matching the fleet engine", APPARATUS_ROLES.engine.seats === KINDS.engine.vehicle.normalSeats);
  check("ladder (truck) seats 4, matching the fleet ladder truck", APPARATUS_ROLES.truck.seats === KINDS.ladder.vehicle.normalSeats);
  check("rescue seats 4, matching the fleet rescue truck", APPARATUS_ROLES.rescue.seats === KINDS.rescue.vehicle.normalSeats);
  check("brush, tender and hazmat have room for a working crew", APPARATUS_ROLES.brush.seats >= 2 && APPARATUS_ROLES.waterTender.seats >= 2 && APPARATUS_ROLES.hazmat.seats >= 2);
}

// 3. Capacity and jobs make each kind useful for its own work.
{
  check("engine carries tank water and enough hose for handlines", APPARATUS_ROLES.engine.capacity.waterL === APPARATUS.engine.tankL && APPARATUS_ROLES.engine.capacity.hoseM > 0 && APPARATUS_ROLES.engine.jobs.includes("fire attack"));
  check("ladder carries an aerial and the job to raise it", APPARATUS_ROLES.truck.capacity.aerialM > 0 && APPARATUS_ROLES.truck.jobs.includes("ladder raise") && APPARATUS_ROLES.truck.jobs.includes("aerial rescue"));
  check("rescue carries rope and extrication but no water tank", APPARATUS_ROLES.rescue.capacity.ropeM > 0 && !APPARATUS_ROLES.rescue.capacity.waterL && APPARATUS_ROLES.rescue.jobs.includes("extrication"));
  check("brush carries less water than an engine and fights wildland fire", APPARATUS_ROLES.brush.capacity.waterL > 0 && APPARATUS_ROLES.brush.capacity.waterL < APPARATUS_ROLES.engine.capacity.waterL && APPARATUS_ROLES.brush.jobs.includes("wildland fire"));
  check("tender carries more water than an engine for water shuttles", APPARATUS_ROLES.waterTender.capacity.waterL > APPARATUS_ROLES.engine.capacity.waterL && APPARATUS_ROLES.waterTender.jobs.includes("water shuttle"));
  check("tender capacity is 2000 gal", APPARATUS_ROLES.waterTender.capacity.waterL === 2000 * GAL_TO_L);
  check("hazmat carries suits and air, and the job is hazmat entry", APPARATUS_ROLES.hazmat.capacity.suits >= 2 && APPARATUS_ROLES.hazmat.capacity.airMinutes > 0 && APPARATUS_ROLES.hazmat.jobs.includes("hazmat entry"));
  check("only pumping kinds are marked as pumping", isPumpingKind("engine") && isPumpingKind("truck") && isPumpingKind("brush") && isPumpingKind("waterTender") && isPumpingKind("arff") && !isPumpingKind("rescue") && !isPumpingKind("hazmat"));
  check("the pumping apparatus table still holds only the kinds it held before", Object.keys(APPARATUS).every((k) => ["engine", "truck", "brush", "arff"].includes(k)) && !APPARATUS.rescue && !APPARATUS.hazmat && !APPARATUS.waterTender);
  check("capacity text names the water and the pump", /gal water/.test(capacityText("engine")) && /gpm pump/.test(capacityText("engine")) && /aerial/.test(capacityText("truck")) && /suits/.test(capacityText("hazmat")));
}

// 4. Non-apparatus kinds stay out: rescue boat and campus carts are not roles.
{
  check("an ambulance has no apparatus role", !hasRole("ambALS") && roleForKind("ambALS") === null);
  check("a police patrol car has no apparatus role", !hasRole("patrol") && roleForKind("patrol") === null);
  check("a lifeguard truck and a campus QRV have no apparatus role", !hasRole("lifeguardTruck") && !hasRole("qrv"));
  check("an unknown kind resolves to no role and empty capacity text", roleForKind("submarine") === null && capacityText("submarine") === "");
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
