// Type III cab fuel and temperature needles: the model has live needle nodes, the
// coolant temperature warms with the engine, and the cab controls turn both needles.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createFuel, burnFuel, fuelFrac, refuel } from "../sim3d/vehicle/fuel.js";
import { createEngineTemp, updateEngineTemp, tempFrac, OPERATING_C } from "../sim3d/vehicle/engineTemp.js";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };

// The model has named live needles (not the static geometry merged into Body).
{
  const b = readFileSync(fileURLToPath(new URL("../../public/models/ambulance_type3.glb", import.meta.url)));
  const jl = b.readUInt32LE(12);
  const j = JSON.parse(b.toString("utf8", 20, 20 + jl));
  const fuel = j.nodes.find((n) => n.name === "FuelNeedle");
  const temp = j.nodes.find((n) => n.name === "TempNeedle");
  ok(!!fuel && !!temp, "the cab model has FuelNeedle and TempNeedle nodes");
  ok(fuel?.mesh === j.nodes.find((n) => n.name === "SpeedoNeedle")?.mesh, "fuel needle uses the live needle mesh");
  ok(temp?.mesh === j.nodes.find((n) => n.name === "SpeedoNeedle")?.mesh, "temperature needle uses the live needle mesh");
  ok(Math.abs((fuel?.translation?.[0] ?? 0) - 0.45) < 1e-4 && Math.abs((fuel?.translation?.[1] ?? 0) - 1.362) < 1e-4, "fuel needle sits at the fuel gauge hub");
  ok(Math.abs((temp?.translation?.[0] ?? 0) - 0.45) < 1e-4 && Math.abs((temp?.translation?.[1] ?? 0) - 1.305) < 1e-4, "temperature needle sits at the temp gauge hub");
}

// Fuel level moves the fuel needle.
{
  const fuel = createFuel({ frac: 1 });
  ok(fuelFrac(fuel) === 1, "full tank reads full");
  burnFuel(fuel, 3600, 60000);
  const half = fuelFrac(fuel);
  ok(half < 1 && half > 0, `fuel needle falls as fuel burns (${half.toFixed(3)})`);
  refuel(fuel, 20);
  ok(fuelFrac(fuel) > half, "refueling raises the fuel needle");
}

// Coolant temperature warms while running, rises under load, and falls when off.
{
  const eng = createEngineTemp();
  ok(tempFrac(eng) === 0, "cold engine sits at the cold end of the gauge");
  for (let i = 0; i < 300; i++) updateEngineTemp(eng, 1, { running: true, load: 0 });
  const warm = tempFrac(eng);
  ok(warm > 0.4 && eng.tempC > 40, `running engine warms the temperature needle (${eng.tempC.toFixed(1)} C)`);
  const cruise = eng.tempC;
  for (let i = 0; i < 120; i++) updateEngineTemp(eng, 1, { running: true, load: 1 });
  ok(eng.tempC > cruise, "heavy load pushes the temperature needle higher");
  ok(eng.tempC >= OPERATING_C * 0.9, "warmed engine stays in its operating range");
  const hot = eng.tempC;
  for (let i = 0; i < 600; i++) updateEngineTemp(eng, 1, { running: false, load: 0 });
  ok(eng.tempC < hot, "engine off cools the temperature needle");
  ok(tempFrac(createEngineTemp({ tempC: 130 })) === 1, "overheating pin sits at the hot end");
}

// The driving view and cab controls are wired to both needles.
{
  const model = readFileSync(fileURLToPath(new URL("../sim3d/vehicle/vehicleModel.js", import.meta.url)), "utf8");
  ok(/FuelNeedle/.test(model) && /TempNeedle/.test(model), "cab controls find both needle nodes");
  ok(/fuelFrac\(veh\.state\.fuel\)/.test(model), "fuel needle is driven by the tank level");
  ok(/tempFrac\(veh\.state\.engineTemp\)/.test(model), "temperature needle is driven by coolant temperature");
  const ray = readFileSync(fileURLToPath(new URL("../sim3d/vehicle/raycastVehicle.js", import.meta.url)), "utf8");
  ok(/engineTemp: createEngineTemp\(\)/.test(ray) && /updateEngineTemp\(state\.engineTemp/.test(ray), "the vehicle steps the coolant temperature");
  const cab = readFileSync(fileURLToPath(new URL("../../tools/blender/ambulance_type3_cab.py", import.meta.url)), "utf8");
  ok(/gauge\("Fuel"[^\n]*live=True\)/.test(cab) && /gauge\("Temp"[^\n]*live=True\)/.test(cab), "the cab builder makes both needles live nodes");
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
