// Phone app catalog and helpers. Pure data, no React, no life.js import.
// APP_CATALOG from digital.js is the single source of truth for app name and storage.

import { APP_CATALOG } from "./content/digital.js";

const PREINSTALLED_IDS = new Set(["phone", "messages", "settings", "camera", "store", "notes"]);

export const PHONE_APPS = [
  // Preinstalled apps
  { id: "phone", name: "Phone", color: "#2a8a2a", preinstalled: true, storage: 0, screen: "phone" },
  { id: "messages", name: "Messages", color: "#1a7aff", preinstalled: true, storage: 0, screen: "messages" },
  { id: "settings", name: "Settings", color: "#8a8a8a", preinstalled: true, storage: 0, screen: "settings" },
  { id: "camera", name: "Camera", color: "#aa44cc", preinstalled: true, storage: 0, screen: "camera" },
  { id: "store", name: "App Store", color: "#007aff", preinstalled: true, storage: 0, screen: "store" },
  { id: "notes", name: "Notes", color: "#e0a23c", preinstalled: true, storage: 0, screen: "notes" },

  // Downloadable apps (name and storage from APP_CATALOG)
  { id: "dating", color: "#e84a8a", preinstalled: false, screen: "dating" },
  { id: "social", color: "#3b5998", preinstalled: false, screen: "social" },
  { id: "mail", color: "#e86c00", preinstalled: false, screen: "mail" },
  { id: "calendar", color: "#e86c00", preinstalled: false, screen: "calendar" },
  { id: "maps", color: "#34a853", preinstalled: false, screen: "maps" },
  { id: "market", color: "#ff9f0a", preinstalled: false, screen: "market" },
  { id: "video", color: "#ff0000", preinstalled: false, screen: "video" },
  { id: "bank", color: "#0066cc", preinstalled: false, screen: "bank" },
  { id: "study", color: "#5c9c5c", preinstalled: false, screen: "study" },
  { id: "backup", color: "#5555aa", preinstalled: false, screen: "backup" },
  { id: "news", color: "#cc3333", preinstalled: false, screen: "news" },
  { id: "fitness", color: "#228822", preinstalled: false, screen: "fitness" },
].map((app) => {
  const catalog = APP_CATALOG[app.id];
  return {
    ...app,
    name: catalog?.name ?? app.name ?? app.id,
    storage: catalog?.storage ?? 0,
  };
});

export function appInstalled(g, id) {
  if (PREINSTALLED_IDS.has(id)) return true;
  const digital = g?.life?.digital || {};
  return (digital.apps || []).some((entry) => entry.id === id);
}

export function installedApps(g) {
  const digital = g?.life?.digital || {};
  const installed = new Set((digital.apps || []).map((entry) => entry.id));
  return PHONE_APPS.filter((app) => app.preinstalled || installed.has(app.id));
}