// All writes to the `incidents` collection go through here, so the fields always
// match what firestore.rules expects.
import { deleteDoc, doc, serverTimestamp, updateDoc, writeBatch } from "firebase/firestore";
import { db } from "../firebase";
import { getCategory, getSeverity, getStatus } from "../constants/categories";
import { addLogEntry } from "./adminLog";
import { addStatusUpdate } from "./updates";

export const MAX_DESCRIPTION = 1000; // matches firestore.rules
export const MAX_LOCATION = 300; // matches firestore.rules

function contentFields({ typeValue, severity, description, location, locationName, coords }) {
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
    editedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

// Owner edits the content of their own report.
export function editReportContent(id, fields) {
  return updateDoc(doc(db, "incidents", id), contentFields(fields));
}

// Admin-only moderation fields.
export function moderateReport(id, changes) {
  const update = { updatedAt: serverTimestamp() };
  if ("status" in changes) update.status = changes.status;
  if ("hidden" in changes) update.hidden = Boolean(changes.hidden);
  return updateDoc(doc(db, "incidents", id), update);
}

export function deleteReport(id) {
  return deleteDoc(doc(db, "incidents", id));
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
  if (changedContent.length) notes.unshift(`Changed ${changedContent.join(", ")}`);
  batch.update(doc(db, "incidents", report.id), update);
  addLogEntry(batch, user, { action: "edit", report: { ...report, ...update }, details: notes.join(" · ") });
  if (moderation && moderation.status !== getStatus(report.status).value) addStatusUpdate(batch, user, report.id, moderation.status);
  await batch.commit();
}

export async function adminDeleteReport(user, report) {
  const batch = writeBatch(db);
  batch.delete(doc(db, "incidents", report.id));
  addLogEntry(batch, user, { action: "delete", report });
  await batch.commit();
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
export function markMyReportOver(id) {
  return updateDoc(doc(db, "incidents", id), { endedAt: serverTimestamp(), updatedAt: serverTimestamp() });
}
