// The callback queue: callers who hung up, dropped or gave up on hold, kept for a ring back
// (src/dispatch/caller/callbacks.js). Pure: no dispatch, no engine, no patient.
// Run: node src/scripts/verifyCallbackQueue.mjs
import { createCallbackQueue, CALLBACK } from "../dispatch/caller/callbacks.js";

let pass = 0, fail = 0;
const ok = (name, cond, detail = "") => {
  if (cond) { pass++; return; }
  fail++;
  console.log(`FAIL ${name}${detail ? ` (${detail})` : ""}`);
};

// --- What goes in ------------------------------------------------------------------------------
{
  const q = createCallbackQueue();
  ok("empty queue has nothing due", q.due(100) === null);
  ok("no call id is refused", q.add({ phone: "555-0101", endedAt: 10 }) === false);
  ok("no phone is refused", q.add({ call: "c1", endedAt: 10 }) === false);
  ok("a call with a phone goes in", q.add({ call: "c1", phone: "555-0101", endedAt: 10, why: "hung up" }) === true);
  ok("the same call twice is refused", q.add({ call: "c1", phone: "555-0101", endedAt: 20 }) === false);
  ok("size counts one", q.size() === 1);
  const item = q.get("c1");
  ok("the item keeps the phone and the reason", item.phone === "555-0101" && item.why === "hung up");
  ok("the item starts with no attempts", item.attempts === 0 && item.lastAt === null);
  ok("default priority is routine", item.priority === 3 && item.incident === null);
  ok("get returns a copy", (() => { item.attempts = 99; return q.get("c1").attempts === 0; })());
  ok("save and restore agree", (() => { const q2 = createCallbackQueue({ saved: q.save() }); return q2.has("c1") && q2.get("c1").phone === "555-0101"; })());
}

// --- Who is next ---------------------------------------------------------------------------------
{
  const q = createCallbackQueue();
  q.add({ call: "low", phone: "555-0003", priority: 3, endedAt: 100 });
  q.add({ call: "high", phone: "555-0001", priority: 1, endedAt: 200 });
  q.add({ call: "mid", phone: "555-0002", priority: 2, endedAt: 50 });
  q.add({ call: "lowB", phone: "555-0004", priority: 3, endedAt: 100 });
  q.add({ call: "lowOld", phone: "555-0005", priority: 3, endedAt: 20 });
  const order = q.list(0).map((x) => x.call);
  ok("higher priority first, then longest wait, then arrival", order.join(",") === "high,mid,lowOld,low,lowB", order.join(","));
  ok("the first due is the highest priority", q.due(200).call === "high");
  ok("a call is not due before it ends", q.due(0) === null);

  ok("answered removes the call", q.attempt("high", 200, { answered: true }).answered === true && !q.has("high"));
  ok("the next one is now the lowest priority waiting", q.due(200).call === "mid");
  ok("a call with nothing waiting is null", q.attempt("nobody", 1, { answered: true }).ok === false);
}

// --- Retry with longer waits, then give up ---------------------------------------------------------
{
  const q = createCallbackQueue();
  q.add({ call: "c1", phone: "555-0101", endedAt: 100 });
  ok("due as soon as it is queued", q.due(100)?.call === "c1");

  const first = q.attempt("c1", 100, { answered: false });
  ok("a miss counts one try", first.ok && first.answered === false && first.attempts === 1 && !first.exhausted);
  ok("a missed call waits twice nothing? no: one retry interval", first.nextAt === 100 + CALLBACK.retryS, String(first.nextAt));
  ok("not due during the wait", q.due(100 + CALLBACK.retryS - 1) === null);
  ok("due again at the next try", q.due(first.nextAt)?.call === "c1");
  ok("list shows it waiting, not due", (() => { const x = q.list(110)[0]; return x.due === false && x.triesLeft === 2 && x.attempts === 1; })());

  const second = q.attempt("c1", first.nextAt, { answered: false });
  ok("the second wait is longer than the first", second.nextAt - first.nextAt > first.nextAt - 100, `${first.nextAt - 100} then ${second.nextAt - first.nextAt}`);
  ok("still queued after two misses", q.has("c1") && second.exhausted !== true);

  const third = q.attempt("c1", second.nextAt, { answered: false });
  ok("the last miss gives up", third.exhausted === true && third.attempts === CALLBACK.maxAttempts);
  ok("a number that never answers leaves the queue", !q.has("c1") && q.size() === 0 && q.due(99999) === null);
}

// --- Too old to call ------------------------------------------------------------------------------
{
  const q = createCallbackQueue();
  q.add({ call: "old", phone: "555-0101", endedAt: 0 });
  q.add({ call: "new", phone: "555-0102", endedAt: 100 });
  ok("a call older than the limit is not offered", q.due(CALLBACK.maxWaitS + 1)?.call === "new", String(q.due(CALLBACK.maxWaitS + 1)?.call));
  ok("and has left the queue", !q.has("old") && q.has("new"));
  ok("a restored queue keeps its waits", (() => {
    const q2 = createCallbackQueue();
    q2.add({ call: "a", phone: "555-0111", endedAt: 50 });
    q2.attempt("a", 50, { answered: false });
    const back = createCallbackQueue({ saved: JSON.parse(JSON.stringify(q2.save())) });
    return back.get("a").attempts === 1 && back.due(50) === null && back.due(50 + CALLBACK.retryS)?.call === "a";
  })());
}

// --- Taking one out -------------------------------------------------------------------------------
{
  const q = createCallbackQueue();
  q.add({ call: "a", phone: "555-0121", endedAt: 10 });
  q.add({ call: "b", phone: "555-0122", endedAt: 10 });
  ok("remove takes one out", q.remove("a") === true && q.remove("a") === false);
  ok("the other stays", q.due(10)?.call === "b" && q.size() === 1);
}

// --- The settings read as written -----------------------------------------------------------------
{
  ok("the settings are positive and bounded", CALLBACK.retryS > 0 && CALLBACK.maxAttempts >= 1 && CALLBACK.maxWaitS > CALLBACK.retryS * (CALLBACK.maxAttempts - 1));
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
