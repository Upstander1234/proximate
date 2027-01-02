// gameLoop.js: the 2D game's main call tick, moved out of App.jsx so the loop rules and
// state live in one place. The 3D runtimes import the same fixed 0.1 s step (STEP_S and
// runFixedSteps) and App.jsx calls tickGame with its own state and closures.
//
// tickGame mutates the tick's working copy `n` exactly as the inline tick in App.jsx did.
// All engine and call-rule functions come in through ctx, so this module has no imports.

/** Phases in which the sim clock and patient keep running. */
export const LIVE_PHASES = ["scene", "transport", "response", "approach"];

/** The fixed sim step both the 2D and 3D loops use, in seconds. */
export const STEP_S = 0.1;

/** Run fn once for each whole fixed step in acc, returning the new remainder. */
export function runFixedSteps(acc, step, fn) {
  while (acc >= step) {
    acc -= step;
    fn();
  }
  return acc;
}

/**
 * True when the call clock must not advance: outside the live phases, behind a modal, or
 * under a 3D view while the crew have not arrived yet.
 */
export function loopBlocked(s, { unitScreenShows, call3d = false, arrived = false }) {
  return !LIVE_PHASES.includes(s.phase) || s.micnOpen || unitScreenShows(s) || s.loadOpen || s.settingsOpen
    || s.confirmDeath || s.achievementsOpen || s.relationshipsOpen || s.ch1TutorialActive
    || (call3d && !arrived && (s.phase === "response" || s.phase === "approach"));
}

/**
 * One 2D game loop tick. Returns the next state, or `s` unchanged while the loop is held.
 * ctx carries the closures and helpers App.jsx already owns (scenario, engine, crew tasks,
 * narrative and transport rules).
 */
export function tickGame(s, ctx) {
  const {
    unitScreenShows, call3d, arrived, scenOf, travelTimes, physio, critical, arrestWarning, outcomeReport,
    afterHeatStroke, unitArrivalsTick, crewFn, handoffResolve, hazardTick, laypersonHandoffTick,
    fireScenarioEvents, apply, handsTick, resolve, crewAutonomyTick, getProtocol, monitoringTick,
    ecgLiveText, visibleEventTick, resolveActingCrew, npcId, generateDialogueSync, dialogueLineFor,
    pushDialogueMemory, rememberNpcLine, requestLocalUpgrade, setG, buildDialogueContext,
    shouldSpeakUnprompted, pickUnpromptedEvent, effTransportTime, doseActive, oxygenSupplyTick,
  } = ctx;
  // settingsOpen pauses the clock like the other modal states: with the settings overlay up, time
  // (and patient deterioration, which is driven by s.t advancing) must not keep running. Runtime
  // guard, matching loadOpen. ch1TutorialActive is the same class of pause. accessMinigame is
  // intentionally absent here (see the effect guard in App.jsx).
  if (loopBlocked(s, { unitScreenShows, call3d, arrived })) return s;
  // Skip Transport (bug D): fast-forwards the ride at 20x; physiology keeps evolving, so the
  // patient arrives in whatever state the ride produced.
  const S = scenOf(s), dt = STEP_S * (s.speed ?? 1) * (s.phase === "transport" && s.transportSkipStart != null ? 20 : 1);
  let n = { ...s, t: s.t + dt };
  const { drive, need } = travelTimes(s);
  if (s.phase === "response") {
    return n.t >= drive ? { ...n, phase: "approach" } : n;
  }
  if (s.phase === "approach") {
    if (n.t >= need) {
      // Seed the visible-emergent-event edge-detection flags from the patient's REAL presenting
      // state at the moment of arrival, so a patient already seizing or unresponsive is not
      // announced as just transitioning under the player's eyes.
      physio(n);
      return { ...n, phase: "scene", onSceneAt: n.t,
        _seizingFlag: !!n.patient?.seizing,
        _unresponsiveFlag: n.patient?.consciousness === "unconscious" || n.patient?.consciousness === "coma",
        log: [{ t: n.t, kind: "beat", text: S.impression }, { t: n.t, kind: "disp", text: "BYSTANDERS: " + S.bystanders },
          { t: n.t, kind: (!n.sceneRank || n.sceneRank === 1) ? "good" : "warn",
            text: (!n.sceneRank || n.sceneRank === 1) ? "You are FIRST on scene. Nobody has beaten you here."
              : n.sceneRank === 2 ? "You are second on scene; one unit got here ahead of you."
              : n.sceneRank === 3 ? "You are third on scene; two units are already working."
              : "You arrive to a scene already in progress; several units beat you here." }] };
    }
    return n;
  }
  // PATROL takes over exactly one minute after 911 is called, ending the scene into the VN
  // aftermath. moved is read off the real patient.inShade field.
  if (n.tutorialHeatStrokeActive && n.call911 && n.tutorialHeatStroke911At != null && n.t - n.tutorialHeatStroke911At >= 60) {
    physio(n);
    const moved = !!n.patient?.inShade;
    const hesitated = (n.tutorialHeatStroke911At - (n.tutorialHeatStrokeStartAt ?? n.tutorialHeatStroke911At)) >= 45;
    return afterHeatStroke(n, moved, hesitated);
  }
  if (s.phase === "transport") n.transportT = s.transportT + dt;

  /* Arriving units join the crew; command may shift: src/call/unitArrivals.js (shared with the 3D call runtime). */
  unitArrivalsTick(n, physio, { crewFn });
  // Chapter 1's EMR+ takeover ends the whole tick here.
  if (n.ch1CallEnding) {
    return { ...n, phase: "shiftSummary", busy: null,
      log: [...n.log, { t: n.t, kind: "good",
        text: `${n.ch1CallEnding.by} arrives, takes over, and tells you to manage bystanders. Thanks for the good work; call over.` }] };
  }
  /* The scene's own events: src/call/sceneEvents.js (shared with the 3D call runtime). */
  hazardTick(n, S);
  if (laypersonHandoffTick(n)) return handoffResolve(n);
  fireScenarioEvents(n, S);

  /* The player's and the crew's task timers: src/call/hands.js (shared with the 3D call runtime). */
  { const h = handsTick(n, dt, physio, { apply }); n = h.n; if (h.commit) return resolve(n, null); }

  /* Protocol-driven crew direction: src/call/crewAutonomy.js (shared with the 3D call runtime). */
  crewAutonomyTick(n, physio, { crewFn, getProtocol });

  /* Monitor and device refresh: src/call/monitoring.js (shared with the 3D call runtime). */
  monitoringTick(n, physio, { ecgText: ecgLiveText });

  /* The patient no longer dies on scene or in the truck — only the hospital doors decide it.
     Mid-run a DANGER SIGN is noted the moment it is instantaneously true; critical() decides
     the actual outcome once a lethal mechanism has been sustained long enough. */
  const vNow = physio(n);
  const arr = arrestWarning(vNow, n);
  if (arr) { if (!n.arrestLogged) { n.arrestLogged = 1;
    n.log = [...n.log, { t: n.t, kind: "crit", text: "★ " + arr.cause.toUpperCase() + ": " + arr.story }]; } }
  else n.arrestLogged = 0;

  const seen = visibleEventTick(n);   // src/call/patientEvents.js: seizure and unresponsive edges
  if (seen) {
    // Going unresponsive under the player's own sedative or paralytic is expected; the factual
    // alert still fires but the crew and family do not react as if the patient just crashed.
    const { seizureStarted, seizureStopped, becameUnresponsive, recovered, drugExplained } = seen;

    /* Crew-voiced reaction to the same edge-triggered events, both directions. */
    if (n.crew && n.crew.length && (n.phase === "scene" || n.phase === "transport")) {
      const actingCrew = resolveActingCrew(n.crew, null);
      const actingName = actingCrew?.name || null;
      const cid = npcId("crew", actingCrew?.id);
      const evt = seizureStarted ? { type: "crew_seizure_reaction", speaker: "crew", bucket: "calm", crewId: actingCrew?.id }
        : seizureStopped ? { type: "crew_seizure_ended_reaction", speaker: "crew", bucket: "calm", crewId: actingCrew?.id }
        : (becameUnresponsive && !drugExplained) ? { type: "crew_unresponsive_reaction", speaker: "crew", bucket: "calm", crewId: actingCrew?.id }
        : recovered ? { type: "crew_recovery_reaction", speaker: "crew", bucket: "calm", crewId: actingCrew?.id } : null;
      if (evt) {
        const line = generateDialogueSync(evt, n, vNow);
        if (line) {
          const entryId = `dlg_crew_${Math.round(n.t * 10)}`;
          n.log = [...n.log, { t: n.t, id: entryId, ...dialogueLineFor(line.speaker, line.text, actingName) }];
          n.dialogueMemory = pushDialogueMemory(n.dialogueMemory, line.text);
          n.dialogueLastAt = n.t;
          n.npcBrains = rememberNpcLine(n.npcBrains, cid, "crew", actingName, line.text);
          requestLocalUpgrade(evt, n, vNow, (upgraded) => {
            setG(s2 => ({ ...s2, log: s2.log.map(e =>
              e.id === entryId ? { ...e, ...dialogueLineFor(upgraded.speaker, upgraded.text, actingName) } : e) }));
          });
        }
      }
    }

    /* A present family/bystander reacting to the same two edges in a panicked voice, scene only. */
    if (n.phase === "scene" && (seizureStarted || (becameUnresponsive && !drugExplained))) {
      const bctx = buildDialogueContext(n, vNow);
      if (bctx?.bystander?.present) {
        const bevt = seizureStarted
          ? { type: "bystander_seizure_reaction", speaker: "bystander", bucket: "calm" }
          : { type: "bystander_unresponsive_reaction", speaker: "bystander", bucket: "calm" };
        const bline = generateDialogueSync(bevt, n, vNow);
        if (bline) {
          const bEntryId = `dlg_byst_${Math.round(n.t * 10)}`;
          n.log = [...n.log, { t: n.t, id: bEntryId, ...dialogueLineFor(bline.speaker, bline.text, bctx.bystander.role) }];
          n.dialogueMemory = pushDialogueMemory(n.dialogueMemory, bline.text);
          n.dialogueLastAt = n.t;
          n.npcBrains = rememberNpcLine(n.npcBrains, npcId("bystander"), "bystander", bctx.bystander.role, bline.text);
          requestLocalUpgrade(bevt, n, vNow, (upgraded) => {
            setG(s2 => ({ ...s2, log: s2.log.map(e =>
              e.id === bEntryId ? { ...e, ...dialogueLineFor(upgraded.speaker, upgraded.text, bctx.bystander.role) } : e) }));
          });
        }
      }
    }
  }

  /* Unprompted patient dialogue: a physiology-gated chance to speak, cooldown-limited.
     The immediate line is always tier 2/1; a tier-3 upgrade patches it in the background. */
  if ((n.phase === "scene" || n.phase === "transport") && n.patient) {
    const dctx = buildDialogueContext(n, vNow);
    if (dctx && shouldSpeakUnprompted(dctx, n.dialogueLastAt, n.t)) {
      const evt = pickUnpromptedEvent(dctx);
      const line = generateDialogueSync(evt, n, vNow);
      if (line) {
        const entryId = `dlg_${Math.round(n.t * 10)}`;
        n.log = [...n.log, { t: n.t, id: entryId, ...dialogueLineFor(line.speaker, line.text, null, n.idKnown ? n.patientName : null) }];
        n.dialogueMemory = pushDialogueMemory(n.dialogueMemory, line.text);
        n.dialogueLastAt = n.t;
        n.npcBrains = rememberNpcLine(n.npcBrains, npcId("patient"), "patient", n.idKnown ? n.patientName : null, line.text);
        requestLocalUpgrade(evt, n, vNow, (upgraded) => {
          setG(s2 => ({ ...s2, log: s2.log.map(e =>
            e.id === entryId ? { ...e, ...dialogueLineFor(upgraded.speaker, upgraded.text, null, s2.idKnown ? s2.patientName : null) } : e) }));
        });
      }
    }
  }

  /* Treatment-response dialogue: fires once per analgesic dose only if pain actually fell. */
  if (n._analgesiaCheckAt != null && n.patient) {
    const elapsed = n.t - n._analgesiaCheckAt;
    if (elapsed > 240 || vNow._cons !== "awake") {
      n._analgesiaCheckAt = null;
    } else if (elapsed >= 15 && vNow.pain <= n._analgesiaBaselinePain - 2) {
      const dctx = buildDialogueContext(n, vNow);
      const evt = { type: "treatment_improving" };
      const line = dctx && generateDialogueSync(evt, n, vNow);
      if (line) {
        const entryId = `dlg_tx_${Math.round(n.t * 10)}`;
        n.log = [...n.log, { t: n.t, id: entryId, ...dialogueLineFor(line.speaker, line.text, null, n.idKnown ? n.patientName : null) }];
        n.dialogueMemory = pushDialogueMemory(n.dialogueMemory, line.text);
        n.dialogueLastAt = n.t;
        n.npcBrains = rememberNpcLine(n.npcBrains, npcId("patient"), "patient", n.idKnown ? n.patientName : null, line.text);
        requestLocalUpgrade(evt, n, vNow, (upgraded) => {
          setG(s2 => ({ ...s2, log: s2.log.map(e =>
            e.id === entryId ? { ...e, ...dialogueLineFor(upgraded.speaker, upgraded.text, null, s2.idKnown ? s2.patientName : null) } : e) }));
        });
      }
      n._analgesiaCheckAt = null;
    }
  }

  if (n.phase === "transport" && n.transportT >= effTransportTime(S, n.destHospitalType, n)) {
    const hs = n.hospitalStaff;
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const vented = doseActive(n, "vent") || doseActive(n, "cpap") || doseActive(n, "bvm") || !!n.devices?.vent;
    const receivingTeam = hs ? { doc: pick(hs.erDoctors), nurse: pick(hs.erNurses),
      rt: vented ? pick(hs.respTherapists) : null, tech: n.arrestLogged ? pick(hs.erTechs) : null } : null;
    return { ...n, phase: "arrived", busy: null, arrivalArrest: critical(physio(n), n), physioOutcome: outcomeReport(n), receivingTeam,
      log: [...n.log, { t: n.t, kind: "beat", text: receivingTeam
        ? `Backing into the bay. ${receivingTeam.doc.name} and ${receivingTeam.nurse.name} meet you at the doors: give them your impression.`
        : "Backing into the bay. Doors open: give them your impression." }] };
  }
  oxygenSupplyTick(n, dt, doseActive);   // finite oxygen: src/call/patientEvents.js
  if (n.phase === "scene" && n.onSceneAt && (n.t - n.onSceneAt) >= S.limit) return resolve(n, critical(physio(n), n));
  return n;
}
