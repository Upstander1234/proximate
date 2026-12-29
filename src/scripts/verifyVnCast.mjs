// Who stands in a 3D story scene (sim3d/story/vn/cast.js). Run: node src/scripts/verifyVnCast.mjs
import { existsSync } from "node:fs";
import { castFor, lookFor, fromPortrait, MAX_PEOPLE } from "../sim3d/story/vn/cast.js";

let pass = 0, fail = 0;
const check = (ok, what) => { if (ok) pass++; else { fail++; console.log("FAIL", what); } };

const save = { playerFirst: "Alex", relationships: {
  supervisor: { name: "Priya Nair", role: "PATROL supervisor", gender: "female" },
  classmate_emr: { name: "Jo Park", role: "EMR classmate", gender: "male" } } };
const talk = (speakers, current = null) => [{ speakers, current }];

const two = castFor(talk(["Priya", "Jo", "Priya"], "Jo"), save);
check(two.length === 2, "one person per speaker");
check(two[0].gender === "female" && two[0].uniform, "a supervisor is in uniform");
check(two[1].gender === "male" && !two[1].uniform, "a classmate is not");
check(two[1].talking && !two[0].talking, "the current speaker is the one talking");
check(castFor(talk(["Radio", "Dispatch", "Alex", "Jason (as the patient)", "patient"]), save).length === 0,
  "voices with no body in the room stay out, and so does the player");
check(castFor(talk(["A", "B", "C", "D", "E"]), save).length === MAX_PEOPLE, "the room holds a few");

const sprite = "/assets/characters/portraits/campus_emr_female_02.png";
check(fromPortrait(sprite)?.gender === "female" && fromPortrait(sprite)?.role === "campus emr", "a portrait path reads");
check(castFor([{ sprite }], save).length === 1, "a portrait with no lines is still a person");
check(castFor([{ sprite }, { speakers: ["Priya"] }], save).length === 1, "lines win over portraits");
const sal = castFor([{ speakers: ["Sal", "Rook"], current: "Sal", known: { Sal: { gender: "male", role: "Cook" } } }], {});
check(sal.length === 1 && sal[0].gender === "male" && sal[0].talking, "a week screen speaker keeps their gender, and the dog has no person");

// Every look the cast can draw has its files.
const models = new URL("../../public/models/", import.meta.url);
for (let seed = 0; seed < 400; seed++) {
  for (const gender of ["female", "male", "nonbinary"]) {
    const look = lookFor({ seed, gender, uniform: seed % 2 === 0 });
    const hair = new URL(`player_${look.body}_hair_${look.hair}.glb`, models);
    if (!existsSync(hair)) { check(false, `no file for ${look.body} ${look.hair}`); seed = 400; break; }
  }
}
check(existsSync(new URL("player_f_outfit_emsclassb.glb", models)) && existsSync(new URL("player_m_outfit_emsclassb.glb", models)), "the uniform has its files");
check(JSON.stringify(lookFor({ seed: 7, gender: "male" })) === JSON.stringify(lookFor({ seed: 7, gender: "male" })), "the same name, the same face");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
