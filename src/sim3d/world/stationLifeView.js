// stationLifeView.js: the Babylon side of the station's quiet life. Two ceiling lamps in the day
// room and the bunk room light up when a service tone hits the station. A meal left on the day
// room table is drawn on the table and changes colour as it cools. The rules are in
// shift/stationLife.js; this only draws and lights them.
import { Color3, MeshBuilder, PointLight, StandardMaterial, Vector3 } from "@babylonjs/core";
import { WARM_2700K } from "../render/interiorLight.js";
import { foodStage } from "../shift/stationLife.js";

const DAY_LUX = 130, BUNK_LUX = 70;       // [A] station rooms want about the same as a home room
const LUX_PER_INTENSITY = 55;             // matches render/interiorLight.js
const FIXTURE_H = 2.5;
const FOOD_COLORS = { hot: "#D98B4A", cooling: "#9C7A5C", cold: "#7C858A" };

export function createStationLifeView(scene, home, life) {
  const { X, Z } = home.local;
  const q = X - 8;
  const lamps = [];
  const flat = (name, hex, glow = 0.1) => {
    const m = new StandardMaterial(name, scene);
    m.diffuseColor = Color3.FromHexString(hex);
    m.emissiveColor = m.diffuseColor.scale(glow);
    m.specularColor = new Color3(0.04, 0.04, 0.04);
    return m;
  };
  const addLamp = (id, lx, lz, lux, range) => {
    const w = home.toW(lx, lz);
    const light = new PointLight(`stationLight_${id}`, new Vector3(w.x, FIXTURE_H, w.y), scene);
    light.diffuse = new Color3(WARM_2700K.r, WARM_2700K.g, WARM_2700K.b);
    light.specular = new Color3(0.25, 0.2, 0.15);
    light.range = range;
    light.intensity = 0;
    light.setEnabled(false);
    const fixture = MeshBuilder.CreateBox(`stationFixture_${id}`, { width: 0.85, height: 0.05, depth: 0.45 }, scene);
    fixture.position.set(w.x, 2.58, w.y);
    fixture.isPickable = false;
    const mat = new StandardMaterial(`stationFixtureMat_${id}`, scene);
    mat.diffuseColor = Color3.FromHexString("#D8D4C8");
    mat.emissiveColor = Color3.Black();
    fixture.material = mat;
    lamps.push({ light, fixture, mat, lux, want: 0, have: 0 });
  };
  addLamp("dayRoom", q + 4, 4, DAY_LUX, 11);
  addLamp("bunks", X - 4, -Z / 2, BUNK_LUX, 9);

  // The meal on the day room table, drawn only while one has been left out.
  const table = home.toW(q + 3.5, 9);
  const plateMat = flat("stationPlate", "#E8E4D8");
  const mealMat = flat("stationMeal", FOOD_COLORS.hot, 0.22);
  const plate = MeshBuilder.CreateCylinder("stationMealPlate", { diameter: 0.34, height: 0.025, tessellation: 16 }, scene);
  plate.position.set(table.x, 0.765, table.y); plate.material = plateMat; plate.isPickable = false;
  const meal = MeshBuilder.CreateBox("stationMeal", { width: 0.24, height: 0.07, depth: 0.19 }, scene);
  meal.position.set(table.x, 0.81, table.y); meal.material = mealMat; meal.isPickable = false;
  plate.setEnabled(false); meal.setEnabled(false);

  let lastStage = null;
  function update(dt, now) {
    const state = life.state;
    const want = state.lights ? 1 : 0;
    const step = Math.max(0, dt) / 0.08;
    for (const l of lamps) {
      if (l.have !== want) {
        l.have += Math.max(-step, Math.min(step, want - l.have));
        l.light.intensity = (l.lux / LUX_PER_INTENSITY) * l.have;
        l.light.setEnabled(l.have > 0);
      }
      l.mat.emissiveColor.set(l.have * 0.85, l.have * 0.72, l.have * 0.5);
    }
    const stage = foodStage(state.food?.placedAt, now);
    if (stage !== lastStage) {
      lastStage = stage;
      const shown = !!stage;
      plate.setEnabled(shown); meal.setEnabled(shown);
      if (shown) {
        const c = Color3.FromHexString(FOOD_COLORS[stage]);
        mealMat.diffuseColor.copyFrom(c);
        mealMat.emissiveColor.copyFrom(c.scale(stage === "hot" ? 0.28 : stage === "cooling" ? 0.12 : 0.04));
      }
    }
  }

  return {
    update,
    dispose() {
      for (const l of lamps) { l.light.dispose(); l.fixture.dispose(); l.mat.dispose(); }
      plate.dispose(); meal.dispose(); plateMat.dispose(); mealMat.dispose();
    },
  };
}
