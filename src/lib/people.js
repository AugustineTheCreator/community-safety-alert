// Admin actions on people. Each change is written together with an Activity entry.
import { doc, serverTimestamp, writeBatch } from "firebase/firestore";
import { db } from "../firebase";
import { addLogEntry, adminName } from "./adminLog";
import { BADGES } from "./reputation";

const badgeName = (b) => (b ? BADGES[b]?.label || "No badge" : "Automatic");

// override: "trusted" | "top" | "none" (forced) or null (back to automatic).
// current: the saved profile (may be undefined); auto: what the rules give right now.
export async function setBadgeOverride(admin, person, { override, reason, current, auto }) {
  const batch = writeBatch(db);
  const badge = override || auto.badge;
  const data = {
    badge,
    reports: auto.reports,
    verified: auto.verified,
    updatedAt: serverTimestamp(),
  };
  if (override) {
    data.override = override;
    data.overrideReason = (reason || "").slice(0, 300);
    data.overrideBy = admin.uid;
    data.overrideAt = serverTimestamp();
  }
  batch.set(doc(db, "profiles", person.uid), data);
  const before = current?.override ? badgeName(current.override) : `Automatic (${current?.badge && current.badge !== "none" ? badgeName(current.badge) : "no badge"})`;
  addLogEntry(batch, admin, {
    action: "badge",
    targetUid: person.uid,
    summary: `Badge for ${person.label}`,
    details: `${before} → ${override ? badgeName(override) : `Automatic (${auto.badge !== "none" ? badgeName(auto.badge) : "no badge"})`}${reason ? ` · ${reason}` : ""}`,
  });
  await batch.commit();
}

export async function setModerator(admin, person, on) {
  const batch = writeBatch(db);
  const ref = doc(db, "moderators", person.uid);
  if (on) batch.set(ref, { addedBy: admin.uid, addedAt: serverTimestamp(), name: (person.name || "").slice(0, 100) });
  else batch.delete(ref);
  addLogEntry(batch, admin, {
    action: "moderator",
    targetUid: person.uid,
    summary: `${person.label}`,
    details: on ? "Made a moderator" : "Removed as moderator",
  });
  await batch.commit();
}

export async function suspend(admin, person, reason) {
  const batch = writeBatch(db);
  batch.set(doc(db, "suspended", person.uid), {
    reason: reason.trim().slice(0, 300),
    by: admin.uid,
    byName: adminName(admin),
    at: serverTimestamp(),
  });
  addLogEntry(batch, admin, { action: "suspend", targetUid: person.uid, summary: person.label, details: reason.trim() });
  await batch.commit();
}

export async function unsuspend(admin, person, note = "") {
  const batch = writeBatch(db);
  batch.delete(doc(db, "suspended", person.uid));
  addLogEntry(batch, admin, { action: "unsuspend", targetUid: person.uid, summary: person.label, details: note });
  await batch.commit();
}

// Moves a guest's reports to a member account (when someone signed up on another phone,
// or with a Google account that already existed, so their user ID changed).
export async function moveReports(admin, from, to, reports) {
  for (let i = 0; i < reports.length; i += 400) {
    const batch = writeBatch(db);
    for (const r of reports.slice(i, i + 400)) {
      batch.update(doc(db, "incidents", r.id), { userId: to.uid, reporterKind: "member", updatedAt: serverTimestamp() });
    }
    if (i === 0) {
      addLogEntry(batch, admin, {
        action: "move",
        targetUid: to.uid,
        summary: `${reports.length} report${reports.length === 1 ? "" : "s"} → ${to.label}`,
        details: `From ${from.label} (${from.uid}) to ${to.label} (${to.uid})`,
      });
    }
    await batch.commit();
  }
}
