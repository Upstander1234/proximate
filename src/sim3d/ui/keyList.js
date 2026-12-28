// keyList.js: the driving and radio keys, as the pause menu lists them. They are bound in
// game/call3d.js, player/freeLook.js and player/keyGuard.js: change a key there, change it here.
export const KEY_LIST = [
  { title: "Driving", rows: [
    ["W", "Drive forward, or brake while rolling back"],
    ["S", "Brake, then reverse"],
    ["A / D", "Steer"],
    ["Mouse", "Click the view, then move to steer"],
    ["Space", "Brake"],
    ["F", "Get out once stopped"],
    ["C", "Change view"],
    ["Back seat", "Click the view to look around, hold Q on the patient to treat them"],
    ["Alt / Option", "Hold and move the mouse to look around"],
    ["Tab", "Hold for lights, siren, horn and your partner"],
    ["O", "Partner drives to the hospital, or take the wheel back"],
  ] },
  { title: "Radio and talking", rows: [
    ["H", "Radio the hospital, on the way in with your patient"],
    ["V", "On foot, hold to speak (turn on Push to talk in Settings)"],
    ["Enter", "On foot, type to the person you are looking at"],
    ["Y / N", "Confirm or deny a spoken command"],
  ] },
];
