// Community confirmation: "I can confirm this" and "This seems false".
// Each vote is a marker document incidents/{id}/{kind}/{uid}, written in the same batch
// as a +1 / -1 on the report's counter. The security rules check that both happen together,
// so a person can vote once per report and counts can't be inflated.
import { doc, increment, onSnapshot, serverTimestamp, writeBatch } from "firebase/firestore";
import { db } from "../firebase";

export const VOTES = {
  confirm: { kind: "confirmations", field: "confirmCount" },
  flag: { kind: "flags", field: "flagCount" },
};

export async function setVote(type, reportId, uid, on) {
  const { kind, field } = VOTES[type];
  const marker = doc(db, "incidents", reportId, kind, uid);
  const report = doc(db, "incidents", reportId);
  const batch = writeBatch(db);
  if (on) batch.set(marker, { createdAt: serverTimestamp() });
  else batch.delete(marker);
  batch.update(report, { [field]: increment(on ? 1 : -1) });
  await batch.commit();
}

// Calls cb(true/false) whenever this user's vote of this type changes.
export function watchMyVote(type, reportId, uid, cb) {
  const { kind } = VOTES[type];
  return onSnapshot(
    doc(db, "incidents", reportId, kind, uid),
    (snap) => cb(snap.exists()),
    () => cb(false)
  );
}

export const confirmCount = (r) => Math.max(0, Number(r?.confirmCount) || 0);
export const flagCount = (r) => Math.max(0, Number(r?.flagCount) || 0);
