// Linking news with people's reports. Runs after each news-runner run (see autoclose.js).
//
// A "From the news" report and a report from someone nearby are linked when they are about the
// same kind of thing (or a related kind), close together, and within 36 hours of each other.
// The person's report then shows "Also in the news" with the outlets; the news report shows
// "People nearby reported this too". Nothing is merged or hidden: both reports stay, linked.
import { distanceKm } from "../../src/lib/distance.js";

const HOUR = 3600 * 1000;
export const LINK_HOURS = 36;
// How far apart they can be, by how exactly the news story placed itself.
export const LINK_KM = { hood: 4, town: 15 };
export const MAX_LINKS = 5;

const RELATED = new Set(["violence|kidnapping", "kidnapping|violence", "fire|hazard", "hazard|fire", "accident|disaster", "disaster|accident", "crime|violence", "violence|crime"]);
const sameKind = (a, b) => a === b || RELATED.has(`${a}|${b}`);
const hasGps = (r) => r.coords && Number.isFinite(r.coords.lat) && Number.isFinite(r.coords.lng);
const ms = (t) => (t?.toMillis ? t.toMillis() : t instanceof Date ? t.getTime() : typeof t === "number" ? t : 0);
const when = (r) => ms(r.incidentAt) || r.createdMs || ms(r.createdAt);

// open: open reports (both kinds). Returns [{ news, person, km }] pairs not linked yet.
export function findLinks(open) {
  const news = open.filter((r) => r.reporterKind === "news" && hasGps(r) && LINK_KM[r.source?.precision] && !r.binnedAt && !r.hidden);
  const people = open.filter((r) => r.reporterKind !== "news" && hasGps(r) && !r.binnedAt && !r.hidden && r.status !== "false");
  const out = [];
  for (const n of news) {
    const already = new Set(n.peopleLinks || []);
    if (already.size >= MAX_LINKS) continue;
    const t = when(n);
    const near = people
      .filter((p) => !already.has(p.id) && !(p.newsLinks || []).some((l) => l.id === n.id))
      .filter((p) => sameKind(n.typeValue, p.typeValue) && Math.abs(when(p) - t) <= LINK_HOURS * HOUR)
      .map((p) => ({ p, km: distanceKm(n.coords, p.coords) }))
      .filter((x) => x.km <= LINK_KM[n.source.precision])
      .sort((a, b) => a.km - b.km)
      .slice(0, MAX_LINKS - already.size);
    for (const { p, km } of near) out.push({ news: n, person: p, km: Math.round(km * 10) / 10 });
  }
  return out;
}

export const newsLinkEntry = (n) => ({
  id: n.id,
  outlet: String(n.source?.outlet || "the news").slice(0, 80),
  headline: String(n.source?.headline || "").slice(0, 300),
  url: String(n.source?.url || "").slice(0, 1000),
});

export function linkNotes(pair) {
  const e = newsLinkEntry(pair.news);
  return {
    person: `Also in the news: ${e.outlet} reported this${e.headline ? ` (“${e.headline.slice(0, 160)}”)` : ""}.`.slice(0, 280),
    news: `Someone ${pair.km < 1 ? "very close by" : `about ${pair.km} km away`} reported this in the app too.`,
  };
}

// The real writer, using the Firestore app the runner already started.
export async function firestoreLinker() {
  const { getFirestore, FieldValue } = await import("firebase-admin/firestore");
  const db = getFirestore();
  return {
    async linkReports(pairs) {
      for (let i = 0; i < pairs.length; i += 100) {
        const b = db.batch();
        for (const pair of pairs.slice(i, i + 100)) {
          const notes = linkNotes(pair);
          const p = db.doc(`incidents/${pair.person.id}`);
          const n = db.doc(`incidents/${pair.news.id}`);
          b.update(p, { newsLinks: FieldValue.arrayUnion(newsLinkEntry(pair.news)) });
          b.update(n, { peopleLinks: FieldValue.arrayUnion(pair.person.id) });
          b.set(db.collection(`incidents/${pair.person.id}/updates`).doc(), { text: notes.person, kind: "news", uid: "news-runner", createdAt: FieldValue.serverTimestamp() });
          b.set(db.collection(`incidents/${pair.news.id}/updates`).doc(), { text: notes.news, kind: "news", uid: "news-runner", createdAt: FieldValue.serverTimestamp() });
        }
        await b.commit();
      }
    },
  };
}

export async function linkOnce({ open, linker, log = console.log }) {
  const pairs = findLinks(open);
  if (pairs.length) await (linker || (await firestoreLinker())).linkReports(pairs);
  for (const x of pairs) log(`Link: news ${x.news.id} ↔ report ${x.person.id} (${x.km} km)`);
  return pairs;
}
