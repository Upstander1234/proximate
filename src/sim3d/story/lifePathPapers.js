// lifePathPapers.js: what is written on the three papers on the bedroom desk, where Zero-To-Hero's
// first choice is made (lifePathStage.js). Pure: no Babylon, no DOM, so Node can check it. The pros and
// cons are campaign/life.js PATHS, so the papers never say something the rules do not.
import { JOBS, PATHS } from "../../campaign/life.js";

const ad = (id, pay) => `${JOBS[id].name}, ${JOBS[id].employer}, $${pay} an hour`;

/** In desk order, left to right. `id` is the PATHS key the paper chooses. */
export const PAPERS = [
  { id: "university", label: "University acceptance letter", style: "letter",
    head: "Northwood University", sub: "Office of Admissions", title: "You're in.",
    body: "We are pleased to offer you a place in this fall's class." },
  { id: "community", label: "Community college catalog", style: "catalog",
    head: "Northwood Community College", sub: "Course catalog", title: "Evening classes",
    body: "Keep your days. Take your classes on Tuesday and Thursday nights." },
  { id: "workforce", label: "Now hiring flyer", style: "flyer",
    head: "Now hiring", sub: "Northwood. No degree needed.", title: "Start this week",
    body: `${ad("barista", JOBS.barista.pay)}. ${ad("stocker", JOBS.stocker.pay)}.` },
].map((p) => ({ ...p, choice: PATHS[p.id].name, pros: PATHS[p.id].pros, cons: PATHS[p.id].cons }));

/** One paper as plain text, for screen readers and the no-3D fallback. */
export const paperText = (p) => `${p.head}. ${p.sub}. ${p.title} ${p.body} `
  + `Good: ${p.pros.join(". ")}. The catch: ${p.cons.join(". ")}.`;
