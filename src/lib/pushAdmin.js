// Admin side of phone notifications: the public web push key (settings/push) and what the
// sender did on its last run (meta/push, written by the news runner).
import { doc, onSnapshot, serverTimestamp, writeBatch } from "firebase/firestore";
import { db } from "../firebase";
import { addLogEntry } from "./adminLog";

// Firebase's public web push keys are about 87 characters of letters, digits, - and _.
export const isVapidKey = (k) => /^[A-Za-z0-9_-]{80,100}$/.test(String(k || "").trim());

export function watchPushSettings(callback) {
  return onSnapshot(
    doc(db, "settings", "push"),
    (snap) => callback(snap.exists() ? snap.data() : {}),
    () => callback({})
  );
}

export function watchPushState(callback) {
  return onSnapshot(
    doc(db, "meta", "push"),
    (snap) => callback(snap.exists() ? snap.data() : null),
    () => callback(null)
  );
}

export async function savePushKey(user, vapidKey) {
  const key = String(vapidKey || "").trim();
  const batch = writeBatch(db);
  batch.set(doc(db, "settings", "push"), { vapidKey: key, updatedAt: serverTimestamp() });
  addLogEntry(batch, user, { action: "push", summary: "Phone notifications", details: key ? "Web push key saved" : "Web push key removed (notifications off)" });
  await batch.commit();
}
