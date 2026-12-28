// physics.js: the one place a thing in the 3D world is given weight. Anything that can be put down,
// dropped, knocked or left without support registers here and then falls, lands, slides and tips
// as a Havok rigid body, on the same static boxes that stop the player and the ambulance. The
// numbers it uses are in ../../world/gravity.js.
//
//   const bag = physics.item(rootNode, LOOSE.traumaBag);  // rootNode's origin: middle of its base
//   bag.drop();    // from wherever rootNode now stands
//   bag.take();    // picked up or stowed: no body, rootNode upright again
//   const cot = physics.follower();  y = cot.step(y, [[x, z], ...], dt);  // wheels: up and down only
//
// The caller steps the engine at its fixed rate and then calls step(dt). A thing is a moving body
// only while it moves. At rest it is a still box that others can lie on, which costs the engine
// nothing, and it moves again if its support goes or a vehicle drives into it. Only what is near
// the player is checked, since buildings' colliders are only built there.
import { PhysicsBody, PhysicsMaterialCombineMode, PhysicsMotionType, PhysicsShapeBox, PhysicsRaycastResult, Quaternion, TransformNode, Vector3 } from "@babylonjs/core";
import { FRICTION, BOUNCE, REST_SPEED, REST_SPIN, REST_S, SUPPORT_GAP_M, fallStep, inPath, struckVelocity } from "../../world/gravity.js";

/** Havok membership bits: the world that holds still, the vehicle, street furniture and other cars
 * (buildWorld.js, traffic/trafficView.js), loose things. */
export const SOLID = 1, VEHICLE = 2, SCENERY = 4, ITEM = 8;
const CHECK_S = 0.5;     // how often a resting thing looks under itself
const NEAR_M = 30;       // only things this close to the player are checked
const RAY_M = 60;        // how far down support is looked for

export function createWorldPhysics(scene) {
  const engine = scene.getPhysicsEngine();
  const ray = new PhysicsRaycastResult();
  const items = new Set();
  let clock = 0;

  /** The height of the first solid under (x, z) at or below fromY, or null. with: what counts. */
  function surfaceUnder(x, z, fromY, collideWith = SOLID) {
    engine.raycastToRef(new Vector3(x, fromY, z), new Vector3(x, fromY - RAY_M, z), ray, { collideWith });
    return ray.hasHit ? ray.hitPointWorld.y : null;
  }

  function item(root, spec) {
    const { w, h, d, mass } = spec;
    let live = null;        // { host, body, shape, still }: moving
    let still = null;       // { host, body, shape }: at rest
    let down = false;       // put down somewhere in the world (as against held or stowed)
    let rest = null;        // height of the middle above its support when it came to rest
    let dropped = null;     // where it was let go, to put it back if it ever gets through a floor
    let nextCheck = 0;
    const middle = () => {
      const up = new Vector3(0, h / 2, 0);
      if (root.rotationQuaternion) up.applyRotationQuaternionInPlace(root.rotationQuaternion);
      return root.position.add(up);
    };
    const free = (b) => { if (b) { b.body.dispose(); b.shape.dispose(); b.host.dispose(); } };
    function end() { free(live); free(still); live = still = null; }
    /** A body where the thing now is. */
    function make(type) {
      const host = new TransformNode(`body_${root.name}`, scene);
      host.rotationQuaternion = (root.rotationQuaternion ?? Quaternion.FromEulerVector(root.rotation)).clone();
      host.position.copyFrom(middle());
      const body = new PhysicsBody(host, type, false, scene);
      const shape = new PhysicsShapeBox(Vector3.Zero(), Quaternion.Identity(), new Vector3(w, h, d), scene);
      // The thing's own grip counts, whatever the floor says: a soft case on stair edges stays put.
      shape.material = { friction: FRICTION, staticFriction: FRICTION, restitution: BOUNCE, frictionCombine: PhysicsMaterialCombineMode.MAXIMUM };
      shape.filterMembershipMask = ITEM;
      shape.filterCollideMask = SOLID | VEHICLE | SCENERY | ITEM;
      body.shape = shape;
      return { host, body, shape, still: 0 };
    }
    function wake() {
      if (live || !down) return;
      end();
      live = make(PhysicsMotionType.DYNAMIC);
      live.body.setMassProperties({ mass });
      root.rotationQuaternion = live.host.rotationQuaternion.clone();
      rest = null;
    }
    /** How far the middle is above whatever is under it, its own box aside. */
    function clearance() {
      const c = middle(), mine = still?.shape;
      if (mine) mine.filterMembershipMask = 0;
      const under = surfaceUnder(c.x, c.z, c.y, SOLID | SCENERY | ITEM);
      if (mine) mine.filterMembershipMask = ITEM;
      return under === null ? null : c.y - under;
    }
    /** The body's pose onto the drawn thing, whose origin is under the middle of its base. */
    function follow() {
      const q = live.host.rotationQuaternion;
      const half = new Vector3(0, h / 2, 0).applyRotationQuaternionInPlace(q);
      root.position.copyFrom(live.host.position.subtract(half));
      root.rotationQuaternion.copyFrom(q);
    }
    let struckUntil = 0;    // one knock to a pass
    const api = {
      /** Knocked by m (see gravity.js inPath): it leaves with a speed that follows their weights, tumbling. */
      strike(m) {
        if (!down || clock < struckUntil) return false;
        struckUntil = clock + 1;
        wake();
        const v = struckVelocity(m, mass);
        live.body.setLinearVelocity(new Vector3(v.x, v.y, v.z));
        // Hit low, the top goes toward the bumper: a spin about the level axis across the way it goes.
        const speed = Math.hypot(v.x, v.z) || 1;
        live.body.setAngularVelocity(new Vector3(-v.z / speed, 0.5, v.x / speed).scale(Math.min(8, speed)));
        live.still = 0;
        return true;
      },
      /** Let go of it where root now stands. */
      drop() {
        end();
        down = true;
        root.rotationQuaternion = Quaternion.FromEulerVector(root.rotation);
        dropped = root.position.clone();
        wake();
      },
      /** Picked up or stowed: it has no weight until dropped again, and whatever leaned on it falls. */
      take() {
        if (down) for (const other of items) {
          if (other !== api && other.restsNear(root.position)) other.wake();
        }
        end();
        down = false;
        root.rotationQuaternion = null;
        root.rotation.set(0, 0, 0);
      },
      wake,
      restsNear(p) { return down && Math.hypot(root.position.x - p.x, root.position.z - p.z) < 1 && root.position.y > p.y + 0.05; },
      get falling() { return !!live; },
      get down() { return down; },
      step(dt, near, movers) {
        if (!down) return;
        const hit = movers.find((m) => inPath(m, root.position.x, root.position.z, Math.max(w, d) / 2, root.position.y));
        if (hit) api.strike(hit);
        if (live) {
          follow();
          if (dropped && root.position.y < dropped.y - RAY_M) { // through a floor: back where it was let go
            end(); root.position.copyFrom(dropped); root.rotationQuaternion = null; api.drop(); return;
          }
          const slow = live.body.getLinearVelocity().length() < REST_SPEED && live.body.getAngularVelocity().length() < REST_SPIN;
          live.still = slow ? live.still + dt : 0;
          if (live.still >= REST_S) {
            end();
            still = make(PhysicsMotionType.STATIC);
            rest = clearance();
          }
          return;
        }
        const p = root.position;
        if (clock < nextCheck || rest === null) return;
        nextCheck = clock + CHECK_S;
        if (near && Math.hypot(p.x - near.x, p.z - near.z) > NEAR_M) return;
        const now = clearance();
        if (now === null || now > rest + SUPPORT_GAP_M) wake();
      },
      dispose() { end(); items.delete(api); },
    };
    items.add(api);
    return api;
  }

  /** Something on wheels or feet: it stays level and only goes up and down with what is under it. */
  function follower() {
    const s = { y: 0, vy: 0 };
    return {
      /** New height for a thing now at height y over these ground points; groundAt(x, z, y) adds walking surfaces (stairs, curbs). */
      step(y, points, dt, groundAt = null) {
        s.y = y;
        let support = null;
        for (const [x, z] of points) {
          for (const g of [surfaceUnder(x, z, y + 0.35), groundAt?.(x, z, y)]) {
            if (g !== null && g !== undefined && g <= y + 0.35 && (support === null || g > support)) support = g;
          }
        }
        fallStep(s, support, dt);
        return s.y;
      },
    };
  }

  return {
    item, follower, surfaceUnder,
    /** After the engine's own step. near: the player { x, z }; movers: what drives (gravity.js inPath). */
    step(dt, { near = null, movers = [] } = {}) {
      clock += dt;
      for (const it of items) it.step(dt, near, movers);
    },
    /** For the frame-cost checks. */
    counts() { let falling = 0; for (const it of items) if (it.falling) falling++; return { items: items.size, falling }; },
    dispose() { for (const it of [...items]) it.dispose(); },
  };
}

