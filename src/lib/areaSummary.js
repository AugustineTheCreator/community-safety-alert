// Area summary: how this week compares with a usual week, what happens most and when, and the
// spots with the most reports. Worked out in the browser from the area's last 8 weeks.
import { getSeverity } from "../constants/categories";
import { timeKnown, whenMs } from "./happenedAt";

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
export const WEEKS = 8;

export const when = whenMs;
// Nigeria is UTC+1 all year.
const lagos = (t) => new Date(t + HOUR);

export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const TIMES = [
  { id: "night", label: "Night", hours: "12 am – 6 am", from: 0, to: 6 },
  { id: "morning", label: "Morning", hours: "6 am – 12 pm", from: 6, to: 12 },
  { id: "afternoon", label: "Afternoon", hours: "12 pm – 6 pm", from: 12, to: 18 },
  { id: "evening", label: "Evening", hours: "6 pm – 12 am", from: 18, to: 24 },
];
export const LEVELS = {
  calm: { label: "Calm", tone: "green", text: "Fewer reports than usual this week." },
  usual: { label: "As usual", tone: "blue", text: "About as many reports as a usual week." },
  busy: { label: "Busier than usual", tone: "orange", text: "More reports than a usual week. Take extra care." },
  quiet: { label: "Quiet", tone: "green", text: "No reports this week." },
  new: { label: "Not enough data yet", tone: "slate", text: "There aren't enough reports here yet to compare weeks." },
};

const isUrgent = (r) => getSeverity(r.severity).rank >= 3;

// Group reports within about 400 m of each other; name each spot after its most common place.
export function hotspots(reports, max = 6) {
  const cells = new Map();
  for (const r of reports) {
    const c = r.coords;
    if (!c || !Number.isFinite(c.lat) || !Number.isFinite(c.lng)) continue;
    // News reports placed at a whole town or state aren't a "spot".
    if (r.reporterKind === "news" && r.source?.precision !== "hood") continue;
    const key = `${Math.round(c.lat / 0.004)}|${Math.round(c.lng / 0.004)}`;
    const cell = cells.get(key) || { n: 0, urgent: 0, lat: 0, lng: 0, names: {}, types: {} };
    cell.n += 1;
    if (isUrgent(r)) cell.urgent += 1;
    cell.lat += c.lat;
    cell.lng += c.lng;
    const name = r.locationName || r.location || "";
    if (name) cell.names[name] = (cell.names[name] || 0) + 1;
    cell.types[r.typeValue] = (cell.types[r.typeValue] || 0) + 1;
    cells.set(key, cell);
  }
  return [...cells.values()]
    .filter((c) => c.n >= 2)
    .map((c) => ({
      count: c.n,
      urgent: c.urgent,
      lat: c.lat / c.n,
      lng: c.lng / c.n,
      name: Object.entries(c.names).sort((a, b) => b[1] - a[1])[0]?.[0] || "Unnamed spot",
      topType: Object.entries(c.types).sort((a, b) => b[1] - a[1])[0]?.[0] || "other",
    }))
    .sort((a, b) => b.count - a.count || b.urgent - a.urgent)
    .slice(0, max);
}

// reports: the area's reports from the last WEEKS weeks (not false, not binned).
export function summarize(reports, now = Date.now()) {
  const list = reports.filter((r) => r.status !== "false" && !r.binnedAt && when(r) > now - WEEKS * 7 * DAY);
  const week = list.filter((r) => when(r) > now - 7 * DAY);
  const before = list.filter((r) => when(r) <= now - 7 * DAY);
  // Weeks of history we actually have (a new area or new app: fewer than 7).
  const oldest = before.length ? Math.min(...before.map(when)) : now;
  const histWeeks = Math.min(WEEKS - 1, Math.max(0, Math.floor((now - 7 * DAY - oldest) / (7 * DAY)) + 1));
  const usual = histWeeks ? before.length / histWeeks : null;

  let level;
  if (!week.length) level = "quiet";
  else if (usual === null || (histWeeks < 2 && list.length < 6)) level = "new";
  else if (week.length >= Math.max(3, usual * 1.5)) level = "busy";
  else if (week.length <= usual * 0.6) level = "calm";
  else level = "usual";

  const types = {};
  for (const r of list) types[r.typeValue] = (types[r.typeValue] || 0) + 1;
  const byDay = DAYS.map(() => 0);
  const byTime = TIMES.map(() => 0);
  for (const r of list) {
    const d = lagos(when(r));
    byDay[(d.getUTCDay() + 6) % 7] += 1;
    // News that doesn't say what time it happened doesn't count towards the times of day.
    if (!timeKnown(r)) continue;
    const h = d.getUTCHours();
    byTime[TIMES.findIndex((x) => h >= x.from && h < x.to)] += 1;
  }
  const peakDay = list.length >= 5 ? byDay.indexOf(Math.max(...byDay)) : -1;
  const peakTime = list.length >= 5 ? byTime.indexOf(Math.max(...byTime)) : -1;

  return {
    total: list.length,
    week: week.length,
    weekUrgent: week.filter(isUrgent).length,
    usual: usual === null ? null : Math.round(usual * 10) / 10,
    level,
    types: Object.entries(types)
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count),
    byDay,
    byTime,
    peakDay,
    peakTime,
    hotspots: hotspots(list),
    latestUrgent: week.filter(isUrgent).sort((a, b) => when(b) - when(a))[0] || null,
  };
}
