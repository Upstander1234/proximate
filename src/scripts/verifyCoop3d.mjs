// verifyCoop3d.mjs: the 3D co-op pairing (sim3d/coop/session.js) over the real relay
// (server/coopServer.mjs), started here on a spare port.
//   node src/scripts/verifyCoop3d.mjs
import { spawn } from "node:child_process";
import { WebSocket } from "ws";
import { createCoopSession } from "../sim3d/coop/session.js";

const PORT = 8799, URL_ = `ws://127.0.0.1:${PORT}`;
const relay = spawn(process.execPath, ["server/coopServer.mjs"], { env: { ...process.env, PORT: String(PORT) }, stdio: "ignore" });
let failed = 0;
const check = (name, ok) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}`); if (!ok) failed++; };
const until = async (fn, ms = 6000) => { for (let t = 0; t < ms; t += 50) { if (fn()) return true; await new Promise((r) => setTimeout(r, 50)); } return false; };
const join = (role, name, room = "ECHO10") => createCoopSession({ url: URL_, room, name, role, Socket: WebSocket });

await new Promise((r) => setTimeout(r, 600));
const host = join("host", "Ana");
const got = [];
host.onMessage((m) => got.push(m));
await until(() => host.status === "connected");
const guest = join("guest", "Bo");
const heard = [];
guest.onMessage((m) => heard.push(m));
check("the two pair up by room code", await until(() => host.peer?.name === "Bo" && guest.peer?.name === "Ana"));
host.send("call", { params: { scen: "od" } });
check("a host message reaches the guest", await until(() => heard.some((m) => m.k === "call" && m.params.scen === "od")));
guest.send("door", { key: "car:side", open: true });
check("a guest message reaches the host", await until(() => got.some((m) => m.k === "door" && m.open)));

const third = join("guest", "Cy");
check("a second guest is turned away", await until(() => third.status === "full"));
check("the pair is left as it was", host.peer?.name === "Bo");
const other = join("host", "Dee", "TANGO11");
check("another room hears nothing", await until(() => other.status === "connected") && !other.peer);

guest.close();
check("the host sees the guest leave", await until(() => !host.peer));
const back = join("guest", "Bo");
check("a guest can come back", await until(() => host.peer?.name === "Bo" && back.peer?.name === "Ana"));
host.close();
check("the guest sees the host leave", await until(() => !back.peer));

for (const s of [back, third, other]) s.close();
relay.kill();
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
