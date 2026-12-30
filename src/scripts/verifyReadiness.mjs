// verifyReadiness.mjs: the station readiness board (shift/readiness.js, shift/readinessBoard.js):
// the report's rows, states and footer for every stock case, the wall board on a NullEngine
// scene, and the setup-change event that redraws it.
// node src/scripts/verifyReadiness.mjs
import { readFileSync } from "node:fs";
import { NullEngine, Scene, Vector3 } from "@babylonjs/core";
import { readinessReport, ROW_STATES } from "../sim3d/shift/readiness.js";
import { hangReadinessBoard, paintReadiness, BOARD_W, BOARD_H } from "../sim3d/shift/readinessBoard.js";
import { WALL_T } from "../sim3d/world/interiors.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const DASH = /[\u2013\u2014]/;
const allText = (r) => [r.title, r.sub, r.footer.text, ...r.rows.flatMap((x) => [x.label, x.value])].filter((s) => s != null);

const BASE = { station: "Northwood EMS Station 1", levelName: "Paramedic", rigName: "ALS ambulance", department: "County EMS" };
const item = (name, bags, truck, carried = true) => ({ name, bags, truck, carried });

// 1. The report as pure text.
{
  const rowsOf = (r, label) => r.rows.find((x) => x.label === label);
  const off = readinessReport(BASE);
  check("an uncounted shift says supplies are not counted", off.rows.length === 4 && rowsOf(off, "Supplies").value === "Not counted for this shift" && rowsOf(off, "Supplies").state === "off");
  check("and it is ready for the shift", off.ready === true && off.footer.state === "ok" && off.footer.text === "READY FOR THE SHIFT" && off.short.length === 0);
  check("the top rows show certification, unit and department", rowsOf(off, "Certification").value === "Paramedic" && rowsOf(off, "Unit").value === "ALS ambulance" && rowsOf(off, "Department").value === "County EMS" && off.sub === "Northwood EMS Station 1");
  check("the title names the board", off.title === "NORTHWOOD EMS READINESS");

  const full = readinessReport({ ...BASE, limited: true, items: [item("Tourniquet", 3, 2), item("OPA", 1, 0), item("Naloxone", 2, 1)] });
  check("a fully stocked shift is ready", full.ready && full.footer.state === "ok" && full.short.length === 0);
  check("stocked rows give the bag count and the spares", rowsOf(full, "Tourniquet").value === "3 in bags, 2 spares on the truck" && rowsOf(full, "OPA").value === "1 in bags, 0 spares on the truck" && full.rows.filter((r) => r.state === "ok").length === 6);
  check("one spare is written in the singular", readinessReport({ ...BASE, limited: true, items: [item("Tourniquet", 2, 1)] }).rows.at(-1).value === "2 in bags, 1 spare on the truck");

  const low = readinessReport({ ...BASE, limited: true, items: [item("Tourniquet", 3, 2), item("OPA", 0, 2)] });
  check("bags empty with spares on the truck is low, not ready", rowsOf(low, "OPA").state === "low" && rowsOf(low, "OPA").value === "0 in bags, 2 spares on the truck" && low.ready === false && low.footer.state === "low");
  check("the footer says to top up from the truck", low.footer.text === "NOT READY: top up the bags from the truck" && low.short.join() === "OPA");

  const out = readinessReport({ ...BASE, limited: true, items: [item("OPA", 0, 2), item("Tourniquet", 0, 0), item("Naloxone", 4, 1)] });
  check("nothing left in bags or truck is out, not ready", rowsOf(out, "Tourniquet").state === "out" && rowsOf(out, "Tourniquet").value === "None left" && out.ready === false && out.footer.state === "out");
  check("an out item outranks a low one in the footer", out.footer.text === "NOT READY: restock at the supply shelves" && out.short.join() === "OPA,Tourniquet");
  check("the rest of the rows still show their counts", rowsOf(out, "Naloxone").state === "ok" && rowsOf(out, "Naloxone").value === "4 in bags, 1 spare on the truck");

  const uncarried = readinessReport({ ...BASE, limited: true, items: [item("Tourniquet", 2, 1), item("NPA", 0, 0, false)] });
  check("an item the unit does not carry is not counted short", rowsOf(uncarried, "NPA").state === "off" && rowsOf(uncarried, "NPA").value === "Not carried on this unit" && uncarried.ready === true && uncarried.short.length === 0);

  const junk = readinessReport({ ...BASE, limited: true, items: [item("OPA", -3, NaN), item("Tourniquet", "2", 0)] });
  check("bad counts clamp to zero", rowsOf(junk, "OPA").state === "out" && rowsOf(junk, "Tourniquet").value === "2 in bags, 0 spares on the truck" && rowsOf(junk, "Tourniquet").state === "ok");

  const empty = readinessReport();
  check("an empty report does not throw and is ready", empty.ready === true && empty.rows.length === 4 && empty.footer.text === "READY FOR THE SHIFT");

  const every = readinessReport({ ...BASE, limited: true, items: [item("Alpha blocker", 0, 0), item("Beta kit", 0, 1), item("Gamma strips", 2, 2)] });
  check("every row state is a known one", [...off.rows, ...every.rows].every((r) => ROW_STATES.includes(r.state)) && ROW_STATES.join() === "ok,low,out,off");
  check("no board text has an em or en dash", [...allText(off), ...allText(every), ...allText(low), ...allText(uncarried)].every((s) => !DASH.test(s)));
  check("all board text is plain ASCII", [...allText(full), ...allText(out)].every((s) => /^[\x20-\x7E]*$/.test(s)));
}

// A recording 2D context for the sign painter and the DynamicTexture canvas.
function recorder(log) {
  const state = { fillStyle: "", strokeStyle: "", lineWidth: 1, font: "", textAlign: "", textBaseline: "" };
  return new Proxy(state, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === "measureText") return (s) => ({ width: 12 * String(s ?? "").length });
      return (...a) => { log.push([k, ...a]); };
    },
    set(t, k, v) { t[k] = v; if (k === "fillStyle") log.push(["fillStyle", v]); return true; },
  });
}

// 2. The board on the wall.
{
  const prev = globalThis.OffscreenCanvas;
  const log = [];
  const ctx = recorder(log);
  globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; this.style = {}; } getContext() { return ctx; } };
  const engine = new NullEngine();
  const scene = new Scene(engine);
  // rotY 0, long axis along z: X = 17, Z = 12 (a 34 m x 24 m station), q = X - 8 = 9.
  const home = { local: { X: 17, Z: 12 }, rotY: 0, toW: (lx, lz) => ({ x: 1000 + lx, y: 500 + lz }) };
  let cur = readinessReport({ ...BASE, limited: false });
  const listeners = {};
  const doc = { addEventListener: (type, fn) => { listeners[type] = fn; } };
  let drew = 0;
  const report = () => { drew++; return cur; };
  let board, frame;
  try {
    ({ board, frame } = hangReadinessBoard(scene, home, { report, doc }));
    check("the board is drawn once when it is hung", drew === 1 && !!board && !!frame);
  } catch (e) {
    check("the board is drawn once when it is hung", false, e.message);
  }
  if (board) {
    const texts = () => log.filter((c) => c[0] === "fillText").map((c) => c[1]);
    check("the board hangs on the day room side of the bay wall", near(board.position.x, 1000 + 9 + WALL_T / 2 + 0.034, 1e-6) && near(board.position.y, 1.62, 1e-6) && near(board.position.z, 500 + 4.5, 1e-6), `(${board.position.x.toFixed(3)}, ${board.position.y}, ${board.position.z.toFixed(3)})`);
    check("the frame sits behind the board, against the wall", frame.position.x < board.position.x && frame.position.x - WALL_T / 2 > 1000 + 9 && near(frame.position.z, board.position.z, 1e-6));
    board.computeWorldMatrix(true);
    const n = Vector3.TransformNormal(new Vector3(0, 0, -1), board.getWorldMatrix());
    check("the board faces +x, into the day room", near(n.x, 1, 1e-6) && near(n.z, 0, 1e-6) && near(board.rotation.y, -Math.PI / 2, 1e-6));
    const zLo = board.position.z - 500 - BOARD_W / 2, zHi = board.position.z - 500 + BOARD_W / 2;
    check("it is clear of the bay doorway (2.45) and the kitchen (6.5)", zLo > 2.45 && zHi < 6.5 && near(BOARD_H, 1.3), `${zLo.toFixed(2)}..${zHi.toFixed(2)}`);
    check("the top row is one board size fits the wall", BOARD_W === 2.0);
    const t0 = texts();
    check("the wall shows the title, station and each row", t0.includes("NORTHWOOD EMS READINESS") && t0.includes("Northwood EMS Station 1") && t0.includes("Certification") && t0.includes("Paramedic") && t0.includes("Unit") && t0.includes("ALS ambulance") && t0.includes("Department") && t0.includes("County EMS"), t0.slice(0, 4).join(" | "));
    check("and the not-counted supplies line and ready footer", t0.includes("Not counted for this shift") && t0.includes("READY FOR THE SHIFT"));
    check("the board waits for the setup event and nothing else", Object.keys(listeners).join() === "proximate:shiftsetup");

    // Setup changes: the event redraws with the new report.
    cur = readinessReport({ ...BASE, limited: true, items: [item("Tourniquet", 0, 0), item("OPA", 0, 1)] });
    log.length = 0;
    listeners["proximate:shiftsetup"]();
    const t1 = texts();
    check("a setup change redraws the board with the new counts", drew === 2 && t1.includes("None left") && t1.includes("0 in bags, 1 spare on the truck") && t1.includes("NOT READY: restock at the supply shelves"));
    check("the short-row text uses the out color and the footer its own", log.some((c) => c[0] === "fillStyle" && c[1] === "#FF8A7A") && log.some((c) => c[0] === "fillStyle" && c[1] === "#7A2C25") && log.some((c) => c[0] === "fillStyle" && c[1] === "#FFC15A"));
    check("no redraw text has an em or en dash", t0.concat(t1).every((s) => typeof s !== "string" || !DASH.test(s)));

    // A turn-y station: the board still faces out of the wall it is on (local +x in world terms).
    const home2 = { local: { X: 12, Z: 17 }, rotY: Math.PI / 2, toW: (lx, lz) => ({ x: 825 + lx * Math.cos(Math.PI / 2) + lz * Math.sin(Math.PI / 2), y: 1147 - lx * Math.sin(Math.PI / 2) + lz * Math.cos(Math.PI / 2) }) };
    const board2 = hangReadinessBoard(scene, home2, { report: () => cur, doc }).board;
    board2.computeWorldMatrix(true);
    const n2 = Vector3.TransformNormal(new Vector3(0, 0, -1), board2.getWorldMatrix());
    check("on a station turned a quarter turn the board faces the day room too", near(n2.x, 0, 1e-6) && near(n2.z, -1, 1e-6), `(${n2.x.toFixed(3)}, ${n2.z.toFixed(3)})`);
    check("and stands on the bay wall between doorway and kitchen", near(board2.position.z, 1147 - (4 + WALL_T / 2 + 0.034), 1e-6) && near(board2.position.x, 825 + 4.5, 1e-6), `(${board2.position.x.toFixed(3)}, ${board2.position.z.toFixed(3)})`);
  }
  scene.dispose(); engine.dispose();
  if (prev === undefined) delete globalThis.OffscreenCanvas; else globalThis.OffscreenCanvas = prev;
}

// 3. Direct painter check: long values shrink to fit and the footer banner is drawn.
{
  const log = [], ctx = recorder(log);
  paintReadiness(ctx, readinessReport({ ...BASE, limited: true, items: [item("Long named supply item", 0, 0), item("Tourniquet", 12, 3)] }), 1024, 666);
  check("the painter banners the footer and writes every row", log.filter((c) => c[0] === "fillRect").length >= 2 && log.filter((c) => c[0] === "fillText").length === 1 + 1 + 5 * 2 + 1 && log.some((c) => c[0] === "fillText" && c[1] === "None left"), `${log.filter((c) => c[0] === "fillText").length} texts`);
}

// 4. Wiring: the setup store sends the redraw event the board listens for.
{
  const setupSrc = readFileSync(new URL("../sim3d/shift/shiftSetup.js", import.meta.url), "utf8");
  const boardSrc = readFileSync(new URL("../sim3d/shift/readinessBoard.js", import.meta.url), "utf8");
  const writeFn = setupSrc.slice(setupSrc.indexOf("export function writeSetup"), setupSrc.indexOf("export function createShiftSetup"));
  check("writeSetup tells the station the setup changed", /dispatchEvent\?\.\(new CustomEvent\("proximate:shiftsetup"\)\)/.test(writeFn) && /try \{/.test(writeFn));
  check("the board listens for that event", /addEventListener\("proximate:shiftsetup", redraw/.test(boardSrc));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
