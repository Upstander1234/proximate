// Cloud copy of a player's Spaced Lab flashcard state, stored in their own
// Firestore space so their cards and review progress follow their Proximate
// account from device to device.
//
// A full Spaced Lab state can run to tens of megabytes (tens of thousands of
// cards plus the review log), far past Firestore's 1 MiB document limit. So
// the state is split into shard documents:
//
//   spacedLab/{uid}                 manifest: layout, small top-level values,
//                                   and a content hash for every shard
//   spacedLab/{uid}/shards/{id}     one JSON string per shard
//
// Large objects (cards, notes, decks, ...) are split by a hash of each entry's
// key, arrays (the review log) by position, and any other large value by raw
// string slices. A save rewrites only the shards whose hash changed, so a
// normal study session touches a handful of documents instead of re-uploading
// everything.
//
// Required Firestore rule (see firestore.rules):
//
//   match /spacedLab/{uid} {
//     allow read, write: if request.auth != null && request.auth.uid == uid;
//     match /shards/{shard} {
//       allow read, write: if request.auth != null && request.auth.uid == uid;
//     }
//   }

import { firebaseConfigured, getFirebaseDb } from "./firebase.js";

const LARGE = 100_000; // bytes: a top-level value bigger than this gets its own shards
const TARGET = 300_000; // bytes: aim for shards about this size
const MAX = 850_000; // bytes: hard ceiling, safely under Firestore's 1 MiB doc limit
const BATCH_BYTES = 7_000_000; // stay under the 10 MiB request limit
const BATCH_OPS = 400; // stay under the 500-write batch limit

const enc = new TextEncoder();
const bytes = (s) => enc.encode(s).length;

export function fnv(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

const nextPow2 = (n) => 2 ** Math.ceil(Math.log2(Math.max(1, n)));

export function cloudEnabled(user) {
  return Boolean(firebaseConfigured && user && !user.isGuest);
}

// Splits a state object into { layout, meta, shards: Map<id, string> }.
// `prevLayout` keeps shard counts stable between saves so unchanged entries
// stay in the same shard (and therefore are not rewritten).
export function splitState(state, prevLayout = {}) {
  const layout = {};
  const meta = {};
  const shards = new Map();
  for (const [k, v] of Object.entries(state)) {
    const json = JSON.stringify(v);
    if (json === undefined) continue;
    const size = bytes(json);
    if (size <= LARGE) {
      meta[k] = v;
      continue;
    }
    if (Array.isArray(v)) {
      let per = prevLayout[k]?.t === "a" ? prevLayout[k].per : Math.max(50, Math.floor((v.length * TARGET) / size));
      for (;;) {
        const parts = [];
        let ok = true;
        for (let i = 0; i < v.length; i += per) {
          const s = JSON.stringify(v.slice(i, i + per));
          if (bytes(s) > MAX) {
            ok = false;
            break;
          }
          parts.push(s);
        }
        if (ok || per <= 1) {
          parts.forEach((s, j) => shards.set(`${k}~a~${j}`, s));
          layout[k] = { t: "a", per, count: parts.length };
          break;
        }
        per = Math.max(1, Math.floor(per / 2));
      }
    } else if (v && typeof v === "object") {
      let n = prevLayout[k]?.t === "m" ? prevLayout[k].n : nextPow2(Math.ceil(size / TARGET));
      for (;;) {
        const buckets = Array.from({ length: n }, () => ({}));
        for (const [id, item] of Object.entries(v)) buckets[parseInt(fnv(id), 36) % n][id] = item;
        const parts = buckets.map((b) => JSON.stringify(b));
        if (parts.every((s) => bytes(s) <= MAX) || n >= 4096) {
          parts.forEach((s, j) => shards.set(`${k}~m~${j}`, s));
          layout[k] = { t: "m", n };
          break;
        }
        n *= 2;
      }
    } else {
      // A single huge string: slice it. Slices are measured in characters, so
      // keep them small enough that even 3-byte characters fit under MAX.
      const per = Math.floor(MAX / 3);
      let j = 0;
      for (let i = 0; i < json.length; i += per, j++) shards.set(`${k}~s~${j}`, json.slice(i, i + per));
      layout[k] = { t: "s", count: j };
    }
  }
  return { layout, meta, shards };
}

export function joinState(manifest, shardDocs) {
  const state = JSON.parse(manifest.meta || "{}");
  for (const [k, l] of Object.entries(manifest.layout || {})) {
    if (l.t === "a") {
      const out = [];
      for (let j = 0; j < l.count; j++) out.push(...JSON.parse(shardDocs.get(`${k}~a~${j}`) || "[]"));
      state[k] = out;
    } else if (l.t === "m") {
      const out = {};
      for (let j = 0; j < l.n; j++) Object.assign(out, JSON.parse(shardDocs.get(`${k}~m~${j}`) || "{}"));
      state[k] = out;
    } else if (l.t === "s") {
      let s = "";
      for (let j = 0; j < l.count; j++) s += shardDocs.get(`${k}~s~${j}`) || "";
      state[k] = JSON.parse(s);
    }
  }
  return state;
}

// Per-user memory of what the cloud currently holds, so a save can skip
// unchanged shards.
const known = new Map(); // uid -> { layout, hashes: {id: hash} }

export async function loadCloudState(user) {
  if (!cloudEnabled(user)) return null;
  const db = await getFirebaseDb();
  const { doc, getDoc, collection, getDocs } = await import("firebase/firestore");
  const m = await getDoc(doc(db, "spacedLab", user.uid));
  if (!m.exists()) {
    known.set(user.uid, { layout: {}, hashes: {} });
    return null;
  }
  const manifest = m.data();
  const snap = await getDocs(collection(db, "spacedLab", user.uid, "shards"));
  const shardDocs = new Map();
  snap.forEach((d) => shardDocs.set(d.id, d.data().d));
  const hashes = manifest.hashes || {};
  for (const [id, h] of Object.entries(hashes)) {
    if (!shardDocs.has(id) || fnv(shardDocs.get(id)) !== h) {
      // A save was interrupted part way. Load what is there; the next save
      // rewrites every shard whose content does not match.
      console.warn("spacedLab: shard out of step with manifest", id);
      delete hashes[id];
    }
  }
  known.set(user.uid, { layout: manifest.layout || {}, hashes });
  return joinState(manifest, shardDocs);
}

// Writes `state` (an object) to the cloud. Returns { written, deleted }.
export async function saveCloudState(user, state) {
  if (!cloudEnabled(user)) return { written: 0, deleted: 0 };
  const prev = known.get(user.uid) || { layout: {}, hashes: {} };
  const { layout, meta, shards } = splitState(state, prev.layout);
  const hashes = {};
  const changed = [];
  for (const [id, s] of shards) {
    hashes[id] = fnv(s);
    if (prev.hashes[id] !== hashes[id]) changed.push(id);
  }
  const removed = Object.keys(prev.hashes).filter((id) => !shards.has(id));

  const db = await getFirebaseDb();
  const { doc, writeBatch } = await import("firebase/firestore");
  let batch = writeBatch(db);
  let ops = 0;
  let size = 0;
  const commit = async () => {
    if (ops) await batch.commit();
    batch = writeBatch(db);
    ops = 0;
    size = 0;
  };
  for (const id of changed) {
    const s = shards.get(id);
    const b = bytes(s);
    if (ops >= BATCH_OPS || size + b > BATCH_BYTES) await commit();
    batch.set(doc(db, "spacedLab", user.uid, "shards", id), { d: s });
    ops++;
    size += b;
  }
  for (const id of removed) {
    if (ops >= BATCH_OPS) await commit();
    batch.delete(doc(db, "spacedLab", user.uid, "shards", id));
    ops++;
  }
  await commit();
  // The manifest goes last, so it never points at shards that were not written.
  const metaJson = JSON.stringify(meta);
  if (bytes(metaJson) + 200_000 > 1_000_000) throw new Error("Spaced Lab settings too large to save");
  batch.set(doc(db, "spacedLab", user.uid), {
    v: 1,
    layout,
    meta: metaJson,
    hashes,
    updated: state.updated || Date.now(),
    savedAt: Date.now(),
  });
  ops++;
  await commit();
  known.set(user.uid, { layout, hashes });
  return { written: changed.length, deleted: removed.length };
}

// Card pictures go to Cloud Storage under the player's own folder.
async function storageRef(user, name) {
  if (!cloudEnabled(user)) return null;
  const { getApp } = await import("firebase/app");
  await getFirebaseDb(); // makes sure the app is initialized
  const { getStorage, ref } = await import("firebase/storage");
  return ref(getStorage(getApp()), `spacedLab/${user.uid}/media/${name}`);
}

export async function putCloudMedia(user, name, data) {
  const r = await storageRef(user, name);
  if (!r) return false;
  const { uploadBytes } = await import("firebase/storage");
  await uploadBytes(r, new Uint8Array(data));
  return true;
}

export async function getCloudMedia(user, name) {
  const r = await storageRef(user, name);
  if (!r) return null;
  const { getBytes } = await import("firebase/storage");
  try {
    return await getBytes(r);
  } catch {
    return null;
  }
}
