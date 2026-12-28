// Automatic verification. Runs with every news-runner run (see autoclose.js), after news and
// people's reports are linked and before phone notifications go out. A report is marked Verified
// when there's proof from outside it:
//   outlets  a news report carried by 3 or more different outlets
//   official a news report in 2 or more outlets where an agency (FRSC, police, NEMA…) confirms it
//   news     someone's report matches a news report: same kind of thing, place and time
//   people   different accounts reported the same thing within 1 km and 3 hours
//   members  3 members confirmed it (one more for each member nearby who was asked and saw nothing)
//   trusted  a trusted reporter's report that 1 other member confirmed
// The AI never verifies anything: it can't know whether something really happened.
//
// Against gaming it: only accounts at least a day old and not suspended count in full; nobody
// confirms their own report; any "This seems false", or a doubt from auto-moderation, leaves the
// report to moderators; confirmations from before the report was last edited don't count; and once an admin
// undoes it, it's never verified automatically again.
import { distanceKm } from "../../src/lib/distance.js";
import { jaccard, shingles } from "./pipeline.js";

const HOUR = 3600e3;
const DAY = 24 * HOUR;
export const VERIFY = { outlets: 3, withOfficial: 2, members: 3, trusted: 1, accountAgeMs: DAY, peopleKm: 1, peopleHours: 3, newsKm: { hood: 4, town: 10 }, maxAgeDays: 7 };

const RELATED = new Set(["violence|kidnapping", "kidnapping|violence", "fire|hazard", "hazard|fire", "crime|violence", "violence|crime"]);
const sameKind = (a, b) => a === b || RELATED.has(`${a}|${b}`);
const ms = (t) => (t?.toMillis ? t.toMillis() : t instanceof Date ? t.getTime() : typeof t === "number" ? t : 0);
const when = (r) => ms(r.incidentAt) || r.createdMs || ms(r.createdAt);
const hasGps = (r) => r.coords && Number.isFinite(r.coords.lat) && Number.isFinite(r.coords.lng);
const isNews = (r) => r.reporterKind === "news";
const clean = (r) => !r.hidden && !r.binnedAt && r.status !== "false" && !(Number(r.flagCount) > 0) && !["review", "hide"].includes(r.mod?.verdict);

// Different outlets, counting "Punch" and "Punch Newspapers" once, and copies of one agency's
// story (the same headline) once.
export function outletCount(r) {
  const seen = [];
  for (const o of r.source?.outlets || []) {
    const name = String(o?.name || "").toLowerCase().replace(/\b(the|newspapers?|news|nigeria|ng|online|com|tv|media)\b/g, "").replace(/[^a-z0-9]/g, "") || String(o?.name || "").toLowerCase();
    const head = shingles(o?.headline);
    if (seen.some((s) => s.name === name || (head.size > 1 && jaccard(head, s.head) >= 0.95))) continue;
    seen.push({ name, head });
  }
  return seen.length;
}

// News reports about the same thing as this person's report. A story that only names a town isn't
// enough alone: it also needs one member's confirmation.
export function newsMatch(p, open) {
  if (isNews(p) || !hasGps(p)) return null;
  let town = null;
  for (const n of open) {
    if (!isNews(n) || !hasGps(n) || !clean(n) || n.source?.record) continue;
    const km = VERIFY.newsKm[n.source?.precision];
    if (!km || !sameKind(n.typeValue, p.typeValue) || distanceKm(n.coords, p.coords) > km) continue;
    const known = ["time", "part"].includes(n.incidentPrecision);
    if (Math.abs(when(n) - when(p)) > (known ? 8 : 24) * HOUR) continue;
    if (n.source.precision === "hood") return { outlet: n.source.outlet || "the news", exact: true };
    if (n.typeValue === p.typeValue) town ||= { outlet: n.source.outlet || "the news", exact: false };
  }
  return town;
}

// Other people's reports of the same thing.
export function sameByOthers(p, open) {
  if (isNews(p) || !hasGps(p)) return [];
  const byUser = new Map();
  for (const o of open) {
    if (o.id === p.id || isNews(o) || !o.userId || o.userId === p.userId || byUser.has(o.userId)) continue;
    if (!hasGps(o) || !clean(o) || !sameKind(o.typeValue, p.typeValue)) continue;
    if (Math.abs(when(o) - when(p)) > VERIFY.peopleHours * HOUR || distanceKm(o.coords, p.coords) > VERIFY.peopleKm) continue;
    byUser.set(o.userId, o);
  }
  return [...byUser.values()];
}

// In words, for the timeline and the activity log (the app has its own, translated: src/lib/proof.js).
export function proofWords(proof) {
  return proof
    .map((p) =>
      p.kind === "official" ? `confirmed by ${p.names} in ${p.n} news outlets`
      : p.kind === "outlets" ? `reported by ${p.n} news outlets`
      : p.kind === "news" ? `matches a news report from ${p.outlet}`
      : p.kind === "people" ? `reported by ${p.n} different people`
      : p.kind === "members" ? `confirmed by ${p.n} members`
      : `from a trusted reporter, confirmed by ${p.n} member${p.n === 1 ? "" : "s"}`)
    .join("; ");
}

const official = (r, outlets) => isNews(r) && outlets >= VERIFY.withOfficial && r.source?.officials?.length > 0;
const candidate = (r, now) =>
  clean(r) &&
  now - (r.createdMs || ms(r.createdAt)) <= VERIFY.maxAgeDays * DAY &&
  // Never verified automatically before (an admin undid it), unless an edit took it back.
  r.status === "unverified" && (!r.autoVerify || r.autoVerify.on === false);
// Verified automatically, then edited: does the proof still hold for what it says now?
const edited = (r) => r.status === "verified" && r.autoVerify?.on === true && (r.editedMs || ms(r.editedAt)) > ms(r.autoVerify.at);

// store: { getVerifySettings(), confirmationsOf(id), accounts(uids), applyVerify(items), saveVerifyState(s) }
export async function verifyOnce({ open, store, now = Date.now(), log = console.log }) {
  if (!store?.applyVerify) return null;
  const settings = (await store.getVerifySettings()) || {};
  if (settings.autoVerify === false) {
    await store.saveVerifyState({ lastRunAt: new Date(now), off: true });
    return { verified: [], withdrawn: [] };
  }
  const todo = open.filter((r) => candidate(r, now) || edited(r));
  const facts = [];
  for (const r of todo) {
    const others = sameByOthers(r, open);
    const news = newsMatch(r, open);
    const outlets = isNews(r) ? outletCount(r) : 0;
    const votes = Number(r.confirmCount) > 0 ? await store.confirmationsOf(r.id) : [];
    const since = isNews(r) ? 0 : r.editedMs || ms(r.editedAt);
    const confirmers = votes.filter((v) => v.uid !== r.userId && (v.at || 0) > since).map((v) => v.uid);
    if (outlets >= VERIFY.outlets || official(r, outlets) || news || others.length || confirmers.length || edited(r)) facts.push({ r, others, news, outlets, confirmers });
  }
  const uids = [...new Set(facts.flatMap((f) => [...f.confirmers, ...f.others.map((o) => o.userId), f.r.userId]))].filter((u) => u && u !== "news-runner");
  const who = uids.length ? await store.accounts(uids) : {};
  const full = (uid) => Boolean(who[uid]?.joined) && !who[uid].suspended && now - who[uid].joined >= VERIFY.accountAgeMs;

  const verified = [];
  const withdrawn = [];
  for (const { r, others, news, outlets, confirmers } of facts) {
    const members = confirmers.filter(full).length;
    const unseen = Math.max(0, Number(r.unseenCount) || 0);
    const proof = [];
    if (outlets >= VERIFY.outlets) proof.push({ kind: "outlets", n: outlets });
    if (official(r, outlets)) proof.push({ kind: "official", n: outlets, names: r.source.officials.slice(0, 3).join(", ") });
    if (news && !who[r.userId]?.suspended && (news.exact || members >= 1)) proof.push({ kind: "news", outlet: String(news.outlet).slice(0, 80) });
    // Guests and brand-new accounts count half, and at least one full member is needed.
    const crowd = [r, ...others].filter((x) => !who[x.userId]?.suspended);
    const isFull = (x) => x.reporterKind === "member" && full(x.userId);
    if (crowd.includes(r) && crowd.length >= 2 && crowd.some(isFull) && crowd.reduce((n, x) => n + (isFull(x) ? 1 : 0.5), 0) >= 2) proof.push({ kind: "people", n: crowd.length });
    if (members >= VERIFY.members + unseen) proof.push({ kind: "members", n: members });
    else if (r.reporterKind === "member" && full(r.userId) && ["trusted", "top"].includes(who[r.userId]?.badge) && members >= VERIFY.trusted && !unseen) proof.push({ kind: "trusted", n: members });
    const words = proofWords(proof);
    if (proof.length) verified.push({ r, proof, again: edited(r), text: `Verified automatically: ${words}`.slice(0, 280) });
    else if (edited(r)) withdrawn.push({ r, text: "Back to unverified: the report was edited after it was verified" });
  }
  if (verified.length || withdrawn.length) await store.applyVerify({ verified, withdrawn, now });
  for (const v of verified) log(`VERIFY  ${v.r.id}: ${v.text}`);
  for (const v of withdrawn) log(`UNVERIFY ${v.r.id}`);
  const fresh = verified.filter((v) => !v.again);
  await store.saveVerifyState({ lastRunAt: new Date(now), checked: todo.length, verified: fresh.length, withdrawn: withdrawn.length });
  return { verified, withdrawn };
}

// The real store, given a Firestore handle; part of the runner's store (runner.js).
export function firestoreVerifyStore({ db, FieldValue }) {
  return {
    async getVerifySettings() {
      return (await db.doc("settings/moderation").get()).data();
    },
    async confirmationsOf(id) {
      const s = await db.collection(`incidents/${id}/confirmations`).limit(60).get();
      return s.docs.map((d) => ({ uid: d.id, at: ms(d.data().createdAt) }));
    },
    async accounts(uids) {
      const out = {};
      for (let i = 0; i < uids.length; i += 90) {
        const part = uids.slice(i, i + 90);
        const docs = await db.getAll(...part.flatMap((u) => [db.doc(`members/${u}`), db.doc(`suspended/${u}`), db.doc(`profiles/${u}`)]));
        part.forEach((u, k) => {
          const [m, s, p] = docs.slice(k * 3, k * 3 + 3);
          out[u] = { joined: m.exists ? ms(m.data().joinedAt) : 0, suspended: s.exists, badge: p.exists ? p.data().badge : null };
        });
      }
      return out;
    },
    async applyVerify({ verified, withdrawn, now }) {
      const all = [...verified.map((v) => ({ ...v, to: "verified" })), ...withdrawn.map((v) => ({ ...v, to: "unverified" }))];
      for (let i = 0; i < all.length; i += 120) {
        const b = db.batch();
        for (const { r, proof, again, text, to } of all.slice(i, i + 120)) {
          const on = to === "verified";
          b.update(db.doc(`incidents/${r.id}`), { status: to, autoVerify: { on, at: new Date(now), ...(on ? { proof } : {}) } });
          if (again) continue; // still verified after an edit: nothing new to say
          b.set(db.collection(`incidents/${r.id}/updates`).doc(), { text, kind: "status", uid: "auto-verify", createdAt: FieldValue.serverTimestamp() });
          b.set(db.collection("adminLog").doc(), { action: "status", reportId: r.id, summary: `${r.type || r.typeValue}: ${String(r.description || "").slice(0, 120)}`.slice(0, 160), details: text, adminUid: "auto-verify", adminName: "Automatic verification", at: FieldValue.serverTimestamp() });
        }
        await b.commit();
      }
    },
    async saveVerifyState(s) {
      await db.doc("meta/verify").set(s);
    },
  };
}
