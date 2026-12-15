// Report updates timeline: incidents/{id}/updates/{autoId}
//   { text, kind: "reporter" | "moderator" | "status", uid, createdAt }
// The reporter and moderators can add updates; everyone who can see the report can read them.
// There are no open comments, on purpose (rumours and abuse).
import { collection, doc, onSnapshot, orderBy, query, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "../firebase";

export const MAX_UPDATE = 280; // matches firestore.rules

const STATUS_TEXT = {
  verified: "Marked verified by moderators",
  resolved: "Marked resolved by moderators",
  false: "Marked as a false report by moderators",
  unverified: "Moved back to unverified by moderators",
};

const updatesOf = (reportId) => collection(db, "incidents", reportId, "updates");

export function addUpdate(reportId, user, text, kind) {
  return setDoc(doc(updatesOf(reportId)), {
    text: text.trim().slice(0, MAX_UPDATE),
    kind,
    uid: user.uid,
    createdAt: serverTimestamp(),
  });
}

// Adds an automatic "Marked verified…" entry to an admin's batch.
export function addStatusUpdate(batch, user, reportId, status) {
  if (!STATUS_TEXT[status]) return;
  batch.set(doc(updatesOf(reportId)), {
    text: STATUS_TEXT[status],
    kind: "status",
    uid: user.uid,
    createdAt: serverTimestamp(),
  });
}

export function watchUpdates(reportId, cb) {
  return onSnapshot(
    query(updatesOf(reportId), orderBy("createdAt", "desc")),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) }))),
    (err) => {
      console.warn("Updates listener error:", err);
      cb([]);
    }
  );
}
