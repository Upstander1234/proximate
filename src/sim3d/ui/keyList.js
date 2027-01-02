// keyList.js: the keys, as the pause menu lists them. They are bound in game/call3d.js and
// player/ (onFoot.js, thirdPerson.js, freeLook.js, keyGuard.js): change a key there, change it here.
export const KEY_LIST = [
  { title: "On foot", rows: [
    ["W A S D", "Walk"],
    ["Shift", "Hurry"],
    ["Mouse", "Click the view, then move to look"],
    ["Q", "Hold on what you look at, point at an entry, let go to use it. On a patient, point at a dot on the body first"],
    ["Tab", "The same, for yourself and what you carry"],
    ["E", "Take hold of the cot, or let go"],
    ["F", "Open or close a door, or get in the driver's seat"],
    ["K", "Flashlight or headlamp on or off"],
    ["N", "Your notes. Enter starts a new timed line"],
    ["Z", "Hide or show everything on screen, for a clean picture"],
    ["P", "Skip the wait for the call to come in"],
    ["Space", "Push down, while you are doing chest compressions"],
  ] },
  { title: "Driving", rows: [
    ["W", "Drive forward, or brake while rolling back"],
    ["S", "Brake, then reverse"],
    ["A / D", "Steer"],
    ["Mouse", "Click the view, then move to steer"],
    ["Space", "Brake"],
    ["F", "Get out once stopped"],
    ["C", "Change view"],
    ["K", "Flashlight or headlamp on or off"],
    ["Back seat", "Click the view to look around, hold Q on the patient to treat them"],
    ["Alt / Option", "Hold and move the mouse to look around"],
    ["Tab", "Hold for lights, siren, horn and your partner"],
    ["O", "Partner drives to the hospital, or take the wheel back"],
  ] },
  { title: "Radio and talking", rows: [
    ["H", "Radio the hospital, on the way in with your patient"],
    ["X", "Radio dispatch: your calls, status and reports. Medical control too"],
    ["V", "On foot, hold to speak (turn on Push to talk in Settings)"],
    ["Enter", "On foot, type to the person you are looking at"],
    ["Y / N", "Confirm or deny a spoken command"],
  ] },
];
