// bayLayout.js: where the receiving bay's bed and people stand. Pure (no Babylon) so node can check it.

/** Where each role stands, in the bed's own frame: x across (+ is the bed's left), z along (+ is the head end). */
export const SPOTS = { nurse: [[0.85, 0.15], [-0.85, -0.25]], technician: [[0.85, -0.55]], physician: [[0, 1.55]] };
export const SCRUBS = {
  nurse: { top: "#3C8FA0", bottom: "#3C8FA0", shoes: "#E8E4DA", role: "scrubs" },
  technician: { top: "#4B6FA8", bottom: "#4B6FA8", shoes: "#E8E4DA", role: "scrubs", topTint: "#A8B4F0" },
  physician: { top: "#E8E4DA", bottom: "#2E3440", shoes: "#2A2A2E", role: "doctor" },
};

/**
 * Ground positions for the bed and for each person on `roles` (a bayStaff list), given the anchor
 * (where our cot comes off) and its heading. The bed sits alongside the cot, 1.1 m to its side.
 * A room of its own gives its own `spots` (world/edRoom.js).
 * Pure: no scene, so node can check that nobody stands in the bed or inside another person.
 */
export function bayLayout({ x, z, yaw, spots = SPOTS }, roles, side = 1.1) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const world = (lx, lz) => ({ x: x + lx * c + lz * s, z: z - lx * s + lz * c });
  const bed = { ...world(side, 0), yaw };
  const used = {};
  const people = roles.map((r) => {
    const i = (used[r.role] = (used[r.role] ?? -1) + 1);
    const list = spots[r.role] ?? spots.nurse;
    const [lx, lz] = list[i % list.length];
    const p = world(side + lx, lz);
    // facing the bed's middle
    return { role: r.role, ...p, yaw: Math.atan2(bed.x - p.x, bed.z - p.z) };
  });
  return { bed, people };
}

