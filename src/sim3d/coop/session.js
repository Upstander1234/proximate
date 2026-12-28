// session.js: two players in one 3D call, over the same relay the 2D game's co-op uses
// (server/coopServer.mjs, `npm run coop-server`). The relay only passes messages on, so the
// 3D messages are their own type ("c3d") and the 2D client ignores them.
//
// One player hosts: their browser runs the call and the patient. The other is the guest, in the
// partner's seat. This module pairs the two and passes messages between them; what the messages
// mean in the call is coop/seat.js. No Babylon and no React, so the Node check can run it
// (scripts/verifyCoop3d.mjs).

const HELLO_MS = 1000;

const randomId = () => globalThis.crypto?.randomUUID?.() ?? `p${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;

/**
 * @param {object} o  { url, room, name, role: "host" | "guest", Socket }
 * status: connecting, connected, full, closed or error. peer: { id, name } once paired.
 */
export function createCoopSession({ url, room, name, role, Socket = globalThis.WebSocket }) {
  const id = randomId();
  const changed = new Set(), heard = new Set();
  let status = "connecting", peer = null, ws = null, timer = null, seeking = role === "guest", over = false;

  const emit = () => { for (const fn of [...changed]) fn(); };
  const raw = (msg) => { if (ws?.readyState === 1) ws.send(JSON.stringify(msg)); };
  const send = (k, data = {}, to = peer?.id) => raw({ ...data, type: "c3d", k, from: id, role, to });
  const hello = () => { if (seeking && status === "connected") send("hello", { name }, undefined); };

  function receive(msg) {
    if (msg.type === "welcome") { status = "connected"; emit(); hello(); return; }
    if (msg.type === "full") { status = "full"; emit(); close(); return; }
    if (msg.type === "roster") {
      // The one we were paired with has gone.
      if (peer && !(msg.players ?? []).some((p) => p.id === peer.id)) { peer = null; emit(); }
      return;
    }
    if (msg.type !== "c3d" || msg.role === role || (msg.to && msg.to !== id)) return;
    if (msg.k === "hello") {
      if (peer && peer.id !== msg.from) { send("busy", {}, msg.from); return; }
      const fresh = !peer;
      peer = { id: msg.from, name: String(msg.name || "Partner").slice(0, 24) };
      send("paired", { name });
      if (fresh) emit();
    } else if (msg.k === "paired") {
      const fresh = peer?.id !== msg.from;
      peer = { id: msg.from, name: String(msg.name || "Partner").slice(0, 24) };
      if (fresh) emit();
      return;
    } else if (msg.k === "busy") { status = "full"; emit(); close(); return; }
    else if (!peer || msg.from !== peer.id) return;
    for (const fn of [...heard]) fn(msg);
  }

  try {
    ws = new Socket(url);
    ws.onopen = () => raw({ type: "join", room, id, name });
    ws.onmessage = (ev) => { try { receive(JSON.parse(ev.data)); } catch (err) { console.warn("co-op message:", err.message); } };
    ws.onerror = () => { if (status !== "full") { status = "error"; emit(); } };
    ws.onclose = () => { clearInterval(timer); if (status === "connected" || status === "connecting") { status = over ? "closed" : "error"; peer = null; emit(); } };
    timer = setInterval(hello, HELLO_MS);
  } catch {
    status = "error"; // a secure page refuses a plain ws:// address here
  }

  function close() {
    over = true;
    clearInterval(timer);
    try { ws?.close(); } catch { /* already gone */ }
  }

  return {
    id, role, name, room,
    get status() { return status; },
    get peer() { return peer; },
    /** A guest asks for the host's call while it waits in the lobby, and stops once it is in it. */
    seek(on) { seeking = role === "guest" && on; hello(); },
    send,
    onChange(fn) { changed.add(fn); return () => changed.delete(fn); },
    onMessage(fn) { heard.add(fn); return () => heard.delete(fn); },
    close,
  };
}
