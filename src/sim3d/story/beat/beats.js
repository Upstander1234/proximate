// beats.js: which Zero-To-Hero story events get a fully staged 3D beat. The three opening
// scenes are the Corner Diner collapse, the flyer at home, and the First Aid course check.
// Pure data so the Node checks can read the same list the story shell uses.
export const BEAT3D = {
  diner_collapse: { place: "diner", title: "The Corner Diner" },
  flyer: { place: "apartment", title: "A flyer on your door" },
  firstaid_course: { place: "rec_center", title: "First Aid and CPR course" },
};
export const BEAT3D_IDS = new Set(Object.keys(BEAT3D));
