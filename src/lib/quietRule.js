// Quiet hours for phone notifications, in Nigerian time. Shared by the app and the sender
// (scripts/news/push.js); no imports. { on, from, to }: hours 0–23, e.g. 22 → 6 is 10 pm to 6 am.
const HOUR = 3600e3;
export const QUIET_DEFAULT = { on: false, from: 22, to: 6 };
const hour = (h) => Number.isInteger(h) && h >= 0 && h <= 23;

export function cleanQuiet(q) {
  if (!q || !hour(q.from) || !hour(q.to)) return { ...QUIET_DEFAULT };
  return { on: q.on === true && q.from !== q.to, from: q.from, to: q.to };
}
export function inQuiet(q, t) {
  const c = cleanQuiet(q);
  if (!c.on) return false;
  const h = new Date(t + HOUR).getUTCHours();
  return c.from < c.to ? h >= c.from && h < c.to : h >= c.from || h < c.to;
}
// When the quiet time that t falls in started.
export function quietStart(q, t) {
  const c = cleanQuiet(q);
  const d = new Date(t + HOUR);
  const start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), c.from) - HOUR;
  return start > t ? start - 24 * HOUR : start;
}
// Comes through anyway: critical, and placed in a town or neighbourhood, not just "somewhere in the state".
export const breaksQuiet = (r) => r.severity === "critical" && !(r.reporterKind === "news" && !["hood", "town"].includes(r.source?.precision));
export const hourLabel = (h) => `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`;
