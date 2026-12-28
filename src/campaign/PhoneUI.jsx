import React, { useState, useEffect, useMemo } from "react";
import { installedApps, PHONE_APPS } from "./phoneApps.js";
import { phoneOf, replyText, ignoreText, markPhoneRead } from "./content/phone.js";
import { digitalOf, communicationHistory } from "./content/digital.js";
import { datingOf } from "./content/dating.js";
import { installApp, setAppNotifications, STORAGE_LIMIT } from "./content/digital.js";
import { JOBS, LOCATIONS, COURSES, PATHS, RENT, arrearsOf, classesOf, nextClass, dateText, dayName, clock, displayDay, usd } from "./life.js";
import { newsHeadlines } from "./content/economy.js";
import { C, MONO } from "../theme.js";
import { SCREEN_KEYS } from "./PhoneUIScreens.js";

const S = { fill: "none", stroke: "#fff", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" };
const ICON_GLYPHS = {
  phone: <path {...S} d="M6.6 3.5h3l1.2 4-2 1.3a11 11 0 0 0 5.4 5.4l1.3-2 4 1.2v3a2 2 0 0 1-2.2 2A15.5 15.5 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2z" />,
  messages: <g {...S}><path d="M4 5h16v11H9l-5 4z" /><path d="M8 9.5h8M8 12.5h5" /></g>,
  settings: <g {...S}><path d="M4 7h16M4 12h16M4 17h16" /><circle cx="9" cy="7" r="2" fill="#fff" /><circle cx="15" cy="12" r="2" fill="#fff" /><circle cx="8" cy="17" r="2" fill="#fff" /></g>,
  camera: <g {...S}><path d="M4 8h4l1.5-2h5L16 8h4v11H4z" /><circle cx="12" cy="13.5" r="3" /></g>,
  store: <g {...S}><path d="M5 8h14l-1 12H6z" /><path d="M9 8a3 3 0 0 1 6 0" /></g>,
  dating: <path {...S} d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z" />,
  social: <g {...S}><circle cx="9" cy="9" r="3" /><path d="M3 19a6 6 0 0 1 12 0" /><circle cx="17" cy="10" r="2.2" /><path d="M16 14.5a5 5 0 0 1 5 4.5" /></g>,
  mail: <g {...S}><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M3 8l9 6 9-6" /></g>,
  calendar: <g {...S}><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M8 3v4M16 3v4" /></g>,
  maps: <g {...S}><path d="M12 21s-6-5.5-6-10a6 6 0 0 1 12 0c0 4.5-6 10-6 10z" /><circle cx="12" cy="11" r="2" /></g>,
  market: <g {...S}><path d="M4 5h2l2 10h9l2-7H7" /><circle cx="9" cy="19" r="1.3" /><circle cx="17" cy="19" r="1.3" /></g>,
  video: <g {...S}><rect x="3" y="6" width="14" height="12" rx="2" /><path d="M17 10l4-2v8l-4-2" /></g>,
  bank: <g {...S}><path d="M3 10l9-5 9 5z" /><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18" /></g>,
  study: <g {...S}><path d="M12 5L2 10l10 5 10-5z" /><path d="M6 12v4c0 1.5 3 3 6 3s6-1.5 6-3v-4" /></g>,
  backup: <g {...S}><path d="M7 18a4 4 0 0 1-.5-8A5.5 5.5 0 0 1 17 8.5 4.5 4.5 0 0 1 17 18z" /><path d="M12 16v-5M9.5 13l2.5-2.5 2.5 2.5" /></g>,
  news: <g {...S}><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M8 9h8M8 13h8M8 16h5" /></g>,
  fitness: <path {...S} d="M3 12h4l2-5 3 10 2-5h7" />,
};

// Rounded-square app tile: gradient from the app color, white glyph.
function bills(g) {
  const life = g.life, days = life.rentDueDay - life.day, owed = arrearsOf(life), tuition = PATHS[life.path]?.tuition || 0;
  const due = days <= 0 ? "tonight" : `in ${days} day${days > 1 ? "s" : ""}`;
  return [`Rent $${RENT} due ${due}`, tuition && `Tuition $${tuition} due ${due}`, owed > 0 && `Overdue rent ${usd(owed)}`, g.debt > 0 && `Loan balance ${usd(g.debt)}`].filter(Boolean);
}
function ClassCard({ life }) {
  const classes = classesOf(life), next = nextClass(life);
  return (
    <div style={{ padding: "12px", background: "rgba(255,255,255,0.05)", borderRadius: 10, border: "1px solid rgba(255,255,255,0.1)", marginTop: 8 }}>
      <div style={{ fontWeight: 600, fontSize: 13, color: "#fff" }}>{classes.name}</div>
      {next && <div style={{ fontFamily: MONO, fontSize: 10, color: C.dim, marginTop: 4 }}>Next: {next.day === life.day ? "today" : dayName(next.day)} at {clock(next.start)}</div>}
    </div>
  );
}
// Apps with nothing built behind them yet stay off the home screen and the store.
const PLACEHOLDER_APPS = new Set(["video", "backup", "fitness", "camera"]);
function AppTile({ app, size = 52 }) {
  const color = app.color || "#888";
  const Glyph = ICON_GLYPHS[app.id] || ICON_GLYPHS.phone;
  const gid = `tile-${app.id}-${size}`;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={{ display: "block", borderRadius: size * 0.23, boxShadow: "0 2px 6px rgba(0,0,0,0.4)" }} aria-hidden="true">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.28" />
          <stop offset="1" stopColor="#000" stopOpacity="0.18" />
        </linearGradient>
      </defs>
      <rect width="24" height="24" fill={color} />
      <rect width="24" height="24" fill={`url(#${gid})`} />
      <g transform="translate(3.6 3.6) scale(0.7)">{Glyph}</g>
    </svg>
  );
}

function AppIcon({ app, unreadCount, onPress, isActive, screenWidth }) {
  const color = app.color || "#888";
  return (
    <button
      type="button"
      onClick={onPress}
      aria-label={app.name}
      style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 5, width: "100%", background: "transparent", border: "none", cursor: "pointer", padding: "4px 0", position: "relative", outline: "none", opacity: isActive ? 0.8 : 1 }}
      onFocus={(e) => { e.currentTarget.style.boxShadow = `0 0 0 2px ${color}`; }}
      onBlur={(e) => { e.currentTarget.style.boxShadow = "none"; }}
    >
      <AppTile app={app} size={screenWidth < 360 ? 48 : 54} />
      <span style={{ fontSize: 10, fontWeight: 600, color: "#fff", textAlign: "center", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%", textShadow: "0 1px 2px rgba(0,0,0,0.7)" }}>{app.name}</span>
      {unreadCount > 0 && (
        <span style={{ position: "absolute", top: 0, right: "14%", minWidth: 16, height: 16, borderRadius: 8, background: C.red, color: "#fff", fontSize: 9, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 4px" }}>{unreadCount > 9 ? "9+" : unreadCount}</span>
      )}
    </button>
  );
}

function StatusBar({ hour, batteryLevel = 85, signalBars = 4 }) {
  const whole = Math.floor(hour);
  const time = String(whole).padStart(2, "0") + ":" + String(Math.floor((hour - whole) * 60)).padStart(2, "0");
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 16px", height: 36 }}>
      <span style={{ fontFamily: MONO, fontSize: 14, fontWeight: 600, color: "#fff" }}>{time}</span>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 2 }}>
          {[1, 2, 3, 4].map((i) => (
            <div key={i} style={{ width: 3, height: 4 + i * 2, background: i <= signalBars ? "#fff" : "rgba(255,255,255,0.3)", borderRadius: 1 }} />
          ))}
        </div>
        <svg width={24} height={12} viewBox="0 0 24 12" style={{ marginLeft: 4 }}>
          <rect x={1} y={2} width={16} height={8} rx={2} fill="none" stroke="#fff" strokeWidth={1.5} />
          <rect x={17} y={4} width={4} height={4} rx={1} fill="#fff" />
          <rect x={3} y={4} width={Math.max(2, 14 * batteryLevel / 100)} height={4} rx={1} fill="#fff" />
        </svg>
      </div>
    </div>
  );
}
// eslint-disable-next-line no-unused-vars
function HomeScreen({ g, _set, onNavigate, screenWidth, _onOpenPanel }) {
  const apps = useMemo(() => installedApps(g).filter((a) => !PLACEHOLDER_APPS.has(a.id)), [g]);
  const phone = phoneOf(g);
  const unreadCount = phone.inbox.filter((m) => m.unread).length;

  const gridApps = apps.filter((a) => !DOCK_IDS.includes(a.id));

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "hidden", padding: "12px 16px 8px" }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12 }}>
        {gridApps.map((app) => (
          <AppIcon key={app.id} app={app} unreadCount={app.id === "messages" ? unreadCount : 0} onPress={() => onNavigate(app.screen)} isActive={false} screenWidth={screenWidth} />
        ))}
      </div>
      {gridApps.length === 0 && <div style={{ color: C.dim, fontSize: 13, textAlign: "center", marginTop: 40 }}>No apps yet. The App Store has some.</div>}
    </div>
  );
}

// eslint-disable-next-line no-unused-vars
function StoreScreen({ g, set, onNavigate, _onBack, screenWidth }) {
  const digital = digitalOf(g);
  const usedStorage = digital.apps.reduce((total, app) => total + (app.storage || 0), 0);
  const downloadableApps = PHONE_APPS.filter((a) => !a.preinstalled && !PLACEHOLDER_APPS.has(a.id));

  const handleInstall = (appId) => {
    const result = installApp(g, appId);
    set(() => result);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "auto", padding: "12px 16px" }}>
      <div style={{ marginBottom: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
          <span style={{ fontFamily: MONO, fontSize: 11, color: C.dim }}>Storage: {usedStorage} / {STORAGE_LIMIT} MB</span>
        </div>
        <div style={{ height: 8, background: "rgba(255,255,255,0.15)", borderRadius: 4, overflow: "hidden" }}>
          <div style={{ width: `${Math.min(100, (usedStorage / STORAGE_LIMIT) * 100)}%`, height: "100%", background: usedStorage >= STORAGE_LIMIT ? C.red : C.hr, transition: "width 0.3s" }} />
        </div>
      </div>
      {usedStorage >= STORAGE_LIMIT && (
        <div style={{ color: C.red, fontSize: 12, marginBottom: 12, fontFamily: MONO }}>Storage full. Remove an app to make room.</div>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {downloadableApps.map((app) => {
          const installed = digital.apps.some((entry) => entry.id === app.id);
          const canInstall = !installed && usedStorage + app.storage <= STORAGE_LIMIT;
          return (
            <div key={app.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px", background: "rgba(255,255,255,0.05)", borderRadius: 10, border: "1px solid rgba(255,255,255,0.1)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0, flex: 1 }}>
                <AppTile app={app} size={40} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: 14, color: "#fff", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{app.name}</div>
                  <div style={{ fontFamily: MONO, fontSize: 10, color: C.dim }}>{app.storage} MB</div>
                </div>
              </div>
              <button type="button" disabled={!installed && !canInstall} onClick={() => (installed ? onNavigate(app.screen) : handleInstall(app.id))} style={{ padding: "8px 16px", borderRadius: 20, fontSize: 12, fontWeight: 600, fontFamily: MONO, cursor: !installed && !canInstall ? "not-allowed" : "pointer", background: installed ? "rgba(255,255,255,0.15)" : canInstall ? app.color : "rgba(255,255,255,0.1)", color: "#fff", border: "none", opacity: !installed && !canInstall ? 0.6 : 1, whiteSpace: "nowrap" }}>{installed ? "OPEN" : canInstall ? "GET" : "Storage full"}</button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// eslint-disable-next-line no-unused-vars
function MessagesScreen({ g, set, _onNavigate, _onBack, _screenWidth }) {
  const phone = phoneOf(g);
  const messages = phone.inbox.slice().reverse();

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "hidden", padding: "8px 12px" }}>
      {messages.length === 0 ? (
        <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: C.dim, fontSize: 14 }}>No messages.</div>
      ) : (
        <div style={{ flex: 1, overflow: "auto", display: "flex", flexDirection: "column", gap: 8 }}>
          {messages.map((message) => (
            <div key={message.id} style={{ background: message.unread ? "rgba(77,124,255,0.15)" : "rgba(255,255,255,0.05)", border: message.unread ? "1px solid rgba(77,124,255,0.4)" : "1px solid rgba(255,255,255,0.1)", borderRadius: 10, padding: "12px", minWidth: 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                <strong style={{ color: "#fff", fontSize: 13 }}>{message.sender}</strong>
                <span style={{ fontFamily: MONO, fontSize: 9, color: C.dim }}>{String(message.hour).padStart(2, "0")}:{String(Math.floor((message.hour % 1) * 60)).padStart(2, "0")}</span>
              </div>
              <div style={{ color: "#fff", fontSize: 13, marginBottom: 8, lineHeight: 1.4 }}>{message.body}</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {!message.replied && message.options.length > 0 ? message.options.map((opt) => (
                  <button key={opt.id} type="button" onClick={() => set(() => replyText(g, message.id, opt.id))} style={{ padding: "6px 12px", borderRadius: 16, fontSize: 11, fontWeight: 600, fontFamily: MONO, cursor: "pointer", background: C.blue, color: "#fff", border: "none", whiteSpace: "nowrap" }}>{opt.label}</button>
                )) : null}
                <button type="button" onClick={() => set(() => ignoreText(g, message.id))} style={{ padding: "6px 12px", borderRadius: 16, fontSize: 11, fontWeight: 600, fontFamily: MONO, cursor: "pointer", background: "rgba(255,255,255,0.15)", color: "#fff", border: "none", whiteSpace: "nowrap" }}>{message.replied ? "Read" : "Ignore"}</button>
              </div>
            </div>
          ))}
        </div>
      )}
      {messages.some((m) => m.unread) && (
        <button type="button" onClick={() => set(() => markPhoneRead(g))} style={{ marginTop: 12, padding: "10px", borderRadius: 8, fontSize: 12, fontWeight: 600, fontFamily: MONO, cursor: "pointer", background: C.blue, color: "#fff", border: "none" }}>Mark all read</button>
      )}
    </div>
  );
}

// eslint-disable-next-line no-unused-vars
function PhoneScreen({ g, _onNavigate, _onBack, _screenWidth }) {
  const phone = phoneOf(g);

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "auto", padding: "12px 16px" }}>
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontWeight: 600, fontSize: 16, color: "#fff", marginBottom: 8 }}>Contacts</div>
        {phone.contacts.length === 0 ? (
          <div style={{ color: C.dim, fontSize: 13 }}>No contacts.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {phone.contacts.map((contact) => (
              <div key={contact.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", background: "rgba(255,255,255,0.05)", borderRadius: 8, border: "1px solid rgba(255,255,255,0.1)" }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13, color: "#fff" }}>{contact.name}</div>
                  <div style={{ fontFamily: MONO, fontSize: 10, color: C.dim }}>{contact.relationship} · closeness {contact.closeness}</div>
                </div>
                <div style={{ fontFamily: MONO, fontSize: 10, color: C.faint }}>Last: day {contact.lastContactDay}</div>
              </div>
            ))}
          </div>
        )}
      </div>
      <div>
        <div style={{ fontWeight: 600, fontSize: 16, color: "#fff", marginBottom: 8 }}>Recent calls</div>
        <div style={{ color: C.dim, fontSize: 13 }}>Call history not available in this view.</div>
      </div>
    </div>
  );
}

// eslint-disable-next-line no-unused-vars
function SettingsScreen({ g, set, _onNavigate, _onBack, _screenWidth }) {
  const digital = digitalOf(g);

  const handleToggle = (appId, enabled) => {
    const result = setAppNotifications(g, appId, enabled);
    set(() => result);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "auto", padding: "12px 16px" }}>
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontWeight: 600, fontSize: 16, color: "#fff", marginBottom: 12 }}>Notifications</div>
        {digital.apps.length === 0 ? (
          <div style={{ color: C.dim, fontSize: 13 }}>No apps installed.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {digital.apps.map((app) => (
              <label key={app.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px", background: "rgba(255,255,255,0.05)", borderRadius: 10, border: "1px solid rgba(255,255,255,0.1)", cursor: "pointer" }}>
                <span style={{ fontWeight: 600, fontSize: 13, color: "#fff" }}>{app.name}</span>
                <input type="checkbox" checked={app.notifications} onChange={(e) => handleToggle(app.id, e.target.checked)} style={{ width: 20, height: 20, accentColor: app.color || C.blue, cursor: "pointer" }} />
              </label>
            ))}
          </div>
        )}
      </div>
      <div>
        <div style={{ fontWeight: 600, fontSize: 16, color: "#fff", marginBottom: 12 }}>Storage</div>
        <div style={{ fontFamily: MONO, fontSize: 12, color: C.dim }}>{digital.apps.reduce((total, app) => total + (app.storage || 0), 0)} / {STORAGE_LIMIT} MB used</div>
      </div>
    </div>
  );
}

// eslint-disable-next-line no-unused-vars
function DatingScreen({ g, _onNavigate, _onBack, _screenWidth }) {
  const dating = datingOf(g);
  const matches = dating.matches.filter((m) => !m.ghosted && !m.blocked);

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "auto", padding: "12px 16px" }}>
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontWeight: 600, fontSize: 16, color: "#fff", marginBottom: 4 }}>Matches: {matches.length}</div>
        <div style={{ fontFamily: MONO, fontSize: 11, color: C.dim }}>Profile photos: {dating.profile.photos} / 3 · Bio: {dating.profile.bioHonest ? "honest" : "embellished"}</div>
      </div>
      {matches.length === 0 ? (
        <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", color: C.dim, gap: 8 }}>
          <div style={{ fontSize: 14 }}>No matches yet.</div>
          <div style={{ fontSize: 11 }}>Swipe on the app to find people.</div>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {matches.slice(0, 5).map((match) => (
            <div key={match.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px", background: "rgba(255,255,255,0.05)", borderRadius: 10, border: "1px solid rgba(255,255,255,0.1)" }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: 13, color: "#fff" }}>{match.name}</div>
                <div style={{ fontFamily: MONO, fontSize: 10, color: C.dim }}>Met: {match.met ? "yes" : "no"} · Chatted: {match.chatted ? "yes" : "no"} · Day {match.dayMet}</div>
              </div>
              {match.redFlags.length > 0 && (
                <span style={{ fontSize: 10, color: C.red, fontFamily: MONO }}>{match.redFlags.join(", ")}</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// eslint-disable-next-line no-unused-vars
function SocialScreen({ g, _onNavigate, _onBack, _screenWidth }) {
  const digital = digitalOf(g);
  const accounts = digital.accounts;
  const primary = accounts[0];

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "auto", padding: "12px 16px" }}>
      {primary ? (
        <div>
          <div style={{ marginBottom: 16 }}>
            <div style={{ fontWeight: 600, fontSize: 16, color: "#fff", marginBottom: 4 }}>@{primary.handle}</div>
            <div style={{ fontFamily: MONO, fontSize: 12, color: C.dim }}>{primary.platform} · {primary.followers} followers</div>
          </div>
          <div style={{ fontWeight: 600, fontSize: 14, color: "#fff", marginBottom: 8 }}>Recent posts</div>
          {digital.posts.length === 0 ? (
            <div style={{ color: C.dim, fontSize: 13 }}>No posts yet.</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {digital.posts.slice(-5).reverse().map((post, index) => (
                <div key={index} style={{ padding: "12px", background: "rgba(255,255,255,0.05)", borderRadius: 10, border: "1px solid rgba(255,255,255,0.1)" }}>
                  <div style={{ color: "#fff", fontSize: 13, marginBottom: 4 }}>{post.text}</div>
                  <div style={{ fontFamily: MONO, fontSize: 10, color: C.dim }}>{post.audience} · Day {post.day}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: C.dim, fontSize: 14 }}>No social account. Post something to create one.</div>
      )}
    </div>
  );
}

// eslint-disable-next-line no-unused-vars
function MailScreen({ g, _onNavigate, _onBack, _screenWidth }) {
  const history = communicationHistory(g);

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "auto", padding: "12px 16px" }}>
      {history.length === 0 ? (
        <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: C.dim, fontSize: 14 }}>Nothing here yet.</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {history.slice(-20).reverse().map((message, index) => (
            <div key={index} style={{ padding: "12px", background: "rgba(255,255,255,0.05)", borderRadius: 10, border: "1px solid rgba(255,255,255,0.1)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                <span style={{ fontWeight: 600, fontSize: 12, color: C.hr }}>{message.kind.toUpperCase()}</span>
                <span style={{ fontFamily: MONO, fontSize: 10, color: C.dim }}>Day {message.day}</span>
              </div>
              <div style={{ color: "#fff", fontSize: 13, lineHeight: 1.4 }}>{message.text}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
// eslint-disable-next-line no-unused-vars
function CalendarScreen({ g, _onNavigate, _onBack, _screenWidth }) {
  const life = g.life;
  const jobs = life.jobs || [];

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "auto", padding: "12px 16px" }}>
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontWeight: 600, fontSize: 16, color: "#fff", marginBottom: 4 }}>Today: {dateText(life.day)} (day {displayDay(life.day)})</div>
        <div style={{ fontFamily: MONO, fontSize: 11, color: C.dim }}>{life.day > 0 ? ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][(life.day - 1) % 7] : "Monday"}</div>
      </div>
      <div style={{ fontWeight: 600, fontSize: 14, color: "#fff", marginBottom: 8 }}>Upcoming shifts</div>
      {jobs.length === 0 ? (
        <div style={{ color: C.dim, fontSize: 13 }}>No job. Check the job board.</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {jobs.map((jobId) => {
            const job = JOBS[jobId];
            if (!job) return null;
            return (
              <div key={jobId} style={{ padding: "12px", background: "rgba(255,255,255,0.05)", borderRadius: 10, border: "1px solid rgba(255,255,255,0.1)" }}>
                <div style={{ fontWeight: 600, fontSize: 13, color: "#fff" }}>{job.name}</div>
                <div style={{ fontFamily: MONO, fontSize: 10, color: C.dim, marginTop: 4 }}>{job.days.map((d) => ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][d]).join("/")} · {String(job.start).padStart(2, "0")}:00-{String(job.start + job.hours).padStart(2, "0")}:00 · ${job.pay}/h</div>
              </div>
            );
          })}
        </div>
      )}
      <div style={{ marginTop: 20 }}>
        <div style={{ fontWeight: 600, fontSize: 14, color: "#fff", marginBottom: 8 }}>Classes</div>
        {life.course ? (
          <div style={{ padding: "12px", background: "rgba(255,255,255,0.05)", borderRadius: 10, border: "1px solid rgba(255,255,255,0.1)" }}>
            <div style={{ fontWeight: 600, fontSize: 13, color: "#fff" }}>{COURSES[life.course.id]?.name || life.course.id}</div>
            <div style={{ fontFamily: MONO, fontSize: 10, color: C.dim, marginTop: 4 }}>Attended: {life.course.attended} · Standing: {life.school?.standing ?? 70}</div>
          </div>
        ) : (
          !classesOf(life) && <div style={{ color: C.dim, fontSize: 13 }}>No active course.</div>
        )}
        {classesOf(life) && <ClassCard life={life} />}
      </div>
    </div>
  );
}

// eslint-disable-next-line no-unused-vars
function MapsScreen({ g, _onNavigate, _onBack, _screenWidth, onOpenPanel }) {
  const life = g.life;

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "auto", padding: "12px 16px" }}>
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontWeight: 600, fontSize: 16, color: "#fff", marginBottom: 4 }}>Current location</div>
        <div style={{ fontFamily: MONO, fontSize: 12, color: C.dim }}>{LOCATIONS[life.location]?.name || life.location}</div>
      </div>
      <button type="button" onClick={() => onOpenPanel?.("town")} style={{ padding: "14px", borderRadius: 10, fontSize: 13, fontWeight: 600, fontFamily: MONO, cursor: "pointer", background: C.blue, color: "#fff", border: "none", marginBottom: 16 }}>Open town map</button>
      <div style={{ fontWeight: 600, fontSize: 14, color: "#fff", marginBottom: 8 }}>Saved places</div>
      <div style={{ color: C.dim, fontSize: 13 }}>No saved places yet.</div>
    </div>
  );
}

// eslint-disable-next-line no-unused-vars
function MarketScreen({ g, _onNavigate, _onBack, _screenWidth }) {
  const digital = digitalOf(g);

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "auto", padding: "12px 16px" }}>
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontWeight: 600, fontSize: 16, color: "#fff", marginBottom: 8 }}>Orders</div>
        {digital.orders.length === 0 ? (
          <div style={{ color: C.dim, fontSize: 13 }}>No orders.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {digital.orders.slice(-5).reverse().map((order, index) => (
              <div key={index} style={{ padding: "12px", background: "rgba(255,255,255,0.05)", borderRadius: 10, border: "1px solid rgba(255,255,255,0.1)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                  <span style={{ fontWeight: 600, fontSize: 13, color: "#fff" }}>{order.item}</span>
                  <span style={{ fontFamily: MONO, fontSize: 11, color: order.status === "delivered" ? C.hr : order.status === "scam" ? C.red : C.amber }}>{order.status.toUpperCase()}</span>
                </div>
                <div style={{ fontFamily: MONO, fontSize: 10, color: C.dim }}>${order.price} · Delivers day {order.deliveryDay} · Return by day {order.returnBy}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// eslint-disable-next-line no-unused-vars
function VideoScreen({ g, _onNavigate, _onBack, _screenWidth }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "auto", padding: "12px 16px" }}>
      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: C.dim, fontSize: 14 }}>Nothing here yet.</div>
    </div>
  );
}

// eslint-disable-next-line no-unused-vars
function BankScreen({ g, _onNavigate, _onBack, _screenWidth }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "auto", padding: "12px 16px" }}>
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontWeight: 600, fontSize: 24, color: "#fff", marginBottom: 4 }}>{usd(g.money)}</div>
        <div style={{ fontFamily: MONO, fontSize: 12, color: C.dim }}>Available balance</div>
      </div>
      <div style={{ fontWeight: 600, fontSize: 14, color: "#fff", marginBottom: 8 }}>Bills & payments</div>
      {bills(g).map((bill) => <div key={bill} style={{ color: "#fff", fontSize: 13, marginBottom: 4 }}>{bill}</div>)}
      <div style={{ marginTop: 20 }}>
        <div style={{ fontWeight: 600, fontSize: 14, color: "#fff", marginBottom: 8 }}>Recent activity</div>
        <div style={{ color: C.dim, fontSize: 13 }}>No recent transactions.</div>
      </div>
    </div>
  );
}

// eslint-disable-next-line no-unused-vars
function StudyScreen({ g, _onNavigate, _onBack, _screenWidth }) {
  const digital = digitalOf(g);

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "auto", padding: "12px 16px" }}>
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontWeight: 600, fontSize: 16, color: "#fff", marginBottom: 8 }}>Enrolled courses</div>
        {digital.classes.length === 0 ? (
          <>
            {g.life.course && <div style={{ color: "#fff", fontSize: 13 }}>{COURSES[g.life.course.id]?.name}</div>}
            {classesOf(g.life) && <ClassCard life={g.life} />}
            {!g.life.course && !classesOf(g.life) && <div style={{ color: C.dim, fontSize: 13 }}>No courses yet. Open &quot;Look at EMS courses&quot; in town to sign up.</div>}
          </>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {digital.classes.map((cls, index) => (
              <div key={index} style={{ padding: "12px", background: "rgba(255,255,255,0.05)", borderRadius: 10, border: "1px solid rgba(255,255,255,0.1)" }}>
                <div style={{ fontWeight: 600, fontSize: 13, color: "#fff" }}>{cls.name}</div>
                <div style={{ fontFamily: MONO, fontSize: 11, color: cls.status === "passed" ? C.hr : cls.status === "flagged" ? C.red : C.amber, marginTop: 4 }}>Status: {cls.status}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// eslint-disable-next-line no-unused-vars
function BackupScreen({ g, _onNavigate, _onBack, _screenWidth }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "auto", padding: "12px 16px" }}>
      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: C.dim, fontSize: 14 }}>Nothing here yet.</div>
    </div>
  );
}

// eslint-disable-next-line no-unused-vars
function NewsScreen({ g, _onNavigate, _onBack, _screenWidth }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "auto", padding: "12px 16px", gap: 8 }}>
      {newsHeadlines(g).map((line) => <div key={line} style={{ padding: 12, background: "rgba(255,255,255,0.05)", borderRadius: 10, color: "#fff", fontSize: 13 }}>{line}</div>)}
    </div>
  );
}

// eslint-disable-next-line no-unused-vars
function FitnessScreen({ g, _onNavigate, _onBack, _screenWidth }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "auto", padding: "12px 16px" }}>
      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: C.dim, fontSize: 14 }}>Nothing here yet.</div>
    </div>
  );
}

// eslint-disable-next-line no-unused-vars
function CameraScreen({ g, _onNavigate, _onBack, _screenWidth }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "auto", padding: "12px 16px" }}>
      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: C.dim, fontSize: 14 }}>Nothing here yet.</div>
    </div>
  );
}

// Validate that all SCREEN_KEYS have a corresponding screen component
const SCREENS = {
  home: HomeScreen,
  store: StoreScreen,
  messages: MessagesScreen,
  phone: PhoneScreen,
  settings: SettingsScreen,
  dating: DatingScreen,
  social: SocialScreen,
  mail: MailScreen,
  calendar: CalendarScreen,
  maps: MapsScreen,
  market: MarketScreen,
  video: VideoScreen,
  bank: BankScreen,
  study: StudyScreen,
  backup: BackupScreen,
  news: NewsScreen,
  fitness: FitnessScreen,
  camera: CameraScreen,
};

for (const key of SCREEN_KEYS) {
  if (!SCREENS[key]) {
    throw new Error(`PhoneUI: missing screen component for key "${key}"`);
  }
}

const DOCK_IDS = ["phone", "messages", "store", "settings"];
function Dock({ activeScreen, onNavigate }) {
  const dockApps = DOCK_IDS;
  return (
    <div style={{ display: "flex", justifyContent: "space-around", margin: "0 12px 10px", padding: "8px 10px", borderRadius: 22, background: "rgba(255,255,255,0.14)", backdropFilter: "blur(8px)" }}>
      {dockApps.map((id) => {
        const app = PHONE_APPS.find((a) => a.id === id);
        if (!app) return null;
        return (
          <button key={id} type="button" aria-label={app.name} onClick={() => onNavigate(app.screen)} style={{ background: "transparent", border: "none", padding: 0, cursor: "pointer", opacity: activeScreen === app.screen ? 0.75 : 1 }}>
            <AppTile app={app} size={46} />
          </button>
        );
      })}
    </div>
  );
}

function HomeBar({ onHome }) {
  return (
    <button type="button" aria-label="Home" onClick={onHome} style={{ background: "transparent", border: "none", cursor: "pointer", padding: "8px 0 10px", display: "flex", justifyContent: "center" }}>
      <span style={{ width: 96, height: 5, borderRadius: 3, background: "rgba(255,255,255,0.7)" }} />
    </button>
  );
}

// bare: only what is on the glass, filling its parent, with keys (the 3D city draws the handset,
// sim3d/story/scenes/Phone.jsx).
export default function PhoneUI({ g, set, onClose, initialScreen = "home", bare = false }) {
  const [screen, setScreen] = useState(initialScreen);
  const [screenWidth, setScreenWidth] = useState(340);
  const phoneFrameRef = React.useRef(null);

  useEffect(() => {
    const updateWidth = () => {
      if (phoneFrameRef.current) {
        const rect = phoneFrameRef.current.getBoundingClientRect();
        setScreenWidth(rect.width);
      }
    };
    updateWidth();
    window.addEventListener("resize", updateWidth);
    return () => window.removeEventListener("resize", updateWidth);
  }, []);

  const onNavigate = (newScreen) => {
    if (SCREENS[newScreen]) setScreen(newScreen);
  };

  const _onBack = () => setScreen("home");

  const onOpenPanel = () => {
    setScreen("home");
  };

  // Esc and Backspace go home, then put the phone away; P puts it away.
  useEffect(() => {
    if (!bare) return undefined;
    const onKey = (e) => {
      const back = e.code === "Escape" || e.code === "Backspace";
      if (e.repeat || e.ctrlKey || e.metaKey || (!back && e.code !== "KeyP")) return;
      e.preventDefault();
      if (back && screen !== "home") setScreen("home");
      else onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [bare, screen, onClose]);

  const CurrentScreen = SCREENS[screen] || HomeScreen;
  const glass = (
    <>
      <div style={{ position: "absolute", top: 6, left: "50%", transform: "translateX(-50%)", width: 84, height: 20, borderRadius: 12, background: "#05080b", zIndex: 5 }} />
      <StatusBar hour={g.life?.hour ?? 12} />
      <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", position: "relative" }}>
        <CurrentScreen g={g} set={set} onNavigate={onNavigate} onBack={_onBack} screenWidth={screenWidth} onOpenPanel={onOpenPanel} />
      </div>
      {screen === "home" ? <Dock activeScreen={screen} onNavigate={onNavigate} /> : <HomeBar onHome={_onBack} />}
    </>
  );
  const wallpaper = "linear-gradient(170deg, #1d3a4a 0%, #14222e 55%, #0b1118 100%)";
  if (bare) {
    return (
      <div ref={phoneFrameRef} style={{ width: "100%", height: "100%", background: wallpaper, borderRadius: 34, display: "flex", flexDirection: "column", overflow: "hidden", position: "relative" }}>
        {glass}
      </div>
    );
  }

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 50, background: "rgba(4,8,12,0.72)", display: "flex", alignItems: "center", justifyContent: "center", padding: 12 }} onClick={onClose}>
      <div style={{ position: "relative", height: "min(92vh, 700px)", aspectRatio: "340 / 680", maxWidth: "100%" }} onClick={(e) => e.stopPropagation()}>
        <div ref={phoneFrameRef} style={{ width: "100%", height: "100%", background: wallpaper, borderRadius: 34, border: "6px solid #05080b", boxShadow: "0 0 0 2px #2a333c, 0 24px 70px rgba(0,0,0,0.7)", display: "flex", flexDirection: "column", overflow: "hidden", position: "relative" }}>
          {glass}
        </div>
        <button type="button" onClick={onClose} style={{ position: "absolute", top: -10, right: -10, width: 30, height: 30, borderRadius: 15, background: "#e8eef2", border: "none", color: "#0b1118", fontSize: 16, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 10 }} aria-label="Close phone">×</button>
      </div>
    </div>
  );
}
