// Numbers for the admin Stats tab, worked out in the browser from the reports and the
// visit records (no paid background jobs needed).
import { CATEGORIES, getCategory, getSeverity } from "../constants/categories";
import { isAccurate } from "./reputation";
import { confirmCount } from "./community";
import { lagosHour, lagosWeekday, timeKnown, whenMs } from "./happenedAt";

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

const hourLabel = (h) => `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`;
function median(list) {
  const s = [...list].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : null;
}

export function reportStats(reports, now = Date.now()) {
  const times = reports.map((r) => ms(r.createdAt)).filter(Boolean);
  const count = (fn) => reports.filter(fn).length;
  const happened = reports.map(whenMs).filter(Boolean);
  const hours = reports.filter((r) => timeKnown(r) && whenMs(r) && r.incidentPrecision !== "part").map((r) => lagosHour(whenMs(r)));
  const parts = reports.filter((r) => r.incidentPrecision === "part" && whenMs(r)).map((r) => lagosHour(whenMs(r)));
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
    // When they happened (not when they were reported), in Nigerian time. Times of day only count
    // reports whose time is known; the day and month count them all.
    byTime: TIME_SLOTS.map((s) => ({ ...s, count: [...hours, ...parts].filter((h) => h >= s.from && h < s.to).length })),
    byHour: Array.from({ length: 24 }, (_, h) => ({ t: h, label: hourLabel(h), count: hours.filter((x) => x === h).length })),
    byWeekday: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((label, i) => ({ label, count: happened.filter((t) => lagosWeekday(t) === i).length })),
    byMonth: MONTHS.map((label, i) => ({ label, count: happened.filter((t) => new Date(t + 3600e3).getUTCMonth() === i).length })),
    timed: hours.length + parts.length,
    // Typical delay between it happening and reaching the app, where the time is exact.
    delay: median(reports.filter((r) => r.incidentPrecision === "time").map((r) => ms(r.createdAt) - whenMs(r)).filter((d) => d > 0)),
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
      g = { key, name, ids: new Set(), state: r.area?.state || "", total: 0, accurate: 0, urgent: 0, recent: 0, before: 0, cats: {}, lat: 0, lng: 0, n: 0 };
      groups.set(key, g);
    }
    const t = ms(r.createdAt);
    g.ids.add(r.id);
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

// ---- Period summaries ----
export const RANGES = [
  { value: 7, label: "Last 7 days" },
  { value: 30, label: "Last 30 days" },
  { value: 90, label: "Last 3 months" },
  { value: 365, label: "Last 12 months" },
  { value: 0, label: "All time" },
];

export const inRange = (t, days, now) => !days || (t && now - t < days * DAY);

// Monday-starting weeks, newest first: new users, new members, reports, verified, false.
export function weekly(reports, people, weeks = 12, now = Date.now()) {
  const d = new Date(startOfDay(now));
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // back to Monday
  const rows = Array.from({ length: weeks }, (_, i) => {
    const from = d.getTime() - i * 7 * DAY;
    return { from, to: from + 7 * DAY, newUsers: 0, newMembers: 0, active: 0, reports: 0, accurate: 0, falseCount: 0, guest: 0 };
  });
  const find = (t) => rows.find((w) => t >= w.from && t < w.to);
  for (const p of people) {
    const w = find(p.joined);
    if (w) w.newUsers += 1;
    const m = p.member && find(p.memberSince);
    if (m) m.newMembers += 1;
    const a = find(p.lastSeen);
    if (a) a.active += 1;
  }
  for (const r of reports) {
    const w = find(ms(r.createdAt));
    if (!w) continue;
    w.reports += 1;
    if (isAccurate(r)) w.accurate += 1;
    if (r.status === "false") w.falseCount += 1;
    if (r.reporterKind === "guest") w.guest += 1;
  }
  return rows;
}

// One row per incident type: how many, how trustworthy, how urgent, how fast reviewed.
export function typeBreakdown(reports, delays) {
  return CATEGORIES.map((c) => {
    const list = reports.filter((r) => getCategory(r.typeValue).value === c.value);
    const times = list.map((r) => delays[r.id]).filter((x) => x !== undefined).sort((a, b) => a - b);
    return {
      ...c,
      count: list.length,
      accurate: list.filter(isAccurate).length,
      falseCount: list.filter((r) => r.status === "false").length,
      urgent: list.filter((r) => getSeverity(r.severity).rank >= 3).length,
      confirmed: list.filter((r) => confirmCount(r) > 0).length,
      medianReview: times.length ? times[Math.floor(times.length / 2)] : null,
    };
  }).sort((a, b) => b.count - a.count);
}
