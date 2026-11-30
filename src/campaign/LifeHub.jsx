// The Zero-To-Hero open week, drawn like a life-sim visual novel: the place you're in fills the screen, you stand
// in it, a slim top bar carries time and needs, picture buttons along the bottom are what you can do here, and
// "Go out" opens the town as a board of picture cards. Rules live in life.js; this only draws them.
import { useEffect, useState } from "react";
import { C, MONO } from "../theme.js";
import { avatarSrc, spriteFraming } from "../avatar/index.js";
import { useAvatarVersion } from "../avatar/useAvatarVersion.js";
import { SCENE_PATCHES } from "./scenePatches.js";
import {
  LOCATIONS, ACTIVITIES, JOBS, RENT, GRACE_HOURS, DAYS, LEVEL_NAME, dayName, clock, timeOfDay, energyOf, blockedReason,
  isOpen, nextShift, startableShift, doActivity, travel, wait, applyBlock, applyJob, quitJob, readiness, workShift,
  PATHS, classesOf, classNow, nextClass, attendClass,
  dateText, burnoutLabel, COURSES, CERT_NAME, courseBlock, enrollCourse, courseSessionNow, attendCourse,
} from "./life.js";
import { dueInterrupt, waitingHere, resolveEvent, eventById, speaker, portraitOf } from "./storyEvents.js";
import LecturePlayer from "../education/LecturePlayer.jsx";
import { lecturesFor } from "../education/lectures.js";

// Painted scene per place (public/assets/backgrounds/life/). Places without one yet get a tinted backdrop.
const IMG = "/assets/backgrounds/life/";
// Generated with Canva's image tool (owner-approved). Library and rec center are generated in Canva but not yet
// exported at full size (credit quota); the rest are still to be made. Prompts: src/assets/backgrounds/LifeScenes.md.
const LIFE_SCENES = { home: "apartment.jpg", station: "patrol_station.jpg", library: "library.jpg", gym: "rec_center.jpg",
  diner: "diner.jpg", park: "park.jpg", arena: "arena.jpg", dispatch: "dispatch.jpg", hospital: "hospital.jpg", crosswind: "crosswind.jpg",
  ems4: "ems_station.jpg", lecture: "lecture_hall.jpg", college: "community_college.jpg", rescue: "volunteer_rescue.jpg" };
const TINT = { diner: "#7a3b2e", park: "#3d6b48", arena: "#3b2f6b", dispatch: "#1f3550", hospital: "#3e6670", crosswind: "#4f5c6b",
  ems4: "#6b3434", lecture: "#5c4a33", college: "#3f4f63", rescue: "#5b4636" };
const sceneStyle = (id) => (LIFE_SCENES[id]
  ? { backgroundImage: `url(${IMG}${LIFE_SCENES[id]})`, backgroundSize: "cover", backgroundPosition: "center" }
  : { background: `radial-gradient(ellipse at 50% 35%, ${TINT[id] || "#333"} 0%, #0b0f12 85%)` });
// Evening and night darken the scene.
const shade = (h) => (h >= 21 || h < 6 ? 0.55 : h >= 18 ? 0.3 : 0);
// The scene's own light, so the avatar is lit like the room it stands in: colour, shadow colour, and the side the
// main light comes from (the avatar stands on the left of the frame).
const SCENE_LIGHT = {
  home: { light: "#ffd9a0", shadow: "#5a3a2a", from: "right" }, // low sun through the window
  station: { light: "#fff1d6", shadow: "#2e3550", from: "right" },
  library: { light: "#fff4dc", shadow: "#3a3048", from: "right" },
  gym: { light: "#eef6ff", shadow: "#2a3448", from: "left" },
  hospital: { light: "#eaf6ff", shadow: "#23394a", from: "left" },
  dispatch: { light: "#8fb8ff", shadow: "#0e1630", from: "right" },
  arena: { light: "#c8a8ff", shadow: "#1e1636", from: "right" },
};
function sceneLight(loc, hour) {
  const base = SCENE_LIGHT[loc] || { light: "#f4ecdf", shadow: "#2a2a3a", from: "right" };
  const night = hour >= 20 || hour < 6;
  return { ...base, light: night ? "#9fb4e8" : base.light, shadow: night ? "#141a36" : base.shadow, strength: night ? 0.85 : 0.6 };
}

const ICON = { sleep: "🛏️", nap: "😴", cook: "🍳", readText: "📖", jobBoard: "📋", study: "📚", studyGroup: "👥", lift: "🏋️", run: "🏃",
  walk: "🌳", eatOut: "🍽️", crewHang: "☕", checkRig: "🧰", rideAlong: "🚑", edObserve: "🩺", courses: "🎓" };

// A story event playing: its lines one at a time, then its choices, then the chosen reply. The choice is applied to
// the game the moment it is picked (resolveEvent); the reply lines are only shown.
function StoryScene({ g, scene, setScene, set }) {
  const ev = eventById(scene.id);
  if (!ev) return null;
  const lines = scene.choice == null ? ev.lines : (ev.choices?.[scene.choice]?.reply || []);
  const atEnd = scene.step >= lines.length - 1;
  const line = lines[Math.min(scene.step, lines.length - 1)];
  const next = () => setScene({ ...scene, step: scene.step + 1 });
  const close = () => setScene(null);
  const pick = (i) => { set((s) => resolveEvent(s, ev.id, i)); if (ev.choices[i].reply?.length) setScene({ ...scene, choice: i, step: 0 }); else close(); };
  const showChoices = scene.choice == null && atEnd;
  const btn = { ...glass, color: "#fff", padding: "10px 16px", cursor: "pointer", textAlign: "left", fontSize: 14 };
  // whoever speaks in this scene stands on the right while it plays
  const cast = [...ev.lines, ...(ev.choices || []).flatMap((c) => c.reply || [])].map((l) => l.who).find((w) => portraitOf(w));
  const face = cast && portraitOf(cast);
  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 40, display: "flex", alignItems: "flex-end", justifyContent: "center", padding: 24,
      background: ev.bg ? `linear-gradient(rgba(0,0,0,0.15), rgba(0,0,0,0.45)), url(/assets/backgrounds/events/${ev.bg}.jpg) center/cover` : "rgba(0,0,0,0.35)" }}>
      {face && <img src={face} alt="" onError={(e) => { e.currentTarget.style.display = "none"; }}
        style={{ position: "absolute", right: "6%", bottom: 0, height: "88%", pointerEvents: "none", filter: `drop-shadow(0 10px 24px rgba(0,0,0,0.5))${line?.who === cast ? "" : " brightness(0.6)"}` }} />}
      <div style={{ ...glass, background: "rgba(11,15,18,0.9)", width: "min(900px, 100%)", padding: "18px 22px" }}>
        <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: ".16em", color: C.amber, marginBottom: 8 }}>{ev.title.toUpperCase()}</div>
        {line && <>
          {line.who && <div style={{ fontWeight: 600, color: line.who === "you" ? C.hr : "#ffd28a", marginBottom: 4 }}>{speaker(line.who, g)}</div>}
          <div style={{ fontSize: 16, lineHeight: 1.6, color: line.who ? "#fff" : C.dim, fontStyle: line.who ? "normal" : "italic" }}>{line.text}</div>
        </>}
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 14 }}>
          {!atEnd && <button onClick={next} style={{ ...btn, alignSelf: "flex-end" }}>Next ▸</button>}
          {showChoices && (ev.choices?.length
            ? ev.choices.map((c, i) => <button key={i} onClick={() => pick(i)} style={btn}>{c.text}</button>)
            : <button onClick={() => { set((s) => resolveEvent(s, ev.id, null)); close(); }} style={{ ...btn, alignSelf: "flex-end" }}>Continue ▸</button>)}
          {scene.choice != null && atEnd && <button onClick={close} style={{ ...btn, alignSelf: "flex-end" }}>Continue ▸</button>}
        </div>
      </div>
    </div>
  );
}

function CourseBoard({ g, set, onClose }) {
  const btn = { ...glass, color: C.text, padding: "6px 12px", fontSize: 13, cursor: "pointer" };
  const k = g.life.course;
  return (
    <div style={{ position: "absolute", inset: 0, background: "rgba(5,8,10,0.9)", zIndex: 20, overflow: "auto", padding: "72px 32px 32px" }}>
      <div style={{ maxWidth: 900, margin: "0 auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <h2 style={{ fontSize: 22, fontWeight: 600, margin: 0 }}>EMS courses</h2>
          <button onClick={onClose} style={btn}>Close</button>
        </div>
        <p style={{ fontSize: 13, color: C.dim, margin: "4px 0 12px" }}>
          Terms start on the first day of each season. First Aid runs every Saturday. Fees you can't cover go on a student loan.
          {k ? ` You are signed up for ${COURSES[k.id].name} (${dateText(k.startDay)} to ${dateText(k.endDay)}, ${k.attended} sessions so far).` : ""}
        </p>
        {(g.life.certs || []).length > 0 && <p style={{ fontSize: 13, color: C.hr, margin: "0 0 12px" }}>You hold: {g.life.certs.map((c) => CERT_NAME[c]).join(", ")}.</p>}
        {Object.entries(COURSES).map(([id, c]) => {
          const why = courseBlock(g, id);
          return (
            <div key={id} style={{ display: "flex", gap: 14, alignItems: "center", padding: "10px 0", borderTop: "1px solid rgba(255,255,255,0.1)" }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>{c.name} <span style={{ color: C.dim, fontWeight: 400 }}>· ${c.cost}</span></div>
                <div style={{ fontSize: 12, color: C.dim }}>{c.desc}</div>
                <div style={{ fontFamily: MONO, fontSize: 10, color: C.faint, marginTop: 4 }}>{sched(c)} · {LOCATIONS[c.location].name}</div>
              </div>
              <button disabled={!!why} onClick={() => set((s) => enrollCourse(s, id))} title={why || ""}
                style={{ ...btn, opacity: why ? 0.5 : 1, cursor: why ? "not-allowed" : "pointer", background: why ? glass.background : C.blue, color: "#fff", maxWidth: 260 }}>
                {why || "Sign up"}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const STORY_LABEL = {
  campaignCh1SupervisorTalk: "Your supervisor wants a word",
  campaignCh8InternshipReview: "Your preceptor is waiting to review the internship",
};

function Meter({ icon, value, warn }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const col = v < 20 ? C.red : v < warn ? C.amber : C.hr;
  return (
    <div title={`${v}`} style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <span style={{ fontSize: 15 }}>{icon}</span>
      <div style={{ width: 64, height: 6, background: "rgba(255,255,255,0.15)", borderRadius: 3 }}>
        <div style={{ width: `${v}%`, height: 6, background: col, borderRadius: 3 }} />
      </div>
    </div>
  );
}

const glass = { background: "rgba(11,15,18,0.72)", backdropFilter: "blur(6px)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 8 };
const sched = (job) => `${job.days.map((d) => DAYS[d].slice(0, 3)).join("/")} ${clock(job.start)} to ${clock(job.start + job.hours)}`;

function effectText(a) {
  const e = a.effects || {};
  const parts = [];
  if (a.hours) parts.push(a.hours < 1 ? `${a.hours * 60} min` : `${a.hours} h`);
  if (e.money) parts.push(`${e.money > 0 ? "+" : "-"}$${Math.abs(e.money)}`);
  for (const s of ["fitness", "knowledge", "confidence"]) if (e[s]) parts.push(`${s} +${e[s]}`);
  return parts.join(" · ");
}

function Town({ g, set, onClose }) {
  const life = g.life;
  return (
    <div style={{ position: "absolute", inset: 0, background: "rgba(5,8,10,0.92)", zIndex: 20, overflow: "auto", padding: "72px 32px 32px" }}>
      <div style={{ maxWidth: 1100, margin: "0 auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 16 }}>
          <h2 style={{ fontSize: 22, fontWeight: 600, margin: 0 }}>Northwood</h2>
          <button onClick={onClose} style={{ ...glass, color: C.text, padding: "6px 14px", cursor: "pointer" }}>Stay here</button>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(200px,1fr))", gap: 14 }}>
          {Object.entries(LOCATIONS).map(([id, L]) => {
            const here = id === life.location;
            const open = isOpen(id, life.day, life.hour + L.travel);
            const work = life.jobs.some((j) => JOBS[j].location === id);
            const cls = classesOf(life)?.location === id;
            return (
              <button key={id} disabled={here} onClick={() => { set((s) => travel(s, id)); onClose(); }}
                style={{ position: "relative", height: 132, borderRadius: 8, overflow: "hidden", border: here ? `2px solid ${C.amber}` : "1px solid rgba(255,255,255,0.15)",
                  cursor: here ? "default" : "pointer", padding: 0, textAlign: "left", ...sceneStyle(id) }}>
                <div style={{ position: "absolute", inset: 0, background: open ? "linear-gradient(transparent 40%, rgba(0,0,0,0.85))" : "rgba(0,0,0,0.65)" }} />
                <div style={{ position: "absolute", left: 10, right: 10, bottom: 8, color: "#fff" }}>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{L.name}</div>
                  <div style={{ fontFamily: MONO, fontSize: 10, opacity: 0.8 }}>
                    {here ? "You are here" : open ? `${Math.round(L.travel * 60)} min away` : "Closed now"}
                    {work ? " · work" : ""}{cls ? " · class" : ""}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function JobBoard({ g, set, onClose }) {
  const btn = { ...glass, color: C.text, padding: "6px 12px", fontSize: 13, cursor: "pointer" };
  return (
    <div style={{ position: "absolute", inset: 0, background: "rgba(5,8,10,0.9)", zIndex: 20, overflow: "auto", padding: "72px 32px 32px" }}>
      <div style={{ maxWidth: 900, margin: "0 auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <h2 style={{ fontSize: 22, fontWeight: 600, margin: 0 }}>EMS job board</h2>
          <button onClick={onClose} style={btn}>Close</button>
        </div>
        <p style={{ fontSize: 13, color: C.dim, margin: "4px 0 12px" }}>
          Your level: {LEVEL_NAME[Math.min(4, { layperson: 0, emr: 1, emt: 2, aemt: 3, paramedic: 4 }[g.level] ?? 0)]}. Each Sunday, employers review anyone who is short of what the job needs.
        </p>
        {Object.entries(JOBS).map(([id, job]) => {
          const mine = g.life.jobs.includes(id);
          const why = mine ? null : applyBlock(g, id);
          const r = readiness(g, id);
          const rc = r.label === "Safe" ? C.hr : r.label === "Risky" ? C.amber : C.red;
          return (
            <div key={id} style={{ display: "flex", gap: 14, alignItems: "center", padding: "10px 0", borderTop: "1px solid rgba(255,255,255,0.1)" }}>
              <div style={{ width: 120, height: 68, borderRadius: 6, flexShrink: 0, ...sceneStyle(job.location) }} />
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>{job.name} <span style={{ color: C.dim, fontWeight: 400 }}>· {job.employer}</span></div>
                <div style={{ fontSize: 12, color: C.dim }}>{job.desc}</div>
                <div style={{ fontFamily: MONO, fontSize: 10, color: C.faint, marginTop: 4 }}>
                  {sched(job)} · ${job.pay}/h · {job.calls ? "runs calls" : "shift work"} · <span style={{ color: rc }}>{job.volunteer ? "volunteer" : r.label}</span>
                </div>
              </div>
              {mine
                ? <button onClick={() => set((s) => quitJob(s, id))} style={btn}>Quit</button>
                : <button disabled={!!why} onClick={() => set((s) => applyJob(s, id))} title={why || ""}
                    style={{ ...btn, opacity: why ? 0.5 : 1, cursor: why ? "not-allowed" : "pointer", background: why ? glass.background : C.blue, color: "#fff" }}>
                    {why || "Apply"}
                  </button>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function LifeHub({ g, setG, onStartCallShift }) {
  useAvatarVersion(); // engine avatars swap in when their GPU render finishes
  const [panel, setPanel] = useState(null); // "town" | "jobs" | "schedule" | "courses" | null
  const [scene, setScene] = useState(null);  // { id, step, choice } while a story event plays
  const life = g.life;
  const here = LOCATIONS[life.location];
  const acts = ACTIVITIES.filter((a) => a.at.includes(life.location));
  const upcoming = nextShift(life);
  const nowJob = startableShift(life);
  const cls = classesOf(life);
  const clsNext = nextClass(life);
  const inClassNow = classNow(life);
  const tuition = PATHS[life.path]?.tuition || 0;
  const daysToRent = life.rentDueDay - life.day;
  const atWork = life.jobs.find((id) => JOBS[id].location === life.location);
  const portrait = avatarSrc(g.avatar, { uniform: atWork ? JOBS[atWork].uniform : null, expression: life.mood < 30 ? "tired" : life.mood > 70 ? "happy" : "neutral",
    painted: sceneLight(life.location, life.hour),
    name: g.playerLast || g.playerFirst, rank: ({ layperson: "EMS", emr: "EMR", emt: "EMT", aemt: "AEMT", paramedic: "PARAMEDIC" })[g.level] ?? "EMS" });

  // The newest log lines pop up as toasts and fade.
  const logLen = (life.log || []).length;
  // A new life brings a different log, so "seen" is remembered per log (keyed by its first line).
  const sig = life.log?.[0] ? `${life.log[0].day}|${life.log[0].hour}|${life.log[0].text}` : "";
  const [mark, setMark] = useState({ sig, len: logLen });
  const seen = mark.sig === sig ? Math.min(mark.len, logLen) : 0;
  const toasts = (life.log || []).slice(seen).slice(-3);
  useEffect(() => {
    if (mark.sig === sig && mark.len === logLen) return;
    const t = setTimeout(() => setMark({ sig, len: logLen }), 4500);
    return () => clearTimeout(t);
  }, [sig, logLen, mark]);

  const set = (fn) => setG((s) => fn(s));
  // An interrupting story event plays as soon as it is due (arrival, the opening, a crisis): derived from the game,
  // so it shows up the moment the state makes it due; stepping through it then lives in `scene`.
  const due = scene ? null : dueInterrupt(g);
  const shown = scene || (due ? { id: due.id, step: 0, choice: null } : null);
  // a scene set somewhere else (the diner collapse) shows that place while it plays
  const sceneLoc = (shown && eventById(shown.id)?.after?.goto) || life.location;
  const waiting = waitingHere(g);
  const inCourseNow = courseSessionNow(life);
  const course = life.course && COURSES[life.course.id];
  const classLectures = inCourseNow ? lecturesFor(life.course.id, life.course.attended + 1) : [];
  const startShift = () => (JOBS[nowJob].calls ? onStartCallShift(nowJob) : set((s) => workShift(s, nowJob)));
  const openStory = () => set((s) => ({ ...s, life: { ...s.life, storyPending: null }, phase: s.life.storyPending }));
  const runActivity = (a) => { if (a.board) setPanel("jobs"); if (a.course) setPanel("courses"); set((s) => doActivity(s, a.id)); };
  const big = { ...glass, color: "#fff", padding: "12px 18px", cursor: "pointer", textAlign: "left", minWidth: 280 };

  return (
    <div style={{ position: "relative", height: "calc(100vh - 48px)", minHeight: 560, overflow: "hidden", color: C.text, ...sceneStyle(sceneLoc) }}>
      {/* Our own corrections painted over the generated scene (same cover fit as the background image). */}
      {LIFE_SCENES[life.location] && SCENE_PATCHES[life.location] && (
        <svg viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" aria-hidden="true"
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
          dangerouslySetInnerHTML={{ __html: SCENE_PATCHES[life.location]() }} />
      )}
      <div style={{ position: "absolute", inset: 0, background: `rgba(5,10,30,${shade(life.hour)})`, transition: "background .6s" }} />
      {!LIFE_SCENES[life.location] && (
        <div style={{ position: "absolute", top: "38%", width: "100%", textAlign: "center", fontSize: 13, color: "rgba(255,255,255,0.35)" }}>
          Scene art for {here.name} is coming.
        </div>
      )}

      {/* Top bar */}
      <div style={{ position: "absolute", top: 12, left: 12, right: 12, zIndex: 30, ...glass, display: "flex", alignItems: "center", gap: 20, padding: "8px 14px", flexWrap: "wrap" }}>
        <div>
          <span style={{ fontFamily: MONO, fontSize: 20, color: "#fff" }}>{clock(life.hour)}</span>
          <span style={{ fontSize: 12, color: C.dim, marginLeft: 8 }}>{dateText(life.day)} · {timeOfDay(life.hour)}</span>
        </div>
        <Meter icon="⚡" value={energyOf(g)} warn={35} />
        <Meter icon="🍞" value={life.satiety} warn={30} />
        <Meter icon="🙂" value={life.mood} warn={35} />
        <span title="Stamina: how much work you can take" style={{ fontFamily: MONO, fontSize: 11, color: C.dim }}>STAMINA {Math.round(life.stamina ?? 40)}</span>
        <span title="Burnout builds from shifts and no days off; days off, friends and rest bring it down"
          style={{ fontFamily: MONO, fontSize: 11, color: (life.burnout || 0) >= 60 ? C.red : (life.burnout || 0) >= 30 ? C.amber : C.dim }}>
          BURNOUT {Math.round(life.burnout || 0)} ({burnoutLabel(life.burnout || 0)})</span>
        <div style={{ fontFamily: MONO, fontSize: 11, color: C.dim }}>
          FIT {Math.round(g.fitness ?? 10)} · KNOW {Math.round(g.knowledge ?? 10)} · CONF {Math.round(g.confidence ?? 10)} · REP {g.reputation ?? 0}
          {life.school ? ` · STANDING ${life.school.standing}` : ""}
        </div>
        <div style={{ marginLeft: "auto", display: "flex", gap: 8, alignItems: "center" }}>
          <span style={{ fontFamily: MONO, fontSize: 14, color: (g.money || 0) < RENT + tuition ? C.amber : C.hr }}>${g.money || 0}</span>
          <button onClick={() => setPanel(panel === "schedule" ? null : "schedule")} style={{ ...glass, color: C.text, padding: "4px 10px", cursor: "pointer" }}>📅 Week</button>
          <button onClick={() => setPanel("town")} style={{ ...glass, color: C.text, padding: "4px 10px", cursor: "pointer" }}>🗺️ Go out</button>
        </div>
      </div>

      {/* Toasts */}
      <div style={{ position: "absolute", top: 70, left: 12, zIndex: 25, display: "flex", flexDirection: "column", gap: 6, maxWidth: 420 }}>
        {toasts.map((l, i) => (
          <div key={seen + i} style={{ ...glass, padding: "8px 12px", fontSize: 13 }}>
            <span style={{ fontFamily: MONO, fontSize: 10, color: C.faint, marginRight: 8 }}>{clock(l.hour)}</span>{l.text}
          </div>
        ))}
      </div>

      {/* Week panel */}
      {panel === "schedule" && (
        <div style={{ position: "absolute", top: 70, right: 12, zIndex: 25, ...glass, padding: "12px 16px", width: 320, fontSize: 13, lineHeight: 1.7 }}>
          {upcoming
            ? <div>Next shift: {JOBS[upcoming.jobId].name}, {upcoming.day === life.day ? "today" : dayName(upcoming.day)} at {clock(upcoming.start)}</div>
            : <div>No shifts scheduled. Check the job board.</div>}
          {course && <div>{course.name}: {life.day < life.course.startDay ? `starts ${dateText(life.course.startDay)}` : `${sched(course)}, ends ${dateText(life.course.endDay)}`}</div>}
          {cls && clsNext && <div>Next class: {clsNext.day === life.day ? "today" : dayName(clsNext.day)} at {clock(clsNext.start)}</div>}
          <div style={{ color: daysToRent <= 1 && (g.money || 0) < RENT + tuition ? C.amber : C.text }}>
            Rent ${RENT}{tuition ? ` and tuition $${tuition}` : ""} due {daysToRent <= 0 ? "tonight" : `in ${daysToRent} day${daysToRent > 1 ? "s" : ""}`}
          </div>
          {g.debt ? <div>Student loan: ${g.debt}</div> : null}
          <div style={{ marginTop: 8, color: C.dim }}>Your jobs</div>
          {life.jobs.length === 0 && <div style={{ color: C.faint }}>None yet.</div>}
          {life.jobs.map((id) => <div key={id}>{JOBS[id].name} <span style={{ fontFamily: MONO, fontSize: 10, color: C.faint }}>{sched(JOBS[id])}</span></div>)}
          <div style={{ marginTop: 8, color: C.dim }}>Recently</div>
          {(life.log || []).slice(-5).reverse().map((l, i) => (
            <div key={i} style={{ fontSize: 12, color: C.dim }}><span style={{ fontFamily: MONO, fontSize: 10, color: C.faint }}>{dayName(l.day).slice(0, 3)} {clock(l.hour)} </span>{l.text}</div>
          ))}
        </div>
      )}

      {/* You */}
      {portrait && (
        // Framed like a visual-novel sprite: large, cropped at the knees by the bottom of the screen.
        <img src={portrait} alt="You" style={{ position: "absolute", ...(spriteFraming(g.avatar) ?? { left: "4%", bottom: "-78%", height: "165%" }), zIndex: 5,
          filter: "drop-shadow(0 10px 24px rgba(0,0,0,0.45))", pointerEvents: "none" }} />
      )}

      {/* Place name and the thing you're expected to do */}
      <div style={{ position: "absolute", right: 24, top: "22%", zIndex: 10, display: "flex", flexDirection: "column", gap: 10, alignItems: "flex-end" }}>
        <div style={{ ...glass, padding: "10px 16px", textAlign: "right" }}>
          <div style={{ fontSize: 22, fontWeight: 600, color: "#fff" }}>{here.name}</div>
          <div style={{ fontSize: 13, color: C.dim, maxWidth: 340 }}>{here.blurb}</div>
        </div>
        {life.location === "station" && life.storyPending && (
          <button onClick={openStory} style={{ ...big, border: `1px solid ${C.amber}` }}>
            <div style={{ color: C.amber, fontWeight: 600 }}>💬 {STORY_LABEL[life.storyPending] || "Someone is waiting for you"}</div>
          </button>
        )}
        {waiting.map((ev) => (
          <button key={ev.id} onClick={() => setScene({ id: ev.id, step: 0, choice: null })} style={{ ...big, border: `1px solid ${C.amber}` }}>
            <div style={{ color: C.amber, fontWeight: 600 }}>💬 {ev.title}</div>
          </button>
        ))}
        {inCourseNow && (
          <button onClick={() => (classLectures.length ? setPanel("lecture") : set((s) => attendCourse(s)))} style={{ ...big, border: `1px solid ${C.hr}` }}>
            <div style={{ fontWeight: 600, color: C.hr }}>🎓 Go to your {course.name} session</div>
            <div style={{ fontSize: 12, color: C.dim }}>{clock(course.start)} to {clock(course.start + course.hours)}. Miss more than a quarter and you're dropped before the exam.</div>
          </button>
        )}
        {inClassNow && (
          <button onClick={() => set((s) => attendClass(s))} style={{ ...big, border: `1px solid ${C.hr}` }}>
            <div style={{ fontWeight: 600, color: C.hr }}>🎓 Go to {cls.name.toLowerCase()}</div>
            <div style={{ fontSize: 12, color: C.dim }}>{clock(cls.start)} to {clock(cls.start + cls.hours)}. Attendance counts toward your standing.</div>
          </button>
        )}
        {nowJob && (
          <button onClick={startShift} style={{ ...big, background: "rgba(77,124,255,0.9)", border: `1px solid ${C.blue}` }}>
            <div style={{ fontWeight: 600 }}>🚨 Start your {JOBS[nowJob].name} shift</div>
            <div style={{ fontSize: 12, opacity: 0.9 }}>
              {clock(JOBS[nowJob].start)} to {clock(JOBS[nowJob].start + JOBS[nowJob].hours)}, ${JOBS[nowJob].pay}/h. {JOBS[nowJob].calls ? "You'll run calls." : "The hours pass on the job."} Expected by {clock(JOBS[nowJob].start + GRACE_HOURS)}.
            </div>
          </button>
        )}
      </div>

      {/* What you can do here */}
      <div style={{ position: "absolute", left: 12, right: 12, bottom: 12, zIndex: 10, display: "flex", gap: 10, overflowX: "auto", paddingBottom: 4 }}>
        {acts.map((a) => {
          const why = blockedReason(a, g);
          return (
            <button key={a.id} disabled={!!why} onClick={() => runActivity(a)} title={a.desc}
              style={{ ...glass, flex: "0 0 150px", height: 118, padding: "10px 10px 8px", textAlign: "left", color: "#fff",
                opacity: why ? 0.5 : 1, cursor: why ? "not-allowed" : "pointer", display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: 26 }}>{ICON[a.id] || "•"}</span>
              <span style={{ fontWeight: 600, fontSize: 13, marginTop: 4, lineHeight: 1.25 }}>{a.name}</span>
              <span style={{ fontFamily: MONO, fontSize: 9.5, color: why ? C.amber : C.faint, marginTop: "auto" }}>{why || effectText(a)}</span>
            </button>
          );
        })}
        <button onClick={() => set((s) => wait(s, 1))} style={{ ...glass, flex: "0 0 96px", height: 118, color: "#fff", cursor: "pointer" }}>
          <div style={{ fontSize: 26 }}>⏳</div><div style={{ fontSize: 13 }}>Wait 1 h</div>
        </button>
      </div>

      {panel === "town" && <Town g={g} set={set} onClose={() => setPanel(null)} />}
      {panel === "jobs" && <JobBoard g={g} set={set} onClose={() => setPanel(null)} />}
      {panel === "courses" && <CourseBoard g={g} set={set} onClose={() => setPanel(null)} />}
      {panel === "lecture" && classLectures.length > 0 && (
        <div style={{ position: "absolute", inset: 0, zIndex: 35, background: "rgba(5,8,10,0.85)", overflow: "auto", padding: "80px 24px 24px" }}>
          <LecturePlayer lectures={classLectures} caseSeed={life.day} speaker={life.course.id === "firstaid" ? "Dana Reyes" : null}
            onDone={(r) => { set((s) => attendCourse(s, r)); setPanel(null); }} />
        </div>
      )}
      {shown && <StoryScene g={g} scene={shown} setScene={setScene} set={set} />}
    </div>
  );
}
