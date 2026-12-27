// Admin activity log: every admin (and moderator) action is written in the same batch as the change
// itself, so the change and its log entry succeed or fail together.
// Entries can never be edited or deleted (see firestore.rules → adminLog).
import { collection, doc, limit, onSnapshot, orderBy, query, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase";
import { getCategory } from "../constants/categories";

export const LOG_ACTIONS = ["status", "hide", "unhide", "edit", "delete", "geocoding", "badge", "moderator", "suspend", "unsuspend", "move", "bin", "restore", "news", "push", "languages", "moderation", "ai", "seasons", "missing", "group"];

export function adminName(user) {
  return (user?.displayName || user?.email?.split("@")[0] || "Admin").slice(0, 100);
}

export function reportSummary(report) {
  if (!report) return "";
  const desc = (report.description || "").trim();
  return `${getCategory(report.typeValue).label}: ${desc.length > 120 ? `${desc.slice(0, 117)}…` : desc}`;
}

// Adds a log entry to an existing write batch.
// targetUid: the person an action was about (badges, roles, suspensions, moving reports).
export function addLogEntry(batch, user, { action, report = null, details = "", summary = "", targetUid = null }) {
  const ref = doc(collection(db, "adminLog"));
  const entry = {
    action,
    reportId: report?.id || null,
    summary: (summary || reportSummary(report)).slice(0, 160),
    details: String(details).slice(0, 300),
    adminUid: user.uid,
    adminName: adminName(user),
    at: serverTimestamp(),
  };
  if (targetUid) entry.targetUid = targetUid;
  batch.set(ref, entry);
}

export function watchAdminLog(callback, onError) {
  return onSnapshot(
    query(collection(db, "adminLog"), orderBy("at", "desc"), limit(200)),
    (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) }))),
    onError
  );
}
