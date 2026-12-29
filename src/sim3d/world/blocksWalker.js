// Whether a piece of furniture (furnish.js layout()'s shape) stops the walker: it stands on
// the floor and is more than a mat or a bin. No Babylon, so Node checks can use it.
export const blocksWalker = ([file, , , , [, h], lift = 0]) => lift === 0 && h >= 0.2 && file !== "trashcan";
