// The database's own safety copy. The free plan has no automatic backups, so the nightly job packs nearly
// everything into backups/{day} (only admins can read it, nobody can change it from the app):
//   every night, 7 kept · Sundays kept for 5 weeks · each copy is read back and compared before it counts
// Admin → Settings → Backups shows them, downloads one to a computer (a copy that survives even if the whole
// Firebase project is lost), and asks for lost records to be put back (restoreOnce, run by the news runner).
// Left out: AI keys, phones' notification addresses, and what the jobs make again by themselves.
import { createHash } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";

const DAY = 864e5;
const CHUNK = 900e3; // a document can hold 1 MB
export const KEEP = { days: 7, weeks: 5 };
const TOO_MANY = 12000; // records: above this it runs on Sundays only, to leave the day's free reads for people
const TOP = ["incidents", "missing", "missingPhotos", "groups", "groupDays", "prefs", "users", "visits", "profiles", "moderators", "admins", "suspended", "accounts", "daily", "shares", "follows", "settings", "adminLog", "aiTuning", "aiFeedback", "newsFeedback", "newsReviews"];
const INSIDE = ["updates", "confirmations", "flags", "overs", "safe", "private", "tips", "members"]; // "members" is also a list of its own
// Never put back by itself: a family may have taken a post down, and phones and photos went with it.
const NOT_RESTORED = /^(missing|missingPhotos)\//;

const isObj = (v) => v && typeof v === "object";
export function encode(v) {
  if (!isObj(v)) return v;
  if (Array.isArray(v)) return v.map(encode);
  if (typeof v.toMillis === "function") return { $t: [v.seconds ?? Math.floor(v.toMillis() / 1000), v.nanoseconds ?? (v.toMillis() % 1000) * 1e6] };
  if (v instanceof Uint8Array) return { $b: Buffer.from(v).toString("base64") };
  if (typeof v.latitude === "number" && typeof v.longitude === "number" && Object.keys(v).length <= 2) return { $g: [v.latitude, v.longitude] };
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, encode(x)]));
}
export function decode(v, { Timestamp, GeoPoint }) {
  if (!isObj(v)) return v;
  if (Array.isArray(v)) return v.map((x) => decode(x, { Timestamp, GeoPoint }));
  if (Array.isArray(v.$t)) return new Timestamp(...v.$t);
  if (typeof v.$b === "string") return Buffer.from(v.$b, "base64");
  if (Array.isArray(v.$g)) return new GeoPoint(...v.$g);
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, decode(x, { Timestamp, GeoPoint })]));
}

const lagosDay = (t) => new Date(t + 36e5).toISOString().slice(0, 10);
const isSunday = (day) => new Date(`${day}T12:00:00Z`).getUTCDay() === 0;
// Which copies to delete, given their days.
export function tooOld(days, today) {
  const age = (d) => Math.round((Date.parse(today) - Date.parse(d)) / DAY);
  return days.filter((d) => age(d) >= KEEP.days && !(isSunday(d) && age(d) < KEEP.weeks * 7));
}
const sha = (buf) => createHash("sha256").update(buf).digest("hex");

export async function readCopy(db, day) {
  const info = (await db.doc(`backups/${day}`).get()).data();
  if (!info) throw new Error(`There's no copy of ${day}.`);
  const parts = [];
  for (let n = 0; n < info.parts; n++) parts.push(Buffer.from((await db.doc(`backups/${day}/parts/${n}`).get()).data()?.data || []));
  const buf = Buffer.concat(parts);
  if (sha(buf) !== info.sha) throw new Error(`The copy of ${day} is damaged.`);
  return { info, records: JSON.parse(gunzipSync(buf).toString("utf8")).records };
}

// Returns { incidents } (every report read) so the same reads also make the place history.
export async function backupOnce({ db, Timestamp, now = Date.now(), log = console.log }) {
  const today = lagosDay(now);
  const sources = [...TOP.map((n) => db.collection(n)), ...INSIDE.map((n) => db.collectionGroup(n))];
  const counts = await Promise.all(sources.map((s) => s.count().get().then((c) => c.data().count)));
  const total = counts.reduce((a, b) => a + b, 0);
  if (total > TOO_MANY && !isSunday(today)) {
    log(`Backup: ${total} records, so it runs on Sundays only.`);
    return { skipped: true };
  }
  const records = {};
  const tally = {};
  let incidents = [];
  for (const s of sources) {
    const docs = (await s.get()).docs;
    if (s.id === "incidents" || s.path === "incidents") incidents = docs.map((d) => ({ id: d.id, data: d.data() }));
    for (const d of docs) {
      if (records[d.ref.path]) continue;
      records[d.ref.path] = encode(d.data());
      const top = d.ref.path.split("/")[0];
      tally[top] = (tally[top] || 0) + 1;
    }
  }
  const n = Object.keys(records).length;
  if (n < total * 0.9) throw new Error(`Only ${n} of ${total} records were read, so no copy was made.`);
  const buf = gzipSync(JSON.stringify({ app: "community-safety-alert", version: 1, at: new Date(now).toISOString(), records }), { level: 9 });
  const parts = Math.ceil(buf.length / CHUNK);
  for (let i = 0; i < parts; i++) await db.doc(`backups/${today}/parts/${i}`).set({ data: buf.subarray(i * CHUNK, (i + 1) * CHUNK) });
  await db.doc(`backups/${today}`).set({ at: Timestamp.fromMillis(now), records: n, bytes: buf.length, parts, sha: sha(buf), tally });
  const back = await readCopy(db, today); // it only counts if it can be read again
  if (Object.keys(back.records).length !== n) throw new Error("The copy didn't match what was saved.");
  const have = (await db.collection("backups").get()).docs.map((d) => d.id);
  const old = tooOld(have, today);
  for (const d of old) await db.recursiveDelete(db.doc(`backups/${d}`));
  log(`Backup: ${n} records, ${Math.round(buf.length / 1024)} KB, checked. ${old.length} old ${old.length === 1 ? "copy" : "copies"} deleted.`);
  return { incidents, records: n, bytes: buf.length };
}

// An admin asked for lost records back (restores/latest): puts back what is in the copy and no longer in the
// database. Nothing that exists is ever changed, and nothing deleted on purpose comes back.
export async function restoreOnce({ db, Timestamp, GeoPoint, now = Date.now(), log = console.log }) {
  const ref = db.doc("restores/latest");
  const ask = (await ref.get()).data();
  if (ask?.status !== "waiting") return null;
  try {
    const { records } = await readCopy(db, ask.day);
    const gone = new Set((await db.collection("deletions").get()).docs.map((d) => d.id));
    const binned = new Set((await db.collection("adminLog").where("action", "==", "delete").get()).docs.map((d) => d.data().reportId).filter(Boolean));
    const wanted = Object.entries(records).filter(([path, d]) => {
      const seg = path.split("/");
      if (NOT_RESTORED.test(path)) return false;
      if (seg[0] === "incidents" && binned.has(seg[1])) return false;
      return !gone.has(d.uid) && !gone.has(d.userId) && !gone.has(d.targetUid) && !seg.some((s) => gone.has(s) || gone.has(s.split("_")[0]));
    });
    let back = 0;
    for (let i = 0; i < wanted.length; i += 200) {
      const part = wanted.slice(i, i + 200);
      const now2 = await db.getAll(...part.map(([path]) => db.doc(path)));
      const b = db.batch();
      let any = 0;
      part.forEach(([path, d], k) => {
        if (now2[k].exists) return;
        b.set(db.doc(path), decode(d, { Timestamp, GeoPoint }));
        any += 1;
      });
      if (any) await b.commit();
      back += any;
    }
    await ref.set({ ...ask, status: "done", back, doneAt: Timestamp.fromMillis(now) });
    log(`Restore from ${ask.day}: ${back} lost records put back.`);
    return back;
  } catch (err) {
    await ref.set({ ...ask, status: "failed", error: String(err?.message || err).slice(0, 200), doneAt: Timestamp.fromMillis(now) });
    throw err;
  }
}
