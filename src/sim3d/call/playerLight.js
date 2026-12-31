// playerLight.js: the player's flashlight cone, and a headlamp on the crew. Two SpotLights
// with no shadows; the player's light is off until switched on, and the crew headlamp only
// lights up when it is dark outside. A small lamp housing and lens sit on the partner's head.
import { SpotLight, MeshBuilder, StandardMaterial, Color3, Vector3 } from "@babylonjs/core";
import { FLASH_ANGLE, FLASH_EXPONENT, FLASH_RANGE_M, FLASH_INTENSITY, HEADLAMP_INTENSITY,
  darknessAt, beamStrength, flashlightLux } from "./flashlight.js";

const Z_AXIS = new Vector3(0, 0, 1);

export function createPlayerLight(scene, { hour = 12, date = new Date() } = {}) {
  let on = false;
  const eye = new Vector3();
  const forward = new Vector3(0, 0, 1);
  const tmp = new Vector3();
  const headPos = new Vector3();
  let haveEye = false;

  const light = new SpotLight("flashlight", new Vector3(0, 1, 0), new Vector3(0, 0, 1), FLASH_ANGLE, FLASH_EXPONENT, scene);
  light.diffuse = new Color3(1, 0.95, 0.82);
  light.specular = new Color3(0.25, 0.23, 0.2);
  light.range = FLASH_RANGE_M;
  light.intensity = 0;
  light.setEnabled(false);

  const headLight = new SpotLight("crewHeadlamp", new Vector3(0, 1, 0), new Vector3(0, 0, 1), 0.62, 2, scene);
  headLight.diffuse = new Color3(1, 0.93, 0.78);
  headLight.specular = new Color3(0.2, 0.18, 0.14);
  headLight.range = 16;
  headLight.intensity = 0;
  headLight.setEnabled(false);

  const lampMeshes = [];
  let lensMat = null;

  /** Put the lamp housing on a person's head joint. Returns null when there is no head. */
  function attachHeadlamp(head) {
    if (!head) return null;
    const bandMat = new StandardMaterial("headlamp_band", scene);
    bandMat.diffuseColor = new Color3(0.06, 0.07, 0.08);
    bandMat.specularColor = Color3.Black();
    lensMat = new StandardMaterial("headlamp_lens", scene);
    lensMat.diffuseColor = new Color3(0.2, 0.18, 0.12);
    lensMat.emissiveColor = new Color3(0.7, 0.64, 0.42);
    lensMat.specularColor = Color3.Black();
    lensMat.disableLighting = true;

    const band = MeshBuilder.CreateTorus(`${head.name}_headlamp_band`, { diameter: 0.19, thickness: 0.018, tessellation: 16 }, scene);
    band.parent = head;
    band.position.set(0, 0.065, 0.01);
    band.material = bandMat;
    band.isPickable = false;

    const housing = MeshBuilder.CreateBox(`${head.name}_headlamp_house`, { width: 0.052, height: 0.03, depth: 0.035 }, scene);
    housing.parent = head;
    housing.position.set(0, 0.065, 0.106);
    housing.material = bandMat;
    housing.isPickable = false;

    const lens = MeshBuilder.CreateBox(`${head.name}_headlamp_lens`, { width: 0.038, height: 0.02, depth: 0.012 }, scene);
    lens.parent = head;
    lens.position.set(0, 0.065, 0.127);
    lens.material = lensMat;
    lens.isPickable = false;

    lampMeshes.push(band, housing, lens);
    return { band, housing, lens };
  }

  function update({ camera, hour: h = hour, date: d = date, partnerHead = null, insideVehicle = false } = {}) {
    const dark = darknessAt(h, d);
    if (camera) {
      const m = camera.getWorldMatrix();
      Vector3.TransformNormalToRef(Z_AXIS, m, forward);
      if (forward.lengthSquared() > 1e-6) forward.normalize();
      eye.copyFrom(camera.globalPosition);
      haveEye = true;
    }
    const strength = beamStrength(on, h, d);
    if (on && haveEye) {
      light.position.copyFrom(eye);
      light.position.x += forward.x * 0.12; light.position.y += forward.y * 0.12; light.position.z += forward.z * 0.12;
      light.direction.copyFrom(forward);
      light.intensity = FLASH_INTENSITY * strength;
      light.setEnabled(true);
    } else {
      light.intensity = 0;
      light.setEnabled(false);
    }

    let headOn = false;
    if (partnerHead && dark > 0.2 && !insideVehicle) {
      const hm = partnerHead.getWorldMatrix();
      Vector3.TransformNormalToRef(Z_AXIS, hm, tmp);
      if (tmp.lengthSquared() > 1e-6) {
        tmp.normalize();
        tmp.y -= 0.18;
        tmp.normalize();
        headPos.copyFrom(partnerHead.getAbsolutePosition());
        headPos.y += 0.045;
        headLight.position.copyFrom(headPos);
        headLight.position.x += tmp.x * 0.08; headLight.position.y += tmp.y * 0.08; headLight.position.z += tmp.z * 0.08;
        headLight.direction.copyFrom(tmp);
        headLight.intensity = HEADLAMP_INTENSITY * dark;
        headLight.setEnabled(true);
        headOn = true;
      }
    }
    if (!headOn) {
      headLight.intensity = 0;
      headLight.setEnabled(false);
    }
    if (lensMat) {
      const glow = headOn ? 0.55 + 0.45 * dark : 0.22;
      lensMat.emissiveColor.set(0.92 * glow, 0.84 * glow, 0.58 * glow);
    }
  }

  function luxAt(point) {
    if (!on || !haveEye) return 0;
    return flashlightLux({ on, hour, date, eye, forward, at: point });
  }

  return {
    get on() { return on; },
    setOn(value) { on = !!value; return on; },
    toggle() { on = !on; return on; },
    addHeadlamp: attachHeadlamp,
    update,
    luxAt,
    get light() { return light; },
    get headLight() { return headLight; },
    dispose() {
      light.dispose(); headLight.dispose();
      for (const m of lampMeshes) m.dispose();
      for (const m of scene.materials) if (/^headlamp_/.test(m.name)) m.dispose();
      lampMeshes.length = 0;
    },
  };
}
