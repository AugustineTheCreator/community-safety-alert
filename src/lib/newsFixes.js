// Admin corrections to news reports. Each one fixes the report and saves a note in
// newsFeedback, which the news runner reads on every run to avoid the same mistake:
//   Not an incident  → the report goes to the Bin; similar headlines and trigger words count less
//   Wrong kind       → the kind is changed; the same trigger words map to the right kind next time
//   Wrong place      → the place is edited; a place name corrected twice is no longer used
// And "Publish anyway" for a near miss: a request the runner posts on its next run.
import { collection, deleteDoc, doc, getDocs, onSnapshot, orderBy, query, limit, serverTimestamp, where, writeBatch } from "firebase/firestore";
import { db } from "../firebase";
import { getCategory } from "../constants/categories";
import { addLogEntry } from "./adminLog";
import { adminBinReport, binFields, isBinned, restoreReport } from "./bin";
import { adminSetStatus } from "./reports";
import { staffChanged } from "./feedChanges";

const cut = (s, n) => String(s || "").slice(0, n);

function feedbackDoc(user, report, kind, extra = {}) {
  return {
    kind,
    reportId: report.id,
    headline: cut(report.source?.headline, 300),
    outlet: cut(report.source?.outlet, 100),
    matched: (report.source?.matched || []).slice(0, 8).map((m) => cut(m, 80)),
    fromType: report.typeValue || null,
    fromPlace: cut(report.source?.placeName || "", 120) || null,
    by: user.uid,
    at: serverTimestamp(),
    ...extra,
  };
}

export async function markNotIncident(user, report) {
  const batch = writeBatch(db);
  batch.update(doc(db, "incidents", report.id), binFields(user, report, "admin", "Not an incident (news)"));
  batch.set(doc(collection(db, "newsFeedback")), feedbackDoc(user, report, "not-incident"));
  addLogEntry(batch, user, { action: "bin", report, details: "News report marked not an incident · moved to the Bin" });
  await batch.commit();
  staffChanged([report.id], { hidden: true });
}

export async function fixKind(user, report, toType) {
  const cat = getCategory(toType);
  const batch = writeBatch(db);
  batch.update(doc(db, "incidents", report.id), { typeValue: cat.value, type: cat.label, updatedAt: serverTimestamp() });
  batch.set(doc(collection(db, "newsFeedback")), feedbackDoc(user, report, "wrong-kind", { toType: cat.value }));
  addLogEntry(batch, user, { action: "edit", report, details: `News report kind: ${getCategory(report.typeValue).label} → ${cat.label}` });
  await batch.commit();
  staffChanged([report.id], { hidden: report.hidden });
}

// The place itself is changed in the edit window; this records that it was wrong.
export async function noteWrongPlace(user, report) {
  const batch = writeBatch(db);
  batch.set(doc(collection(db, "newsFeedback")), feedbackDoc(user, report, "wrong-place"));
  await batch.commit();
}

// An AI decision marked wrong: put the report itself right, at once. Returns what was done, in words.
//   not, foreign, duplicate → the Bin · past → Resolved · live → open again · kind → the right type
// ("place" needs the edit window, opened by the page.)
export async function applyCorrection(user, report, should, toType) {
  if (should === "not") {
    await markNotIncident(user, report);
    return "The report was moved to the Bin.";
  }
  if (should === "foreign" || should === "duplicate") {
    await adminBinReport(user, report, should === "foreign" ? "Not in Nigeria (news)" : "Already reported (news)");
    return "The report was moved to the Bin.";
  }
  if (should === "past" && report.status !== "resolved") {
    await adminSetStatus(user, report, "resolved");
    return "The report was marked Resolved.";
  }
  if (should === "live" && report.status === "resolved") {
    await adminSetStatus(user, report, "unverified");
    return "The report is live again.";
  }
  if (should === "kind" && toType) {
    await fixKind(user, report, toType);
    return `The type was changed to ${getCategory(toType).label}.`;
  }
  return "";
}

// An answer that was a mistake: the report comes back from the Bin, and the runner forgets the lesson.
export async function undoCorrection(user, report) {
  if (isBinned(report) && report.binnedBy === user.uid && !report.mergedInto) await restoreReport(user, report);
  const snap = await getDocs(query(collection(db, "newsFeedback"), where("reportId", "==", report.id)));
  await Promise.all(snap.docs.filter((d) => d.data().kind === "not-incident").map((d) => deleteDoc(doc(db, "newsFeedback", d.id))));
}

// sample: a near miss from the run log { title, url, outlet, category }
export async function requestPublish(user, sample) {
  const batch = writeBatch(db);
  batch.set(doc(collection(db, "newsRequests")), {
    status: "pending",
    title: cut(sample.title, 300),
    url: cut(sample.url, 1000),
    outlet: cut(sample.outlet, 100),
    category: sample.category || null,
    by: user.uid,
    at: serverTimestamp(),
  });
  addLogEntry(batch, user, { action: "news", summary: "Publish anyway", details: `Asked the news runner to post: ${cut(sample.title, 200)}` });
  await batch.commit();
}

export function watchRequests(callback) {
  return onSnapshot(
    query(collection(db, "newsRequests"), orderBy("at", "desc"), limit(50)),
    (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    () => callback([])
  );
}
