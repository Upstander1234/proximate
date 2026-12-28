// The seam for turning story screens into 3D scenes, one at a time. Add a file in this folder that
// exports `keys` (story/keys.js screenKey values, such as "shop:mall", "dealer:car" or
// "campaignCh2Intro") and a default React component taking { g, setG, close, exit, sceneKey }.
// It then replaces the 2D screen for those keys. No other file needs to change. A component with
// overCity = true is drawn over the city, which stays in sight behind it.
const modules = import.meta.glob("./*.jsx", { eager: true });
const scenes = new Map();
for (const m of Object.values(modules)) for (const key of m.keys ?? []) scenes.set(key, m.default);

export const sceneFor = (key) => scenes.get(key) ?? null;
