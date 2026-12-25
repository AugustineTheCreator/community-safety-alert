// The Bin: deleting a report moves it here instead of wiping it.
// A binned report is hidden from everyone except admins (and its reporter's own query,
// which the app filters out). Only admins can restore it or delete it forever.
// Fields on the report: binnedAt, binnedBy, binnedByRole ("admin" | "reporter"),
// binReason (optional), binHiddenBefore (the hidden value to put back on restore).
import { collection, deleteField, doc, onSnapshot, orderBy, query, serverTimestamp, updateDoc, writeBatch } from "firebase/firestore";
import { db } from "../firebase";
import { addLogEntry } from "./adminLog";
import { reportChanged, staffChanged } from "./feedChanges";

export const MAX_BIN_REASON = 200; // matches firestore.rules
export const isBinned = (r) => Boolean(r?.binnedAt);

export function binFields(user, report, role, reason) {
  const f = {
    hidden: true,
    binnedAt: serverTimestamp(),
    binnedBy: user.uid,
    binnedByRole: role,
    binHiddenBefore: Boolean(report.hidden),
    updatedAt: serverTimestamp(),
  };
  const why = (reason || "").trim().slice(0, MAX_BIN_REASON);
  if (why) f.binReason = why;
  return f;
}

// A reporter removes their own report: it disappears for them and the public, admins keep it.
export async function binOwnReport(user, report) {
  await updateDoc(doc(db, "incidents", report.id), binFields(user, report, "reporter", ""));
  reportChanged(report.id);
}

export async function adminBinReport(user, report, reason = "") {
  const batch = writeBatch(db);
  batch.update(doc(db, "incidents", report.id), binFields(user, report, "admin", reason));
  addLogEntry(batch, user, { action: "bin", report, details: reason ? `Moved to the Bin · ${reason}` : "Moved to the Bin" });
  await batch.commit();
  staffChanged([report.id], { hidden: true });
}

export async function restoreReport(user, report) {
  const batch = writeBatch(db);
  batch.update(doc(db, "incidents", report.id), {
    hidden: Boolean(report.binHiddenBefore),
    binnedAt: deleteField(),
    binnedBy: deleteField(),
    binnedByRole: deleteField(),
    binReason: deleteField(),
    binHiddenBefore: deleteField(),
    updatedAt: serverTimestamp(),
  });
  addLogEntry(batch, user, { action: "restore", report, details: "Restored from the Bin" });
  await batch.commit();
  staffChanged([report.id], { hidden: report.binHiddenBefore });
}

export async function deleteForever(user, report) {
  const batch = writeBatch(db);
  batch.delete(doc(db, "incidents", report.id));
  addLogEntry(batch, user, { action: "delete", report, details: "Deleted forever from the Bin" });
  await batch.commit();
  staffChanged([report.id], { hidden: true });
}

// Admins: everything in the Bin, newest first (reports without binnedAt are left out by the ordering).
export function watchBin(callback, onError) {
  return onSnapshot(
    query(collection(db, "incidents"), orderBy("binnedAt", "desc")),
    (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) }))),
    onError
  );
}
