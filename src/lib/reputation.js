// Reporter reputation, worked out from what moderators and the news showed about each report.
//   Top reporter this month: most reports verified this calendar month (at least 2).
//   Trusted reporter: at least 5 reports, at least 3 verified, none marked false.
// Badges are saved to profiles/{uid} when an admin presses "Refresh stats".
import { doc, getDoc, serverTimestamp, writeBatch } from "firebase/firestore";
import { db } from "../firebase";
import { confirmCount, flagCount } from "./community";

export const TRUSTED_MIN_REPORTS = 5;
export const TRUSTED_MIN_VERIFIED = 3;
export const TOP_MIN_VERIFIED = 2;

export const BADGES = {
  top: { label: "Top reporter this month", short: "Top reporter", className: "bg-violet-100 text-violet-800" },
  trusted: { label: "Trusted reporter", short: "Trusted reporter", className: "bg-blue-100 text-blue-800" },
};

const ms = (ts) => (ts?.toMillis ? ts.toMillis() : 0);
// Verified or resolved = moderators accepted that it really happened.
export const isAccurate = (r) => r.status === "verified" || r.status === "resolved";
// What earns a badge is stricter, because a trusted reporter's word helps verify reports: verified by
// a moderator or against the news, or resolved by a person. Members' confirmations alone don't
// count (friends could confirm each other), and neither do reports that just closed with age.
const BADGE_PROOF = ["outlets", "news"];
export function earnsBadge(r) {
  const auto = r.autoVerify?.on === true;
  if (auto && !(r.autoVerify.proof || []).some((p) => BADGE_PROOF.includes(p.kind))) return false;
  if (r.status === "verified") return true;
  return r.status === "resolved" && (!r.autoClosedAt || Boolean(r.wasVerified));
}

// One row per member who has reported (guests are left out).
export function reporterStats(reports, now = Date.now()) {
  const monthStart = new Date(now);
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const byUser = new Map();
  for (const r of reports) {
    if (!r.userId || r.reporterKind === "guest" || r.reporterKind === "news") continue;
    let s = byUser.get(r.userId);
    if (!s) {
      s = { uid: r.userId, name: "", nameAt: 0, reports: 0, verified: 0, falseCount: 0, confirms: 0, flags: 0, monthVerified: 0, lastAt: 0 };
      byUser.set(r.userId, s);
    }
    const t = ms(r.createdAt);
    s.reports += 1;
    if (earnsBadge(r)) {
      s.verified += 1;
      if (t >= monthStart.getTime()) s.monthVerified += 1;
    }
    if (r.status === "false") s.falseCount += 1;
    s.confirms += confirmCount(r);
    s.flags += flagCount(r);
    s.lastAt = Math.max(s.lastAt, t);
    if (r.reporterName && t >= s.nameAt) {
      s.name = r.reporterName;
      s.nameAt = t;
    }
  }
  const rows = [...byUser.values()];
  const topScore = Math.max(0, ...rows.map((s) => s.monthVerified));
  for (const s of rows) {
    if (!s.name) s.name = `Member ${s.uid.slice(0, 6)}`;
    s.badge =
      topScore >= TOP_MIN_VERIFIED && s.monthVerified === topScore
        ? "top"
        : s.reports >= TRUSTED_MIN_REPORTS && s.verified >= TRUSTED_MIN_VERIFIED && s.falseCount === 0
          ? "trusted"
          : "none";
  }
  return rows.sort((a, b) => b.verified - a.verified || b.reports - a.reports || a.falseCount - b.falseCount);
}

// The badge a person should have: an admin's override wins over the automatic one.
export const effectiveBadge = (auto, profile) => profile?.override || auto || "none";

// Saves changed badges. `existing` is { uid: profileData } from profiles/.
// Admin overrides are kept as they are. Returns how many profiles were written.
export async function saveBadges(rows, existing) {
  const writes = [];
  const seen = new Set();
  const keepOverride = (old) =>
    old?.override
      ? { override: old.override, overrideReason: old.overrideReason || "", overrideBy: old.overrideBy || "", overrideAt: old.overrideAt || null }
      : {};
  for (const s of rows) {
    seen.add(s.uid);
    const old = existing[s.uid];
    const badge = effectiveBadge(s.badge, old);
    // No profile yet and no badge: nothing to save.
    if (!old ? badge !== "none" : old.badge !== badge || old.reports !== s.reports || old.verified !== s.verified) {
      writes.push([s.uid, { badge, reports: s.reports, verified: s.verified, ...keepOverride(old) }]);
    }
  }
  // People who no longer have reports (all deleted) lose an automatic badge.
  for (const [uid, old] of Object.entries(existing)) {
    if (!seen.has(uid) && !old.override && old.badge !== "none") writes.push([uid, { badge: "none", reports: 0, verified: 0 }]);
  }
  for (let i = 0; i < writes.length; i += 400) {
    const batch = writeBatch(db);
    for (const [uid, d] of writes.slice(i, i + 400)) batch.set(doc(db, "profiles", uid), { ...d, updatedAt: serverTimestamp() });
    await batch.commit();
  }
  return writes.length;
}

// A person's saved badge (cached for this visit). null = none or not loaded.
const cache = new Map();
export const forgetProfile = (uid) => cache.delete(uid);
export function loadProfile(uid) {
  if (!uid) return Promise.resolve(null);
  if (!cache.has(uid)) {
    cache.set(
      uid,
      getDoc(doc(db, "profiles", uid))
        .then((snap) => (snap.exists() ? snap.data() : null))
        .catch(() => null)
    );
  }
  return cache.get(uid);
}
