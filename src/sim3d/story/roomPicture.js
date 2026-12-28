// roomPicture.js: the picture behind a story screen, taken from the place's 3D room
// (life/storyScenes.js) at the viewpoint its StoryCam node marks. One still frame per place: the
// engine is thrown away once it is taken, so a phone holds no second live scene.
import { Engine, Scene, FreeCamera, HemisphericLight, DirectionalLight, Vector3, Color3, Color4, LoadAssetContainerAsync } from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import { storyScene } from "../life/storyScenes.js";

const W = 1280, H = 800;
const taken = new Map();   // place id -> Promise<data URL or null>

async function take(room) {
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const engine = new Engine(canvas, true, { preserveDrawingBuffer: true }, false);
  try {
    const scene = new Scene(engine);
    scene.clearColor = new Color4(0.05, 0.06, 0.07, 1);
    const sky = new HemisphericLight("sky", new Vector3(0, 1, 0), scene);
    sky.intensity = 0.95; sky.groundColor = new Color3(0.45, 0.42, 0.4);
    new DirectionalLight("sun", new Vector3(0.5, -0.7, 0.4), scene).intensity = 0.55;
    const model = await LoadAssetContainerAsync(room.url, scene);
    model.addAllToScene();
    const mark = scene.getTransformNodeByName(room.cam) ?? scene.getMeshByName(room.cam);
    if (!mark) return null;
    mark.computeWorldMatrix(true);
    const eye = mark.getAbsolutePosition().clone();
    // Blender's "forward" for an empty (its -Z) is the node's -Y once exported to glTF.
    const ahead = Vector3.TransformNormal(new Vector3(0, -1, 0), mark.getWorldMatrix()).normalize();
    const camera = new FreeCamera("story", eye, scene);
    camera.minZ = 0.05; camera.fov = 0.9;
    camera.setTarget(eye.add(ahead));
    await scene.whenReadyAsync();
    scene.render();
    return canvas.toDataURL("image/jpeg", 0.9);
  } finally {
    engine.dispose();
  }
}

/** The room's picture for a place id, or null where there is no room (the screen keeps its painting). */
export function roomPicture(placeId) {
  const room = storyScene(placeId);
  if (!room) return Promise.resolve(null);
  if (!taken.has(placeId)) taken.set(placeId, take(room).catch(() => { taken.delete(placeId); return null; }));
  return taken.get(placeId);
}
