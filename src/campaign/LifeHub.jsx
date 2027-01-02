// The Zero-To-Hero open week, drawn like a life-sim visual novel: the place you're in fills the screen, you stand
// in it, a slim top bar carries time and needs, picture buttons along the bottom are what you can do here, and
// "Go out" opens the town as a board of picture cards. Rules live in life.js; this only draws them.
import { useEffect, useLayoutEffect, useRef, useState, useContext } from "react";
import "../sim3d/meshopt.js";
import { C, MONO } from "../theme.js";
// theme dim/faint read about 3:1 on the translucent hub panels; these two pass 4.5:1 (readable over the scene paintings)
const HUB_DIM = "#B4C2CA";
const HUB_FAINT = "#8FA0AA";
import PhoneUI from "./PhoneUI.jsx";
import { avatarSrc, spriteFraming } from "../avatar/index.js";
import { useAvatarVersion } from "../avatar/useAvatarVersion.js";
import {
  LOCATIONS, ACTIVITIES, JOBS, RENT, GRACE_HOURS, DAYS, SEASONS, LEVEL_NAME, dayName, clock, timeOfDay, energyOf, blockedReason,
  visibleJobs,
  nextShift, startableShift, doActivity, travel, wait, applyBlock, applyJob, quitJob, readiness, workShift,
  PATHS, classesOf, classNow, nextClass, attendClass,
  dateText, burnoutLabel, COURSES, CERT_NAME, courseBlock, enrollCourse, courseSessionNow, attendCourse,
  pagedJob, startPagedShift, waitForCall, declineCall, onShiftNow,
  packStatus, PACK_PANELS, OPENING_DAY, activityShown, usd, scaledMoney,
} from "./life.js";
import { VEHICLES, buyBlock, buyCampusPermit, buyBusPass, buyVehicle, licenseValid, payTickets, sellVehicle } from "./transport.js";
import { bac, crashing, hungover, unpaidFines } from "./conduct.js";
import { dueInterrupt, waitingHere, resolveEvent, choiceBlock, eventById, speaker, portraitOf, choiceOutcome, cprGrade, BEA_BP, CAST, storyClockAdvance } from "./storyEvents.js";
import { VnViewContext } from "../components/vnView.js";
import StoryBeat3d from "../sim3d/story/beat/StoryBeat3d.jsx";
import { BEAT3D_IDS } from "../sim3d/story/beat/beats.js";
import { homeKind } from "../sim3d/life/homePlans.js";
import { hubChromeVisible } from "./hubLayout.js";
import LecturePlayer from "../education/LecturePlayer.jsx";
import CprMinigame from "../components/CprMinigame.jsx";
import Call911Step from "../components/Call911Step.jsx";
import { CprViewContext } from "../sim3d/story/cpr/view.js";
import BpMinigame from "../components/BpMinigame.jsx";
import BpStory3d from "../sim3d/story/minigame/BpStory3d.jsx";
import { PROCEDURE_OUTCOME } from "../procedureOutcome.js";
import { staminaFitness } from "./core.js";
import { Dresser, Shop } from "./ClothesPanels.jsx";
import { useClothing } from "./useClothing.js";
import { starterCloset } from "./clothing.js";
import { lecturesFor } from "../education/lectures.js";
import { SCEN } from "../data/scenarios.js";
import TownMap from "./TownMap.jsx";
import TownMap3d from "../sim3d/story/scenes/TownMap3d.jsx";
import MetroMap3d from "../sim3d/story/MetroMap3d.jsx";
import OffshoreMap3d from "../sim3d/story/OffshoreMap3d.jsx";
import { iconFor } from "./activityIcon.js";
import MetroMap from "./MetroMap.jsx";
import OffshoreMap from "./OffshoreMap.jsx";
import { publicUrl } from "../publicUrl.js";
import PeoplePanel from "./PeoplePanel.jsx";
import { isLongActivity, startActivitySession, tickActivitySession, cancelActivitySession, sessionProgress } from "./activitySession.js";
import { dueShiftMoment, resolveShiftMoment, partnerMoraleOf, partnerMoraleLabel, meetShiftRelationships } from "./relationships3d.js";

// Painted scene per place (public/assets/backgrounds/life/). Places without one yet get a tinted backdrop.
const IMG = publicUrl("/assets/backgrounds/life/");
// Generated with Canva's image tool (owner-approved). Library and rec center are generated in Canva but not yet
// exported at full size (credit quota); the rest are still to be made. Prompts: src/assets/backgrounds/LifeScenes.md.
const LIFE_SCENES = { home: "apartment.jpg", station: "patrol_station.jpg", library: "library.jpg", gym: "rec_center.jpg",
  diner: "diner.jpg", park: "park.jpg", arena: "arena.jpg", dispatch: "dispatch.jpg", hospital: "hospital.jpg", crosswind: "crosswind.jpg",
  ems4: "ems_station.jpg", lecture: "lecture_hall.jpg", college: "community_college.jpg", rescue: "volunteer_rescue.jpg",
  thrift: "thrift.jpg", mall: "mall.jpg", coffee: "coffee.jpg", grocery: "grocery.jpg", bar: "bar.jpg", dealership: "dealership.jpg", bikeshop: "bikeshop.jpg" }; // thrift and mall: local FLUX.2 klein (tools/avatar/scenes), 2026-12-01
const TINT = { thrift: "#5b4a3a", mall: "#3d4a63", diner: "#7a3b2e", park: "#3d6b48", arena: "#3b2f6b", dispatch: "#1f3550", hospital: "#3e6670", crosswind: "#4f5c6b",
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
  walk: "🌳", eatOut: "🍽️", crewHang: "☕", checkRig: "🧰", rideAlong: "🚑", edObserve: "🩺", courses: "🎓",
  coffee: "☕", coffeeStudy: "📚", groceries: "🛒", drink: "🥤", trivia: "🧠", callFamily: "📞", tv: "📺",
  pickup: "🏀", swim: "🏊", donateBlood: "🩸", drinks: "🍻", smokeUp: "🌿", studyPills: "💊", bump: "✨",
  shopliftMall: "🛍️", shopliftThrift: "🧥", browseCars: "🚗", browseBikes: "🚲", garage: "🅿️", court: "⚖️", payFines: "💵" };

// Stable stub patient for Beatrice's pressure: BpMinigame reads the truth from pat.vitals(). Outside render so the
// minigame sees the same object every frame.
const BEA_PAT = { vitals: () => ({ sbp: BEA_BP.sbp, dbp: BEA_BP.dbp, hr: 74, spo2: 97, rr: 14, consciousness: "awake" }) };
const NOOP = () => {};
// The hub's own Skip/Step out buttons sit above the minigame overlay (zIndex 200) in a corner, clear of its controls.
const MG_CORNER = { position: "fixed", top: 12, right: 12, zIndex: 210, display: "flex", gap: 8 };
const MG_BTN = { background: "rgba(11,15,18,0.9)", color: "#fff", border: "1px solid rgba(255,255,255,0.25)", borderRadius: 8,
  padding: "8px 14px", cursor: "pointer", fontSize: 13 };

// A story event playing: its lines one at a time, then its choices, then the chosen reply. A plain choice is applied
// to the game the moment it is picked (resolveEvent). A hands-on choice (ch.minigame) first plays its bridge lines,
// then the minigame; the choice is resolved with the minigame's result and the reply shown is the one that result
// produced (choiceOutcome). The opening arrest and Beatrice's pressure go straight to their hands-on step instead
// of offering a multiple-choice menu; aborting the minigame holds the player there until it is done.
function StoryScene({ g, scene, setScene, set, bar }) {
  const ev = eventById(scene.id);
  const cprViews = useContext(CprViewContext);
  // The lines now on screen: the bridge to a minigame, the event's own lines, or the reply to a choice.
  const mgChoice = scene.mg != null ? ev?.choices?.[scene.mg] : null;
  // The openers do not offer a menu that can bypass the hands-on step: they go to their one hands-on choice.
  const forcedChoice = ev && (ev.id === "diner_collapse" || ev.id === "home_bea_bp")
    ? (ev.choices || []).findIndex((c) => c.minigame) : -1;
  const needs911 = !!(mgChoice?.call911 && !scene.called911);
  const playing = (mgChoice ? (needs911 ? [] : (mgChoice.bridge || mgChoice.reply))
    : scene.choice == null ? ev?.lines : (scene.reply || ev?.choices?.[scene.choice]?.reply)) || [];
  // In 3D whoever speaks stands in the room (sim3d/story/vn) instead of as a flat picture.
  const vn = useContext(VnViewContext);
  const firstName = (id) => (CAST[id]?.name.startsWith("Dr.") ? CAST[id].name : CAST[id]?.name.split(" ")[0]);
  const speakers = [...new Set([...(ev?.lines ?? []), ...playing].map((l) => l.who).filter((w) => CAST[w]))];
  const speakerKey = speakers.join(" "), current = firstName(playing[Math.min(scene.step, playing.length - 1)]?.who) ?? null;
  const beatEntry = { speakers: speakers.map(firstName), current,
    known: Object.fromEntries(speakers.map((id) => [firstName(id), { gender: CAST[id].gender, role: CAST[id].role }])) };
  useEffect(() => {
    if (!vn) return undefined;
    const ids = speakerKey ? speakerKey.split(" ") : [];
    vn.store.report("week-event", { speakers: ids.map(firstName), current,
      known: Object.fromEntries(ids.map((id) => [firstName(id), { gender: CAST[id].gender, role: CAST[id].role }])) });
    return () => vn.store.remove("week-event");
  }, [vn, speakerKey, current]); // firstName only reads CAST
  // The diner call's clock runs while the 911 call and compressions play: one game minute per ten real seconds.
  useEffect(() => {
    if (ev?.id !== "diner_collapse" || scene.choice != null) return undefined;
    const id = setInterval(() => set((s) => storyClockAdvance(s, 1)), 1000);
    return () => clearInterval(id);
  }, [ev?.id, scene.choice, set]);
  useEffect(() => {
    if (!ev || forcedChoice < 0 || scene.choice != null || scene.mg != null) return;
    if (scene.step >= (ev.lines?.length ?? 1) - 1) setScene({ ...scene, mg: forcedChoice, step: 0, playing: false });
  });
  if (!ev) return null;
  const lines = playing;
  const atEnd = scene.step >= lines.length - 1;
  const line = lines[Math.min(scene.step, lines.length - 1)];
  const next = () => setScene({ ...scene, step: scene.step + 1 });
  const close = () => setScene(null);
  // resolve choice i with a minigame result (null: skipped or nothing done) and show the reply that result produced
  const finish = (i, result) => {
    set((s) => resolveEvent(s, ev.id, i, result));
    const reply = choiceOutcome(ev.id, i, result).reply;
    if (reply.length) setScene({ id: scene.id, choice: i, reply, step: 0 }); else close();
  };
  const pick = (i) => {
    if (ev.choices[i].minigame) { setScene({ ...scene, mg: i, step: 0, playing: false }); return; }
    set((s) => resolveEvent(s, ev.id, i)); if (ev.choices[i].reply?.length) setScene({ ...scene, choice: i, step: 0 }); else close();
  };
  const onBp = (outcome, detail) => {
    if (outcome === PROCEDURE_OUTCOME.SUCCESS) finish(scene.mg, { sbp: detail?.sbp, dbp: detail?.dbp });
    else if (outcome === PROCEDURE_OUTCOME.FAILED) finish(scene.mg, { failed: true });
    else setScene({ ...scene, playing: false });   // cancelled or aborted: the player stays on the pressure step
  };
  const showChoices = scene.choice == null && !mgChoice && forcedChoice < 0 && atEnd;
  const btn = { ...glass, color: "#fff", padding: "10px 16px", cursor: "pointer", textAlign: "left", fontSize: 14 };
  // whoever speaks in this scene stands on the right while it plays
  const cast = [...ev.lines, ...(ev.choices || []).flatMap((c) => c.reply || [])].map((l) => l.who).find((w) => portraitOf(w));
  const face = !vn && cast && portraitOf(cast);
  const boxEl = (
    <div style={{ ...glass, background: "rgba(11,15,18,0.9)", width: "min(900px, 100%)", padding: "18px 22px" }}>
      <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: ".16em", color: C.amber, marginBottom: 8 }}>{ev.title.toUpperCase()}</div>
      {line && <>
        {line.who && <div style={{ fontWeight: 600, color: line.who === "you" ? C.hr : "#ffd28a", marginBottom: 4 }}>{speaker(line.who, g)}</div>}
        <div style={{ fontSize: 16, lineHeight: 1.6, color: line.who ? "#fff" : HUB_DIM, fontStyle: line.who ? "normal" : "italic" }}>{line.text}</div>
      </>}
      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 14 }}>
        {!atEnd && <button onClick={next} style={{ ...btn, alignSelf: "flex-end" }}>Next ▸</button>}
        {showChoices && (ev.choices?.length
          ? ev.choices.map((c, i) => { const why = choiceBlock(g, ev.id, i);
              return <button key={i} disabled={!!why} onClick={() => pick(i)} style={{ ...btn, opacity: why ? 0.5 : 1, cursor: why ? "default" : "pointer" }}>{c.text}{why ? ` (${why})` : ""}</button>; })
          : <button onClick={() => { set((s) => resolveEvent(s, ev.id, null)); close(); }} style={{ ...btn, alignSelf: "flex-end" }}>Continue ▸</button>)}
        {mgChoice && atEnd && !scene.playing && !needs911 && <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button onClick={() => setScene({ ...scene, playing: true })} style={btn}>{mgChoice.minigame === "cpr" ? "Take over ▸" : "Take her pressure ▸"}</button>
        </div>}
        {scene.choice != null && atEnd && <button onClick={close} style={{ ...btn, alignSelf: "flex-end" }}>Continue ▸</button>}
      </div>
    </div>
  );
  const extras = (
    <>
      {needs911 && <Call911Step onDone={() => setScene({ ...scene, called911: true, step: 0, playing: false })} />}
    {mgChoice && scene.playing && <>
        {mgChoice.minigame === "cpr" && <CprMinigame View={scene.id === "diner_collapse" ? cprViews?.diner : null} open kind="cpr" pat={null} fitness={staminaFitness(g)} crew={[]} interrupted={false}
          onProgress={NOOP} onFinish={(sum) => finish(scene.mg, sum)} onAbort={() => setScene({ ...scene, playing: false })} onHandoff={NOOP} />}
        {mgChoice.minigame === "bp" && (vn ? <BpStory3d open onResolve={onBp} />
          : <BpMinigame open kind="bp" pat={BEA_PAT} interrupted={false} onResolve={onBp} />)}
      </>}
    </>
  );
  const oldPanel = (
    <div style={{ position: "absolute", inset: 0, zIndex: 40, display: "flex", alignItems: "flex-end", justifyContent: "center", padding: 24, overflowY: "auto",
      background: vn ? "rgba(0,0,0,0.12)" : ev.bg ? `linear-gradient(rgba(0,0,0,0.15), rgba(0,0,0,0.45)), url(${publicUrl(`/assets/backgrounds/events/${ev.bg}.jpg`)}) center/cover` : "rgba(0,0,0,0.35)" }}>
      {face && <img src={face} alt="" onError={(e) => { e.currentTarget.style.display = "none"; }}
        style={{ position: "absolute", right: "6%", bottom: 0, height: `min(88%, calc(100% - ${bar + 8}px))`, pointerEvents: "none", filter: `drop-shadow(0 10px 24px rgba(0,0,0,0.5))${line?.who === cast ? "" : " brightness(0.6)"}` }} />}
      {boxEl}
      {extras}
    </div>
  );
  if (vn && BEAT3D_IDS.has(scene.id)) {
    return (
      <StoryBeat3d beatId={scene.id} save={g} entries={[beatEntry]} step={scene.step} fallback={oldPanel}
        onSkip={() => setScene({ ...scene, step: Math.max(0, lines.length - 1) })}>
        {boxEl}{extras}
      </StoryBeat3d>
    );
  }
  return oldPanel;
}

// The 2D fallback around the First Aid intro box while the 3D room is not ready.
function oldCoursePanel(box) {
  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 40, display: "flex", alignItems: "center", justifyContent: "center", padding: 24, background: "rgba(0,0,0,0.55)" }}>
      {box}
    </div>
  );
}

// First Aid's hands-on check after the lectures: compressions on the manikin, graded like the diner (cprGrade). A
// pass attends the session with the lecture result unchanged; a miss gets a word from Dana and an unlimited, free
// Retry (a new key remounts the minigame so its counts reset). "Step out" leaves without attending.
export function FirstAidCheck({ g, check, setCheck, set }) {
  const cprViews = useContext(CprViewContext);
  const vn = useContext(VnViewContext);
  const [intro, setIntro] = useState(true);
  const done = (sum) => {
    if (cprGrade(sum) === "good") { set((s) => attendCourse(s, check.result)); setCheck(null); }
    else setCheck({ ...check, failed: true });
  };
  const courseEntry = { speakers: ["Dana"], current: "Dana",
    known: { Dana: { gender: "female", role: "Paramedic and CPR instructor" } } };
  const introBox = (
    <div style={{ ...glass, background: "rgba(11,15,18,0.92)", width: "min(680px, 100%)", padding: "18px 22px" }}>
      <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: ".16em", color: C.amber, marginBottom: 8 }}>FIRST AID AND CPR</div>
      <div style={{ fontWeight: 600, color: "#ffd28a", marginBottom: 4 }}>{speaker("dana", g)}</div>
      <div style={{ fontSize: 16, lineHeight: 1.6, color: "#fff" }}>Pair up on the mats. Manikin is ready. Hands on the chest when you are.</div>
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 14 }}>
        <button onClick={() => setIntro(false)} style={MG_BTN}>Start compressions</button>
      </div>
    </div>
  );
  if (vn && cprViews?.course && intro && !check.failed) {
    return (
      <>
        <StoryBeat3d beatId="firstaid_course" save={g} entries={[courseEntry]} step={1} fallback={oldCoursePanel(introBox)}
          onSkip={() => setIntro(false)}>{introBox}</StoryBeat3d>
        <div style={MG_CORNER}><button onClick={() => setCheck(null)} style={MG_BTN}>Step out</button></div>
      </>
    );
  }
  return (
    <>
      {!check.failed && <CprMinigame key={check.key} View={cprViews?.course} open kind="cpr" pat={null} fitness={staminaFitness(g)} crew={[]} interrupted={false}
        onProgress={NOOP} onFinish={done} onAbort={() => done(null)} onHandoff={NOOP} />}
      {check.failed && (
        <div style={{ position: "fixed", inset: 0, zIndex: 200, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(0,0,0,0.8)" }}>
          <div style={{ ...glass, background: "rgba(11,15,18,0.95)", width: "min(560px, 92%)", padding: "18px 22px" }}>
            <div style={{ fontWeight: 600, color: "#ffd28a", marginBottom: 4 }}>{speaker("dana", g)}</div>
            <div style={{ fontSize: 16, lineHeight: 1.6, color: "#fff" }}>Not yet. Lock your elbows, shoulders right over your hands, and let the chest come all the way back up. Again when you're ready.</div>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 14 }}>
              <button onClick={() => setCheck({ ...check, failed: false, key: check.key + 1 })} style={MG_BTN}>Retry</button>
            </div>
          </div>
        </div>
      )}
      <div style={MG_CORNER}><button onClick={() => setCheck(null)} style={MG_BTN}>Step out</button></div>
    </>
  );
}

function CourseBoard({ g, set, onClose }) {
  const btn = { ...glass, color: C.text, padding: "6px 12px", fontSize: 13, cursor: "pointer" };
  const k = g.life.course;
  return (
    <div style={{ position: "absolute", inset: 0, background: "rgba(5,8,10,0.9)", zIndex: 32, overflow: "auto", padding: "32px 32px 32px", color: C.text }}>
      <div style={{ maxWidth: 900, margin: "0 auto", background: "rgb(11,15,18)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 8, padding: 20 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <h2 style={{ fontSize: 22, fontWeight: 600, margin: 0 }}>EMS courses</h2>
          <button onClick={onClose} style={btn}>Close</button>
        </div>
        <p style={{ fontSize: 13, color: HUB_DIM, margin: "4px 0 12px" }}>
          Terms start on the first day of each season. First Aid runs every Saturday and is paid in cash. Fees for the other courses that you can't cover go on a student loan.
          {k ? ` You are signed up for ${COURSES[k.id].name} (${dateText(k.startDay)} to ${dateText(k.endDay)}, ${k.attended} sessions so far).` : ""}
        </p>
        {(g.life.certs || []).length > 0 && <p style={{ fontSize: 13, color: C.hr, margin: "0 0 12px" }}>You hold: {g.life.certs.map((c) => CERT_NAME[c]).join(", ")}.</p>}
        {Object.entries(COURSES).map(([id, c]) => {
          const why = courseBlock(g, id);
          return (
            <div key={id} style={{ display: "flex", gap: 14, alignItems: "center", padding: "10px 0", borderTop: "1px solid rgba(255,255,255,0.1)" }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>{c.name} <span style={{ color: HUB_DIM, fontWeight: 400 }}>· ${c.cost}</span></div>
                <div style={{ fontSize: 12, color: HUB_DIM }}>{c.desc}</div>
                <div style={{ fontFamily: MONO, fontSize: 10, color: HUB_FAINT, marginTop: 4 }}>{sched(c)} · {LOCATIONS[c.location].name}</div>
              </div>
              <button disabled={!!why} onClick={() => set((s) => enrollCourse(meetShiftRelationships(s, { courseId: id }), id))} title={why || ""}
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
const sched = (job) => job.selfScheduled ? "set your own hours"
  : `${job.days.map((d) => DAYS[d].slice(0, 3)).join("/")} ${clock(job.start)} to ${clock(job.start + job.hours)}${Array.isArray(job.seasons) ? `, ${job.seasons.map((s) => SEASONS[s]).join(" and ")} only` : ""}${job.rotationLen ? `, ${job.rotationLen} days on and ${job.rotationLen} off` : ""}`;

const CAT_NAME = { newems: "New to EMS", altcareers: "Other careers", nonclinical: "Side work", travel2: "Travel" };
function effectText(a, g) {
  const life = g.life;
  // A pantry meal is free: show what this will actually cost.
  const e = a.usesPantry ? { ...a.effects, money: (life.pantry || 0) > 0 ? 0 : -9 } : a.effects || {};
  const parts = [];
  if (a.hours) parts.push(a.hours < 1 ? `${a.hours * 60} min` : `${a.hours} h`);
  if (e.money) parts.push(`${e.money > 0 ? "+" : "-"}${usd(Math.abs(scaledMoney(g, e.money)))}`);
  for (const s of ["fitness", "knowledge", "confidence"]) if (e[s]) parts.push(`${s} +${e[s]}`);
  return parts.join(" · ");
}

function Town({ g, set, onClose, overCity = false }) {
  const [mode, setMode] = useState("walk");
  const [risky, setRisky] = useState(false);
  const [skipFare, setSkipFare] = useState(false);
  const [tab, setTab] = useState("town");
  const tabs = [
    { id: "town", label: "Town" },
    { id: "metro", label: "Metro area" },
    ...(g.life.altcareers?.career === "offshore" ? [{ id: "offshore", label: "Offshore platform" }] : []),
  ];
  return (
    <div style={{ position: "absolute", inset: 0, background: overCity ? "rgba(5,8,10,0.55)" : "rgba(5,8,10,0.92)", zIndex: 32, overflow: "auto", padding: "32px 32px 32px" }}>
      <div style={{ maxWidth: 1100, margin: "0 auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 12 }}>
          <h2 style={{ fontSize: 22, fontWeight: 600, margin: 0 }}>Northwood</h2>
          <button onClick={onClose} style={{ ...glass, color: C.text, padding: "6px 14px", cursor: "pointer" }}>Stay here</button>
        </div>
        {tabs.length > 1 && (
          <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
            {tabs.map((t) => (
              <button key={t.id} onClick={() => setTab(t.id)} style={{ ...glass, color: "#fff", padding: "5px 12px", cursor: "pointer", borderColor: tab === t.id ? C.amber : "rgba(255,255,255,0.12)" }}>{t.label}</button>
            ))}
          </div>
        )}
        {tab === "town" && (overCity
          ? <TownMap3d g={g} onPick={(id) => { set((s) => travel(s, id, { mode, risky, skipFare })); onClose(); }}
            mode={mode} setMode={setMode} risky={risky} setRisky={setRisky} skipFare={skipFare} setSkipFare={setSkipFare} />
          : <TownMap g={g} onPick={(id) => { set((s) => travel(s, id, { mode, risky, skipFare })); onClose(); }}
            mode={mode} setMode={setMode} risky={risky} setRisky={setRisky} skipFare={skipFare} setSkipFare={setSkipFare} />)}
        {tab === "metro" && (overCity
          ? <MetroMap3d metro={null} onClose={() => setTab("town")} />
          : <div style={{ height: "min(70vh, 640px)", position: "relative" }}><MetroMap metro={null} onClose={() => setTab("town")} /></div>)}
        {tab === "offshore" && (overCity ? <OffshoreMap3d /> : <OffshoreMap />)}
      </div>
    </div>
  );
}

function DealerPanel({ g, set, kind, onClose }) {
  const btn = { ...glass, color: C.text, padding: "6px 12px", fontSize: 13, cursor: "pointer" };
  const transport = g.life.transport || {};
  const owned = transport[kind];
  const paidJob = (jobId) => (JOBS[jobId]?.pay || 0) > 0;
  return (
    <div style={{ position: "absolute", inset: 0, background: "rgba(5,8,10,0.94)", zIndex: 32, overflow: "auto", padding: "32px" }}>
      <div style={{ maxWidth: 900, margin: "0 auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <h2 style={{ fontSize: 22, fontWeight: 600, margin: 0 }}>{kind === "car" ? "Northwood Motors" : "Riverside Cycles"}</h2>
          <button onClick={onClose} style={btn}>Close</button>
        </div>
        {Object.entries(VEHICLES).filter(([, vehicle]) => vehicle.kind === kind).map(([id, vehicle]) => {
          const reason = buyBlock(g, id, {}, { isPaidJob: paidJob });
          const financeReason = kind === "car" ? buyBlock(g, id, { finance: true }, { isPaidJob: paidJob }) : null;
          const details = kind === "car"
            ? `Gas $${vehicle.gasPerKm.toFixed(2)}/km · breakdown ${vehicle.breakdownPerTrip * 100}% · insurance $${vehicle.insuranceWeekly}/week`
            : `${vehicle.speed} km/h · ${vehicle.lock} lock`;
          return (
            <div key={id} style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", padding: "14px 0", borderTop: "1px solid rgba(255,255,255,0.1)" }}>
              <div style={{ flex: 1, minWidth: 220 }}>
                <div style={{ fontWeight: 600 }}>{vehicle.name} · ${vehicle.price}</div>
                <div style={{ fontSize: 12, color: HUB_DIM }}>{details}</div>
              </div>
              <button disabled={!!reason} title={reason || ""} onClick={() => set((s) => buyVehicle(s, id, {}, { isPaidJob: paidJob }))}
                style={{ ...btn, opacity: reason ? 0.5 : 1, cursor: reason ? "not-allowed" : "pointer" }}>Buy</button>
              {kind === "car" && <button disabled={!!financeReason} title={financeReason || ""}
                onClick={() => set((s) => buyVehicle(s, id, { finance: true }, { isPaidJob: paidJob }))}
                style={{ ...btn, opacity: financeReason ? 0.5 : 1, cursor: financeReason ? "not-allowed" : "pointer" }}>Finance</button>}
            </div>
          );
        })}
        {owned && <div style={{ borderTop: "1px solid rgba(255,255,255,0.1)", paddingTop: 14 }}>
          <span style={{ marginRight: 12 }}>You own {VEHICLES[owned]?.name}.</span>
          <button onClick={() => set((s) => sellVehicle(s, kind))} style={btn}>Sell</button>
        </div>}
      </div>
    </div>
  );
}

function GaragePanel({ g, set, onClose }) {
  const btn = { ...glass, color: C.text, padding: "6px 12px", fontSize: 13, cursor: "pointer" };
  const transport = g.life.transport || {};
  const unpaid = (transport.tickets || []).filter((ticket) => !ticket.paid);
  const fine = (price) => (g.money || 0) < price ? `Need $${price}` : "";
  return (
    <div style={{ position: "absolute", inset: 0, background: "rgba(5,8,10,0.94)", zIndex: 32, overflow: "auto", padding: "32px" }}>
      <div style={{ ...glass, maxWidth: 760, margin: "0 auto", padding: 18, lineHeight: 1.8 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <h2 style={{ fontSize: 22, fontWeight: 600, margin: 0 }}>Garage</h2>
          <button onClick={onClose} style={btn}>Close</button>
        </div>
        <div>Car: {transport.car ? VEHICLES[transport.car]?.name : "None"}</div>
        <div>Bike: {transport.bike ? VEHICLES[transport.bike]?.name : "None"}</div>
        <div>Car loan: {transport.carLoan ? `$${transport.carLoan.balance.toFixed(2)} balance, $${transport.carLoan.weekly.toFixed(2)} weekly` : "None"}</div>
        <div>Parking tickets: {unpaid.length ? unpaid.map((ticket) => `$${ticket.amount}`).join(", ") : "None"}</div>
        <div>License: {licenseValid(g) ? "Valid" : `Suspended through day ${transport.license?.suspendedUntil}`}</div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
          <button disabled={!!fine(40)} title={fine(40)} onClick={() => set((s) => buyBusPass(s))} style={btn}>Buy bus pass · $40</button>
          <button disabled={!!fine(90)} title={fine(90)} onClick={() => set((s) => buyCampusPermit(s))} style={btn}>Buy campus permit · $90</button>
          <button disabled={!unpaid.length} onClick={() => set((s) => payTickets(s))} style={btn}>Pay tickets</button>
        </div>
      </div>
    </div>
  );
}

function JobBoard({ g, set, onClose }) {
  const btn = { ...glass, color: C.text, padding: "6px 12px", fontSize: 13, cursor: "pointer" };
  return (
    <div style={{ position: "absolute", inset: 0, background: "rgba(5,8,10,0.9)", zIndex: 32, overflow: "auto", padding: "32px 32px 32px" }}>
      <div style={{ maxWidth: 900, margin: "0 auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <h2 style={{ fontSize: 22, fontWeight: 600, margin: 0 }}>Job board</h2>
          <button onClick={onClose} style={btn}>Close</button>
        </div>
        <p style={{ fontSize: 13, color: HUB_DIM, margin: "4px 0 12px" }}>
          Your level: {LEVEL_NAME[Math.min(4, { layperson: 0, emr: 1, emt: 2, aemt: 3, paramedic: 4 }[g.level] ?? 0)]}. Each Sunday, employers review anyone who is short of what the job needs.
        </p>
        {["EMS", "Other work"].map((section) => (
          <section key={section}>
            <h3 style={{ fontSize: 16, fontWeight: 600, margin: "20px 0 4px" }}>{section}</h3>
            {visibleJobs(g).filter((id) => (section === "EMS") === (JOBS[id].ems !== false)).map((id) => {
              const job = JOBS[id];
              const mine = g.life.jobs.includes(id);
              const why = mine ? null : applyBlock(g, id);
              const ems = job.ems !== false;
              const r = ems ? readiness(g, id) : null;
              const rc = r?.label === "Safe" ? C.hr : r?.label === "Risky" ? C.amber : C.red;
              return (
                <div key={id} style={{ display: "flex", gap: 14, alignItems: "center", padding: "10px 0", borderTop: "1px solid rgba(255,255,255,0.1)" }}>
                  <div style={{ width: 120, height: 68, borderRadius: 6, flexShrink: 0, ...sceneStyle(job.location) }} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>
                      {job.name}{ems && <span style={{ color: HUB_DIM, fontWeight: 400 }}> · {job.employer}</span>}
                    </div>
                    <div style={{ fontSize: 12, color: HUB_DIM }}>{job.desc}</div>
                    <div style={{ fontFamily: MONO, fontSize: 10, color: HUB_FAINT, marginTop: 4 }}>
                      {sched(job)} · ${job.pay}/h · {job.calls ? "runs calls" : "shift work"} ·
                      {ems ? <span style={{ color: rc }}>{job.volunteer ? "volunteer" : r.label}</span> : ` ${job.employer}`}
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
          </section>
        ))}
      </div>
    </div>
  );
}

export default function LifeHub({ g, setG, onStartCallShift, onRunCall, initialPanel = null, onPanelsClosed = null, onPanel = null, overCity = false }) {
  const vn = useContext(VnViewContext);   // set by the 3D story only
  useAvatarVersion(); // engine avatars swap in when their GPU render finishes
  const [cat, setCat] = useState("daily");
  const [panel, setPanel] = useState(initialPanel);
  // Opened straight onto one screen (the 3D city's phone, shop or garage): closing it leaves.
  useEffect(() => { if (initialPanel && panel === null) onPanelsClosed?.(); }, [panel, initialPanel, onPanelsClosed]);
  // The 3D story may have a room for a screen opened here (sim3d/story/StoryScreens.jsx).
  useEffect(() => { onPanel?.(panel); }, [panel, onPanel]);
  // The hub fills what is left under the app header, and overlays sit below the measured top bar,
  // so nothing is clipped at the bottom or covered by a wrapped bar.
  const rootRef = useRef(null);
  const barRef = useRef(null);
  const [fit, setFit] = useState({ height: null, bar: 70 });
  const [chipsOpen, setChipsOpen] = useState(false);
  // Escape closes whichever panel is open (a story scene or call modal handles its own keys).
  useEffect(() => {
    if (!panel) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setPanel(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panel]);
  useLayoutEffect(() => {
    const measure = () => {
      const top = rootRef.current?.getBoundingClientRect().top ?? 48;
      const bar = barRef.current ? barRef.current.offsetTop + barRef.current.offsetHeight : 70;
      setFit((prev) => {
        const next = { height: Math.max(520, Math.floor(window.innerHeight - top)), bar };
        return prev.height === next.height && prev.bar === next.bar ? prev : next;
      });
    };
    measure();
    window.addEventListener("resize", measure);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    if (observer && barRef.current) observer.observe(barRef.current);
    return () => { window.removeEventListener("resize", measure); observer?.disconnect(); };
  }, []);
  useClothing();   // load the wardrobe catalog so clothing stats count (clothing.js)
  // saves from before clothing (2026-11-30) have no closet: give them the starter clothes plus whatever they wear now
  useEffect(() => {
    if (g.life && !g.life.closet) setG((s) => ({ ...s, life: { ...s.life, deliveries: [],
      closet: { ...starterCloset(), ...Object.fromEntries(Object.values(s.avatar?.wardrobe || {}).filter((v) => v?.id).map((v) => [v.id, { dirt: 0 }])) } } }));
  }, [g.life, setG]);
  const [scene, setScene] = useState(null);  // { id, step, choice } while a story event plays
  const [faCheck, setFaCheck] = useState(null);  // { result, key, failed } during First Aid's hands-on check
  const [working, setWorking] = useState(false);
  const workingRef = useRef(false);
  useEffect(() => { workingRef.current = working; }, [working]);
  const life = g.life;
  useEffect(() => {
    if (!life.activitySession) return undefined;
    const id = setInterval(() => setG((s) => tickActivitySession(s, 0.1, workingRef.current)), 100);
    return () => clearInterval(id);
  }, [life.activitySession?.id, setG]);
  useEffect(() => {
    if (!life.activitySession) return undefined;
    const down = (e) => { if (e.code === "Space" && !e.repeat) { e.preventDefault(); setWorking(true); } };
    const up = (e) => { if (e.code === "Space") setWorking(false); };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [life.activitySession?.id]);
  const here = LOCATIONS[life.location];
  // Many content packs add buttons to the same place: show one category at a time (base activities first).
  const placeActs = ACTIVITIES.filter((a) => a.at.includes(life.location) && activityShown(a, g));
  // A category gets a tab once something in it can actually be done here.
  const cats = ["daily", ...new Set(placeActs.filter((a) => a.pack && !blockedReason(a, g)).map((a) => a.pack))];
  const activeCat = cats.includes(cat) ? cat : "daily";
  const acts = placeActs.filter((a) => (a.pack || "daily") === activeCat);
  const upcoming = nextShift(life);
  const nowJob = startableShift(life);
  const cls = classesOf(life);
  const clsNext = nextClass(life);
  const inClassNow = classNow(life);
  const tuition = PATHS[life.path]?.tuition || 0;
  const daysToRent = life.rentDueDay - life.day;
  const atWork = life.jobs.find((id) => JOBS[id].location === life.location);
  const currentBac = bac(g);
  const conduct = life.conduct || {};
  const transport = life.transport || {};
  const nowAbsoluteHour = life.day * 24 + life.hour;
  const high = (conduct.uses || []).some((use) => use.sub === "cannabis" &&
    nowAbsoluteHour >= use.t && nowAbsoluteHour < use.t + 6);
  const chips = [
    ...(currentBac >= 0.08 ? [{ label: "Drunk", tone: "bad" }]
      : currentBac >= 0.03 ? [{ label: "Buzzed", tone: "warn" }] : []),
    ...(high ? [{ label: "High", tone: "warn" }] : []),
    ...(crashing(g) ? [{ label: "Crashing", tone: "bad" }] : []),
    ...(hungover(g) ? [{ label: "Hungover", tone: "warn" }] : []),
    ...packStatus(g),
  ];
  // In 3D you see through your own eyes: no picture of yourself.
  const portrait = vn ? null : avatarSrc(g.avatar, { uniform: atWork ? JOBS[atWork].uniform : null, expression: life.mood < 30 ? "tired" : life.mood > 70 ? "happy" : "neutral",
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
  const opening = life.day === OPENING_DAY && life.location === "home" && !life.seen?.arrival ? eventById("arrival") : null;
  const due = scene ? null : dueInterrupt(g) || opening;
  const shown = scene || (due ? { id: due.id, step: 0, choice: null } : null);
  // a scene set somewhere else (the diner collapse) shows that place while it plays
  const sceneLoc = (shown && eventById(shown.id)?.after?.goto) || life.location;
  // The 3D story stands the player in the place's modeled room, with whoever is speaking, instead of the painting.
  // Home follows the story's housing; a place with no room (the courthouse) is left plain.
  const roomArt = sceneLoc === "home" && homeKind(g).startsWith("dorm") ? "dorm_room.jpg" : LIFE_SCENES[sceneLoc];
  const backdrop = vn ? { background: overCity ? "transparent" : "#0E100E" } : sceneStyle(sceneLoc);
  const beat3d = !!vn && shown && BEAT3D_IDS.has(shown.id);
  // Heads go below the top bar.
  const headAt = Math.max(0.14, Math.min(0.5, (fit.bar + 36) / (fit.height || 800)));
  const waiting = waitingHere(g);
  const inCourseNow = courseSessionNow(life);
  const course = life.course && COURSES[life.course.id];
  const classLectures = inCourseNow ? lecturesFor(life.course.id, life.course.attended + 1) : [];
  const isOnShift = onShiftNow(life);
  const shiftJob = isOnShift ? JOBS[life.onShift.jobId] : null;
  const shiftEndTime = shiftJob ? clock(shiftJob.start + shiftJob.hours) : null;
  const callsRunThisShift = life.onShift ? (life.onShift.pages?.filter(p => p.done).length || 0) : 0;
  const startShift = () => {
    if (pagedJob(nowJob)) return set((s) => startPagedShift(s, nowJob));
    if (JOBS[nowJob].calls === "ch1") return onStartCallShift(nowJob);
    return set((s) => workShift(s, nowJob));
  };
  const openStory = () => set((s) => ({ ...s, life: { ...s.life, storyPending: null }, phase: s.life.storyPending }));
  const runActivity = (a) => {
    if (a.board) setPanel("jobs");
    if (a.course) setPanel("courses");
    if (a.dress) setPanel("dress");
    if (a.shop) setPanel(`shop:${a.shop}`);
    if (a.panel) setPanel(a.panel);
    if (isLongActivity(a) && !a.board && !a.course && !a.dress && !a.shop && !a.panel) {
      setWorking(false);
      set((s) => startActivitySession(s, a));
      return;
    }
    set((s) => doActivity(s, a.id));
  };
  const big = { ...glass, color: "#fff", padding: "12px 18px", cursor: "pointer", textAlign: "left", minWidth: 280 };

  return (
    <div ref={rootRef} style={{ position: "relative", height: overCity ? "100%" : fit.height ?? "calc(100vh - 68px)", minHeight: overCity ? 0 : 520, overflow: "hidden", color: C.text, ...backdrop }}>
      {/* The room is let go while a hands-on minigame has its own 3D view up, so a phone holds one scene. */}
      {vn && !overCity && roomArt && !faCheck && !scene?.playing && !beat3d ? <div style={{ position: "absolute", inset: 0, pointerEvents: "none" }}><vn.View bg={IMG + roomArt} headAt={headAt} /></div> : null}
      {/* corrections to the paintings (scenePatches.js) are baked into the files by tools/avatar/bakePatches.mjs */}
      {!overCity && <div style={{ position: "absolute", inset: 0, background: `rgba(5,10,30,${shade(life.hour)})`, transition: "background .6s" }} />}

      {/* Top bar */}
      <div ref={barRef} data-testid="hub-bar" style={{ position: "absolute", top: 12, left: 12, right: 12, zIndex: 30, ...glass, display: "flex", alignItems: "center", gap: "6px 16px", padding: "8px 14px", flexWrap: "wrap" }}>
        <div>
          <span style={{ fontFamily: MONO, fontSize: 20, color: "#fff" }}>{clock(life.hour)}</span>
          <span style={{ fontSize: 12, color: HUB_DIM, marginLeft: 8 }}>{dateText(life.day)} · {timeOfDay(life.hour)}</span>
        </div>
        <Meter icon="⚡" value={energyOf(g)} warn={35} />
        <Meter icon="🍞" value={life.satiety} warn={30} />
        <Meter icon="🙂" value={life.mood} warn={35} />
        <div style={{ order: 5, flexBasis: "100%", display: "flex", flexWrap: "wrap", gap: 6, paddingBottom: 2 }}>
          {(chipsOpen ? chips : chips.slice(0, 8)).map((chip, index) => <span key={`${chip.label}-${index}`} title={chip.label}
            style={{ ...glass, padding: "3px 7px", fontSize: 10, whiteSpace: "nowrap", color: chip.tone === "bad" ? C.red : chip.tone === "warn" ? C.amber : C.hr }}>
            {chip.label}
          </span>)}
          {chips.length > 8 && <button type="button" onClick={() => setChipsOpen((v) => !v)}
            style={{ ...glass, padding: "3px 7px", fontSize: 10, cursor: "pointer", color: HUB_DIM }}>{chipsOpen ? "Show fewer" : `+${chips.length - 8} more`}</button>}
        </div>
        <span title="Stamina: how much work you can take" style={{ fontFamily: MONO, fontSize: 11, color: HUB_DIM }}>STAMINA {Math.round(life.stamina ?? 40)}</span>
        <span title="Burnout builds from shifts and no days off; days off, friends and rest bring it down"
          style={{ fontFamily: MONO, fontSize: 11, color: (life.burnout || 0) >= 60 ? C.red : (life.burnout || 0) >= 30 ? C.amber : HUB_DIM }}>
          BURNOUT {Math.round(life.burnout || 0)} ({burnoutLabel(life.burnout || 0)})</span>
        <span title="Partner morale moves with how you treat your partner"
          style={{ fontFamily: MONO, fontSize: 11, color: HUB_DIM }}>PARTNER MORALE {partnerMoraleOf(g)} ({partnerMoraleLabel(partnerMoraleOf(g))})</span>
        <div style={{ fontFamily: MONO, fontSize: 11, color: HUB_DIM }}>
          FIT {Math.round(g.fitness ?? 10)} · KNOW {Math.round(g.knowledge ?? 10)} · CONF {Math.round(g.confidence ?? 10)} · REP {g.reputation ?? 0}
          {life.school ? ` · STANDING ${life.school.standing}` : ""}
        </div>
        <div style={{ marginLeft: "auto", display: "flex", gap: 8, alignItems: "center" }}>
          <span style={{ fontFamily: MONO, fontSize: 14, color: (g.money || 0) < RENT + tuition ? C.amber : C.hr }}>{usd(g.money)}</span>
          <button onClick={() => setPanel(panel === "schedule" ? null : "schedule")} style={{ ...glass, color: C.text, padding: "4px 10px", cursor: "pointer" }}>📅 Week</button>
          {!isOnShift && <button onClick={() => setPanel("town")} style={{ ...glass, color: C.text, padding: "4px 10px", cursor: "pointer" }}>🗺️ Go out</button>}
          <button onClick={() => setPanel(panel === "phone" ? null : "phone")} style={{ ...glass, color: C.text, padding: "4px 10px", cursor: "pointer" }}>📱 Phone</button>
          <button onClick={() => setPanel(panel === "people" ? null : "people")} style={{ ...glass, color: C.text, padding: "4px 10px", cursor: "pointer" }}>👥 People</button>
        </div>
      </div>

      {/* Toasts */}
      <div style={{ position: "absolute", top: fit.bar + 8, left: 12, zIndex: 25, pointerEvents: "none", display: "flex", flexDirection: "column", gap: 6, maxWidth: 420 }}>
        {toasts.map((l, i) => (
          <div key={seen + i} style={{ ...glass, padding: "8px 12px", fontSize: 13 }}>
            <span style={{ fontFamily: MONO, fontSize: 10, color: HUB_FAINT, marginRight: 8 }}>{clock(l.hour)}</span>{l.text}
          </div>
        ))}
      </div>

      {/* Week panel */}
      {panel === "schedule" && (
        <div style={{ position: "absolute", top: fit.bar + 8, right: 12, zIndex: 25, maxHeight: `calc(100% - ${fit.bar + 20}px)`, overflowY: "auto", ...glass, padding: "12px 16px", width: 320, fontSize: 13, lineHeight: 1.7 }}>
          {upcoming
            ? <div>Next shift: {JOBS[upcoming.jobId].name}, {upcoming.day === life.day ? "today" : dayName(upcoming.day)} at {clock(upcoming.start)}</div>
            : <div>No shifts scheduled. Check the job board.</div>}
          {course && <div>{course.name}: {life.day < life.course.startDay ? `starts ${dateText(life.course.startDay)}` : `${sched(course)}, ends ${dateText(life.course.endDay)}`}</div>}
          {cls && clsNext && <div>Next class: {clsNext.day === life.day ? "today" : dayName(clsNext.day)} at {clock(clsNext.start)}</div>}
          <div style={{ color: daysToRent <= 1 && (g.money || 0) < RENT + tuition ? C.amber : C.text }}>
            Rent ${RENT}{tuition ? ` and tuition $${tuition}` : ""} due {daysToRent <= 0 ? "tonight" : `in ${daysToRent} day${daysToRent > 1 ? "s" : ""}`}
          </div>
          {g.debt ? <div>Student loan: ${g.debt}</div> : null}
          <div style={{ marginTop: 8, color: HUB_DIM }}>Your jobs</div>
          {life.jobs.length === 0 && <div style={{ color: HUB_FAINT }}>None yet.</div>}
          {life.jobs.map((id) => <div key={id}>{JOBS[id].name} <span style={{ fontFamily: MONO, fontSize: 10, color: HUB_FAINT }}>{sched(JOBS[id])}</span></div>)}
          <div style={{ marginTop: 8, color: HUB_DIM }}>Record</div>
          <div>License: {licenseValid(g) ? "Valid" : `Suspended through day ${transport.license?.suspendedUntil}`}</div>
          <div>Unpaid parking tickets: ${(transport.tickets || []).filter((ticket) => !ticket.paid).reduce((sum, ticket) => sum + ticket.amount, 0)}</div>
          <div>Unpaid fines: ${unpaidFines(g)}</div>
          <div>Court date: {conduct.court ? `${dateText(conduct.court.day)} at ${clock(conduct.court.hour)}` : "None"}</div>
          <div>Warrant: {conduct.warrant ? "Active" : "None"}</div>
          <div>Active bans: {Object.entries(conduct.bans || {}).filter(([, until]) => until > life.day).map(([id]) => LOCATIONS[id]?.name || id).join(", ") || "None"}</div>
          <div>Failed tests: {(conduct.tests || []).filter((test) => test.positive?.length).map((test) => `${test.employer} (${test.kind})`).join(", ") || "None"}</div>
          <div style={{ marginTop: 8, color: HUB_DIM }}>Recently</div>
          {(life.log || []).slice(-5).reverse().map((l, i) => (
            <div key={i} style={{ fontSize: 12, color: HUB_DIM }}><span style={{ fontFamily: MONO, fontSize: 10, color: HUB_FAINT }}>{dayName(l.day).slice(0, 3)} {clock(l.hour)} </span>{l.text}</div>
          ))}
        </div>
      )}

      {/* You */}
      {portrait && (
        // Framed like a visual-novel sprite: large, cropped at the knees by the bottom of the screen.
        <div style={{ position: "absolute", top: fit.bar + 16, left: 0, right: 0, bottom: 0, overflow: "hidden", zIndex: 5, pointerEvents: "none" }}>
          <img src={portrait} alt="You" style={{ position: "absolute", ...(spriteFraming(g.avatar) ?? { left: "4%", bottom: "-78%", height: "165%" }),
          filter: "drop-shadow(0 10px 24px rgba(0,0,0,0.45))", pointerEvents: "none" }} />
        </div>
      )}

      {/* Place name and the thing you're expected to do */}
      {hubChromeVisible(shown) && <div style={{ position: "absolute", right: 24, top: fit.bar + 12, zIndex: 10, display: "flex", flexDirection: "column", gap: 10, alignItems: "flex-end" }}>
        <div style={{ ...glass, padding: "10px 16px", textAlign: "right" }}>
          <div style={{ fontSize: 22, fontWeight: 600, color: "#fff" }}>{here.name}</div>
          <div style={{ fontSize: 13, color: HUB_DIM, maxWidth: 340 }}>{here.blurb}</div>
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
          <button onClick={() => (classLectures.length ? setPanel("lecture")
            : life.course.id === "firstaid" ? setFaCheck({ result: null, key: 0, failed: false }) : set((s) => attendCourse(s)))} style={{ ...big, border: `1px solid ${C.hr}` }}>
            <div style={{ fontWeight: 600, color: C.hr }}>🎓 Go to your {course.name} session</div>
            <div style={{ fontSize: 12, color: HUB_DIM }}>{clock(course.start)} to {clock(course.start + course.hours)}. Miss more than a quarter and you're dropped before the exam.</div>
          </button>
        )}
        {inClassNow && (
          <button onClick={() => set((s) => attendClass(s))} style={{ ...big, border: `1px solid ${C.hr}` }}>
            <div style={{ fontWeight: 600, color: C.hr }}>🎓 Go to {cls.name.toLowerCase()}</div>
            <div style={{ fontSize: 12, color: HUB_DIM }}>{clock(cls.start)} to {clock(cls.start + cls.hours)}. Attendance counts toward your standing.</div>
          </button>
        )}
        {nowJob && !isOnShift && (
          <button onClick={startShift} style={{ ...big, background: "rgba(77,124,255,0.9)", border: `1px solid ${C.blue}` }}>
            <div style={{ fontWeight: 600 }}>🚨 Start your {JOBS[nowJob].name} shift</div>
            <div style={{ fontSize: 12, opacity: 0.9 }}>
              {clock(JOBS[nowJob].start)} to {clock(JOBS[nowJob].start + JOBS[nowJob].hours)}, ${JOBS[nowJob].pay}/h. {JOBS[nowJob].calls ? "You'll run calls." : "The hours pass on the job."} Expected by {clock(JOBS[nowJob].start + GRACE_HOURS)}.
            </div>
          </button>
        )}
        {isOnShift && (
          <div style={{ ...glass, padding: "10px 16px", marginTop: 10, border: `1px solid ${C.amber}` }}>
            <div style={{ fontWeight: 600, color: C.amber }}>On shift: {shiftJob.name} until {shiftEndTime}</div>
            <div style={{ fontSize: 12, color: HUB_DIM }}>Calls this shift: {callsRunThisShift}</div>
            <button onClick={() => set((s) => waitForCall(s))} style={{ ...glass, color: "#fff", padding: "6px 12px", marginTop: 8, cursor: "pointer" }}>Wait for a call</button>
          </div>
        )}
      </div>}

      {/* What you can do here: tabs and cards wrap, so nothing needs sideways scrolling */}
      {hubChromeVisible(shown) && <div style={{ position: "absolute", left: 12, right: 12, bottom: 12, zIndex: 10, display: "flex", flexDirection: "column", gap: 8, maxHeight: "58%" }}>
      {cats.length > 1 && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", flex: "0 0 auto" }}>
          {cats.map((c) => (
            <button key={c} onClick={() => setCat(c)}
              style={{ ...glass, padding: "3px 10px", fontSize: 11, cursor: "pointer", color: "#fff", whiteSpace: "nowrap",
                background: c === activeCat ? "rgba(77,124,255,0.9)" : glass.background, textTransform: "capitalize" }}>
              {c === "daily" ? "Daily" : CAT_NAME[c] || c}
            </button>
          ))}
        </div>
      )}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", overflowY: "auto", minHeight: 0, paddingBottom: 4 }}>
        {acts.map((a) => {
          const why = blockedReason(a, g);
          return (
            <button key={a.id} disabled={!!why} onClick={() => runActivity(a)} title={a.desc}
              style={{ ...glass, flex: "0 0 150px", height: 112, padding: "10px 10px 8px", textAlign: "left", color: "#fff",
                opacity: why ? 0.5 : 1, cursor: why ? "not-allowed" : "pointer", display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: 26 }}>{iconFor(a, ICON[a.id])}</span>
              <span style={{ fontWeight: 600, fontSize: 13, marginTop: 4, lineHeight: 1.25 }}>{a.name}</span>
              <span style={{ fontFamily: MONO, fontSize: 9.5, color: why ? C.amber : HUB_FAINT, marginTop: "auto" }}>{why || effectText(a, g)}</span>
            </button>
          );
        })}
        <button onClick={() => set((s) => wait(s, 1))} style={{ ...glass, flex: "0 0 96px", height: 112, color: "#fff", cursor: "pointer" }}>
          <div style={{ fontSize: 26 }}>⏳</div><div style={{ fontSize: 13 }}>Wait 1 h</div>
        </button>
      </div>
      </div>}

      {panel === "town" && <Town g={g} set={set} overCity={overCity} onClose={() => setPanel(null)} />}
      {panel === "phone" && <PhoneUI g={g} set={set} onClose={() => setPanel(null)} initialScreen="home" />}
      {panel === "people" && <PeoplePanel g={g} onClose={() => setPanel(null)} />}
      {panel === "apps" && <PhoneUI g={g} set={set} onClose={() => setPanel(null)} initialScreen="store" />}
      {panel === "jobs" && <JobBoard g={g} set={set} onClose={() => setPanel(null)} />}
      {panel === "courses" && <CourseBoard g={g} set={set} onClose={() => setPanel(null)} />}
      {panel === "dress" && <Dresser g={g} set={set} onClose={() => setPanel(null)} />}
      {panel?.startsWith("shop:") && <Shop g={g} set={set} source={panel.slice(5)} onClose={() => setPanel(null)} />}
      {panel === "dealer:car" && <DealerPanel g={g} set={set} kind="car" onClose={() => setPanel(null)} />}
      {panel === "dealer:bike" && <DealerPanel g={g} set={set} kind="bike" onClose={() => setPanel(null)} />}
      {panel === "garage" && <GaragePanel g={g} set={set} onClose={() => setPanel(null)} />}
      {PACK_PANELS[panel] && !overCity && (() => {
        const PackPanel = PACK_PANELS[panel];
        // pack panels are plain markup with no layout of their own: give them the same full-screen frame as the built-in panels,
        // below the top bar, so they are never drawn underneath it
        return (
          <div style={{ position: "absolute", inset: 0, zIndex: 32, background: "rgba(5,8,10,0.94)", overflow: "auto", padding: `${fit.bar + 16}px 32px 32px` }}>
            <div style={{ maxWidth: 720, margin: "0 auto" }}><PackPanel g={g} set={set} onClose={() => setPanel(null)} /></div>
          </div>
        );
      })()}
      {panel === "lecture" && !overCity && classLectures.length > 0 && (
        <div style={{ position: "fixed", inset: 0, zIndex: 300, background: "rgba(5,8,10,0.96)", overflow: "auto", padding: "24px" }}>
          <LecturePlayer lectures={classLectures} caseSeed={life.day} speaker={life.course.id === "firstaid" ? "Dana Reyes" : null}
            onDone={(r) => { setPanel(null); if (life.course.id === "firstaid") setFaCheck({ result: r, key: 0, failed: false }); else set((s) => attendCourse(s, r)); }} />
        </div>
      )}
      {faCheck && <FirstAidCheck g={g} check={faCheck} setCheck={setFaCheck} set={set} />}
      {!shown && !life.pendingCall && !life.activitySession && dueShiftMoment(g) && (() => {
        const m = dueShiftMoment(g);
        return (
          <div style={{ position: "absolute", inset: 0, zIndex: 45, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(0,0,0,0.45)", padding: 24 }}>
            <div style={{ ...glass, background: "rgba(11,15,18,0.96)", width: "min(620px, 100%)", padding: "18px 22px" }}>
              <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: ".16em", color: C.amber, marginBottom: 8 }}>{m.title.toUpperCase()}</div>
              {m.lines.map((line, i) => <div key={i} style={{ fontSize: 15, lineHeight: 1.6, color: HUB_DIM, marginBottom: 8 }}>{line.text}</div>)}
              <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
                {m.choices.map((c, i) => (
                  <button key={i} onClick={() => set((s) => resolveShiftMoment(s, m.id, i))}
                    style={{ ...glass, color: "#fff", padding: "10px 14px", cursor: "pointer", textAlign: "left", fontSize: 14 }}>{c.text}</button>
                ))}
              </div>
            </div>
          </div>
        );
      })()}
      {life.activitySession && (
        <div style={{ position: "absolute", inset: 0, zIndex: 46, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(0,0,0,0.55)", padding: 24 }}>
          <div style={{ ...glass, background: "rgba(11,15,18,0.97)", width: "min(560px, 100%)", padding: "18px 22px" }}>
            <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: ".16em", color: C.amber, marginBottom: 8 }}>WORK IN PROGRESS</div>
            <div style={{ fontSize: 18, fontWeight: 600, color: "#fff", marginBottom: 4 }}>{life.activitySession.name}</div>
            <div style={{ fontSize: 13, color: HUB_DIM, marginBottom: 12 }}>{life.activitySession.hours < 2 ? `${Math.round(life.activitySession.hours * 60)} minutes` : `${life.activitySession.hours} hours`} of work. Stay with it to finish.</div>
            <div style={{ height: 10, borderRadius: 5, background: "rgba(255,255,255,0.12)", overflow: "hidden", marginBottom: 14 }}>
              <div style={{ width: `${Math.round(sessionProgress(g) * 100)}%`, height: "100%", background: working ? C.hr : C.amber, transition: "width .1s linear" }} />
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
              <button onPointerDown={() => setWorking(true)} onPointerUp={() => setWorking(false)} onPointerLeave={() => setWorking(false)} onPointerCancel={() => setWorking(false)}
                style={{ ...glass, color: "#fff", padding: "10px 16px", cursor: "pointer", fontWeight: 600, border: `1px solid ${working ? C.hr : C.amber}` }}>
                {working ? "Working..." : "Hold to work (or hold Space)"}
              </button>
              <button onClick={() => { setWorking(false); set((s) => cancelActivitySession(s)); }} style={{ ...glass, color: HUB_DIM, padding: "8px 12px", cursor: "pointer" }}>Step away</button>
            </div>
          </div>
        </div>
      )}
      {shown && <StoryScene g={g} scene={shown} setScene={setScene} set={set} bar={fit.bar} />}
      {life.pendingCall && !shown && (
        <div style={{ position: "absolute", inset: 0, zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(0,0,0,0.6)" }}>
          <div style={{ ...glass, background: "rgba(11,15,18,0.95)", width: "min(520px, 90%)", padding: "24px", border: `1px solid ${C.amber}` }}>
            <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: ".16em", color: C.amber, marginBottom: 8 }}>
              {life.pendingCall.source === "shift" ? "DISPATCH" : "EMERGENCY"}
            </div>
            <div style={{ fontSize: 20, fontWeight: 600, color: "#fff", marginBottom: 4 }}>
              {SCEN[life.pendingCall.scen]?.title || life.pendingCall.scen}
            </div>
            {life.pendingCall.source === "shift" && (
              <div style={{ fontSize: 13, color: HUB_DIM, marginBottom: 16 }}>
                {JOBS[life.pendingCall.jobId]?.employer}
              </div>
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <button onClick={onRunCall} style={{ ...glass, color: "#fff", padding: "12px 18px", cursor: "pointer", fontSize: 14, fontWeight: 600, border: `1px solid ${C.hr}` }}>
                Respond
              </button>
              {life.pendingCall.source === "bystander" && (
                <button onClick={() => set((s) => declineCall(s))} style={{ ...glass, color: HUB_DIM, padding: "10px 18px", cursor: "pointer", fontSize: 13, border: `1px solid ${C.line}` }}>
                  Let someone else handle it
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
