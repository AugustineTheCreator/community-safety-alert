// Numbers for the admin Stats tab, worked out in the browser from the reports and the
// visit records (no paid background jobs needed).
import { CATEGORIES, getCategory, getSeverity } from "../constants/categories";
import { isAccurate } from "./reputation";
import { confirmCount } from "./community";

export const DAY = 24 * 60 * 60 * 1000;
const ms = (ts) => (ts?.toMillis ? ts.toMillis() : 0);
const startOfDay = (t) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

// Counts per day for the last `days` days (oldest first), with short labels.
export function perDay(times, days = 30, now = Date.now()) {
  const today = startOfDay(now);
  const out = Array.from({ length: days }, (_, i) => {
    const t = today - (days - 1 - i) * DAY;
    return { t, label: new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" }), count: 0 };
  });
  for (const t of times) {
    const i = days - 1 - Math.round((today - startOfDay(t)) / DAY);
    if (i >= 0 && i < days) out[i].count += 1;
  }
  return out;
}

export function userStats(visits, now = Date.now()) {
  const within = (t, d) => t && now - t < d * DAY;
  const v = visits.map((x) => ({ first: ms(x.firstSeen), last: ms(x.lastSeen), days: x.days || 1, member: !!x.member, since: ms(x.memberSince) }));
  const members = v.filter((x) => x.member);
  return {
    total: v.length,
    members: members.length,
    guests: v.length - members.length,
    newWeek: v.filter((x) => within(x.first, 7)).length,
    newMonth: v.filter((x) => within(x.first, 30)).length,
    activeDay: v.filter((x) => within(x.last, 1)).length,
    activeWeek: v.filter((x) => within(x.last, 7)).length,
    activeMonth: v.filter((x) => within(x.last, 30)).length,
    returning: v.filter((x) => x.days >= 2).length,
    // Started as a guest, signed up later.
    converted: members.filter((x) => x.since && x.since - x.first > 60 * 1000).length,
    newPerDay: perDay(v.map((x) => x.first).filter(Boolean), 30, now),
  };
}

const TIME_SLOTS = [
  { label: "Night", hint: "12am–6am", from: 0, to: 6 },
  { label: "Morning", hint: "6am–12pm", from: 6, to: 12 },
  { label: "Afternoon", hint: "12pm–6pm", from: 12, to: 18 },
  { label: "Evening", hint: "6pm–12am", from: 18, to: 24 },
];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function reportStats(reports, now = Date.now()) {
  const times = reports.map((r) => ms(r.createdAt)).filter(Boolean);
  const count = (fn) => reports.filter(fn).length;
  return {
    total: reports.length,
    week: times.filter((t) => now - t < 7 * DAY).length,
    month: times.filter((t) => now - t < 30 * DAY).length,
    accurate: count(isAccurate),
    falseCount: count((r) => r.status === "false"),
    waiting: count((r) => !r.status || r.status === "unverified"),
    confirmed: count((r) => confirmCount(r) > 0),
    guest: count((r) => r.reporterKind === "guest"),
    perDay: perDay(times, 30, now),
    byCategory: CATEGORIES.map((c) => ({ ...c, count: count((r) => getCategory(r.typeValue).value === c.value) })).sort((a, b) => b.count - a.count),
    byTime: TIME_SLOTS.map((s) => ({ ...s, count: times.filter((t) => { const h = new Date(t).getHours(); return h >= s.from && h < s.to; }).length })),
    byMonth: MONTHS.map((label, i) => ({ label, count: times.filter((t) => new Date(t).getMonth() === i).length })),
  };
}

// ---- Areas ----
export const AREA_LEVELS = [
  { value: "hood", label: "Neighbourhood" },
  { value: "lga", label: "LGA / city" },
  { value: "state", label: "State" },
];

// Older reports have no saved area: use the last part of their place name
// ("Allen Avenue, Ikeja" → "Ikeja"), or the map square if there is no name.
function areaName(r, level) {
  const a = r.area || {};
  if (level === "state") return a.state || null;
  if (level === "lga") return a.lga || null;
  if (a.hood || a.lga) return a.hood || a.lga;
  const parts = (r.locationName || "").split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length) return parts[parts.length - 1];
  if (r.coords) return `Near ${r.coords.lat.toFixed(2)}, ${r.coords.lng.toFixed(2)}`;
  return null;
}

// reports: already limited to the chosen period. trendDays: window for "this vs before".
export function areaStats(reports, level = "hood", now = Date.now(), trendDays = 30) {
  const groups = new Map();
  let untagged = 0;
  for (const r of reports) {
    const name = areaName(r, level);
    if (!name) {
      untagged += 1;
      continue;
    }
    const key = name.toLowerCase();
    let g = groups.get(key);
    if (!g) {
      g = { key, name, state: r.area?.state || "", total: 0, accurate: 0, urgent: 0, recent: 0, before: 0, cats: {}, lat: 0, lng: 0, n: 0 };
      groups.set(key, g);
    }
    const t = ms(r.createdAt);
    g.total += 1;
    if (isAccurate(r)) g.accurate += 1;
    if (getSeverity(r.severity).rank >= 3) g.urgent += 1;
    if (now - t < trendDays * DAY) g.recent += 1;
    else if (now - t < 2 * trendDays * DAY) g.before += 1;
    const c = getCategory(r.typeValue).value;
    g.cats[c] = (g.cats[c] || 0) + 1;
    if (!g.state && r.area?.state) g.state = r.area.state;
    if (r.coords) {
      g.lat += r.coords.lat;
      g.lng += r.coords.lng;
      g.n += 1;
    }
  }
  const rows = [...groups.values()].map((g) => {
    const top = Object.entries(g.cats).sort((a, b) => b[1] - a[1])[0];
    return {
      ...g,
      topCategory: top ? getCategory(top[0]) : null,
      topShare: top ? top[1] / g.total : 0,
      trend: g.recent > g.before ? "up" : g.recent < g.before ? "down" : "same",
      center: g.n ? { lat: g.lat / g.n, lng: g.lng / g.n } : null,
    };
  });
  return { rows: rows.sort((a, b) => b.total - a.total), untagged };
}
