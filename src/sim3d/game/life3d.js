// life3d.js: Zero-To-Hero in the 3D city, as a module a page or the app can mount
// and unmount. The player lives the campaign on foot: the city is the same world the
// calls use (world/buildWorld.js), every 2D place stands in a building of it
// (life/places3d.js), and every rule is the campaign's own (life/lifeWorld.js).
//
// Controls: WASD and the mouse walk and look (click to lock the pointer), Shift
// hurries, C shows yourself from behind, F opens or shuts the street door in front
// of you. Hold Q for the interaction ring on whatever place you are at; hold Tab
// for your own ring (wait, travel by bus, bike or car).
// Escape pauses. The body seen with C is the save's own 3D character (made on the character screen the first
// time the save is played in 3D), in the clothes the save wears now or the job's uniform (life/lifeLook.js).
//
// What it does not do (see WISHLIST.md): a shift's calls are handed to the
// caller through onCall(pending) and the caller runs them (the dev page swaps in
// game/call3d.js); the call reports what it knows when it ends, and a shift's QA review is written
// from those once the shift is over. Screens the 3D game lacks (shops, bank, phone) show greyed.
import "../meshopt.js";
import HavokPhysics from "@babylonjs/havok";
import havokWasmUrl from "@babylonjs/havok/lib/esm/HavokPhysics.wasm?url";
import { Engine, Scene, Vector3, HavokPlugin } from "@babylonjs/core";
import { createSettings, applyViewSettings } from "../ui/settings.js";
import { createAiConfig } from "../../dialogue/conversation/aiConfig.js";
import { createPauseMenu } from "../ui/pauseMenu.js";
import { bindCleanView } from "../ui/cleanView.js";
import { bindHeldKeys } from "../ui/heldKeys.js";
import { buildBugReport, recentLines } from "../ui/bugReport.js";
import { createMinimap } from "../ui/minimap.js";
import { createTouchControls, isTouchDevice } from "../ui/touchControls.js";
import { createInteraction } from "../ui/interact.js";
import { createGamepadControls } from "../ui/gamepad.js";
import { installPhotoreal } from "../render/photoreal.js";
import { createBodycam } from "../render/bodycam.js";
import { buildWorld } from "../world/buildWorld.js";
import { createRail3d } from "../rail/rail3d.js";
import { createEmergencyTraffic } from "../traffic/emergencyTraffic.js";
import { createEmergencyView } from "../traffic/emergencyView.js";
import { createParkedCars } from "../world/parkedCars.js";
import { createPlacePeople } from "../people/placePeople.js";
import { gameMap } from "../world/maps/gameMap.js";
import { createOnFoot } from "../player/onFoot.js";
import { bindFreeLook } from "../player/freeLook.js";
import { installKeyGuard, bindRingKeys } from "../player/keyGuard.js";
import { createThirdPerson } from "../player/thirdPerson.js";
import { createImmersion } from "./immersion.js";
import { createAmbient } from "../audio/ambient.js";
import { ambientGain } from "../ui/settings.js";

// Places whose speakers play music (life/places3d.js ids): shops, cafes, restaurants and bars. [G]
const MUSIC_PLACES = ["mall", "grocery", "thrift", "giftShop", "petStore", "hardwareStore", "bikeshop", "coffee", "cafe", "bakery",
  "diner", "venueDiner", "venueCafe", "noodleHouse", "taqueria", "mapleDeli", "saffronCorner", "fastFood", "bistro", "bar", "campusBar", "neonClub"];
import { createSimClock } from "../../call/simClock.js";
import { LOCATIONS, GEO_ALL, JOBS, boxesPacked } from "../../campaign/life.js";
import { resolveEvent } from "../../campaign/storyEvents.js";
import { clothingItems } from "../../campaign/clothing.js";
import { assignPlaces, placeMap, placeIndex, applyCityGeo, moveHome, labelHomes } from "../life/places3d.js";
import { homeKind } from "../life/homePlans.js";
import {
  newLifeGame, createLifeClock, enterPlace, placeEntries, firePage, closeCall, tripChoices, takeTrip, dueStory, isLifeSave,
  reviewIfShiftOver, dueReview, reviewRead,
} from "../life/lifeWorld.js";
import { createLifeHud, createStoryPanel, createTripPanel, createActivityPanel } from "../life/lifeHud.js";
import { tickActivitySession, cancelActivitySession, sessionProgress } from "../../campaign/activitySession.js";
import { dueShiftMoment, resolveShiftMoment } from "../../campaign/relationships3d.js";
import { travelPlan, travelPose, travelLabel } from "../life/travel3d.js";
import { createTravelView } from "../life/travelView.js";
import { furnishApartment } from "../life/apartmentFitOut.js";
import { createApartmentLife } from "../life/apartmentLife.js";
import { lifeLook, withLook3d } from "../life/lifeLook.js";
import { openCustomizer, savedLook, DEFAULT_LOOK } from "../ui/customize.js";
import { newAvatar } from "../../avatar/index.js";
import { GRAVITY } from "../../world/units.js";

const SAVE_EVERY_S = 60;   // autosave once a minute of play, and on leaving [G]
const RING_PAGE = 12;      // entries per ring branch, about a screen's height at 30 px each [G]

/**
 * save: a Zero-To-Hero game state (the `g` the 2D game saves), or null for a new life.
 * onSave(g): where to keep it (the dev page writes a save slot).
 * onCall(g, pending): a shift's page is due. The caller disposes this module, runs
 *   the call, and starts it again with closeCall(g, result) as the save.
 * onLeave(g): the player left from the pause menu.
 * onScreen(g, panel): show a story screen (sim3d/story) over the city; the city waits until resume(g).
 * params: dev options (timescale, path).
 */
export async function startLife3d({ canvas, save = null, onSave = () => {}, onCall = null, onLeave = null, onScreen = null, params = {}, devBridge = false }) {
  const settings = createSettings();
  const ai = createAiConfig();
  const ac = new AbortController();
  const on = (type, fn, opts) => addEventListener(type, fn, { ...(opts ?? {}), signal: ac.signal });
  const guard = installKeyGuard({ signal: ac.signal }); // first, so it sees every key before the game does
  bindCleanView({ signal: ac.signal });
  bindHeldKeys({ settings, signal: ac.signal });

  // The game state. Only this file writes it, through set().
  let g = isLifeSave(save) ? save : newLifeGame({ path: params.path ?? "university" });
  const set = (next) => { if (next && next !== g) g = next; return g; };
  // The save's own 3D character: made here the first time (checks skip the screen and take the default).
  if (!g.avatar?.look3d || params.customize) {
    const fallback = savedLook() ?? DEFAULT_LOOK;
    const look = navigator.webdriver && !params.customize ? fallback : await openCustomizer(document.body, { look: g.avatar?.look3d ?? fallback });
    g = withLook3d(g, look, () => newAvatar());
    onSave(g);
  }
  const lookNow = () => lifeLook(g, savedLook() ?? DEFAULT_LOOK);

  // The city, labelled with the places before it is drawn.
  const MAP = gameMap("city");
  const places = assignPlaces(MAP, LOCATIONS);
  placeMap(MAP, places);
  // Home is wherever the story has the player living now (life/homePlans.js).
  const house = places.get("home").building;
  labelHomes(MAP, places, house);
  let housing = homeKind(g);
  moveHome(places, housing, house);
  let index = placeIndex(MAP, places);
  // Trip times measure this city, not the 2D drawing (put back on dispose).
  let restoreGeo = applyCityGeo(GEO_ALL, places, index);

  const engine = new Engine(canvas, true);
  const scene = new Scene(engine);
  scene.clearColor.set(0.55, 0.62, 0.68, 1);
  const hk = await HavokPhysics({ locateFile: () => havokWasmUrl });
  scene.enablePhysics(new Vector3(0, -GRAVITY, 0), new HavokPlugin(false, hk));
  scene.physicsEnabled = false;   // nothing here is simulated; the colliders serve the walking camera
  const look = installPhotoreal(scene, { quality: settings.get().graphicsQuality, autoLower: settings.get().autoLowerGraphics });
  settings.subscribe((v) => { look.setQuality(v.graphicsQuality); look.setAutoLower(v.autoLowerGraphics); });
  const world = buildWorld(scene, MAP, { lightDir: new Vector3(-0.4, -1, 0.3), parked: true, defer: true });
  await world.prime();
  const parkedCars = await createParkedCars(scene, world);
  const rail = createRail3d(scene, { map: MAP, hour: g.life.hour });
  // Other crews working calls across the city. Capped, and skipped while far from the player.
  const emergency = createEmergencyTraffic(MAP, { count: 4 });
  const emergencyView = await createEmergencyView(scene, emergency.units);

  // Home: pinned so its rooms stay built, and furnished.
  let homeId = places.get("home").building;
  world.interiors.pin(homeId);
  let homeRoom = world.rooms.get(homeId);
  let furnished = await furnishApartment(scene, homeRoom);
  // People at places, as in a shift (../people/placePeople.js). Home is the player's own, so nobody else is put in it.
  const placePeople = createPlacePeople(scene, world, { skip: () => [homeId], hour: () => g.life.hour, seed: 7 });

  const foot = createOnFoot(scene, canvas, { signal: ac.signal, sensitivity: () => settings.get().mouseSensitivity,
    invertY: () => settings.get().invertLook, tapToHurry: () => settings.get().tapToHurry,
    freePointer: () => settings.get().oneHanded !== "off" });
  foot.setGround((x, z, feetY) => world.groundAt(x, z, feetY) ?? world.pavementAt(x, z));
  bindFreeLook(canvas, { signal: ac.signal, onChange: (held) => foot.setFreeLook(held) });
  const third = createThirdPerson(scene, foot, { look: lookNow });
  settings.subscribe((v) => applyViewSettings(v, scene, [[foot.camera, 1.05]]));
  const wearKey = () => { const l = lookNow(); return JSON.stringify([l.outfit, l.accessories]); };
  let wearing = wearKey();
  // First person filmed as a chest-worn camera sees it (render/bodycam.js); the stamp sits under the day bar.
  const bodycam = createBodycam(scene, { settings, stampTop: 128 });
  third.setChestView(() => bodycam.active);

  // Stand at a place: at home, inside by the door; anywhere else, at its street spot
  // facing the building.
  function standSpot(placeId) {
    const p = places.get(placeId);
    const home = placeId === "home" || p?.building === homeId;
    const d = index.door(placeId) ?? index.door("home");
    const f = p?.building ? index.frames.get(p.building) : null;
    const ox = f && d ? d.x - f.pos.x : 0, oz = f && d ? d.y - f.pos.y : 1;
    const ol = Math.hypot(ox, oz) || 1;
    if (home) {
      const at = homeRoom.local.spawn ?? { x: homeRoom.local.X - 1.5, z: 0, yaw: -Math.PI / 2 };
      const w = homeRoom.toW(at.x, at.z);
      return { home: true, x: w.x, z: w.y, yaw: homeRoom.rotY + at.yaw, doorX: d?.x ?? w.x, doorZ: d?.y ?? w.y, outward: { x: ox / ol, z: oz / ol } };
    }
    const yaw = f && d ? Math.atan2(f.pos.x - d.x, f.pos.y - d.y) : 0;
    return { home: false, x: d.x, z: d.y, yaw, doorX: d.x, doorZ: d.y, outward: { x: ox / ol, z: oz / ol } };
  }
  function standAt(placeId) {
    const s = standSpot(placeId);
    foot.enter({ x: s.x, z: s.z }, s.yaw);
    if (!s.home) world.chunks.load(s.x, s.z);
  }
  standAt(places.get(g.life.location)?.away ? "home" : g.life.location);

  // A visible, short move between places: approach the destination at walking or driving speed.
  let travel = null;
  const travelView = createTravelView({ onSkip: () => finishTravel() });
  function finishTravel() {
    if (!travel) return;
    const to = travel.to;
    travel = null;
    travelView.hide();
    standAt(to);
  }
  function startTravel(toId, fromId, mode = "walk") {
    const to = places.get(toId)?.away ? "home" : toId;
    const s = standSpot(to);
    const plan = travelPlan({ mode, door: { x: s.doorX, z: s.doorZ }, outward: s.outward });
    if (!s.home) world.chunks.load(s.doorX, s.doorZ);
    travel = { to, plan, elapsed: 0, chunkT: 0, mode };
    foot.enter({ x: plan.startX, z: plan.startZ }, plan.yaw);
    foot.pitch = -0.04; foot.aim();
    travelView.show({ from: places.get(fromId)?.display ?? "", to: places.get(to)?.display ?? "", label: travelLabel(mode) });
  }
  function updateTravel(dt) {
    if (!travel) return;
    travel.elapsed += dt;
    const p = travelPose(travel.plan, travel.elapsed);
    const ground = world.groundAt(p.x, p.z, 1) ?? world.pavementAt(p.x, p.z) ?? 0;
    foot.camera.position.set(p.x, ground + foot.eyeM + 0.05, p.z);
    foot.yaw = p.yaw; foot.aim();
    travelView.update(p.u);
    if (travel.elapsed - travel.chunkT > 0.25) { travel.chunkT = travel.elapsed; world.chunks.load(p.x, p.z); }
    if (p.done) finishTravel();
  }

  const hud = createLifeHud();
  const story = createStoryPanel({ onOpen: () => clock.pause(), onClose: () => clock.resume() });
  const activity = createActivityPanel({ onCancel: () => set(cancelActivitySession(g)) });
  const touch = isTouchDevice();
  const menu = createInteraction({ signal: ac.signal, list: touch });
  const said = []; // the latest lines shown, for the bug report
  const say = (text) => { said.push({ t: performance.now() / 1000, text }); if (said.length > 30) said.shift(); hud.toast(text); };
  let away = false;   // a story screen has the player
  function openScreen(panel = null) {
    if (away || !onScreen) return;
    away = true;
    menu.close();
    document.exitPointerLock?.();
    onSave(g);
    onScreen(g, panel === "hub" ? null : panel);
  }
  // Escape belongs to the story screen while it is up (registered before the pause menu's own listener).
  on("keydown", (e) => { if (away && e.code === "Escape") e.preventDefault(); });

  // Where the body is, by the campaign's account.
  let here = null, refusedAt = null;
  const pos = () => ({ x: foot.position.x, z: foot.position.z });
  function track() {
    const at = index.at(foot.position.x, foot.position.z);
    here = at;
    if (!at) { refusedAt = null; return; }
    if (at.ids.includes(g.life.location)) return;
    const r = enterPlace(g, at.ids[0]);
    if (r.refused) {
      if (refusedAt !== at.building) say(`${places.get(at.ids[0]).display}: ${r.refused}`);
      refusedAt = at.building;
      return;
    }
    set(r.g);
  }

  // The apartment: bed, stove, wardrobe (the campaign's own rules).
  const lifeAtHome = () => createApartmentLife({ room: homeRoom, getG: () => g, setG: set, position: pos,
    items: () => clothingItems().filter((it) => it.slot), say });
  let apartment = lifeAtHome();
  menu.addProvider((ctx) => apartment.provider(ctx));

  // Moving day: the save's housing changed, so home is another building now.
  let moving = false;
  async function moveIn(kind) {
    moving = true;
    const old = homeId, wasThere = here?.building === old;
    world.interiors.unpin(old);
    world.interiors.release(old);
    housing = kind;
    homeId = moveHome(places, kind, house);
    restoreGeo();
    index = placeIndex(MAP, places);
    restoreGeo = applyCityGeo(GEO_ALL, places, index);
    world.interiors.release(homeId);   // rebuilt as the home, without the stand-in furniture
    world.interiors.pin(homeId);
    homeRoom = world.rooms.get(homeId);
    apartment = lifeAtHome();
    here = null;
    if (wasThere) standAt("home");
    furnished.dispose();
    furnished = await furnishApartment(scene, homeRoom);
    if (ac.signal.aborted) return;
    onSave(g);
    moving = false;
  }

  // A place's ring: one branch per group (now, work, courses, each content pack).
  const node = (e, placeId) => ({
    id: e.id, label: e.label, disabled: () => !!e.reason, reason: () => e.reason ?? e.desc ?? "",
    run: () => { if (e.reason) return; set(enterPlace(g, placeId).g); set(e.act(g, Math.random)); if (e.screen) openScreen(e.screen); },
  });
  function placeNodes(placeId) {
    const entries = placeEntries(g, placeId, { screens: !!onScreen });
    const groups = new Map();
    for (const e of entries) (groups.get(e.group) ?? groups.set(e.group, []).get(e.group)).push(e);
    const out = [];
    for (const [name, list] of groups) {
      if (name === "Now") out.push(...list.map((e) => node(e, placeId)));
      // The ring stacks a branch's children in one column: past a dozen, split it.
      else for (let i = 0; i < list.length; i += RING_PAGE) {
        const part = list.slice(i, i + RING_PAGE), pages = Math.ceil(list.length / RING_PAGE);
        out.push({ id: `grp_${placeId}_${name}_${i}`, label: pages > 1 ? `${name} (${i / RING_PAGE + 1} of ${pages})` : name,
          children: () => part.map((e) => node(e, placeId)) });
      }
    }
    return out;
  }
  menu.addProvider((ctx) => {
    if (ctx.self || !here) return [];
    // At home the apartment's stations come first; the rest of home's list is a branch.
    if (here.ids.length === 1) {
      const id = here.ids[0];
      return id === "home" ? [{ id: "home_more", label: "Things to do at home", children: () => placeNodes("home") }] : placeNodes(id);
    }
    return here.ids.map((id) => ({ id: `place_${id}`, label: places.get(id).display, children: () => placeNodes(id) }));
  });

  // Your own ring: wait an hour, or go somewhere by bus, bike or car (a list panel:
  // the ring stacks a branch in one column, and the city has a hundred places).
  // A trip starts from the place you are at, or the nearest one to where you stand.
  let tripBase = null;
  const trips = createTripPanel({
    pick: (id, mode) => {
      const from = g.life.location;
      const next = takeTrip(tripBase, id, mode);
      if (next.life.location !== id) return;
      set(next); startTravel(id, from, mode);
    },
  });
  function openTrips() {
    const from = here?.ids[0] ?? index.nearest(foot.position.x, foot.position.z);
    tripBase = enterPlace(g, from).g;
    const order = { "In town": 0, "Across the city": 1, "Out of town": 2 };
    trips.show([...places.values()].filter((p) => !p.away && !p.with && p.id !== from)
      .map((p) => ({ id: p.id, name: p.display, group: p.ground ? "Out of town" : p.region ? "Across the city" : "In town",
        modes: tripChoices(tripBase, p.id) }))
      .sort((a, b) => order[a.group] - order[b.group] || a.name.localeCompare(b.name)));
  }
  menu.addProvider((ctx) => (!ctx.self ? [] : [
    ...(onScreen ? [
      { id: "phone", label: "Phone", run: () => openScreen("phone") },
      { id: "screen", label: "This place, your week and the town", run: () => openScreen() },
    ] : []),
    { id: "wait1", label: "Wait an hour", run: () => set(lifeClock.tick(g, 3600 / lifeClock.scale)) },
    { id: "travel", label: "Go somewhere", disabled: () => !!g.life.onShift, reason: () => (g.life.onShift ? "You're on shift" : ""), run: openTrips },
  ]));

  // The ring, on whatever is under the crosshair or (self) on yourself.
  function openRing(self, opts) {
    const hit = self ? null : pickCenter();
    const title = self ? "Yourself" : here ? here.ids.map((id) => places.get(id).display)[0] : "Here";
    return menu.open({ self, mesh: hit?.pickedMesh ?? null, point: hit?.pickedPoint ?? null, onFoot: true, distance: hit?.distance ?? Infinity }, title, opts);
  }
  // Keys: the ring on Q (Tab for your own), F for street doors.
  const pickCenter = () => scene.pick(engine.getRenderWidth() / 2, engine.getRenderHeight() / 2, (m) => m.isVisible && m.isPickable);
  bindRingKeys({ signal: ac.signal, menu, open: (self) => openRing(self), blocked: () => away || story.open || pause.open || trips.open || !!travel || !!g.life.activitySession });
  on("keydown", (e) => {
    if (travel && !e.repeat && !pause.open && !story.open) { e.preventDefault(); e.stopImmediatePropagation(); finishTravel(); return; }
    if (e.code === "KeyP" && !e.repeat && !story.open && !pause.open && !trips.open && !calling && !travel && !g.life.activitySession) openScreen("phone");
    if (e.code === "KeyF" && !e.repeat && !away && !story.open && !pause.open && !trips.open && !travel && !g.life.activitySession) {
      const d = world.doors.nearest(foot.position.x, foot.position.z);
      if (d && !world.doors.set(d.name, !world.doors.isOpen(d.name), foot.position)) say("You are standing in the doorway.");
    }
  });

  // Sound: the street bed, footsteps that follow the floor and doors, heard in the room the player is
  // in (game/immersion.js), from the first key press (a browser starts audio only after one). The light
  // stays as photoreal.js set it: the sky is a daytime photograph, so the time of day waits for a night sky.
  const senses = createImmersion({ scene, look: null, skyLook: look, world, third, settings, lite: isTouchDevice() });
  let audio = null, ambient = null, hushed = false;
  function startSound() {
    if (audio) return;
    audio = new AudioContext();
    senses.start(audio);
    ambient = createAmbient(audio, ...senses.ambientOut().map((o, i) => (i === 1 ? { ...o, engine: false } : o)));
    ambient.setVolume(ambientGain(settings.get()));
    rail?.startSound(audio, senses.ambientOut()[0]); rail?.setVolume(ambientGain(settings.get()));
    // Shops, cafes and bars play music on their own speakers, heard inside and muffled through the walls.
    const byId = new Map(world.buildings.map((r) => [r.id, r]));
    for (const id of MUSIC_PLACES) {
      const r = byId.get(places.get(id)?.building);
      if (r) senses.music.addSource({ id: `store_${id}`, at: { x: r.pos.x, y: 2.6, z: r.pos.y }, kind: "store" });
    }
  }
  addEventListener("keydown", startSound, { once: true, signal: ac.signal });
  settings.subscribe((v) => { ambient?.setVolume(ambientGain(v)); rail?.setVolume(ambientGain(v)); });

  const pause = createPauseMenu({ settings, ai, signal: ac.signal, leaveNote: "Your game is saved first.",
    report: () => buildBugReport({ where: "Story Mode city", lines: recentLines(said), engine, settings: settings.get() }),
    onLeave: () => { onSave(g); guard.release(); (onLeave ?? (() => location.assign("/")))(g); },
    onPause: (v) => { if (v) onSave(g); },
    onDistance: () => {} });
  const minimap = createMinimap(world.roads);
  // Phones and tablets (../ui/touchControls.js).
  const openMenu = (self) => { if (menu.isOpen) menu.close(); else if (!openRing(self, { held: false })) say("Nothing there to use."); };
  const inputContext = () => ({ blocked: away || pause.open || story.open || trips.open || calling || !!travel || !!g.life.activitySession, ring: menu.isOpen, onFoot: true });
  const inputActions = { use: () => openMenu(false), self: () => openMenu(true) };
  // A game controller (../ui/gamepad.js).
  const padUi = createGamepadControls({ context: inputContext, actions: inputActions, ring: menu,
    move: (v) => foot.setStick(v), look: (dx, dy) => foot.look(dx, dy), cabLook: () => {} });
  const touchUi = createTouchControls({
    canvas,
    touchDevice: touch,
    context: () => (!touch && settings.get().oneHanded === "off" ? { blocked: true } : inputContext()),
    move: (v) => foot.setStick(v),
    look: (dx, dy) => foot.look(dx, dy),
    actions: inputActions,
    onGesture: () => { startSound(); if (!pause.open && !calling) audio?.resume?.(); },
  });

  // The next place the day asks for: on shift, the job; otherwise today's shift or class.
  function goal() {
    const l = g.life;
    const job = l.onShift ? JOBS[l.onShift.jobId] : l.jobs.map((id) => JOBS[id]).find((j) => j.days.includes((l.day - 1) % 7) && l.hour <= j.start + 1);
    const d = job && index.door(job.location);
    return d ? { x: d.x, y: d.y } : null;
  }

  // A shift's page. The call takes the whole screen, so the caller tears this scene
  // down, runs the call (game/call3d.js), and starts the life again with
  // closeCall(g, result) (life/lifeWorld.js). Without a caller the page is noted and
  // closed with its minimum time.
  let calling = false;
  function runCall() {
    calling = true;
    onSave(g);
    if (onCall) { onCall(g, g.life.pendingCall); return; }
    say(`Your pager goes off. Calls run on the call screen, which this page does not open.`);
    set(closeCall(g, { callHours: 0.25 }));
    calling = false;
  }

  // The loop. Wall time drives both the walking and the life clock.
  const timeScale = Math.max(0.1, Math.min(600, Number(params.timescale ?? 1)));
  const lifeClock = createLifeClock({ scale: timeScale });
  const clock = createSimClock({ step: 1 / 60, maxCatchUp: 0.25 });
  let last = performance.now(), saveAcc = 0, streamAcc = 1;
  engine.runRenderLoop(() => {
    const now = performance.now();
    const dtReal = (now - last) / 1000; last = now;
    padUi.update(Math.min(0.1, dtReal));
    touchUi?.update();
    // A call brings its own sound; the life's street goes quiet under it and in the pause menu.
    if (audio && hushed !== (pause.open || calling || away)) { hushed = pause.open || calling || away; if (hushed) audio.suspend(); else audio.resume(); }
    if (away) { bodycam.off(); return; }
    if (pause.open || story.open || trips.open || calling) { scene.render(); return; }
    if (g.life.activitySession) {
      const s = g.life.activitySession;
      activity.show(s);
      if (activity.held()) set(tickActivitySession(g, Math.min(0.1, dtReal), true));
      activity.update(sessionProgress(g));
      scene.render();
      return;
    }
    activity.hide();
    if (travel) { updateTravel(Math.min(0.1, dtReal)); scene.render(); return; }
    const n = clock.advance(dtReal);
    if (n) foot.update(n / 60);
    third.update(n / 60);
    world.doors.update(n / 60);
    const heard = senses.update(n / 60, foot.position, { feet: foot.position.y - foot.eyeM, forward: scene.activeCamera?.getDirection(Vector3.Forward()) });
    if (ambient) {
      const d = world.doors.nearest(foot.position.x, foot.position.z);
      ambient.update({ speed: 0, throttle: 0, inCab: false, onFoot: foot.active, at: { x: foot.position.x, z: foot.position.z }, surface: heard.surface,
        hour: g.life.hour, shelter: heard.room === "open" || heard.room === "street" ? 0 : 1,
        zone: () => world.soundZoneAt(foot.position.x, foot.position.z),
        doors: d ? { [d.name]: world.doors.isOpen(d.name) } : {} });
    }
    if (!moving && homeKind(g) !== housing) moveIn(homeKind(g)).catch((e) => console.error("Could not move home:", e));
    track();
    apartment.update();
    furnished.metadata?.showBoxes(boxesPacked(g));
    // The campaign's clock: hours pass while you walk and stand.
    set(lifeClock.tick(g, n / 60));
    set(firePage(g));
    // A change of clothes (the wardrobe, a shift starting or ending) shows on the body.
    const clothes = wearKey();
    if (clothes !== wearing) { wearing = clothes; third.dress(); }
    if (g.life.pendingCall && !calling) runCall();
    const moment = !story.open && dueShiftMoment(g);
    if (moment) story.play(moment, () => g, (i) => set(resolveShiftMoment(g, moment.id, i)));
    const ev = !story.open && !moment && dueStory(g);
    if (ev && onScreen && ev.choices?.some((c) => c.minigame)) openScreen();   // the minigames are on the story screen
    else if (ev) story.play(ev, () => g, (i) => set(resolveEvent(g, ev.id, i)));
    // A shift that ended (its last call, or its hours) gets its QA review, read on the story panel.
    set(reviewIfShiftOver(g));
    const review = !story.open && dueReview(g);
    if (review) story.play(review, () => g, () => set(reviewRead(g)));
    // Stream the city round the player.
    if ((streamAcc += n / 60) >= 0.5) {
      streamAcc = 0;
      const p = foot.position;
      world.interiors.streamTo(p.x, p.z, { insides: true, far: pause.farProps });
      world.setVisible(p.x, p.z, pause.distance);
      for (const c of scene.cameras) c.maxZ = pause.distance + 100;
    }
    world.update(clock.simTime);
    parkedCars.sync();
    placePeople.update(scene.activeCamera.globalPosition, n / 60);
    rail?.update(clock.simTime, { eye: foot.position, dist: pause.distance, shelter: heard.room === "open" || heard.room === "street" ? 0 : 1 });
    for (let i = 0; i < n; i++) emergency.step(1 / 60, clock.simTime - (n - 1 - i) / 60, { x: foot.position.x, y: foot.position.z });
    emergencyView.sync(clock.simTime);
    hud.update(g, { where: here ? here.ids.map((id) => places.get(id).display)[0] : null });
    bodycam.update(dtReal, { camera: scene.activeCamera, mode: scene.activeCamera === foot.camera ? "foot" : null, base: 1.05,
      x: foot.position.x, z: foot.position.z, yaw: foot.viewYaw, seconds: g.life.hour * 3600 });
    const f = scene.activeCamera.getForwardRay(1).direction;
    minimap.draw(now, { x: foot.position.x, y: foot.position.z, heading: Math.atan2(f.x, f.z) }, [], goal());
    if ((saveAcc += n / 60) >= SAVE_EVERY_S) { saveAcc = 0; onSave(g); }
    scene.render();
  });
  on("resize", () => { engine.resize(); if (away) scene.render(); }); // a story screen may show the city behind it

  if (devBridge) window.__proximateLife = { get g() { return g; }, set, places, residents: placePeople.people, index, world, foot, third, menu, story, hud, lifeClock, standAt, scene };

  function dispose() {
    ac.abort();
    padUi.dispose();
    engine.stopRenderLoop();
    try { onSave(g); } catch { /* the caller's store may be gone */ }
    restoreGeo();
    try { touchUi?.dispose(); hud.dispose(); story.dispose(); trips.dispose(); activity.dispose(); pause.dispose(); minimap.dispose(); menu.dispose(); travelView.dispose(); foot.dispose(); bodycam.dispose(); } catch { /* already gone */ }
    try { placePeople.dispose(); ambient?.dispose(); rail?.dispose(); emergencyView.dispose(); senses.dispose(); audio?.close(); } catch { /* already gone */ }
    scene.dispose();
    engine.dispose();
    if (devBridge) delete window.__proximateLife;
  }
  // The story screen is done: take its save and stand where it says the player now is.
  function resume(next) {
    const before = g.life.location;
    if (next?.life) g = next;
    calling = false;
    away = false;
    if (g.life.location !== before) startTravel(g.life.location, before, "walk");
  }
  return { engine, scene, dispose, resume, openScreen, sync: (next) => { if (next?.life) g = next; }, get g() { return g; } };
}
