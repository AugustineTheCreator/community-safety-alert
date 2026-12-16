// Everything the admin People and Stats tabs need, loaded in one go, and the per-person
// rows built from it. All of it is read in the browser (no paid background jobs).
import { collection, doc, getDoc, getDocs, query, Timestamp, where } from "firebase/firestore";
import { db } from "../firebase";
import { confirmCount, flagCount } from "./community";
import { effectiveBadge, isAccurate, reporterStats } from "./reputation";

const ms = (ts) => (ts?.toMillis ? ts.toMillis() : 0);

async function all(name) {
  const snap = await getDocs(collection(db, name));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

// Newer records (activity, shares, accounts, daily totals): missing until the latest rules are
// published or the nightly job has run, so a failure just means "nothing yet".
async function safe(promise) {
  try {
    return await promise;
  } catch (err) {
    console.warn("[stats] not available yet:", err?.code || err);
    return null;
  }
}
const docsOf = (snap) => (snap ? snap.docs.map((d) => ({ id: d.id, ...d.data() })) : []);
const SINCE_DAYS = 35;

export async function loadAdminData() {
  const [reports, visits, profiles, members, moderators, suspended, log] = await Promise.all([
    all("incidents"),
    all("visits"),
    all("profiles"),
    all("members"),
    all("moderators"),
    all("suspended"),
    all("adminLog"),
  ]);
  const byId = (list) => Object.fromEntries(list.map((d) => [d.id, d]));
  const since = new Date(Date.now() - SINCE_DAYS * 24 * 3600 * 1000 + 3600 * 1000).toISOString().slice(0, 10);
  const [accounts, daily, nightly, activity, shares] = await Promise.all([
    safe(getDocs(collection(db, "accounts"))),
    safe(getDocs(collection(db, "daily"))),
    safe(getDoc(doc(db, "meta", "nightly"))),
    // Raw daily visits only for recent days; older days come from the nightly totals.
    safe(getDocs(query(collection(db, "activity"), where("day", ">=", since)))),
    safe(getDocs(query(collection(db, "shares"), where("at", ">=", Timestamp.fromMillis(Date.now() - 90 * 24 * 3600 * 1000))))),
  ]);
  return {
    accounts: docsOf(accounts),
    daily: docsOf(daily),
    nightly: nightly?.exists?.() ? nightly.data() : null,
    activity: docsOf(activity),
    shares: docsOf(shares),
    reports,
    visits,
    log,
    profiles: byId(profiles),
    members: byId(members),
    moderators: byId(moderators),
    suspended: byId(suspended),
    at: new Date(),
  };
}

// One row per person who has opened the app, signed up or reported.
export function buildPeople(data, myUid) {
  const visits = Object.fromEntries(data.visits.map((v) => [v.id, v]));
  const auto = Object.fromEntries(reporterStats(data.reports, data.at.getTime()).map((r) => [r.uid, r]));
  const reportsBy = {};
  // News reports belong to the runner, not a person, so they are left out of People.
  for (const r of data.reports) if (r.userId && r.reporterKind !== "news") (reportsBy[r.userId] ||= []).push(r);
  const uids = new Set([...Object.keys(visits), ...Object.keys(data.members), ...Object.keys(reportsBy)]);

  return [...uids].map((uid) => {
    const v = visits[uid] || {};
    const m = data.members[uid];
    const list = (reportsBy[uid] || []).sort((a, b) => ms(b.createdAt) - ms(a.createdAt));
    const member = Boolean(m || v.member || list.some((r) => r.reporterKind === "member"));
    const reporterName = list.find((r) => r.reporterName)?.reporterName;
    const name = m?.name || reporterName || "";
    const profile = data.profiles[uid];
    const a = auto[uid];
    return {
      uid,
      name,
      email: m?.email || "",
      label: name || m?.email || `${member ? "Member" : "Guest"} ${uid.slice(0, 6)}`,
      member,
      isMe: uid === myUid,
      moderator: Boolean(data.moderators[uid]),
      suspended: data.suspended[uid] || null,
      joined: ms(m?.joinedAt) || ms(v.firstSeen) || ms(list[list.length - 1]?.createdAt),
      firstSeen: ms(v.firstSeen),
      memberSince: ms(v.memberSince) || ms(m?.joinedAt),
      lastSeen: ms(v.lastSeen),
      days: v.days || 0,
      reports: list.length,
      verified: list.filter(isAccurate).length,
      falseCount: list.filter((r) => r.status === "false").length,
      hidden: list.filter((r) => r.hidden).length,
      binned: list.filter((r) => r.binnedAt).length,
      confirms: list.reduce((n, r) => n + confirmCount(r), 0),
      flags: list.reduce((n, r) => n + flagCount(r), 0),
      lastReportAt: ms(list[0]?.createdAt),
      guestReports: list.filter((r) => r.reporterKind === "guest"),
      reportList: list,
      autoBadge: a?.badge || "none",
      auto: a || { badge: "none", reports: 0, verified: 0 },
      profile,
      badge: effectiveBadge(a?.badge, profile),
      override: profile?.override || null,
    };
  });
}

// How long it took from each report to the first moderator or admin action on it
// (from the Activity log): { reportId: milliseconds }.
export function reviewDelays(data) {
  const first = {};
  for (const e of data.log) {
    if (!e.reportId || !["status", "hide", "unhide", "edit"].includes(e.action)) continue;
    const t = ms(e.at);
    if (t && (!first[e.reportId] || t < first[e.reportId])) first[e.reportId] = t;
  }
  const out = {};
  for (const r of data.reports) {
    const t = first[r.id];
    const c = ms(r.createdAt);
    if (t && c && t >= c) out[r.id] = t - c;
  }
  return out;
}

export function median(list) {
  if (!list.length) return null;
  const s = [...list].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export function durationText(msValue) {
  if (msValue === null || msValue === undefined) return "–";
  const min = Math.round(msValue / 60000);
  if (min < 60) return `${min} min`;
  const h = min / 60;
  if (h < 48) return `${h.toFixed(h < 10 ? 1 : 0)} h`;
  return `${Math.round(h / 24)} days`;
}

export const dateText = (t) => (t ? new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "–");
