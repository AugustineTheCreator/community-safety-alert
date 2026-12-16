// Admin side of the auto-close rule (the rule itself is in autoCloseRule.js and runs on
// GitHub Actions with the news runner): settings/autoClose and the last result, meta/autoClose.
import { doc, onSnapshot, serverTimestamp, writeBatch } from "firebase/firestore";
import { db } from "../firebase";
import { addLogEntry } from "./adminLog";
import { AUTO_CLOSE_KINDS, autoCloseSettings, clampHours, hoursText } from "./autoCloseRule";

const ref = () => doc(db, "settings", "autoClose");

export function watchAutoClose(callback) {
  return onSnapshot(
    ref(),
    (snap) => callback(autoCloseSettings(snap.exists() ? snap.data() : null)),
    () => callback(autoCloseSettings(null))
  );
}

export function watchAutoCloseState(callback) {
  return onSnapshot(doc(db, "meta", "autoClose"), (snap) => callback(snap.exists() ? snap.data() : null), () => callback(null));
}

// What changed, in words, for the Activity log.
function describe(before, after) {
  const out = [];
  if (before.enabled !== after.enabled) out.push(after.enabled ? "turned on" : "turned off");
  if (before.includeVerified !== after.includeVerified) out.push(after.includeVerified ? "verified reports close too" : "verified reports stay open");
  if (before.countConfirmations !== after.countConfirmations) out.push(after.countConfirmations ? "confirmations count as activity" : "confirmations don't count");
  for (const k of AUTO_CLOSE_KINDS)
    if (before.hours[k.value] !== after.hours[k.value]) out.push(`${k.label}: ${hoursText(before.hours[k.value])} → ${hoursText(after.hours[k.value])}`);
  return out.join(" · ") || "No change";
}

export async function saveAutoClose(user, next, before) {
  const hours = {};
  for (const k of AUTO_CLOSE_KINDS) hours[k.value] = clampHours(next.hours[k.value]);
  const data = { enabled: Boolean(next.enabled), includeVerified: Boolean(next.includeVerified), countConfirmations: Boolean(next.countConfirmations), hours };
  const batch = writeBatch(db);
  batch.set(ref(), { ...data, updatedAt: serverTimestamp() });
  addLogEntry(batch, user, { action: "geocoding", summary: "Auto-close rule", details: `Auto-close: ${describe(before, data)}`.slice(0, 300) });
  await batch.commit();
}
