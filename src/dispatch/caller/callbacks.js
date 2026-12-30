// callbacks.js: the callers who hung up, dropped or gave up on hold, kept in a queue for a ring
// back. Pure data and functions: no DOM, no dispatch, no engine. attachCaller (./index.js) puts a
// call in when it ends on the caller's side and rings the numbers back; this file only decides who
// is next, when a number that did not answer may be tried again, and when to stop trying.
//
// Order: a higher priority incident before a lower one, then the longest wait first. A caller who
// does not pick up is not dropped at once: the queue waits longer after each miss and gives up
// after a set number of attempts. A call that was released by the dispatcher never enters the
// queue, and a number is never queued twice.

// [G] Game settings, not measured: a missed callback is tried again after the first interval, and
// after twice that, and a number older than half an hour is no longer worth a ring.
export const CALLBACK = { retryS: 25, maxAttempts: 3, maxWaitS: 1800 };

const copy = (x) => (x === undefined ? undefined : structuredClone(x));

export function createCallbackQueue({ retryS = CALLBACK.retryS, maxAttempts = CALLBACK.maxAttempts, maxWaitS = CALLBACK.maxWaitS, saved = null } = {}) {
  const items = new Map(); // call id -> { call, phone, incident, priority, endedAt, why, attempts, lastAt, nextAt, seq }
  let seq = 0;

  if (saved?.items) {
    for (const [call, item] of saved.items) items.set(call, { ...item });
    seq = saved.seq ?? items.size;
  }

  // Priority first, then whoever has been waiting longest, then the order they came in.
  const order = () => [...items.values()].sort((a, b) => (a.priority ?? 3) - (b.priority ?? 3) || a.endedAt - b.endedAt || a.seq - b.seq);
  // A number too old to call, or one that has had all its tries, leaves the queue.
  function prune(t) {
    for (const [call, x] of items) if (t - x.endedAt > maxWaitS || x.attempts >= maxAttempts) items.delete(call);
  }

  return {
    /**
     * Put a call in the queue. `why` is the caller's own reason: "hung up", "gave up on hold",
     * "line dropped". Returns false with no number, no call, or a call already waiting.
     */
    add({ call, phone, incident = null, priority = 3, endedAt = 0, why = "" } = {}) {
      if (!call || !phone || items.has(call)) return false;
      seq += 1;
      items.set(call, { call, phone, incident, priority, endedAt, why, attempts: 0, lastAt: null, nextAt: endedAt, seq });
      return true;
    },
    has: (call) => items.has(call),
    get: (call) => copy(items.get(call) ?? null),
    size: () => items.size,
    /** The call to ring now, or null when nothing is due. */
    due(t) {
      prune(t);
      return copy(order().find((x) => x.nextAt <= t && x.attempts < maxAttempts) ?? null);
    },
    /**
     * One ring back finished. answered: the caller picked up and leaves the queue. Otherwise the
     * try is counted and the next one is scheduled, longer each time; after the last try the
     * number leaves the queue and the result says exhausted.
     */
    attempt(call, t, { answered } = {}) {
      const x = items.get(call);
      if (!x) return { ok: false, answered: !!answered };
      const tries = x.attempts + 1;
      if (answered) { items.delete(call); return { ok: true, answered: true, attempts: tries }; }
      x.attempts = tries; x.lastAt = t;
      if (x.attempts >= maxAttempts) { items.delete(call); return { ok: true, answered: false, exhausted: true, attempts: tries }; }
      x.nextAt = t + retryS * 2 ** (x.attempts - 1);
      return { ok: true, answered: false, attempts: tries, nextAt: x.nextAt };
    },
    /** Take a call out of the queue: the incident closed, or the dispatcher is done with it. */
    remove(call) {
      return items.delete(call);
    },
    /** What is waiting, in the order it will be rung: due says whether it can be rung now. */
    list(t) {
      prune(t);
      return order().map((x) => ({ ...copy(x), due: x.nextAt <= t, triesLeft: Math.max(0, maxAttempts - x.attempts) }));
    },
    save: () => copy({ seq, items: [...items] }),
  };
}
