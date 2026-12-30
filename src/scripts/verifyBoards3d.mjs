// The job board and course board in 3D: what is pinned up, and that taking a sheet follows the
// campaign's own rules. Pure Node. Run: node src/scripts/verifyBoards3d.mjs
import { boardCards, boardGrid } from "../sim3d/story/scenes/boardCards.js";
import { newLifeGame } from "../sim3d/life/lifeWorld.js";
import { visibleJobs, COURSES, applyBlock, courseBlock } from "../campaign/life.js";

let pass = 0, fail = 0;
const ok = (c, name) => { if (c) pass++; else { fail++; console.log("FAIL", name); } };

const g = { ...newLifeGame({ path: "university" }), money: 500 };
const jobs = boardCards(g, "jobs");
ok(jobs.length === visibleJobs(g).length, "a sheet for every job the story shows");
ok(jobs.every((c) => c.title && c.pay && c.when && c.from !== undefined), "each says what it is, the pay and when");
ok(jobs.findIndex((c) => c.section !== "EMS") >= jobs.filter((c) => c.section === "EMS").length, "EMS first");
ok(jobs.every((c) => c.mine || c.reason === applyBlock(g, c.id)), "the reason not to is the campaign's");
const open = jobs.find((c) => !c.mine && !c.reason);
ok(!!open, "something can be applied for");
const hired = open.act(g);
const after = boardCards(hired, "jobs").find((c) => c.id === open.id);
ok(hired.life.jobs.includes(open.id) ? after.label === "Quit" && after.stamp === "YOURS" : true, "a job taken is stamped and can be quit");
if (hired.life.jobs.includes(open.id)) ok(!after.act(hired).life.jobs.includes(open.id), "quitting takes it off");

const courses = boardCards(g, "courses");
ok(courses.length === Object.keys(COURSES).length, "a sheet for every course");
ok(courses.every((c) => c.reason === courseBlock(g, c.id)), "course reasons are the campaign's");
const first = courses.find((c) => c.id === "firstaid");
const signed = first.act(g);
ok(signed.life.course?.id === "firstaid" && signed.money === g.money - COURSES.firstaid.cost, "signing up costs the fee");
ok(boardCards(signed, "courses").find((c) => c.id === "firstaid").stamp === "SIGNED UP", "and the sheet says so");

const grid = boardGrid(jobs.length, 0.2, 0.26, 0.03);
const spots = jobs.map((_, i) => grid.at(i).join());
ok(new Set(spots).size === jobs.length, "no two sheets in one place");
ok(jobs.every((_, i) => Math.abs(grid.at(i)[0]) < grid.width / 2 && Math.abs(grid.at(i)[1]) < grid.height / 2), "every sheet is on the board");

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
