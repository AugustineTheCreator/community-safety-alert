// "Check a place": what was reported somewhere over a long time, for people deciding where to live. It
// counts; it never scores or ranks places, because fewer reports can simply mean fewer reporters.
const DAY = 864e5;
const HOUR = 3600e3;
const month = (t) => new Date(t + HOUR).toISOString().slice(0, 7); // Nigeria's month
export const PLACE_DAYS = 365;
export const GROUPS = [
  { id: "people", title: "Crime and attacks", kinds: ["crime", "violence", "kidnapping"] },
  { id: "road", title: "Road accidents", kinds: ["accident"] },
  { id: "nature", title: "Fires, floods and hazards", kinds: ["fire", "disaster", "hazard"] },
];

// rows of feed/history (scripts/nightly/history.js) → reports as the rest of the app knows them
export const fromRow = ([id, typeValue, severity, day, lat, lng, text]) => ({ id, typeValue, severity, at: day * DAY + 12 * HOUR, coords: lat && lng ? { lat, lng } : null, location: text });

// reports: everything in the place, each with `at`. since: when the app began keeping records.
export function summarizePlace(reports, { now, since }) {
  const list = reports.filter((r) => r.at > now - PLACE_DAYS * DAY && r.at <= now + DAY).sort((a, b) => b.at - a.at);
  const kinds = {};
  for (const r of list) kinds[r.typeValue] = (kinds[r.typeValue] || 0) + 1;
  // One bar a month, from the first month the app was running (at most 12).
  const months = [];
  const d = new Date(now + HOUR);
  for (let i = 0; i < 12; i++) {
    const key = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)).toISOString().slice(0, 7);
    if (key < month(since)) break;
    months.unshift({ key, count: 0 });
  }
  for (const r of list) {
    const m = months.find((x) => x.key === month(r.at));
    if (m) m.count += 1;
  }
  const urgent = list.filter((r) => ["high", "critical"].includes(r.severity));
  return {
    total: list.length,
    urgent: urgent.length,
    groups: GROUPS.map((g) => ({ ...g, count: g.kinds.reduce((n, k) => n + (kinds[k] || 0), 0) })),
    kinds: Object.entries(kinds).map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count),
    months,
    latest: urgent.slice(0, 5),
    // Under six months of records, or very few reports: said plainly on the page.
    early: now - since < 180 * DAY,
    few: list.length < 5,
  };
}
