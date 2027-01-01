// Phone apps with real small content: contacts, crew thread, call notes, generated art.
// Pure Node. Run: node src/scripts/verifyPhoneContent.mjs
import { readFileSync } from "node:fs";
import { PHONE_APPS, installedApps, appInstalled } from "../campaign/phoneApps.js";
import { SCREEN_KEYS } from "../campaign/PhoneUIScreens.js";
import { phoneOf } from "../campaign/content/phone.js";
import {
  contactRole, crewThread, callNotes, mailItems, videoItems, fitnessData, backupData, cameraShots, savedPlaces,
} from "../campaign/phoneContent.js";

let pass = 0, fail = 0;
const ok = (c, name) => { if (c) pass++; else { fail++; console.log("FAIL", name); } };
const g = { fitness: 35, fatigue: 20, money: 100, life: { day: 4, hour: 15, location: "station", fitness: 35,
  log: [{ day: 4, hour: 9, text: "You finished a call at the station." }], digital: { apps: [] } } };

const phone = phoneOf(g);
const ids = phone.contacts.map((c) => c.id);
ok(ids.includes("partner") && ids.includes("boss") && ids.includes("dispatch"), "contacts have partner, supervisor and dispatch");
ok(contactRole(phone.contacts.find((c) => c.id === "partner")) === "Partner", "partner role label");
ok(contactRole(phone.contacts.find((c) => c.id === "boss")) === "Supervisor", "supervisor role label");
ok(contactRole(phone.contacts.find((c) => c.id === "dispatch")) === "Dispatch", "dispatch role label");

const oldSave = { ...g, life: { ...g.life, phone: { contacts: [{ id: "mom", name: "Mom", relationship: "family", closeness: 70, lastContactDay: 1 }] } } };
ok(phoneOf(oldSave).contacts.some((c) => c.id === "dispatch"), "old saves get the partner and dispatch contacts too");

ok(crewThread(g).length >= 4, "a crew messages thread has several lines");
ok(crewThread(g).some((m) => m.role === "Partner") && crewThread(g).some((m) => m.role === "Dispatch"), "thread has partner and dispatch");
ok(callNotes(g).length >= 1 && /call/i.test(callNotes(g)[0].body), "notes include the latest call note");
ok(callNotes({ ...g, life: { ...g.life, log: [] } }).length >= 3, "notes have real fallback cards when the log is empty");
ok(mailItems(g).length >= 3 && mailItems(g).every((m) => m.subject && m.text), "mail has real items");
ok(videoItems(g).length >= 4 && videoItems(g).every((v) => v.title && Number.isFinite(v.progress)), "video has real items");
const fit = fitnessData(g);
ok(fit.steps > 0 && fit.activeMinutes > 0 && fit.weekly.length === 7 && fit.readiness > 0, "fitness has numbers and a week of bars");
const back = backupData(g);
ok(back.lastDay >= 1 && back.items.length >= 3 && Number.isFinite(back.usedMb), "backup has status and items");
ok(cameraShots(g).length >= 4 && cameraShots(g).every((s) => s.motif && s.sky?.length === 2), "camera roll has generated art specs");
ok(savedPlaces(g).length >= 5 && savedPlaces(g).some((p) => p.id === "station" && p.here), "maps has saved places and marks where you are");

const notesApp = PHONE_APPS.find((a) => a.id === "notes");
ok(!!notesApp && notesApp.preinstalled && notesApp.screen === "notes", "Notes is a preinstalled phone app");
ok(SCREEN_KEYS.includes("notes"), "Notes screen key is listed");
ok(appInstalled(g, "notes") && installedApps(g).some((a) => a.id === "notes"), "Notes is installed on a fresh phone");
for (const id of ["video", "backup", "fitness", "camera"]) ok(PHONE_APPS.some((a) => a.id === id && typeof a.screen === "string") && SCREEN_KEYS.includes(PHONE_APPS.find((a) => a.id === id).screen), `${id} is no longer hidden as a placeholder`);

const ui = readFileSync(new URL("../campaign/PhoneUI.jsx", import.meta.url), "utf8");
const screens = readFileSync(new URL("../campaign/PhoneScreens.jsx", import.meta.url), "utf8");
ok(!/Nothing here yet/.test(ui + screens), "no Nothing here yet placeholder remains");
ok(!/PLACEHOLDER_APPS/.test(ui), "placeholder app filter is gone");
ok(!/No saved places yet/.test(ui + screens), "maps no longer says there are no saved places");
ok(/CrewThread/.test(ui + screens) && /NotesScreen/.test(ui + screens), "messages thread and notes screen are wired");
ok(!/\u2014/.test(screens.replace(/\/\/[^\n]*/g, "")), "no em dash in phone screen copy");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
