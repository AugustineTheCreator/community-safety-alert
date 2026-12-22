// Auto-moderation switches (settings/moderation), set in Admin → Settings:
//   { enabled: true|false, autoHide: true|false, autoVerify: true|false, updatedAt }
// and what the job did last time (meta/moderation, admins only). The job is scripts/news/moderate.js.
import { doc, onSnapshot, serverTimestamp, writeBatch } from "firebase/firestore";
import { db } from "../firebase";
import { addLogEntry } from "./adminLog";

export const MOD_DEFAULTS = { enabled: true, autoHide: true, autoVerify: true };
const clean = (d) => ({ enabled: d?.enabled !== false, autoHide: d?.autoHide !== false, autoVerify: d?.autoVerify !== false });

export const watchModerationSettings = (cb) =>
  onSnapshot(
    doc(db, "settings", "moderation"),
    (snap) => cb(clean(snap.exists() ? snap.data() : MOD_DEFAULTS)),
    () => cb(MOD_DEFAULTS)
  );

export const watchModerationState = (cb) =>
  onSnapshot(
    doc(db, "meta", "moderation"),
    (snap) => cb(snap.exists() ? snap.data() : null),
    () => cb(null)
  );

// Automatic verification's last run (scripts/news/verify.js).
export const watchVerifyState = (cb) =>
  onSnapshot(
    doc(db, "meta", "verify"),
    (snap) => cb(snap.exists() ? snap.data() : null),
    () => cb(null)
  );

export async function saveVerifySwitch(user, current, on) {
  const batch = writeBatch(db);
  batch.set(doc(db, "settings", "moderation"), { ...clean(current), autoVerify: on, updatedAt: serverTimestamp() });
  addLogEntry(batch, user, { action: "moderation", details: `Automatic verification turned ${on ? "on" : "off"}` });
  await batch.commit();
}

export async function saveModerationSettings(user, next) {
  const s = clean(next);
  const batch = writeBatch(db);
  batch.set(doc(db, "settings", "moderation"), { ...s, updatedAt: serverTimestamp() });
  addLogEntry(batch, user, { action: "moderation", details: !s.enabled ? "Auto-moderation turned off" : s.autoHide ? "Auto-moderation on: hides clear abuse, flags the rest" : "Auto-moderation on: flags only, hides nothing" });
  await batch.commit();
}
