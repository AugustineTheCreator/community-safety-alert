// Saves database reads. The free plan allows 50,000 a day, and reading a month of news reports on
// every run used up a big part of it (and grew every day). Now the runner keeps its own packed copy in
// runnerCache/* (nobody else can read it) and each run only reads what's new or changed since:
//   reports made or updated since (createdAt, updatedAt) · reports the last run changed without
//   touching updatedAt (trackWrites notes them) · everything again once a day, and after a failed run.
// Votes on a report don't touch updatedAt: the steps that count them read the open reports live.
import { gunzipSync, gzipSync } from "node:zlib";

const VERSION = 2;
export const KEEP_DAYS = 92; // the app's lists go back this far (feed.js)
const HOUR = 3600e3;
const FULL_EVERY = 24 * HOUR;
const OVERLAP = 5 * 60e3;
const CHUNK = 900e3; // a document can hold 1 MB
const MARKS_FOR = 3 * HOUR;

export const pack = (x) => gzipSync(JSON.stringify(x, function (k, v) {
  const raw = this[k]; // dates turn into text before this function sees them
  return raw?.toMillis ? { $t: raw.toMillis() } : raw instanceof Date ? { $t: raw.getTime() } : v;
}));
const unpack = (buf, Timestamp) => JSON.parse(gunzipSync(buf).toString("utf8"), (k, v) => (v && typeof v === "object" && typeof v.$t === "number" ? Timestamp.fromMillis(v.$t) : v));

// Notes which reports this run writes to, whichever file does the writing.
export function trackWrites(db) {
  const touched = new Set();
  const note = (ref) => {
    const m = /^incidents\/([^/]+)$/.exec(ref?.path || "");
    if (m) touched.add(m[1]);
  };
  const doc = db.doc.bind(db);
  const batch = db.batch.bind(db);
  db.doc = (path) => {
    const ref = doc(path);
    if (/^incidents\/[^/]+$/.test(path)) {
      for (const f of ["update", "set", "delete"]) {
        const real = ref[f].bind(ref);
        ref[f] = (...a) => (note(ref), real(...a));
      }
    }
    return ref;
  };
  db.batch = () => {
    const b = batch();
    for (const f of ["update", "set", "delete"]) {
      const real = b[f].bind(b);
      b[f] = (ref, ...a) => (note(ref), real(ref, ...a));
    }
    return b;
  };
  return touched;
}

export function createReportCache({ db, Timestamp, touched = new Set(), now = Date.now(), log = console.log }) {
  const info = db.doc("runnerCache/info");
  const wide = now - KEEP_DAYS * 24 * HOUR;
  const open = new Map(); // open reports read live during this run, of any age
  let state = null; // { at, fullAt, map, marks }
  let loading = null;

  async function readSaved() {
    const i = (await info.get()).data();
    if (!i || i.version !== VERSION) return null;
    const parts = await db.getAll(...Array.from({ length: i.parts }, (_, n) => db.doc(`runnerCache/part${n}`)));
    if (parts.some((p) => !p.exists || p.data().at !== i.at)) return null; // half-saved
    return { ...i, ...unpack(Buffer.concat(parts.map((p) => Buffer.from(p.data().data))), Timestamp) };
  }

  async function load(sinceMs) {
    let saved = null;
    try {
      saved = await readSaved();
    } catch (err) {
      log(`The saved copy of the reports can't be used: ${err?.message || err}`);
    }
    const all = db.collection("incidents");
    const from = (field, t) => all.where(field, ">=", Timestamp.fromMillis(t)).get();
    const marks = saved?.marks || {};
    if (!saved || now - saved.fullAt > FULL_EVERY || saved.sinceMs > sinceMs + 24 * HOUR) {
      const snap = await from("createdAt", sinceMs);
      log(`Reports read: all ${snap.docs.length} of the last three months.`);
      return { at: now, fullAt: now, sinceMs, map: new Map(snap.docs.map((d) => [d.id, d.data()])), marks };
    }
    const map = new Map(Object.entries(saved.reports));
    const t = saved.at - OVERLAP;
    const [made, changed] = await Promise.all([from("createdAt", t), from("updatedAt", t)]);
    for (const d of [...made.docs, ...changed.docs]) map.set(d.id, d.data());
    const fresh = new Set([...made.docs, ...changed.docs].map((d) => d.id));
    const again = (saved.touched || []).filter((id) => !fresh.has(id));
    for (let i = 0; i < again.length; i += 200) {
      for (const d of await db.getAll(...again.slice(i, i + 200).map((id) => db.doc(`incidents/${id}`)))) {
        if (d.exists) map.set(d.id, d.data());
        else map.delete(d.id);
      }
    }
    for (const [id, r] of map) if ((r.createdAt?.toMillis?.() || 0) < sinceMs) map.delete(id);
    log(`Reports read: ${made.docs.length + changed.docs.length + again.length} new or changed; ${map.size} in the saved copy.`);
    return { at: now, fullAt: saved.fullAt, sinceMs: saved.sinceMs, map, marks };
  }

  return {
    // Every report made since then, as { id, data }.
    async since(sinceMs) {
      loading ||= load(Math.min(sinceMs, wide));
      state = await loading;
      const at = (d) => d.createdAt?.toMillis?.() || 0; // oldest first, as the database gives them
      return [...state.map].map(([id, data]) => ({ id, data })).filter((r) => at(r.data) >= sinceMs).sort((a, b) => at(a.data) - at(b.data));
    },
    // A list that rarely changes (what admins marked right or wrong): counted (one read), and only read
    // again when the number changed or three hours have passed.
    async marks(name, query) {
      const old = state?.marks[name];
      const n = (await query.count().get()).data().count;
      if (old && old.n === n && now - old.at < MARKS_FOR) return old.list;
      const list = (await query.get()).docs.map((d) => d.data());
      if (state) state.marks[name] = { n, at: now, list };
      return list;
    },
    // Reports a step has just read itself (votes on them count too).
    saw(docs) {
      for (const d of docs) open.set(d.id, d.data());
    },
    // Near the end: brings the copy up to date with everything this run and others changed.
    // Returns the moment it's true for.
    async refresh() {
      const at = Date.now();
      const changed = await db.collection("incidents").where("updatedAt", ">=", Timestamp.fromMillis(state.at - OVERLAP)).get();
      const latest = new Map([...open, ...changed.docs.map((d) => [d.id, d.data()])]);
      const again = [...touched];
      for (let i = 0; i < again.length; i += 200) for (const d of await db.getAll(...again.slice(i, i + 200).map((id) => db.doc(`incidents/${id}`)))) latest.set(d.id, d.exists ? d.data() : null);
      for (const [id, r] of latest) {
        if (!r) {
          state.map.delete(id);
          open.delete(id);
        } else if ((r.createdAt?.toMillis?.() || 0) >= wide) state.map.set(id, r);
        else open.set(id, r);
      }
      touched.clear();
      state.at = Math.min(at, Date.now());
      return at;
    },
    current: () => [...new Map([...open, ...state.map])].map(([id, data]) => ({ id, data })),
    // At the very end, so everything this run wrote is noted.
    async save() {
      if (!state) return;
      const buf = pack({ reports: Object.fromEntries(state.map), marks: state.marks });
      const parts = Math.ceil(buf.length / CHUNK);
      const b = db.batch();
      for (let n = 0; n < parts; n++) b.set(db.doc(`runnerCache/part${n}`), { at: state.at, data: buf.subarray(n * CHUNK, (n + 1) * CHUNK) });
      b.set(info, { version: VERSION, at: state.at, fullAt: state.fullAt, sinceMs: state.sinceMs, parts, touched: [...touched].slice(0, 2000), size: buf.length });
      await b.commit();
    },
    // After a failed run: read everything next time.
    forget: () => info.delete(),
  };
}
