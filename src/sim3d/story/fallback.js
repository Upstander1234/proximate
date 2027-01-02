// fallback.js: the one switch for story screens that still use the 2D game over the
// 3D city. A screen with no 3D scene (or one listed here) is drawn by the embedded
// 2D App with the same save; everything else is handled by scenes/index.js.
// Pure and Node-importable: the scene lookup is done by StoryScreens.

/** Named switch: story screen keys that must stay on the embedded 2D path. */
export const LEGACY_2D_STORY_SCREENS = Object.freeze(new Set(["lecture"]));

/** True when a key is explicitly held on the 2D fallback even if it has a 3D scene. */
export const forcedLegacy2dStory = (key) => LEGACY_2D_STORY_SCREENS.has(key);

/** True when the screen has no 3D version and still needs the old 2D path. */
export const usesLegacy2dStory = (key, hasScene) => forcedLegacy2dStory(key) || !hasScene;
