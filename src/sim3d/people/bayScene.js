// bayScene.js: what the receiving bay looks like on the apron: the hospital's stretcher beside where our
// cot comes off, and the people from edBay.js bayStaff standing round it. The rules live in call/edBay.js
// and call/transport.js; this only puts them on the ground and shows them.
import { createEdBedView } from "../equipment/edBedView.js";
import { spawnPerson, randomLook } from "./person.js";
import { bayLayout, SCRUBS } from "./bayLayout.js";

export async function createBayScene(scene, { lightDir, rng = Math.random } = {}) {
  const bedView = await createEdBedView(scene, { lightDir });
  const people = [];   // spawned lazily, one per slot, kept hidden until the team stands there
  let anchor = null;
  async function ensure(n, roles) {
    while (people.length < n) {
      const role = roles[people.length].role;
      const p = await spawnPerson(scene, { ...randomLook(rng), ...(SCRUBS[role] ?? SCRUBS.nurse) }, { name: `bay${people.length}`, lightDir });
      p.root.setEnabled(false);
      people.push({ person: p, role });
    }
  }
  return {
    bedView,
    /** Stand the bay where the cot comes off. Call once on arrival. */
    place(at) { anchor = at; },
    /** Every frame: the bed's state, and whoever stands there now (a list from bayStaff). */
    async update(bedState, staff) {
      if (!anchor) return;
      await ensure(staff.length, staff);
      const lay = bayLayout(anchor, staff);
      bedView.place(lay.bed.x, lay.bed.z, lay.bed.yaw);
      bedView.sync(bedState);
      people.forEach((q, i) => {
        const at = lay.people[i];
        q.person.root.setEnabled(!!at);
        if (at) { q.person.root.position.set(at.x, 0, at.z); q.person.root.rotation.y = at.yaw; }
      });
    },
    dispose() { bedView.dispose(); people.forEach((q) => q.person.dispose()); },
  };
}
