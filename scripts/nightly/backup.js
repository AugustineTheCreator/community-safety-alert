// The database's own safety copy. The free plan has no automatic backups, so the nightly job packs nearly
// everything into backups/{day} (only admins can read it, nobody can change it from the app):
//   every night, 7 kept · Sundays kept for 5 weeks · each copy is read back and compared before it counts
// Admin → Settings → Backups shows them, downloads one to a computer (a copy that survives even if the whole
// Firebase project is lost), and asks for lost records to be put back (restoreOnce, run by the news runner).
// The file also lists who can sign in, so everything can be put into a new project (restoreOnce).
// Left out: AI keys, passwords, phones' notification addresses, and what the jobs make again by themselves.
import { createHash } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";

const DAY = 864e5;
const CHUNK = 900e3; // a document can hold 1 MB
export const KEEP = { days: 7, weeks: 5 };
const TOO_MANY = 12000; // records: above this it runs on Sundays only, to leave the day's free reads for people
const TOP = ["incidents", "missing", "missingPhotos", "groups", "groupDays", "prefs", "users", "visits", "profiles", "moderators", "admins", "suspended", "accounts", "daily", "shares", "follows", "placeNames", "settings", "adminLog", "aiTuning", "aiFeedback", "newsFeedback", "newsReviews", "deletions"];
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
  return { info, ...JSON.parse(gunzipSync(buf).toString("utf8")) };
}

// Returns { incidents } (every report read) so the same reads also make the place history.
export async function backupOnce({ db, auth, Timestamp, now = Date.now(), log = console.log }) {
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
  const users = await signIns(auth);
  const buf = gzipSync(JSON.stringify({ app: "community-safety-alert", version: 1, at: new Date(now).toISOString(), users, records }), { level: 9 });
  const parts = Math.ceil(buf.length / CHUNK);
  for (let i = 0; i < parts; i++) await db.doc(`backups/${today}/parts/${i}`).set({ data: buf.subarray(i * CHUNK, (i + 1) * CHUNK) });
  await db.doc(`backups/${today}`).set({ at: Timestamp.fromMillis(now), records: n, users: users.length, bytes: buf.length, parts, sha: sha(buf), tally });
  const back = await readCopy(db, today); // it only counts if it can be read again
  if (Object.keys(back.records).length !== n) throw new Error("The copy didn't match what was saved.");
  const have = (await db.collection("backups").get()).docs.map((d) => d.id);
  const old = tooOld(have, today);
  for (const d of old) await db.recursiveDelete(db.doc(`backups/${d}`));
  log(`Backup: ${n} records, ${Math.round(buf.length / 1024)} KB, checked. ${old.length} old ${old.length === 1 ? "copy" : "copies"} deleted.`);
  return { incidents, records: n, bytes: buf.length };
}

// Who can sign in, so a new Firebase project can know the same people by the same IDs. No passwords: people
// with an email account tap "Forgot password?" once. Guests aren't listed; they can't sign in again anyway.
async function signIns(auth) {
  const out = [];
  let pageToken;
  do {
    const page = await auth.listUsers(1000, pageToken);
    for (const u of page.users) {
      if (!u.providerData.length) continue;
      out.push({
        uid: u.uid,
        email: u.email || null,
        emailVerified: Boolean(u.emailVerified),
        displayName: u.displayName || null,
        photoURL: u.photoURL || null,
        disabled: Boolean(u.disabled),
        google: u.providerData.filter((p) => p.providerId === "google.com").map((p) => ({ uid: p.uid, email: p.email || null, displayName: p.displayName || null, photoURL: p.photoURL || null }))[0] || null,
      });
    }
    pageToken = page.pageToken;
  } while (pageToken);
  return out;
}

const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined));
// Lets the people in the copy sign in to this project. Someone who already has (the admin, at least) keeps the
// ID they have here: returns old ID → new ID for them.
export async function bringPeople(auth, users) {
  const moved = new Map();
  const fresh = [];
  for (let i = 0; i < users.length; i += 50) {
    const part = users.slice(i, i + 50);
    const have = (await auth.getUsers(part.flatMap((u) => [{ uid: u.uid }, ...(u.email ? [{ email: u.email }] : [])]))).users;
    for (const u of part) {
      if (have.some((h) => h.uid === u.uid)) continue;
      const same = u.email && have.find((h) => h.email?.toLowerCase() === u.email.toLowerCase());
      if (same) moved.set(u.uid, same.uid);
      else fresh.push(u);
    }
  }
  let failed = 0;
  for (let i = 0; i < fresh.length; i += 500) {
    const r = await auth.importUsers(
      fresh.slice(i, i + 500).map((u) =>
        clean({ uid: u.uid, email: u.email, emailVerified: u.emailVerified, displayName: u.displayName, photoURL: u.photoURL, disabled: u.disabled, providerData: u.google ? [clean({ ...u.google, providerId: "google.com" })] : undefined })
      )
    );
    failed += r.failureCount || 0;
  }
  return { moved, brought: fresh.length - failed, failed };
}

async function readUpload(db, { parts, sha: want }) {
  const got = [];
  for (let n = 0; n < parts; n++) got.push(Buffer.from((await db.doc(`restoreFiles/${n}`).get()).data()?.data || []));
  const buf = Buffer.concat(got);
  if (sha(buf) !== want) throw new Error("The file didn't arrive complete. Send it again.");
  const x = JSON.parse(gunzipSync(buf).toString("utf8"));
  if (x.app !== "community-safety-alert" || !x.records) throw new Error("That isn't a Safety Alert backup.");
  return x;
}

// An admin asked for records back (restores/latest), from a nightly copy or from a file they sent
// (restoreFiles/*). Puts back what is in the copy and isn't in the database. Nothing that exists is ever
// changed, and nothing deleted on purpose comes back.
// In a new, empty project everything comes back, people's sign-ins too.
export async function restoreOnce({ db, auth, Timestamp, GeoPoint, now = Date.now(), log = console.log }) {
  const ref = db.doc("restores/latest");
  const ask = (await ref.get()).data();
  if (ask?.status !== "waiting") return null;
  const finish = async (x) => {
    await ref.set({ ...ask, ...x, doneAt: Timestamp.fromMillis(now) });
    if (ask.file) for (let n = 0; n < ask.file.parts; n++) await db.doc(`restoreFiles/${n}`).delete();
  };
  try {
    const copy = ask.file ? await readUpload(db, ask.file) : await readCopy(db, ask.day);
    let { records } = copy;
    const inCopy = Object.keys(records).filter((p) => /^incidents\/[^/]+$/.test(p)).length;
    const here = (await db.collection("incidents").count().get()).data().count;
    const empty = Boolean(ask.file) && here < inCopy * 0.2; // the news runner may have posted a few already
    let people = 0;
    if (empty && copy.users?.length) {
      const r = await bringPeople(auth, copy.users);
      people = r.brought;
      if (r.failed) log(`${r.failed} sign-ins couldn't be brought back.`);
      if (r.moved.size) {
        // IDs are long and random, so replacing them everywhere is safe.
        let text = JSON.stringify(records);
        for (const [old, id] of r.moved) text = text.replaceAll(old, id);
        records = JSON.parse(text);
      }
    }
    const gone = new Set((await db.collection("deletions").get()).docs.map((d) => d.id));
    for (const p of Object.keys(records)) if (p.startsWith("deletions/")) gone.add(p.split("/")[1]);
    const binned = new Set((await db.collection("adminLog").where("action", "==", "delete").get()).docs.map((d) => d.data().reportId).filter(Boolean));
    const wanted = Object.entries(records).filter(([path, d]) => {
      const seg = path.split("/");
      if (!empty && NOT_RESTORED.test(path)) return false;
      if (seg[0] === "incidents" && binned.has(seg[1])) return false;
      if (seg[0] === "deletions") return empty;
      return !gone.has(d.uid) && !gone.has(d.userId) && !gone.has(d.targetUid) && !seg.some((s) => gone.has(s) || gone.has(s.split("_")[0]));
    });
    let back = 0;
    for (let i = 0; i < wanted.length; i += 100) {
      const part = wanted.slice(i, i + 100);
      const have = await db.getAll(...part.map(([path]) => db.doc(path)));
      const b = db.batch();
      let any = 0;
      part.forEach(([path, d], k) => {
        if (have[k].exists) return;
        b.set(db.doc(path), decode(d, { Timestamp, GeoPoint }));
        any += 1;
      });
      if (any) await b.commit();
      back += any;
    }
    await finish({ status: "done", back, people });
    log(`Restore from ${ask.day}: ${back} records put back${people ? `, ${people} people can sign in again` : ""}.`);
    return back;
  } catch (err) {
    await finish({ status: "failed", error: String(err?.message || err).slice(0, 200) });
    throw err;
  }
}
