// Admin → News: how admins steer the AI reader. The settings (aiTuning/settings) and the decisions
// they marked right or wrong (aiFeedback) are read by the news runner on its next run.
import { collection, deleteDoc, doc, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, writeBatch } from "firebase/firestore";
import { db } from "../firebase";
import { addLogEntry } from "./adminLog";
import { cleanTuning } from "./aiTuningRules";

const cut = (s, n) => String(s || "").slice(0, n);

export function watchAiTuning(callback) {
  return onSnapshot(
    doc(db, "aiTuning", "settings"),
    (snap) => callback(cleanTuning(snap.exists() ? snap.data() : null)),
    () => callback(cleanTuning(null))
  );
}

export async function saveAiTuning(user, next, before) {
  const data = cleanTuning(next);
  const notes = [];
  if (data.sure !== before.sure) notes.push(`must be ${Math.round(before.sure * 100)}% → ${Math.round(data.sure * 100)}% sure`);
  for (const [k, on] of Object.entries(data.may)) if (on !== before.may[k]) notes.push(`${k} ${on ? "on" : "off"}`);
  if (data.instructions !== before.instructions) notes.push("instructions changed");
  const batch = writeBatch(db);
  batch.set(doc(db, "aiTuning", "settings"), { ...data, updatedAt: serverTimestamp() });
  addLogEntry(batch, user, { action: "ai", summary: "AI reader", details: `AI reader: ${notes.join(" · ") || "no change"}` });
  await batch.commit();
}

// One mark per story: marking it again replaces the first one.
export function feedbackId(url) {
  let a = 5381;
  let b = 52711;
  for (const c of String(url || "")) {
    a = (Math.imul(a, 33) ^ c.codePointAt(0)) >>> 0;
    b = (Math.imul(b, 31) + c.codePointAt(0)) >>> 0;
  }
  return `${a.toString(36)}${b.toString(36)}`;
}

export function watchAiFeedback(callback) {
  return onSnapshot(
    query(collection(db, "aiFeedback"), orderBy("at", "desc"), limit(200)),
    (snap) => callback(Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]))),
    () => callback({})
  );
}

export const markDecision = (user, d, { verdict, should = "", note = "", said = "" }) =>
  setDoc(doc(db, "aiFeedback", feedbackId(d.url || d.title)), {
    verdict,
    should,
    title: cut(d.title, 200),
    url: cut(d.url, 1000),
    said: cut(said, 120),
    note: cut(note.trim(), 200),
    by: user.uid,
    at: serverTimestamp(),
  });
export const unmarkDecision = (d) => deleteDoc(doc(db, "aiFeedback", feedbackId(d.url || d.title)));

export function watchAiUsage(callback) {
  return onSnapshot(
    doc(db, "meta", "aiUsage"),
    (snap) => callback(snap.exists() ? snap.data() : null),
    () => callback(null)
  );
}

// Every story the AI read in these runs, newest first. Runs from before 22 December 2026 only kept
// the AI's words next to each story, so those are read from there.
export function decisionsFrom(runs = []) {
  const seen = new Set();
  const out = [];
  for (const r of runs) {
    const at = r.at?.toMillis ? r.at.toMillis() : 0;
    const old = ["published", "recorded", "merged", "near", "dropped"].flatMap((k) =>
      (r[k] || [])
        .filter((s) => s.ai)
        .map((s) => {
          const final = { published: "publish", recorded: "record", merged: "merge", near: "near", dropped: "drop" }[k];
          return { title: s.title, url: s.url, outlet: s.outlet, id: s.id || s.into || null, ai: s.ai, rules: { decision: s.aiChanged || final }, final: { decision: final, reason: s.reason, category: s.category, place: s.place }, changed: s.aiChanged ? ["decision"] : [] };
        })
    );
    for (const d of r.aiDecisions || old) {
      const key = d.url || d.title;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ ...d, at });
    }
  }
  return out;
}
