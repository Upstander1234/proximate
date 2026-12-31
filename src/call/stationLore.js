// stationLore.js: recurring people and station lore shown on the 3D career and roster screen.
// Plain data only, so it can be checked under node without the renderer or clinical data.
export const STATION_PEOPLE = Object.freeze([
  {
    id: "nadia",
    name: "Nadia Okafor",
    role: "Supply clerk at EMS Station 1",
    story: "Nadia runs the supply room and knows where every item is kept. She started as a volunteer and still carries a spare penlight for new hires. When a bag comes back short, she asks what happened before she restocks it.",
  },
  {
    id: "ruben",
    name: "Ruben Alvarez",
    role: "Night dispatcher at Northwood County EMS",
    story: "Ruben works the overnight radio and knows the regulars by their street. He keeps a mug of coffee on the desk and writes one short line in the log after every long night. Crews say he never sends them somewhere without checking the cross street first.",
  },
]);

export const STATION_LORE = Object.freeze([
  {
    id: "history",
    title: "Station history",
    text: "EMS Station 1 opened in 1974 as a two-bay garage beside the old fire hall. The day room came later, after the crew pooled money for a couch, and the bay still has the original drain in the floor.",
  },
  {
    id: "joke",
    title: "The running joke",
    text: "The crew says the station coffee is strong enough to start a heart. New hires are told to stir it with the spoon, not the thermometer.",
  },
  {
    id: "district",
    title: "The district",
    text: "Station 1 covers Northwood's west side, from the river bridge to the hospital on Bell Street. The blocks near the university are busy on weeknights, while the stretch by the railyard stays quiet until shift change.",
  },
]);
