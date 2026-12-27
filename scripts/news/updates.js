// "Update" and "Correction" notifications: what changed on a report people were already told about.
// Runs inside pushOnce (push.js). Who gets them: phones that got the first alert, people who follow
// the report, the reporter, and members who confirmed it; never anyone who chose "Stop updates".
//   correction  the report turned out false, a mistake, or was taken back
//   news        the numbers changed: "now 3 rescued, now 2 still held", "victims rescued or released"
//   over        an admin resolved it, or the reporter says it's over
// Not sent: another outlet with the same story, or a report closed only because it went quiet.
import { whatOf } from "../../src/lib/whatRule.js";
import { wordsIn } from "./pushWords.js";
const ms = (t) => (t?.toMillis ? t.toMillis() : t instanceof Date ? t.getTime() : typeof t === "number" ? t : 0);
const DUPLICATE = /same incident|duplicate|already (?:have|reported)/i;
export const MAX_UPDATES_PER_PHONE = 3;

// What there is to tell about this report, or null. key: so the same thing is never sent twice.
export function changeOf(r, sinceMs) {
  const taken = Boolean(r.binnedAt) && !r.mergedInto;
  if (r.quietBin) return null; // an old mistake tidied away; nobody needs a message about it now
  if (r.source?.record) return null; // never sent as an alert
  if (r.status === "false" || r.closedAs === "mistake" || (taken && !DUPLICATE.test(r.binReason || ""))) {
    const own = taken && r.binnedByRole === "reporter" && r.status !== "false";
    return { kind: "correction", key: "correction", text: own ? "The person who reported it took it back. You can ignore the earlier alert." : "This report was checked and removed as wrong or a mistake. You can ignore the earlier alert.", exceptUid: own ? r.userId : null };
  }
  if (taken || r.hidden) return null;
  if (r.lastUpdate?.text && ms(r.lastUpdate.at) > sinceMs) {
    const t = String(r.lastUpdate.text);
    return { kind: r.status === "resolved" ? "over" : "news", key: `news:${ms(r.lastUpdate.at)}`, alsoSeen: r.status === "resolved" ? "over" : null, text: `${t[0].toUpperCase()}${t.slice(1)}` };
  }
  if (r.endedAt) return { kind: "over", key: "over", text: "It's over, says the person who reported it.", exceptUid: r.userId };
  if (r.status === "resolved" && !r.autoClosedAt && !r.source?.record) return { kind: "over", key: "over", text: "It's over. Marked resolved by moderators." };
  return null;
}

// changed: reports touched since the last check. sent: Map id → { to: [sub ids], seen: [keys] }.
// follows: [{ uid, reportId, on }]. confirmers: Map id → [uids]. skip: ids first alerted in this check.
export function planUpdates({ changed, sent, subs, follows, confirmers = new Map(), sinceMs, skip = new Set(), short, base }) {
  const bySub = new Map(subs.map((s) => [s.id, s]));
  const phones = new Map(); // token → { ids, hits }
  const told = [];
  for (const r of changed) {
    if (skip.has(r.id)) continue;
    const rec = sent.get(r.id);
    const change = changeOf(r, sinceMs);
    if (!change || rec?.seen?.includes(change.key)) continue;
    const mine = follows.filter((f) => f.reportId === r.id);
    const off = new Set(mine.filter((f) => f.on === false).map((f) => f.uid));
    const people = new Set([...mine.filter((f) => f.on !== false).map((f) => f.uid), ...(confirmers.get(r.id) || []), ...(r.reporterKind !== "news" && r.userId ? [r.userId] : [])]);
    const list = [...new Set([...(rec?.to || []).map((id) => bySub.get(id)).filter(Boolean), ...subs.filter((s) => people.has(s.uid))])].filter((s) => s.token && !off.has(s.uid) && s.uid !== change.exceptUid);
    told.push({ id: r.id, change, r, to: rec?.to || [], seen: [...(rec?.seen || []), change.key, ...(change.alsoSeen ? [change.alsoSeen] : [])].slice(-20) });
    const kind = whatOf(r) || short[r.typeValue] || "Incident";
    const place = r.locationName || r.location || "";
    const dataFor = (t) => ({
      title: t(change.kind === "correction" ? "Correction: {0}" : "Update: {0}", t(kind)),
      body: `${t(change.text)}${place ? ` · ${place}` : ""}`.slice(0, 180),
      // A removed report can't be opened, so a correction leads to Alerts.
      url: change.kind === "correction" ? `${base}alerts?source=push` : `${base}report/${r.id}?source=push`,
      tag: `r-${r.id}`,
      renotify: "1",
    });
    for (const s of list) {
      const t = wordsIn(s.lang);
      const p = phones.get(s.token) || { ids: [], hits: [], t };
      if (!p.ids.includes(s.id)) p.ids.push(s.id);
      if (!p.hits.some((h) => h.id === r.id)) p.hits.push({ id: r.id, kind: change.kind, what: t(kind), data: dataFor(t) });
      phones.set(s.token, p);
    }
  }
  const messages = [];
  for (const [token, { ids, hits, t }] of phones) {
    // Corrections are always sent one by one; the rest is summed up when there are many.
    const fixes = hits.filter((h) => h.kind === "correction");
    const rest = hits.filter((h) => h.kind !== "correction");
    for (const h of fixes) messages.push({ token, ids, data: h.data });
    if (rest.length <= MAX_UPDATES_PER_PHONE) for (const h of rest) messages.push({ token, ids, data: h.data });
    else messages.push({ token, ids, data: { title: t("{0} reports you were told about have updates", rest.length), body: rest.slice(0, 3).map((h) => h.what).join(", "), url: `${base}alerts?source=push`, tag: "updates", renotify: "1" } });
  }
  return { messages, told };
}

// The database side, part of the push store (push.js).
export function updatesStore({ db, Timestamp, FieldValue }) {
  const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
  return {
    async getChanged(sinceMs) {
      const s = await db.collection("incidents").where("updatedAt", ">=", Timestamp.fromMillis(sinceMs)).limit(500).get();
      return s.docs.map((d) => ({ id: d.id, ...d.data() }));
    },
    async getSent(ids) {
      const out = new Map();
      for (const part of chunks(ids, 200)) for (const d of await db.getAll(...part.map((id) => db.doc(`pushSent/${id}`)))) if (d.exists) out.set(d.id, d.data());
      return out;
    },
    async getFollows(ids) {
      const out = [];
      for (const part of chunks(ids, 30)) out.push(...(await db.collection("follows").where("reportId", "in", part).get()).docs.map((d) => d.data()));
      return out;
    },
    async getConfirmers(id) {
      return (await db.collection(`incidents/${id}/confirmations`).limit(200).get()).docs.map((d) => d.id);
    },
    async saveSent(records) {
      for (const part of chunks(records, 400)) {
        const b = db.batch();
        for (const { id, to, seen } of part) b.set(db.doc(`pushSent/${id}`), { ...(to.length ? { to: FieldValue.arrayUnion(...to) } : {}), ...(seen.length ? { seen: FieldValue.arrayUnion(...seen) } : {}), at: Timestamp.now() }, { merge: true });
        await b.commit();
      }
    },
    // Shown in Alerts to people watching that area, for a week (the report itself can't be opened any more).
    async saveCorrections(list) {
      for (const part of chunks(list, 400)) {
        const b = db.batch();
        for (const { r, change } of part) b.set(db.doc(`corrections/${r.id}`), { text: change.text, typeValue: r.typeValue || "other", ...(whatOf(r) ? { what: whatOf(r) } : {}), severity: r.severity || "medium", location: r.location || "", locationName: r.locationName || "", coords: r.coords || null, at: Timestamp.now() });
        await b.commit();
      }
    },
    async pruneSent(beforeMs) {
      for (const [name, t] of [["pushSent", beforeMs], ["corrections", Math.max(beforeMs, Date.now() - 14 * 864e5)]]) {
        const s = await db.collection(name).where("at", "<", Timestamp.fromMillis(t)).limit(300).get();
        if (s.empty) continue;
        const b = db.batch();
        s.docs.forEach((d) => b.delete(d.ref));
        await b.commit();
      }
    },
  };
}
