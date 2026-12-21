// Backdrop for every screen that does not draw its own scene art (found by tools/browser/tourScreens.mjs, 2026-11-30).
// Shell.jsx renders it behind the page. Values are BACKGROUNDS keys and a dim (0-1; menus are dimmed harder so the
// text stays readable). Screens with their own VNScene/VNBackdrop are deliberately absent, as are the fade-to-black
// interstitial, the life hub (its own location scenes) and the live call screen (its own UI fills the page).
export const PHASE_BACKDROPS = {
  // title flow and menus: the station from outside
  boot: ["stationExterior", 0.6], credits: ["stationExterior", 0.7], disclaimer: ["stationExterior", 0.65],
  faq: ["stationExterior", 0.7], tut: ["stationExterior", 0.65], saves: ["stationExterior", 0.6],
  namesave: ["stationExterior", 0.6], loading: ["stationExterior", 0.55], gmodePick: ["stationExterior", 0.55],
  coopSetup: ["stationExterior", 0.65],
  freeExplorePick: ["cityMap", 0.55], freeExplore: ["cityMap", 0.5],
  // shift setup: the station inside
  level: ["stationOffice", 0.6], scope: ["stationOffice", 0.6], protocols: ["stationOffice", 0.65],
  department: ["stationMain", 0.6], deptSettings: ["stationMain", 0.65], mode: ["stationMain", 0.6],
  vehicle: ["stationGarage", 0.55], partners: ["stationBreakroom", 0.55], fleet: ["stationGarage", 0.6],
  ready: ["stationGarage", 0.55], loadout: ["stationGarage", 0.6], kit: ["stationGarage", 0.6],
  cat: ["stationDispatch", 0.55],
  // the call
  response: ["responseWindshield", 0.6], approach: ["arrivedStreet", 0.6], arrived: ["hospitalBay", 0.65], debrief: ["hospital", 0.65],
  shiftSummary: ["stationBreakroom", 0.6], offDuty: ["stationExterior", 0.6],
};
