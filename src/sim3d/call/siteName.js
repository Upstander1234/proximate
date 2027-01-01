// siteName.js: plain names for wound sites, shared by the review text. Kept out of trauma/rules.js
// so the review and transport modules do not pull the trauma rules and physiology into their import
// graph. Values match the SITE_NAME table in trauma/rules.js.
export const SITE_NAME = { armR: "right arm", armL: "left arm", legR: "right thigh", legL: "left thigh",
  torso: "chest", abdo: "abdomen", neck: "neck", head: "scalp" };
