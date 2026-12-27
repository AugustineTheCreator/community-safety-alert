// "Your week": this week's reports in an area next to the week before. Shared by the card on Home and
// the Sunday notification (scripts/news/push.js), so both give the same numbers. No imports.
const HOUR = 3600e3;
const DAY = 24 * HOUR;
const ms = (t) => (t?.toMillis ? t.toMillis() : t instanceof Date ? t.getTime() : typeof t === "number" ? t : 0);
export const WEEK_HOUR = 17; // the notification goes out on Sundays from 5 pm

const lagos = (t) => new Date(t + HOUR);
// The card shows from Sunday noon to the end of Monday.
export function weekCardDay(now) {
  const d = lagos(now);
  if (d.getUTCDay() === 0 && d.getUTCHours() >= 12) return d.toISOString().slice(0, 10);
  if (d.getUTCDay() === 1) return lagos(now - DAY).toISOString().slice(0, 10);
  return null;
}

// reports: already only this area's. Past incidents the news just told about count only when we know
// they happened in the week.
export function weekNumbers(reports, now) {
  const list = reports.filter((r) => !r.hidden && !r.binnedAt && r.status !== "false" && !(r.source?.record && (!ms(r.incidentAt) || r.incidentPrecision === "unknown")));
  const at = (r) => ms(r.incidentAt) || ms(r.createdAt) || now;
  const week = list.filter((r) => at(r) > now - 7 * DAY);
  const before = list.filter((r) => at(r) <= now - 7 * DAY && at(r) > now - 14 * DAY);
  const kinds = {};
  for (const r of week) kinds[r.typeValue || "other"] = (kinds[r.typeValue || "other"] || 0) + 1;
  return {
    total: week.length,
    urgent: week.filter((r) => ["high", "critical"].includes(r.severity)).length,
    before: before.length,
    kinds: Object.entries(kinds).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([value, count]) => ({ value, count })),
  };
}
