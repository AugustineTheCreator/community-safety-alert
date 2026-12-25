// Bulk actions for admins and moderators: the same changes as the one-at-a-time buttons,
// applied to many reports. Writes go in batches of up to 200 reports; each batch also
// writes one Activity log entry ("Bulk: 37 reports, Unverified → Resolved").
import { deleteField, doc, serverTimestamp, writeBatch } from "firebase/firestore";
import { db } from "../firebase";
import { getCategory, getSeverity, getStatus } from "../constants/categories";
import { addLogEntry } from "./adminLog";
import { addStatusUpdate } from "./updates";
import { staffChanged } from "./feedChanges";
import { MAX_BIN_REASON } from "./bin";

const CHUNK = 200;
const plural = (n) => `${n} report${n === 1 ? "" : "s"}`;

// hiddenAfter(r): whether it ends up off the public lists.
async function inBatches(reports, writeOne, logFor, hiddenAfter) {
  let done = 0;
  for (let i = 0; i < reports.length; i += CHUNK) {
    const part = reports.slice(i, i + CHUNK);
    const batch = writeBatch(db);
    part.forEach((r) => writeOne(batch, r));
    logFor(batch, part);
    await batch.commit();
    for (const h of [true, false]) staffChanged(part.filter((r) => Boolean(hiddenAfter(r)) === h).map((r) => r.id), { hidden: h });
    done += part.length;
  }
  return done;
}

// status: "unverified" | "verified" | "resolved" | "false"; hidden: true | false. Either or both.
export async function bulkModerate(user, reports, { status, hidden }) {
  const todo = reports.filter(
    (r) => (status !== undefined && getStatus(r.status).value !== status) || (hidden !== undefined && Boolean(r.hidden) !== hidden)
  );
  const action = status !== undefined ? "status" : hidden ? "hide" : "unhide";
  return inBatches(
    todo,
    (batch, r) => {
      const update = { updatedAt: serverTimestamp() };
      if (status !== undefined) update.status = status;
      if (hidden !== undefined) update.hidden = hidden;
      batch.update(doc(db, "incidents", r.id), update);
      if (status !== undefined && getStatus(r.status).value !== status) addStatusUpdate(batch, user, r.id, status);
    },
    (batch, part) =>
      addLogEntry(batch, user, {
        action,
        summary: `Bulk: ${plural(part.length)}`,
        details: [status !== undefined && `Status → ${getStatus(status).label}`, hidden !== undefined && (hidden ? "Hidden" : "Unhidden")].filter(Boolean).join(" · "),
      }),
    (r) => (hidden !== undefined ? hidden : r.hidden)
  );
}

// Admins: change kind and/or seriousness. Descriptions are left as they are.
export async function bulkEdit(user, reports, { typeValue, severity }) {
  const cat = typeValue ? getCategory(typeValue) : null;
  const sev = severity ? getSeverity(severity).value : null;
  const todo = reports.filter((r) => (cat && r.typeValue !== cat.value) || (sev && getSeverity(r.severity).value !== sev));
  return inBatches(
    todo,
    (batch, r) => {
      const update = { updatedAt: serverTimestamp() };
      if (cat) Object.assign(update, { typeValue: cat.value, type: cat.label });
      if (sev) update.severity = sev;
      batch.update(doc(db, "incidents", r.id), update);
    },
    (batch, part) =>
      addLogEntry(batch, user, {
        action: "edit",
        summary: `Bulk: ${plural(part.length)}`,
        details: [cat && `Kind → ${cat.label}`, sev && `Seriousness → ${getSeverity(sev).label}`].filter(Boolean).join(" · "),
      }),
    (r) => r.hidden
  );
}

export async function bulkBin(user, reports, reason = "") {
  const why = reason.trim().slice(0, MAX_BIN_REASON);
  const todo = reports.filter((r) => !r.binnedAt);
  return inBatches(
    todo,
    (batch, r) => {
      const f = { hidden: true, binnedAt: serverTimestamp(), binnedBy: user.uid, binnedByRole: "admin", binHiddenBefore: Boolean(r.hidden), updatedAt: serverTimestamp() };
      if (why) f.binReason = why;
      batch.update(doc(db, "incidents", r.id), f);
    },
    (batch, part) => addLogEntry(batch, user, { action: "bin", summary: `Bulk: ${plural(part.length)}`, details: why ? `Moved to the Bin · ${why}` : "Moved to the Bin" }),
    () => true
  );
}

export async function bulkRestore(user, reports) {
  return inBatches(
    reports.filter((r) => r.binnedAt),
    (batch, r) =>
      batch.update(doc(db, "incidents", r.id), {
        hidden: Boolean(r.binHiddenBefore),
        binnedAt: deleteField(),
        binnedBy: deleteField(),
        binnedByRole: deleteField(),
        binReason: deleteField(),
        binHiddenBefore: deleteField(),
        updatedAt: serverTimestamp(),
      }),
    (batch, part) => addLogEntry(batch, user, { action: "restore", summary: `Bulk: ${plural(part.length)}`, details: "Restored from the Bin" }),
    (r) => r.binHiddenBefore
  );
}

export async function bulkDeleteForever(user, reports) {
  return inBatches(
    reports,
    (batch, r) => batch.delete(doc(db, "incidents", r.id)),
    (batch, part) => addLogEntry(batch, user, { action: "delete", summary: `Bulk: ${plural(part.length)}`, details: "Deleted forever from the Bin" }),
    () => true
  );
}
