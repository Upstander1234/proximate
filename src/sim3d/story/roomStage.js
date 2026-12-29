// roomStage.js: your bedroom (bedroom.js) with a camera that turns to what is being talked about, behind
// the last questions before the move (scenes/Questions.jsx).
import { Engine, Scene, FreeCamera, Vector3, Color4, DefaultRenderingPipeline } from "@babylonjs/core";
import { buildBedroom } from "./bedroom.js";

// name: [where the eye is, what it looks at].
const VIEWS = {
  room: [[0.75, 1.62, 0.25], [-0.25, 0.85, 2.8]],
  highschool: [[-0.45, 1.45, 2.3], [-1.05, 1.32, 3.6]], // the diploma
  sunday: [[0.2, 1.45, 1.9], [0, 1.3, 3.6]], // out of the window
  stress: [[-0.1, 1.45, 2.35], [0.1, 0.72, 3.35]], // the desk
  superpower: [[0.0, 1.4, 1.95], [1.55, 0.9, 3.15]], // the books
  result: [[0.3, 1.45, 2.05], [1.2, 1.3, 3.6]], // the corkboard
  difficulty: [[-0.3, 1.55, 0.9], [0.1, 1.1, 3.6]],
};

export function createRoomStage(canvas, start = "room") {
  const engine = new Engine(canvas, true, { preserveDrawingBuffer: !!navigator.webdriver });
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.09, 0.1, 0.11, 1);
  const { ready } = buildBedroom(scene);
  const [from, at] = VIEWS[start] ?? VIEWS.room;
  const eye = new Vector3(...from), aim = new Vector3(...at);
  const goal = { eye: eye.clone(), aim: aim.clone() };
  const camera = new FreeCamera("room", eye.clone(), scene);
  camera.setTarget(aim);
  camera.fov = 0.9; camera.minZ = 0.05; camera.maxZ = 60;
  const post = new DefaultRenderingPipeline("room", false, scene, [camera]);
  post.fxaaEnabled = true; post.samples = 4;
  engine.runRenderLoop(() => {
    if (!scene.isReady()) return;
    const k = 1 - Math.exp(-Math.min(0.1, engine.getDeltaTime() / 1000) / 0.35);
    Vector3.LerpToRef(eye, goal.eye, k, eye);
    Vector3.LerpToRef(aim, goal.aim, k, aim);
    camera.position.copyFrom(eye);
    camera.setTarget(aim);
    scene.render();
  });
  const resize = new ResizeObserver(() => engine.resize());
  resize.observe(canvas);

  const stage = {
    scene, camera, ready,
    view(name) { const [e, a] = VIEWS[name] ?? VIEWS.room; goal.eye.copyFromFloats(...e); goal.aim.copyFromFloats(...a); },
    dispose() { resize.disconnect(); engine.stopRenderLoop(); scene.dispose(); engine.dispose(); },
  };
  if (navigator.webdriver) window.__proximateRoom = stage; // browser checks
  return stage;
}
