// Settings that follow a signed-in member to every phone: "My people", "My area", the areas
// watched for alerts, which alerts they've seen, the daily summary and tips choices, and language. They're kept in prefs/{uid}, which only that person can read or write, and
// copied to this phone (localStorage) so the app still works offline and for guests.
//
// Guests (no account) keep everything on this phone only.
import { doc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "../firebase";
import { readJson, writeJson } from "./storage";
import { roughPref } from "./roughly";

// field in prefs/{uid} → localStorage key on this phone
export const PREF_KEYS = {
  myPeople: "csa.myPeople.v1",
  area: "csa.area.v1",
  watched: "csa.watch.v1",
  alertsSeen: "csa.alertsSeen.v1",
  dailySummary: "csa.daily.v1",
  weeklySummary: "csa.weekly.v1",
  quietHours: "csa.quiet.v1",
  tipsOff: "csa.tipsOff.v1",
  seasonsOff: "csa.seasonsOff.v1",
  language: "csa.lang.v1",
};
// Not synced on purpose: where the phone is right now (GPS), report drafts, the phone's own
// notification address, caches and visit counters.

const seenAt = (v) => (v && Number.isFinite(v.at) ? v.at : 0);
export const PREFS_EVENT = "csa:prefs";

let current = null; // { uid, unsub, ready }

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const announce = (field, value) => {
  try {
    window.dispatchEvent(new CustomEvent(PREFS_EVENT, { detail: { field, value } }));
  } catch {
    /* no window (tests) */
  }
};

// Firestore doesn't take undefined; strip it from the copies we send.
const clean = (v) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));

// Merge the people saved on this phone into the account's list, so nothing added before
// signing in (or on a phone that was offline) is lost. Same number = same person.
export function mergePeople(cloud = [], local = [], max = 8) {
  const out = [...(Array.isArray(cloud) ? cloud : [])];
  const have = new Set(out.map((p) => p?.phone));
  for (const p of Array.isArray(local) ? local : []) {
    if (p?.phone && !have.has(p.phone)) {
      out.push(p);
      have.add(p.phone);
    }
  }
  return out.slice(0, max);
}

function write(uid, all) {
  const patch = Object.fromEntries(Object.entries(all).map(([k, v]) => [k, roughPref(k, v)]));
  return setDoc(doc(db, "prefs", uid), { ...patch, updatedAt: serverTimestamp() }, { merge: true }).catch((err) =>
    console.warn("[prefs] couldn't save to your account:", err?.code || err?.message || err)
  );
}

// Called by the save functions: keep the phone copy, and the account copy when signed in.
export function savePref(field, value) {
  writeJson(PREF_KEYS[field], value);
  announce(field, value);
  if (current?.ready) write(current.uid, { [field]: clean(value) });
}

// Start following this member's prefs (call on sign-in). Returns a stop function.
export function startPrefsSync(uid) {
  stopPrefsSync();
  const me = { uid, ready: false, unsub: null };
  current = me;
  me.unsub = onSnapshot(
    doc(db, "prefs", uid),
    (snap) => {
      if (current !== me) return;
      const cloud = snap.exists() ? snap.data() || {} : {};
      const upload = {};
      for (const [field, key] of Object.entries(PREF_KEYS)) {
        const local = readJson(key, null);
        const has = Object.prototype.hasOwnProperty.call(cloud, field);
        if (!me.ready) {
          // First look after signing in on this phone.
          if (field === "alertsSeen") {
            // Whichever phone opened Alerts most recently wins.
            if (seenAt(local) > seenAt(cloud.alertsSeen)) upload.alertsSeen = clean(local);
            else if (has && !same(cloud.alertsSeen, local)) {
              writeJson(key, cloud.alertsSeen);
              announce(field, cloud.alertsSeen);
            }
            continue;
          }
          if (field === "myPeople") {
            const merged = mergePeople(has ? cloud.myPeople : [], local);
            if (!same(merged, cloud.myPeople)) upload.myPeople = clean(merged);
            if (!same(merged, local)) {
              writeJson(key, merged);
              announce(field, merged);
            }
            continue;
          }
          if (!has || cloud[field] === null) {
            // The account has nothing yet: this phone's choice becomes the account's.
            if (local !== null) upload[field] = clean(local);
            continue;
          }
        }
        // Seen alerts only move forward (an older phone never brings back the red badge).
        if (field === "alertsSeen" && seenAt(cloud.alertsSeen) <= seenAt(local)) continue;
        // An exact point saved by an older version of the app is made rough.
        if (has && !me.ready && !same(roughPref(field, cloud[field]), cloud[field])) upload[field] = clean(cloud[field]);
        // The account's rough copy of this phone's own point: the phone keeps its exact one.
        if (has && same(cloud[field], roughPref(field, local))) continue;
        if (has && !same(cloud[field], local)) {
          writeJson(key, cloud[field]);
          announce(field, cloud[field]);
        }
      }
      me.ready = true;
      if (Object.keys(upload).length) write(uid, upload);
    },
    (err) => console.warn("[prefs] couldn't read your account settings:", err?.code || err?.message || err)
  );
  return stopPrefsSync;
}

export function stopPrefsSync() {
  if (current?.unsub) current.unsub();
  current = null;
}

export const prefsSyncing = () => Boolean(current?.ready);
