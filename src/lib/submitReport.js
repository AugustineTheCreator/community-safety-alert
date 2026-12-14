// Creating a report = one atomic batch of two writes:
//   1. the new incidents/{id} document
//   2. users/{uid}.lastReportAt = server time
// firestore.rules only accept the report if (2) happens in the same batch, and only
// accept (2) if the previous report from this user was at least 60 seconds ago.
// That gives a server-enforced limit of 1 report per minute per user.
import { collection, doc, getDoc, serverTimestamp, setDoc, writeBatch } from "firebase/firestore";
import { db } from "../firebase";

export const REPORT_COOLDOWN_SECONDS = 60; // matches firestore.rules

export class RateLimitError extends Error {
  constructor(secondsLeft) {
    super(`Please wait ${secondsLeft}s before posting another report`);
    this.name = "RateLimitError";
    this.secondsLeft = secondsLeft;
  }
}

// Seconds until this user may post again (0 = now). Best-effort: the rules are the real check.
export async function secondsUntilNextReport(uid) {
  try {
    const snap = await getDoc(doc(db, "users", uid));
    const last = snap.exists() ? snap.data().lastReportAt : null;
    if (!last?.toMillis) return 0;
    const elapsed = (Date.now() - last.toMillis()) / 1000;
    return Math.max(0, Math.ceil(REPORT_COOLDOWN_SECONDS - elapsed));
  } catch {
    return 0;
  }
}

export async function submitReport(uid, data) {
  const wait = await secondsUntilNextReport(uid);
  if (wait > 0) throw new RateLimitError(wait);

  const reportRef = doc(collection(db, "incidents"));
  const batch = writeBatch(db);
  batch.set(reportRef, { ...data, userId: uid, createdAt: serverTimestamp() });
  batch.set(doc(db, "users", uid), { lastReportAt: serverTimestamp() });
  try {
    await batch.commit();
  } catch (err) {
    if (err.code !== "permission-denied") throw err;
    // A denial right after a recent report is almost always the per-minute limit
    // (e.g. a report from another tab or device).
    const again = await secondsUntilNextReport(uid);
    if (again > 0) throw new RateLimitError(again);
    // Compatibility with the previous rules version (before rate limiting existed):
    // write the report on its own. Under the current rules this is always refused,
    // so it can't be used to skip the limit.
    await setDoc(reportRef, { ...data, userId: uid, createdAt: serverTimestamp() });
  }
  return reportRef.id;
}
