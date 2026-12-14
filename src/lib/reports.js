// All writes to the `incidents` collection go through here, so the fields always
// match what firestore.rules expects.
import { deleteDoc, doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { db } from "../firebase";
import { getCategory, getSeverity } from "../constants/categories";

export const MAX_DESCRIPTION = 1000; // matches firestore.rules
export const MAX_LOCATION = 300; // matches firestore.rules

// Owner or admin edits the content of a report.
export function editReportContent(id, { typeValue, severity, description, location, locationName, coords }) {
  const category = getCategory(typeValue);
  const loc = location.trim();
  return updateDoc(doc(db, "incidents", id), {
    typeValue: category.value,
    type: category.label,
    severity: getSeverity(severity).value,
    description: description.trim(),
    location: loc,
    locationName: (locationName || loc).trim(),
    coords: coords ? { lat: coords.lat, lng: coords.lng } : null,
    editedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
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
