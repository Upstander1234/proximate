// boardCards.js: what is pinned to the job board and the course board (board.jsx). The same jobs,
// courses and rules as the 2D hub's panels (campaign/LifeHub.jsx JobBoard and CourseBoard, both over
// campaign/life.js). Pure: no Babylon, no DOM. src/scripts/verifyBoards3d.mjs.
import {
  JOBS, COURSES, CERT_NAME, LOCATIONS, DAYS, SEASONS, clock, dateText, visibleJobs, applyBlock, applyJob,
  quitJob, readiness, courseBlock, enrollCourse,
} from "../../../campaign/life.js";

/** When a job or course meets, in words. */
export const schedule = (job) => (job.selfScheduled ? "set your own hours"
  : `${job.days.map((d) => DAYS[d].slice(0, 3)).join("/")} ${clock(job.start)} to ${clock(job.start + job.hours)}`
    + `${Array.isArray(job.seasons) ? `, ${job.seasons.map((s) => SEASONS[s]).join(" and ")} only` : ""}`
    + `${job.rotationLen ? `, ${job.rotationLen} days on and ${job.rotationLen} off` : ""}`);

function jobCard(g, id) {
  const job = JOBS[id], mine = g.life.jobs.includes(id), ems = job.ems !== false;
  return {
    id, title: job.name, from: job.employer, pay: `$${job.pay}/h`, when: schedule(job), about: job.desc,
    note: [job.calls ? "runs calls" : "shift work", ems ? (job.volunteer ? "volunteer" : readiness(g, id).label) : null].filter(Boolean).join(", "),
    section: ems ? "EMS" : "Other work", mine, stamp: mine ? "YOURS" : null,
    label: mine ? "Quit" : "Apply", reason: mine ? null : applyBlock(g, id),
    act: (s) => (s.life.jobs.includes(id) ? quitJob(s, id) : applyJob(s, id)),
  };
}

function courseCard(g, id) {
  const c = COURSES[id], mine = g.life.course?.id === id, held = (g.life.certs || []).includes(c.gives.cert);
  return {
    id, title: c.name, from: LOCATIONS[c.location].name, pay: `$${c.cost}`, when: schedule(c), about: c.desc,
    note: mine ? `Signed up: ${dateText(g.life.course.startDay)} to ${dateText(g.life.course.endDay)}` : held ? CERT_NAME[c.gives.cert] : "",
    section: "Courses", mine, stamp: mine ? "SIGNED UP" : held ? "PASSED" : null,
    label: "Sign up", reason: courseBlock(g, id), act: (s) => enrollCourse(s, id),
  };
}

/** The cards on the board for a story screen key: "jobs" or "courses". */
export function boardCards(g, kind) {
  if (kind === "courses") return Object.keys(COURSES).map((id) => courseCard(g, id));
  const cards = visibleJobs(g).map((id) => jobCard(g, id));
  return [...cards.filter((c) => c.section === "EMS"), ...cards.filter((c) => c.section !== "EMS")];
}

/** Rows and columns for n sheets `w` x `h` meters with `gap` between them, about twice as wide as tall. */
export function boardGrid(n, w, h, gap) {
  const cols = Math.max(1, Math.ceil(Math.sqrt((n * 2 * (h + gap)) / (w + gap))));
  const rows = Math.ceil(n / cols);
  return { cols, rows, width: cols * (w + gap) + gap, height: rows * (h + gap) + gap,
    at: (i) => [((i % cols) - (cols - 1) / 2) * (w + gap), ((rows - 1) / 2 - Math.floor(i / cols)) * (h + gap)] };
}
