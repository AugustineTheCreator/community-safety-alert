// One shared, live list of reports for the whole app, made to use very few database reads (the free
// plan has 50,000 a day for everyone together).
//   1. The news runner packs the public reports into feed/week, feed/older and feed/oldest
//      (scripts/news/feed.js): one read each, instead of one per report.
//   2. Reports made since then are followed live.
//   3. Reports changed since then: admins note them in feed/changes; your own changes are read again.
// If the ready-made list is missing, unreadable or hours old, reports are read one by one, as before.
// Every page shares the same lists, and they stay open two minutes after the last page leaves them.
import { collection, doc, getDoc, onSnapshot, query, Timestamp, where } from "firebase/firestore";
import { db } from "../firebase";
import { sortNewestFirst } from "./reports";
import { CHANGED_EVENT } from "./feedChanges";

const DAY = 24 * 60 * 60 * 1000;
const LINGER_MS = 2 * 60 * 1000;
const TOO_OLD_MS = 4 * 60 * 60 * 1000;
const OVERLAP_MS = 5 * 60 * 1000;
const MAX_REREAD = 60;
const ALL = Infinity;
// How far back each list goes, and the documents it needs. Anything shorter uses the next one up.
const LEVELS = [
  [7, ["week"]],
  [30, ["week", "older"]],
  [90, ["week", "older", "oldest"]],
];
const feeds = new Map(); // days → { value, subs, stop, timer }

const withId = (d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) });
const createdMs = (r) => (r.createdAt?.toMillis ? r.createdAt.toMillis() : Date.now());
const visible = () => query(collection(db, "incidents"), where("hidden", "==", false));
const visibleSince = (ms) => query(collection(db, "incidents"), where("hidden", "==", false), where("createdAt", ">=", Timestamp.fromMillis(ms)));

async function unpack(bytes) {
  const raw = bytes.toUint8Array ? bytes.toUint8Array() : bytes;
  const text = await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
  return JSON.parse(text, (k, v) => (v && typeof v === "object" && typeof v.$t === "number" ? Timestamp.fromMillis(v.$t) : v));
}

// Reads reports one by one: the old way, for all time or when there's no ready-made list.
function openDirect(days, set) {
  const stops = [];
  let reports = [];
  let held = [];
  const listen = (q, isFallback) => {
    stops[0]?.();
    stops[0] = onSnapshot(
      q,
      (snap) => set({ reports: (reports = sortNewestFirst(snap.docs.map(withId))), held, status: "ready" }),
      (err) => {
        // The index is missing: all visible reports.
        if (!isFallback && err.code === "failed-precondition") return listen(visible(), true);
        console.error("Reports listener error:", err);
        set({ reports, held, status: "error" });
      }
    );
  };
  listen(days === ALL ? visible() : visibleSince(Math.floor((Date.now() - days * DAY) / DAY) * DAY), days === ALL);
  stops[1] = onSnapshot(
    query(collection(db, "incidents"), where("hidden", "==", false), where("stillHeld", "==", true)),
    (snap) => {
      held = snap.docs.map(withId);
      if (reports.length) set({ reports, held, status: "ready" });
    },
    (err) => console.warn("Still-held listener error:", err?.code || err)
  );
  return () => stops.forEach((stop) => stop?.());
}

function openReady(days, names, set, giveUp) {
  const parts = {}; // name → { at, from, reports, held }
  const reading = {};
  const fixes = new Map(); // id → { t, report }; report null = gone from the lists
  const asked = new Map(); // id → the change already being read
  let fresh = [];
  let changes = {};
  let stopFresh = null;
  let over = false;
  const stops = [];
  const fail = (why) => {
    if (over) return;
    console.warn("Ready-made list not used:", why);
    close();
    giveUp();
  };
  const show = () => {
    if (over || names.some((n) => !parts[n])) return;
    const all = new Map();
    for (const n of [...names].reverse()) for (const r of parts[n].reports) all.set(r.id, r);
    const held = new Map(parts.week.held.map((r) => [r.id, r]));
    for (const r of fresh) all.set(r.id, r);
    for (const [id, { report }] of fixes) {
      const was = all.has(id) || held.has(id);
      if (!report) {
        all.delete(id);
        held.delete(id);
      } else if (held.has(id)) held.set(id, report);
      else if (was || createdMs(report) >= parts[names.at(-1)].from) all.set(id, report);
    }
    set({ reports: sortNewestFirst([...all.values()]), held: [...held.values()], status: "ready" });
  };
  const reread = async (id, t) => {
    if (over) return;
    try {
      const d = await getDoc(doc(db, "incidents", id));
      const r = d.exists() ? withId(d) : null;
      fixes.set(id, { t, report: r && r.hidden === false ? r : null });
    } catch (err) {
      if (err?.code !== "permission-denied") return; // no network: leave it as it was
      fixes.set(id, { t, report: null }); // hidden or deleted
    }
    show();
  };
  // Changes noted since the week's list was made, newest first, each read once.
  const applyChanges = () => {
    if (!parts.week) return;
    const since = parts.week.at - OVERLAP_MS;
    const list = Object.entries(changes)
      .map(([id, c]) => ({ id, t: c?.t?.toMillis?.() || Date.now(), hidden: c?.hidden }))
      .filter((c) => c.t >= since && (fixes.get(c.id)?.t || 0) < c.t)
      .sort((a, b) => b.t - a.t);
    let hid = false;
    for (const c of list.filter((x) => x.hidden)) {
      fixes.set(c.id, { t: c.t, report: null });
      hid = true;
    }
    if (hid) show();
    for (const c of list.filter((x) => !x.hidden && (asked.get(x.id) || 0) < x.t).slice(0, MAX_REREAD)) {
      asked.set(c.id, c.t);
      reread(c.id, c.t);
    }
  };
  const got = (name) => async (snap) => {
    const cached = snap.metadata?.fromCache;
    if (!snap.exists()) return cached ? undefined : fail(`feed/${name} is missing`);
    const d = snap.data();
    const at = d.at?.toMillis?.() || 0;
    // Offline, an old list is better than none.
    if (name === "week" && !cached && Date.now() - at > TOO_OLD_MS) return fail("it's hours old");
    if (d.version !== 1) return fail("it's a newer kind");
    if (reading[name] === at) return;
    reading[name] = at;
    let x;
    try {
      x = await unpack(d.data);
    } catch (err) {
      return fail(err?.message || err);
    }
    if (over || reading[name] !== at) return;
    const from = d.from?.toMillis?.() || 0;
    if (name === names.at(-1) && from > Date.now() - (days - 0.5) * DAY && !cached) return fail("it doesn't go back far enough");
    parts[name] = { at, from, reports: x.reports, held: x.held || [] };
    if (name === "week") {
      for (const [id, f] of fixes) if (f.t < at - OVERLAP_MS) fixes.delete(id); // already in the new list
      stopFresh?.();
      stopFresh = onSnapshot(
        visibleSince(at - OVERLAP_MS),
        (s) => {
          fresh = s.docs.map(withId);
          show();
        },
        (err) => fail(err?.code || err)
      );
      applyChanges();
    }
    show();
  };
  const own = (e) => reread(e.detail, Date.now());
  function close() {
    over = true;
    stopFresh?.();
    stops.forEach((stop) => stop());
    window.removeEventListener(CHANGED_EVENT, own);
  }
  window.addEventListener(CHANGED_EVENT, own);
  for (const n of names) stops.push(onSnapshot(doc(db, "feed", n), { includeMetadataChanges: true }, got(n), (err) => fail(err?.code || err)));
  stops.push(
    onSnapshot(
      doc(db, "feed", "changes"),
      (s) => {
        changes = s.data()?.ids || {};
        applyChanges();
      },
      () => {}
    )
  );
  return close;
}

function open(key) {
  const feed = { value: { reports: [], held: [], status: "loading" }, subs: new Set(), stop: () => {}, timer: null };
  const set = (value) => {
    feed.value = value;
    feed.subs.forEach((fn) => fn(value));
  };
  const names = LEVELS.find(([d]) => d === key)?.[1];
  const direct = () => (feed.stop = openDirect(key, set));
  if (!names || typeof DecompressionStream === "undefined") direct();
  else feed.stop = openReady(key, names, set, direct);
  return feed;
}

// days null = all time. Calls fn({ reports, held, status }) now and on every change.
// held: people still held or missing, however long ago (only those older than the list).
export function followReports(days, fn) {
  const want = days || ALL;
  const longer = [...feeds].filter(([k, f]) => k >= want && f.value.status === "ready").map(([k]) => k);
  const key = longer.length ? Math.min(...longer) : LEVELS.find(([d]) => d >= want)?.[0] || want;
  if (!feeds.has(key)) feeds.set(key, open(key));
  const feed = feeds.get(key);
  clearTimeout(feed.timer);
  const cutoff = days ? Date.now() - days * DAY : 0;
  const sub = ({ reports, held, status }) => fn({ reports: cutoff ? reports.filter((r) => createdMs(r) >= cutoff) : reports, held: [...held, ...reports.filter((r) => r.stillHeld === true)], status });
  feed.subs.add(sub);
  sub(feed.value);
  return () => {
    feed.subs.delete(sub);
    if (feed.subs.size) return;
    const end = () => {
      feed.stop();
      if (feeds.get(key) === feed) feeds.delete(key);
    };
    if (feed.value.status === "error") end(); // the next page that asks tries again
    else feed.timer = setTimeout(end, LINGER_MS);
  };
}
