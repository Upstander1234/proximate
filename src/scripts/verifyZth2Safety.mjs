// verifyZth2Safety.mjs: crash screen, global error logging, rounded vitals,
// dispatch update box, scope-screen stray 0.
// Run: node src/scripts/verifyZth2Safety.mjs
import fs from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { installGlobalErrorHandlers } from "../crashReporting.js";
import { Patient } from "../physio/patient.js";

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { (ok ? pass++ : fail++); console.log(`  ${ok ? "PASS" : "FAIL"}  ${name.padEnd(62)} ${detail}`); };
const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), "utf8");

console.log("== global error listeners");
{
  const logged = [];
  const realError = console.error;
  console.error = (...a) => logged.push(a);
  const target = new EventTarget();
  const fire = (type, props) => target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), props));
  const results = [];
  const note = (...r) => results.push(r);

  const uninstall = installGlobalErrorHandlers(target);
  installGlobalErrorHandlers(target);
  note("nothing set before any event", target.__PROX_LAST_CRASH === undefined);

  const uncancelled = fire("error", { error: new Error("kaboom") });
  let c = target.__PROX_LAST_CRASH;
  note("error event records message, stack, ISO time", c?.message === "kaboom" && !!c.stack && !Number.isNaN(Date.parse(c.at)));
  note("double install reports once", logged.length === 1 && logged[0][0] === "[Proximate crash]");
  note("default action is not prevented", uncancelled === true);

  fire("error", { message: "script failed" });
  note("error event falls back to event.message", target.__PROX_LAST_CRASH.message === "script failed");
  fire("unhandledrejection", { reason: "nope" });
  note("string rejection reason is recorded", target.__PROX_LAST_CRASH.message === "nope");
  let threw = false;
  try { fire("unhandledrejection", { reason: undefined }); } catch { threw = true; }
  note("undefined rejection reason does not throw", !threw && target.__PROX_LAST_CRASH.message === "undefined");

  uninstall();
  delete target.__PROX_LAST_CRASH;
  const before = logged.length;
  fire("error", { error: new Error("late") });
  fire("unhandledrejection", { reason: "late" });
  note("nothing set or logged after uninstall", target.__PROX_LAST_CRASH === undefined && logged.length === before);
  const again = installGlobalErrorHandlers(target);
  fire("error", { error: new Error("back") });
  note("can install again after uninstall", target.__PROX_LAST_CRASH?.message === "back");
  again();

  console.error = realError;
  for (const r of results) check(...r);
}

console.log("== crash screen and dispatch update box");
const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
try {
  const { default: ErrorBoundary } = await server.ssrLoadModule("/src/components/ErrorBoundary.jsx");
  const boundary = new ErrorBoundary({ children: React.createElement("span", null, "child ok") });
  const ok = renderToStaticMarkup(boundary.render());
  check("boundary renders children with no error", ok === "<span>child ok</span>", ok.slice(0, 40));
  boundary.state = ErrorBoundary.getDerivedStateFromError(new Error("boom"));
  const crashed = renderToStaticMarkup(boundary.render());
  check("fallback shows the message and a Reload button", crashed.includes("boom") && crashed.includes("<button") && !crashed.includes("child ok"));
  check("fallback has no em dash or arrow", !/[—→]/.test(crashed));

  const { default: DispatchUpdate } = await server.ssrLoadModule("/src/components/DispatchUpdate.jsx");
  const box = (updates) => renderToStaticMarkup(React.createElement(DispatchUpdate,
    { updates, panel: "#111111", line: "#222222", accent: "#333333", font: "monofont" }));
  check("empty array renders nothing", box([]) === "");
  check("missing updates render nothing", box(undefined) === "");
  const html = box(["First line", "Second line"]);
  check("heading and lines shown", html.includes(">DISPATCH UPDATE</div>") && html.includes(">First line</div>") && html.includes(">Second line</div>"), "one element per line");
  check("box styling kept", html.includes('class="p-4 rounded mt-6"') && html.includes("background:#111111") && html.includes("border:1px solid #222222"));
  check("heading styling kept", html.includes("font-family:monofont") && html.includes("color:#333333"));
  check("no em dash in the box", !html.includes("—"));
} finally {
  await server.close();
}

console.log("== vitals rounding");
{
  const p = new Patient({ age: 35, sex: "male", weight: 70 }, 0);
  const raw = { glucose: 105.99036959663191, map: 85.55555555555555, lactate: 3.26222222222222, ph: 7.35555555555555 };
  Object.assign(p, raw);
  const v = p.vitals();
  for (const [key, want] of [["glu", 106], ["_map", 86], ["_lactate", 3.3], ["_ph", 7.36]]) {
    check(`${key} is the number ${want}`, v[key] === want, `got ${typeof v[key]} ${v[key]}`);
  }
  check("patient fields are unchanged", Object.entries(raw).every(([k, x]) => p[k] === x));
  for (const empty of [null, undefined]) {
    Object.assign(p, { glucose: empty, map: empty, lactate: empty, ph: empty });
    const e = p.vitals();
    check(`${empty} passes through`, ["glu", "_map", "_lactate", "_ph"].every((k) => e[k] === empty), JSON.stringify([e.glu, e._map, e._lactate, e._ph]));
  }
}

console.log("== wiring");
{
  const main = read("../main.jsx");
  check("main.jsx wraps RootApp in ErrorBoundary", /<ErrorBoundary>\s*<RootApp\s*\/>\s*<\/ErrorBoundary>/.test(main));
  check("main.jsx installs the handlers before rendering",
    main.indexOf("installGlobalErrorHandlers();") >= 0 && main.indexOf("installGlobalErrorHandlers();") < main.indexOf("createRoot("));
  const app = read("../App.jsx");
  check("App.jsx renders DispatchUpdate off scene only", app.includes("{!app&&<DispatchUpdate updates={SC.update}"));
  check("inline dispatch block is gone", !app.includes("DISPATCH — UPDATE"));
  check("scope note cannot print a stray 0", app.includes("{!!g.scopeLocked&&<div") && !app.includes("{g.scopeLocked&&"));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
