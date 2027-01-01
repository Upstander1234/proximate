// beats.js: which Zero-To-Hero story events get a fully staged 3D beat. The first two beats in
// opening order after the current 3D screens are the Corner Diner collapse and the flyer at home.
// Pure data so the Node checks can read the same list the story shell uses.
export const BEAT3D = {
  diner_collapse: { place: "diner", title: "The Corner Diner" },
  flyer: { place: "apartment", title: "A flyer on your door" },
};
export const BEAT3D_IDS = new Set(Object.keys(BEAT3D));
