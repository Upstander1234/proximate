// verifySkillsRoom.mjs: the skills room (W045). Pure checks on the procedure list and the note
// after each attempt, a small drive of the shared manual BP interaction with the real key
// handlers, and source wiring that the room uses the call's own hands-on modules and opens from
// the main menu. No protected imports.
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { SKILLS, BP_TRAIN, skillById, skillNote } from "../sim3d/skillsRoom.js";
import { CUFFS, cuffSizeBiasMmHg } from "../call/measurement/biases.js";
import { ARM_CM } from "../call/manualBp.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const src = (rel) => readFileSync(join(ROOT, rel), "utf8");

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

// ---- the room's four procedures, no new procedures ---------------------------------------------
{
  const ids = SKILLS.map((s) => s.id);
  check("the room offers the four hands-on procedures", ids.join() === "bp,splint,bandage,airway", ids.join());
  check("every procedure has equipment or site choices", SKILLS.every((s) => s.choices?.length > 0));
  check("every BP choice is an existing cuff size", (skillById("bp")?.choices ?? []).every((c) => c.id in CUFFS));
  check("the airway choices are the existing OPA and NPA sizes",
    (skillById("airway")?.choices ?? []).map((c) => c.id).join() === "opa-3,opa-4,opa-5,npa-28,npa-30,npa-32");
  check("the room text has no em dash or queue number",
    SKILLS.every((s) => !/\u2014|\bW0\d\d\b/.test(`${s.name} ${s.short} ${s.choices.map((c) => c.label).join(" ")}`)));
}

// ---- manual BP: shared interaction, then the note on the reading -------------------------------
{
  // Stub only the browser listeners the shared interaction binds, so its real key handling runs.
  const listeners = {};
  globalThis.addEventListener = (type, fn) => { (listeners[type] ??= []).push(fn); };
  const fire = (type, ev) => { for (const fn of listeners[type] ?? []) fn({ preventDefault() {}, ...ev }); };
  const { createManualBpHands } = await import("../sim3d/interact/manualBpHands.js");
  const dial = { style: {}, querySelector: () => ({ setAttribute() {} }) };
  let t = 0, got = null;
  const hands = createManualBpHands({
    now: () => t, dial, getVitals: () => BP_TRAIN, poss: "the training patient's",
    onReading: (r) => { got = r; },
  });
  hands.put("adult");
  hands.setSteth(true, true);
  check("the cuff and stethoscope are on the training patient", hands.cuffed && hands.steth && hands.hands.cuff && hands.hands.steth);
  fire("keydown", { code: "KeyH" });
  let pumpGuard = 0;
  while (hands.value.pressure < 180 && pumpGuard++ < 400) { t += 0.05; hands.update(); }
  check("holding H pumps the cuff up", hands.value.pressure >= 180, String(hands.value.pressure));
  fire("keyup", { code: "KeyH" });
  check("releasing H stops pumping", !hands.hands.pumping);
  fire("keydown", { code: "KeyV" });
  let guard = 0;
  while (hands.value.pressure > BP_TRAIN.sbp && guard++ < 4000) { t += 0.05; hands.update(); }
  fire("keydown", { code: "KeyM" });
  while (hands.value.pressure > BP_TRAIN.dbp && guard++ < 8000) { t += 0.05; hands.update(); }
  fire("keydown", { code: "KeyM" });
  fire("keyup", { code: "KeyV" });
  check("the shared interaction marks a systolic and diastolic reading", /^\d+\/\d+$/.test(got ?? ""), String(got));
  check("the reading is close to the training patient's true pressure", (() => {
    const [s, d] = String(got).split("/").map(Number);
    return Math.abs(s - BP_TRAIN.sbp) <= 2 && Math.abs(d - BP_TRAIN.dbp) <= 2;
  })(), String(got));
  hands.remove();
  check("removing the cuff takes it off the patient", !hands.cuffed);
  check("the manual BP controller touches no protected module",
    !/from\s+["'][^"']*(physiology|physio\/|data\/drugs|data\/procedures)/.test(src("src/sim3d/interact/manualBpHands.js")));

  const good = skillNote("bp", "adult", { reading: `${BP_TRAIN.sbp}/${BP_TRAIN.dbp}`, cuff: "adult" });
  check("a correct BP reading gets a note on what to keep doing", /You read 124\/76/.test(good) && /Keep the valve slow/.test(good));
  const smallBias = cuffSizeBiasMmHg(ARM_CM, "small");
  const high = skillNote("bp", "adult", { reading: "160/100", cuff: "adult" });
  check("a systolic too high is named with what to change", /systolic was 160/.test(high) && /Mark the first sound/.test(high));
  const low = skillNote("bp", "adult", { reading: "90/40", cuff: "adult" });
  check("a low reading is named with what to change", /systolic was 90/.test(low) && /diastolic was 40/.test(low));
  check("a small cuff explains its high bias", smallBias > 0 && /reads about \+/.test(skillNote("bp", "small", { reading: "124/76", cuff: "small" })));
  check("one mark says to mark both sounds", /marked one sound at 140/.test(skillNote("bp", "adult", { reading: null, marks: { sys: 140 }, cuff: "adult" })));
  check("an aborted attempt says how to start again", /stopped before marking/.test(skillNote("bp", "adult", { reading: null, aborted: true, cuff: "adult" })));
}

// ---- splint notes ------------------------------------------------------------------------------
{
  const holds = { at: 0, covers: true, holds: true, ties: [{ d: 0.12, snug: 0.6 }, { d: -0.12, snug: 0.6 }] };
  check("a held splint gets a note on the technique", /holds above and below/.test(skillNote("splint", "armL", holds)));
  check("a short splint says to lay it longer", /did not reach well past/.test(skillNote("splint", "armL", { ...holds, covers: false, holds: false })));
  check("no splint laid says to lay it first", /did not lay the splint/.test(skillNote("splint", "armL", { at: null, covers: false, holds: false, ties: [] })));
  check("no ties says to tie above and below", /did not tie it/.test(skillNote("splint", "armL", { ...holds, holds: false, ties: [] })));
  check("a tight tie says it can cut off the limb", /too tight/.test(skillNote("splint", "armL", { ...holds, holds: false, ties: [{ d: 0.12, snug: 0.95 }, { d: -0.12, snug: 0.5 }] })));
  check("a slack tie says to drag it snug", /slack/.test(skillNote("splint", "armL", { ...holds, holds: false, ties: [{ d: 0.12, snug: 0.2 }, { d: -0.12, snug: 0.5 }] })));
  check("ties too close to the injury say to move them away",
    /too close to the injury/.test(skillNote("splint", "armL", { ...holds, holds: false, ties: [{ d: 0.02, snug: 0.6 }, { d: -0.02, snug: 0.6 }] })));
  const loose = { at: 0, covers: true, holds: false, ties: [{ d: 0.12, snug: 0.5 }, { d: -0.12, snug: 0.5 }] };
  check("a close attempt says it does not hold yet", /does not hold yet/.test(skillNote("splint", "armL", loose)));
}

// ---- bandage notes -----------------------------------------------------------------------------
{
  check("held pressure gets a note on what to keep doing", /kept pressure on the wound/.test(skillNote("bandage", "armR", { done: true, held: 30, pressing: true })));
  check("letting up early says pressure builds only while steady", /let up before the bleeding stopped/.test(skillNote("bandage", "armR", { done: false, pressing: true, held: 12 })));
  check("an aborted attempt says to keep the hand there", /stopped before the pressure held/.test(skillNote("bandage", "armR", { done: false, aborted: true })));
  check("no pressure says to use the heel of the hand", /heel of one hand/.test(skillNote("bandage", "armR", { done: false, pressing: false })));
}

// ---- airway notes ------------------------------------------------------------------------------
{
  const opa = { kind: "opa", size: 4, result: { opensAirway: true, seated: true, fault: null } };
  const npa = { kind: "npa", size: 30, result: { opensAirway: true, seated: true, fault: null } };
  check("a seated oral airway gets a note on turning it", /opened the airway/.test(skillNote("airway", "opa-4", opa)) && /turned it/.test(skillNote("airway", "opa-4", opa)));
  check("a seated nasal airway gets a note on the floor of the nose", /floor of the nose/.test(skillNote("airway", "npa-30", npa)));
  check("tongue back says to start inverted and turn", /Start the oral airway inverted/.test(skillNote("airway", "opa-4", { kind: "opa", size: 4, result: { fault: "tongueBack" } })));
  check("turbinates says to aim straight back", /straight back along the floor/.test(skillNote("airway", "npa-30", { kind: "npa", size: 30, result: { fault: "turbinate" } })));
  check("epistaxis says to lubricate and not force", /Lubricate the tip/.test(skillNote("airway", "npa-30", { kind: "npa", size: 30, result: { fault: "epistaxis" } })));
  check("short OPA says to measure mouth to jaw", /corner of the mouth to the angle of the jaw/.test(skillNote("airway", "opa-3", { kind: "opa", size: 3, result: { fault: "short" } })));
  check("long NPA says to measure nostril to tragus", /nostril to the tragus/.test(skillNote("airway", "npa-32", { kind: "npa", size: 32, result: { fault: "long" } })));
  check("not seated says to carry it to the opening", /did not seat/.test(skillNote("airway", "opa-4", { kind: "opa", size: 4, result: { seated: false, fault: null } })));
}

// ---- wiring ------------------------------------------------------------------------------------
{
  const room = src("src/sim3d/SkillsRoom3d.jsx");
  const sceneUi = src("src/sim3d/call/sceneUi.js");
  const menu = src("src/sim3d/StartMenu3d.jsx");
  check("the skills room uses the real airway adjunct session", /import \{ createAdjunctSession \} from "\.\/interact\/adjunctSession\.js"/.test(room));
  check("the skills room uses the real splint tool", /import \{ createSplintTool \} from "\.\/trauma\/splint\.js"/.test(room));
  check("the skills room uses the real direct pressure tool", /import \{ createPressureTool \} from "\.\/trauma\/pressure\.js"/.test(room));
  check("the skills room uses the real trauma close-up", /import \{ createCloseUp \} from "\.\/trauma\/closeUp\.js"/.test(room));
  check("the skills room uses the real hands-on hands", /import \{ createHandsOn, bodySites \} from "\.\/people\/handsOn\.js"/.test(room));
  check("the skills room and the call share the manual BP interaction",
    /import \{ createManualBpHands, bpGaugeSvg \} from "\.\/interact\/manualBpHands\.js"/.test(room)
    && /import \{ bpGaugeSvg, createManualBpHands \} from "\.\.\/interact\/manualBpHands\.js"/.test(sceneUi));
  check("the room shows a note after every attempt", /skillNote\(a\.skill, a\.choice, got/.test(room) && /practice note/.test(room));
  check("the room has no call timer or shift score", !/setInterval|createShiftPanel|rateCall|shiftScore/.test(room));
  check("the main menu lazy-loads the skills room and has a button for it",
    /const SkillsRoom3d = lazy\(\(\) => import\("\.\/SkillsRoom3d\.jsx"\)\);/.test(menu)
    && /setScreen\("skills"\)/.test(menu) && /Skills room/.test(menu)
    && /<SkillsRoom3d onExit=\{title\} \/>/.test(menu));
  const features = src("FEATURES.md");
  check("FEATURES.md names the skills room", /[Ss]kills room/.test(features));
  const wish = src("WISHLIST.md");
  check("WISHLIST.md no longer lists the skills room", !/A skills room: practice one hands-on procedure outside a call\./.test(wish));
  const fresh = ["src/sim3d/skillsRoom.js", "src/sim3d/SkillsRoom3d.jsx", "src/sim3d/interact/manualBpHands.js"];
  check("the new skills room files exist and have no protected imports",
    fresh.every((f) => existsSync(join(ROOT, f)) && !/from\s+["'][^"']*(physiology|physio\/|data\/drugs|data\/procedures)/.test(src(f))));
  check("the skills room modules have no em dash", fresh.every((f) => !src(f).includes("\u2014")));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
