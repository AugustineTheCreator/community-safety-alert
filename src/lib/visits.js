// One small record per person at visits/{uid}, for the admin stats:
//   firstSeen   when this account first opened the app
//   lastSeen    the latest day it came back
//   days        how many different days it has been used
//   member      signed in (Google/email) or still a guest
//   memberSince when a guest became a member (only if that happened)
// Nothing about what the person does in the app is recorded.
// Written at most once a day per device; firestore.rules check the shape.
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { db } from "../firebase";

const KEY = "csa.visit.v1";
const NEW_DAY_GAP_MS = 6 * 60 * 60 * 1000; // matches firestore.rules

const localDay = (d = new Date()) => d.toLocaleDateString("en-CA"); // YYYY-MM-DD, local time

function readMark() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "null");
  } catch {
    return null;
  }
}
function writeMark(mark) {
  try {
    localStorage.setItem(KEY, JSON.stringify(mark));
  } catch {
    /* best-effort */
  }
}

let inFlight = null;

export function recordVisit(user) {
  if (!user?.uid) return Promise.resolve();
  const member = !user.isAnonymous;
  const day = localDay();
  const mark = readMark();
  if (mark && mark.uid === user.uid && mark.day === day && mark.member === member) return Promise.resolve();
  if (inFlight) return inFlight;

  inFlight = (async () => {
    const ref = doc(db, "visits", user.uid);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        const first = { firstSeen: serverTimestamp(), lastSeen: serverTimestamp(), days: 1, member };
        if (member) first.memberSince = serverTimestamp();
        await setDoc(ref, first);
      } else {
        const d = snap.data();
        const last = d.lastSeen?.toMillis ? d.lastSeen.toMillis() : 0;
        const newDay = localDay(new Date(last)) !== day && Date.now() - last > NEW_DAY_GAP_MS;
        const next = { lastSeen: serverTimestamp(), days: newDay ? (d.days || 1) + 1 : d.days || 1, member };
        if (member && !d.memberSince) next.memberSince = serverTimestamp();
        await updateDoc(ref, next);
      }
      writeMark({ uid: user.uid, day, member });
    } catch (err) {
      console.warn("[visits] couldn't record the visit:", err?.code || err);
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}
