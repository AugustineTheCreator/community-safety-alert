// Following a report: follows/{uid}_{reportId} { uid, reportId, on, at }. The notification sender
// (scripts/news/updates.js) tells followers when something changes. on: false = "Stop updates",
// for people who'd get them anyway (they had the first alert, reported it or confirmed it).
import { collection, doc, onSnapshot, query, serverTimestamp, setDoc, where } from "firebase/firestore";
import { db } from "../firebase";

export const setFollow = (uid, reportId, on) => setDoc(doc(db, "follows", `${uid}_${reportId}`), { uid, reportId, on, at: serverTimestamp() });

// cb({ [reportId]: true | false })
export const watchFollows = (uid, cb) =>
  onSnapshot(
    query(collection(db, "follows"), where("uid", "==", uid)),
    (snap) => cb(Object.fromEntries(snap.docs.map((d) => [d.data().reportId, d.data().on !== false]))),
    () => cb({})
  );
