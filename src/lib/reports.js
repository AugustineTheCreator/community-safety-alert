// All writes to the `incidents` collection go through here, so the fields always
// match what firestore.rules expects.
import { Timestamp, doc, serverTimestamp, updateDoc, writeBatch } from "firebase/firestore";
import { db } from "../firebase";
import { getCategory, getSeverity, getStatus } from "../constants/categories";
import { addLogEntry } from "./adminLog";
import { reportChanged, staffChanged } from "./feedChanges";
import { addStatusUpdate } from "./updates";

export const MAX_DESCRIPTION = 1000; // matches firestore.rules
export const MAX_LOCATION = 300; // matches firestore.rules

function contentFields({ typeValue, severity, description, location, locationName, coords, happenedAt }) {
  const category = getCategory(typeValue);
  const loc = location.trim();
  return {
    typeValue: category.value,
    type: category.label,
    severity: getSeverity(severity).value,
    description: description.trim(),
    location: loc,
    locationName: (locationName || loc).trim(),
    coords: coords ? { lat: coords.lat, lng: coords.lng } : null,
    ...(happenedAt ? { incidentAt: Timestamp.fromMillis(happenedAt), incidentPrecision: "time" } : {}),
    editedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

// Owner edits the content of their own report.
export async function editReportContent(id, fields) {
  await updateDoc(doc(db, "incidents", id), contentFields(fields));
  reportChanged(id);
}

// Admin-only moderation fields.
export async function moderateReport(id, changes) {
  const update = { updatedAt: serverTimestamp() };
  if ("status" in changes) update.status = changes.status;
  if ("hidden" in changes) update.hidden = Boolean(changes.hidden);
  await updateDoc(doc(db, "incidents", id), update);
  staffChanged([id], { hidden: update.hidden });
}

// ---- Admin actions: each one is written together with an activity-log entry. ----

function moderationFields(changes) {
  const update = { updatedAt: serverTimestamp() };
  if ("status" in changes) update.status = changes.status;
  if ("hidden" in changes) update.hidden = Boolean(changes.hidden);
  return update;
}

// Status and/or visibility change, logged as one entry.
export async function adminModerate(user, report, { status, hidden }) {
  const before = { status: getStatus(report.status).value, hidden: Boolean(report.hidden) };
  const statusChanged = status !== before.status;
  const hiddenChanged = Boolean(hidden) !== before.hidden;
  const batch = writeBatch(db);
  batch.update(doc(db, "incidents", report.id), moderationFields({ status, hidden }));
  const action = statusChanged ? "status" : hidden ? "hide" : "unhide";
  const notes = [];
  if (statusChanged) notes.push(`${getStatus(before.status).label} → ${getStatus(status).label}`);
  if (statusChanged && hiddenChanged) notes.push(hidden ? "Hidden" : "Unhidden");
  addLogEntry(batch, user, { action, report, details: notes.join(" · ") });
  if (statusChanged) addStatusUpdate(batch, user, report.id, status);
  await batch.commit();
  staffChanged([report.id], { hidden });
}

export const adminSetStatus = (user, report, status) =>
  adminModerate(user, report, { status, hidden: Boolean(report.hidden) });

export const adminSetHidden = (user, report, hidden) =>
  adminModerate(user, report, { status: getStatus(report.status).value, hidden });

// Admin edit from the edit window: content and (optionally) moderation in one go.
export async function adminEditReport(user, report, fields, moderation = null) {
  const batch = writeBatch(db);
  const update = contentFields(fields);
  const notes = [];
  if (moderation) {
    Object.assign(update, moderationFields(moderation));
    if (moderation.status !== getStatus(report.status).value)
      notes.push(`Status: ${getStatus(report.status).label} → ${getStatus(moderation.status).label}`);
    if (Boolean(moderation.hidden) !== Boolean(report.hidden)) notes.push(moderation.hidden ? "Hidden" : "Unhidden");
  }
  const changedContent = [];
  if (update.typeValue !== report.typeValue) changedContent.push("category");
  if (update.severity !== getSeverity(report.severity).value) changedContent.push("severity");
  if (update.description !== report.description) changedContent.push("description");
  if (update.location !== report.location) changedContent.push("location");
  if (update.incidentAt) changedContent.push("time it happened");
  if (changedContent.length) notes.unshift(`Changed ${changedContent.join(", ")}`);
  batch.update(doc(db, "incidents", report.id), update);
  addLogEntry(batch, user, { action: "edit", report: { ...report, ...update }, details: notes.join(" · ") });
  if (moderation && moderation.status !== getStatus(report.status).value) addStatusUpdate(batch, user, report.id, moderation.status);
  await batch.commit();
  staffChanged([report.id], { hidden: moderation ? moderation.hidden : report.hidden });
}

// Reports created before moderation existed have no status/hidden fields,
// so they can't appear in the public (hidden == false) query until upgraded.
export function isLegacy(report) {
  return typeof report.hidden !== "boolean" || typeof report.status !== "string";
}

export function upgradeLegacyReport(report) {
  return moderateReport(report.id, {
    status: typeof report.status === "string" ? report.status : "unverified",
    hidden: typeof report.hidden === "boolean" ? report.hidden : false,
  });
}

// Newest first; Firestore timestamps or pending (null) timestamps.
export function sortNewestFirst(list) {
  const t = (r) => (r.createdAt?.toMillis ? r.createdAt.toMillis() : Date.now());
  return [...list].sort((a, b) => t(b) - t(a));
}

// The reporter says their incident has ended (their own report; can't be undone by others).
export async function markMyReportOver(id) {
  await updateDoc(doc(db, "incidents", id), { endedAt: serverTimestamp(), updatedAt: serverTimestamp() });
  reportChanged(id);
}
