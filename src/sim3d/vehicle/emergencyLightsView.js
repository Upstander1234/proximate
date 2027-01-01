// emergencyLightsView.js: the Babylon side of the roof red/blue flashers and the headlights.
// Four shadowless lights (two PointLights, two SpotLights), emissive lenses, two additive beam
// cones and two wet-ground glare discs, all attached to the ambulance model host. The update is
// a few multiplies and enables each light only while it has level, so the frame cost stays small.
import { Color3, Constants, MeshBuilder, PointLight, SpotLight, StandardMaterial, Vector3 } from "@babylonjs/core";
import { emergencyLightLevels, EMERGENCY_LIGHT_RANGE, HEADLIGHT_SPOT_RANGE } from "./emergencyLights.js";

const RED = new Color3(1, 0.12, 0.08);
const BLUE = new Color3(0.12, 0.28, 1);
const WARM = new Color3(1, 0.9, 0.72);
const DIAG = new Color3(0.05, 0.05, 0.05);

// Local model frame: ground y = 0, +z forward. Light bar sits on the module roof; lamps at the nose.
const BAR_Y = 2.55, BAR_Z = 0.55, BAR_X = 0.34;
const LAMP_X = 0.72, LAMP_Y = 0.86, LAMP_Z = 2.94;

function mat(scene, name, color, { emissive = null, alpha = 1, additive = false } = {}) {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = color;
  m.specularColor = DIAG;
  if (emissive) m.emissiveColor = emissive;
  if (alpha < 1) { m.alpha = alpha; m.backFaceCulling = false; }
  if (additive) m.alphaMode = Constants.ALPHA_ADD;
  return m;
}

export function createEmergencyLightsView(scene, host) {
  if (!scene || !host) return null;
  const added = [];
  const meshes = [];
  const materials = [];

  const attach = (mesh) => { mesh.parent = host; mesh.isPickable = false; meshes.push(mesh); added.push(mesh); return mesh; };
  const make = (m) => { materials.push(m); return m; };

  // Roof light bar lenses: a red and a blue lens, lit from their own materials so they read day or night.
  const redMat = make(mat(scene, "pxEmergencyRed", new Color3(0.25, 0.02, 0.02), { emissive: new Color3(0, 0, 0) }));
  const blueMat = make(mat(scene, "pxEmergencyBlue", new Color3(0.02, 0.04, 0.25), { emissive: new Color3(0, 0, 0) }));
  const redLens = attach(MeshBuilder.CreateBox("pxEmergencyRedLens", { width: 0.34, height: 0.14, depth: 0.5 }, scene));
  redLens.position.set(BAR_X, BAR_Y, BAR_Z); redLens.material = redMat;
  const blueLens = attach(MeshBuilder.CreateBox("pxEmergencyBlueLens", { width: 0.34, height: 0.14, depth: 0.5 }, scene));
  blueLens.position.set(-BAR_X, BAR_Y, BAR_Z); blueLens.material = blueMat;

  const redLight = new PointLight("pxEmergencyRedLight", new Vector3(BAR_X, BAR_Y + 0.2, BAR_Z), scene);
  redLight.diffuse = RED.clone(); redLight.specular = RED.clone(); redLight.range = EMERGENCY_LIGHT_RANGE;
  redLight.intensity = 0; redLight.shadowEnabled = false; redLight.setEnabled(false);
  const blueLight = new PointLight("pxEmergencyBlueLight", new Vector3(-BAR_X, BAR_Y + 0.2, BAR_Z), scene);
  blueLight.diffuse = BLUE.clone(); blueLight.specular = BLUE.clone(); blueLight.range = EMERGENCY_LIGHT_RANGE;
  blueLight.intensity = 0; blueLight.shadowEnabled = false; blueLight.setEnabled(false);
  redLight.parent = host; blueLight.parent = host;

  // Headlight lenses and beams.
  const lensMat = make(mat(scene, "pxHeadlightLens", new Color3(0.35, 0.33, 0.28), { emissive: new Color3(0, 0, 0) }));
  const spots = [];
  const cones = [];
  const glares = [];
  for (const side of [-1, 1]) {
    const lens = attach(MeshBuilder.CreateBox(`pxHeadlightLens${side}`, { width: 0.26, height: 0.16, depth: 0.05 }, scene));
    lens.position.set(side * LAMP_X, LAMP_Y, LAMP_Z); lens.material = lensMat;

    const spot = new SpotLight(`pxHeadlightSpot${side}`, new Vector3(side * LAMP_X, LAMP_Y, LAMP_Z), new Vector3(0, -0.06, 1), 0.55, 2, scene);
    spot.diffuse = WARM.clone(); spot.specular = WARM.clone(); spot.range = HEADLIGHT_SPOT_RANGE;
    spot.intensity = 0; spot.shadowEnabled = false; spot.parent = host; spot.setEnabled(false);
    spots.push(spot);

    const beamMat = make(mat(scene, `pxHeadlightBeam${side}`, DIAG, { emissive: WARM.clone(), alpha: 0, additive: true }));
    const beam = attach(MeshBuilder.CreateCylinder(`pxHeadlightBeam${side}`, { diameterTop: 2.4, diameterBottom: 0.12, height: 10, tessellation: 16 }, scene));
    beam.position.set(side * LAMP_X, LAMP_Y - 0.25, LAMP_Z + 5);
    beam.rotation.x = Math.PI / 2;
    beam.material = beamMat;
    beam.isVisible = false;
    cones.push({ mesh: beam, material: beamMat });

    const glareMat = make(mat(scene, `pxHeadlightGlare${side}`, DIAG, { emissive: WARM.clone(), alpha: 0, additive: true }));
    const glare = attach(MeshBuilder.CreateGround(`pxHeadlightGlare${side}`, { width: 1.5, height: 4.4, subdivisions: 1 }, scene));
    glare.position.set(side * LAMP_X, 0.035, 4.4);
    glare.material = glareMat;
    glare.isVisible = false;
    glares.push({ mesh: glare, material: glareMat });
  }

  function update({ t = 0, lightsOn = false, darkness = 0, conditions = null } = {}) {
    const lv = emergencyLightLevels({ t, lightsOn, darkness, conditions: conditions || {} });
    if (lv.red > 0.02) { redLight.intensity = lv.emergencyIntensity.red; redLight.setEnabled(true); }
    else { redLight.intensity = 0; redLight.setEnabled(false); }
    if (lv.blue > 0.02) { blueLight.intensity = lv.emergencyIntensity.blue; blueLight.setEnabled(true); }
    else { blueLight.intensity = 0; blueLight.setEnabled(false); }
    redMat.emissiveColor.set(lv.red * 1.0, lv.red * 0.12, lv.red * 0.08);
    blueMat.emissiveColor.set(lv.blue * 0.12, lv.blue * 0.28, lv.blue * 1.0);

    const headOn = lv.headlightsOn;
    lensMat.emissiveColor.set(lv.headlight * 0.95, lv.headlight * 0.86, lv.headlight * 0.66);
    for (const spot of spots) {
      spot.intensity = lv.spotIntensity;
      spot.setEnabled(headOn && lv.spotIntensity > 0.01);
    }
    for (const c of cones) {
      c.material.alpha = lv.beamAlpha;
      c.mesh.isVisible = lv.beamAlpha > 0.004;
    }
    for (const g of glares) {
      g.material.alpha = lv.glareAlpha;
      g.mesh.isVisible = lv.glareAlpha > 0.004;
    }
  }

  function dispose() {
    for (const m of meshes) { try { m.dispose(); } catch { /* already gone */ } }
    for (const m of materials) { try { m.dispose(); } catch { /* already gone */ } }
    for (const l of [redLight, blueLight, ...spots]) { try { l.dispose(); } catch { /* already gone */ } }
  }

  update();
  return { update, dispose, lights: { redLight, blueLight, spots } };
}
