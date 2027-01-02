// supplyShelfView.js: the truck stock on the station's supply shelves (shift/rigSupply.js owns the
// rules). One stack of boxes per stock item, taller with more stock and hidden when the item is
// empty, so a restock shows on the shelves.
import { MeshBuilder, StandardMaterial, Color3, TransformNode } from "@babylonjs/core";
import { quartersFixtures } from "./furniture.js";
import { SUPPLY_ITEMS } from "../shift/rigSupply.js";

const COLORS = { dressings: "#E4E6E2", saline: "#D6E6F2", masks: "#9FC2D8", gloves: "#B8A6D9", blankets: "#C9B79C" };

export function createSupplyShelfView(scene, home, getSupply) {
  const root = new TransformNode("supply_shelf_stock", scene);
  const { X, Z } = home.local;
  const { shelves } = quartersFixtures(X, Z);
  const shelf = shelves[0] ?? null;
  const items = [];
  if (shelf) {
    const [sx, sz] = shelf;
    SUPPLY_ITEMS.forEach((item, i) => {
      const localZ = sz - 0.7 + i * 0.35;
      const w = home.toW(sx + 0.34, localZ);
      const mat = new StandardMaterial(`supply_shelf_mat_${item.id}`, scene);
      mat.diffuseColor = Color3.FromHexString(COLORS[item.id] ?? "#C9C9C9");
      const box = MeshBuilder.CreateBox(`supply_shelf_${item.id}`, { width: 0.3, height: 0.18, depth: 0.3 }, scene);
      box.material = mat; box.parent = root; box.isPickable = false;
      box.position.set(w.x, 1.0, w.y);
      items.push({ id: item.id, box, mat, capacity: item.capacity, base: { x: w.x, y: 1.0, z: w.y } });
    });
  }
  function sync() {
    const s = getSupply?.();
    if (!s) return;
    for (const it of items) {
      const n = Math.max(0, Math.min(it.capacity, Number(s.stock?.[it.id]) || 0));
      it.box.setEnabled(n > 0);
      it.box.scaling.y = Math.max(0.1, n / it.capacity);
      it.box.position.y = it.base.y + (0.18 * (it.box.scaling.y - 1)) / 2;
    }
  }
  sync();
  return {
    root, sync,
    dispose() { for (const it of items) { it.box.dispose(); it.mat.dispose(); } root.dispose(); },
  };
}
