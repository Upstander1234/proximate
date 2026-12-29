// characterStage.js: the character screen of Zero-To-Hero (scenes/Character.jsx). You stand in your
// bedroom (bedroom.js) among the boxes you are packing for Northwood, and see each change on yourself.
import { Engine, Scene, ArcRotateCamera, DirectionalLight, Vector3, Color4, DefaultRenderingPipeline } from "@babylonjs/core";
import { buildBedroom } from "./bedroom.js";
import { createFittingBody } from "./fittingBody.js";

// Where you stand, and the two views: [height of the point looked at, distance, angle down from straight up].
const SPOT = { x: 0.1, z: 2.0 };
const VIEWS = { body: [0.86, 1.95, 1.46], face: [1.52, 0.72, 1.52] };
// Moving boxes [x, y of the base, z, width, height, depth, turn], meters.
const BOXES = [[1.12, 0, 1.5, 0.5, 0.36, 0.38, 0.12], [1.1, 0.36, 1.52, 0.42, 0.3, 0.34, -0.2], [-0.4, 0, 2.7, 0.46, 0.34, 0.36, 0.45]];

export function createCharacterStage(canvas) {
  const engine = new Engine(canvas, true, { preserveDrawingBuffer: !!navigator.webdriver });
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.09, 0.1, 0.11, 1);
  const { ready, shadows, paint, box } = buildBedroom(scene);
  // The window is behind you, so a soft light from the door side shows your face.
  const fill = new DirectionalLight("fill", new Vector3(0.25, -0.35, 0.9), scene);
  fill.intensity = 0.7;

  const card = paint("#b8925f", { rough: 0.95 }), tape = paint("#d9c9a0", { rough: 0.5 });
  for (const [x, y, z, w, h, d, turn] of BOXES) {
    const carton = box(w, h, d, x, y + h / 2, z, card);
    const strip = box(0.06, 0.004, d + 0.004, x, y + h + 0.001, z, tape);
    carton.rotation.y = strip.rotation.y = turn;
    shadows.addShadowCaster(carton);
  }

  const camera = new ArcRotateCamera("mirror", -Math.PI / 2, VIEWS.body[2], VIEWS.body[1], new Vector3(SPOT.x, VIEWS.body[0], SPOT.z), scene);
  camera.fov = 0.95; camera.minZ = 0.05; camera.maxZ = 60;
  camera.attachControl(canvas, true);
  camera.lowerAlphaLimit = -Math.PI / 2 - 0.45; camera.upperAlphaLimit = -Math.PI / 2 + 0.45;
  camera.lowerBetaLimit = 1.15; camera.upperBetaLimit = 1.62;
  camera.lowerRadiusLimit = 0.6; camera.upperRadiusLimit = 1.95;
  camera.wheelPrecision = 120; camera.panningSensibility = 0;
  camera.inputs.removeByType("ArcRotateCameraKeyboardMoveInput"); // the arrows belong to the panel
  const post = new DefaultRenderingPipeline("character", false, scene, [camera]);
  post.fxaaEnabled = true; post.samples = 4;

  const cast = (meshes) => meshes.forEach((m) => shadows.addShadowCaster(m));
  const body = createFittingBody(scene, { at: [SPOT.x, SPOT.z], onSpawn: cast }); // heading 0 faces the camera
  let goal = null, height = 1;
  engine.runRenderLoop(() => {
    const dt = engine.getDeltaTime() / 1000;
    body.update(dt);
    if (goal) {
      const k = 1 - Math.exp(-dt / 0.14), [y, radius, beta] = goal;
      camera.target.y += (y * height - camera.target.y) * k;
      camera.radius += (radius - camera.radius) * k;
      camera.beta += (beta - camera.beta) * k;
      if (Math.abs(camera.radius - radius) < 0.01) goal = null;
    }
    scene.render();
  });
  const resize = new ResizeObserver(() => engine.resize());
  resize.observe(canvas);

  const stage = {
    scene, camera, ready,
    setLook(look) { height = look.height ?? 1; return body.setLook(look); },
    turn: body.turn,
    /** "body" or "face". */
    view(name) { goal = VIEWS[name] ?? VIEWS.body; },
    get person() { return body.person; },
    dispose() { resize.disconnect(); engine.stopRenderLoop(); body.dispose(); scene.dispose(); engine.dispose(); },
  };
  if (navigator.webdriver) window.__proximateCharacter = stage; // browser checks
  return stage;
}
