// One shared, live list of reports for the whole app. Every page that needs "the last 7 days" gets the
// same one, because each separate list counts against the database's free daily reads.
//  - a shorter time is cut from a longer list that's already open
//  - the start is rounded to the day, so a list opened again soon after isn't read from zero
//  - a list stays open two minutes after the last page leaves it, so moving between tabs is free
import { collection, onSnapshot, query, Timestamp, where } from "firebase/firestore";
import { db } from "../firebase";
import { sortNewestFirst } from "./reports";

const DAY = 24 * 60 * 60 * 1000;
const LINGER_MS = 2 * 60 * 1000;
const ALL = Infinity;
export const SHARED_DAYS = 7; // anything shorter uses this one
const feeds = new Map(); // days (or "held") → { value, subs, stop, timer }

const toDocs = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) }));
const createdMs = (r) => (r.createdAt?.toMillis ? r.createdAt.toMillis() : Date.now());
const base = () => collection(db, "incidents");
const visible = () => where("hidden", "==", false);

function open(key) {
  const feed = { value: { reports: [], status: "loading" }, subs: new Set(), stop: () => {}, timer: null };
  const set = (value) => {
    feed.value = value;
    feed.subs.forEach((fn) => fn(value));
  };
  if (key === "held") {
    feed.stop = onSnapshot(
      query(base(), visible(), where("stillHeld", "==", true)),
      (snap) => set({ reports: toDocs(snap), status: "ready" }),
      (err) => console.warn("Still-held listener error:", err?.code || err)
    );
  } else {
    const listen = (q, isFallback) => {
      feed.stop = onSnapshot(
        q,
        (snap) => set({ reports: sortNewestFirst(toDocs(snap)), status: "ready" }),
        (err) => {
          // The index is missing: all visible reports, cut to the right days below.
          if (!isFallback && err.code === "failed-precondition") return listen(query(base(), visible()), true);
          console.error("Reports listener error:", err);
          set({ ...feed.value, status: "error" });
          feeds.delete(key); // so the next page that asks tries again
        }
      );
    };
    if (key === ALL) listen(query(base(), visible()), true);
    else listen(query(base(), visible(), where("createdAt", ">=", Timestamp.fromMillis(Math.floor((Date.now() - key * DAY) / DAY) * DAY))), false);
  }
  return feed;
}

function follow(key, fn) {
  if (!feeds.has(key)) feeds.set(key, open(key));
  const feed = feeds.get(key);
  clearTimeout(feed.timer);
  feed.subs.add(fn);
  fn(feed.value);
  return () => {
    feed.subs.delete(fn);
    if (feed.subs.size) return;
    feed.timer = setTimeout(() => {
      feed.stop();
      if (feeds.get(key) === feed) feeds.delete(key);
    }, LINGER_MS);
  };
}

// days null = all time. Calls fn({ reports, status }) now and on every change.
export function followReports(days, fn) {
  const want = days || ALL;
  const longer = [...feeds].filter(([k, f]) => typeof k === "number" && k >= want && f.value.status === "ready").map(([k]) => k);
  const key = longer.length ? Math.min(...longer) : Math.max(want, SHARED_DAYS);
  const cutoff = days ? Date.now() - days * DAY : 0;
  return follow(key, ({ reports, status }) => fn({ reports: cutoff ? reports.filter((r) => createdMs(r) >= cutoff) : reports, status }));
}
export const followHeld = (fn) => follow("held", ({ reports }) => fn(reports));
