// rideAlong.js: a close-up taken over a patient who is being carried. The kneeling eye is set in
// the world when the hands go on, so on a cot in a moving ambulance it has to travel with them.
// Everything else in a close-up is laid out from the patient's own joints every frame already.
import { Matrix, Vector3 } from "@babylonjs/core";

/** World matrices from the top down, so what is read off the patient this frame is this frame's. */
function settle(carrier, body) {
  const chain = [];
  for (let n = carrier; n; n = n.parent) chain.unshift(n);
  for (const n of chain) n.computeWorldMatrix(true);
  for (const n of [body, ...body.getDescendants(false)]) n.computeWorldMatrix?.(true);
  return carrier.getWorldMatrix();
}

/**
 * Call once a frame, after the carrier has moved and before the close-ups lay themselves out.
 * `carrier` is what the patient is riding on (null on the floor), `body` their root, and
 * `camera` the close-up camera in use (null when no hands are on them).
 */
export function createRideAlong() {
  const was = Matrix.Identity();
  let riding = null;
  return (carrier, body, camera) => {
    if (!carrier) { riding = null; return; }
    const now = settle(carrier, body);
    if (camera && riding === carrier && !now.equals(was)) {
      const move = Matrix.Invert(was).multiply(now);
      const target = Vector3.TransformCoordinates(camera.getTarget(), move);
      camera.position = Vector3.TransformCoordinates(camera.position, move);
      camera.upVector = Vector3.TransformNormal(camera.upVector, move).normalize();
      camera.setTarget(target);
    }
    was.copyFrom(now);
    riding = carrier;
  };
}
