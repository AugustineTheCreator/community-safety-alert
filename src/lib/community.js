// Community confirmation: "I can confirm this" and "This seems false".
// Each vote is a marker document incidents/{id}/{kind}/{uid}, written in the same batch
// as a +1 / -1 on the report's counter. The security rules check that both happen together,
// so a person can vote once per report and counts can't be inflated.
import { doc, increment, onSnapshot, serverTimestamp, writeBatch } from "firebase/firestore";
import { db } from "../firebase";
import { reportChanged } from "./feedChanges";
import { stillHeld } from "./heldRule";

export const VOTES = {
  confirm: { kind: "confirmations", field: "confirmCount" },
  flag: { kind: "flags", field: "flagCount" },
  over: { kind: "overs", field: "overCount" }, // "It's over" — the incident has ended
  unseen: { kind: "unseen", field: "unseenCount" }, // asked "Can you see this?", they said no
  safe: { kind: "safe", field: "safeCount" }, // "I'm safe": people nearby who are okay (guests too)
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
  reportChanged(reportId);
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
export const overCount = (r) => Math.max(0, Number(r?.overCount) || 0);
export const unseenCount = (r) => Math.max(0, Number(r?.unseenCount) || 0);
export const safeCount = (r) => Math.max(0, Number(r?.safeCount) || 0);

// "I'm safe" is offered on High and Critical reports that are still going on.
export const offersSafe = (r) => Boolean(r) && ["high", "critical"].includes(r.severity) && !isOver(r) && !stillHeld(r) && !r.hidden;

const ageHours = (r) => (r?.createdAt?.toMillis ? (Date.now() - r.createdAt.toMillis()) / 3600000 : 0);

// "Probably over": resolved by moderators, ended by the reporter, or people say it's over.
// Such reports fade on the map and drop below active ones in lists.
export function isOver(r) {
  if (!r) return false;
  if (r.status === "resolved" || r.status === "false") return true;
  if (r.endedAt) return true;
  const n = overCount(r);
  return n >= 2 || (n >= 1 && ageHours(r) >= 2);
}

// Old and quiet: older than 24 hours with nobody confirming it in the meantime.
export const isStale = (r) => ageHours(r) >= 24;
