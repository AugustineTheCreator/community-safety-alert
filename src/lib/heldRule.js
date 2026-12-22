// Kidnappings and missing people can take weeks. From the news's numbers: are people still held
// (or missing), and for how long? Plain functions with no imports, shared by the app and the
// runner on GitHub Actions (scripts/news).
//   first 3 days   urgent, like any other live report
//   after that     "Still held": stays on the map with a calmer marker, out of the urgent alerts,
//                  and keeps taking news about it (they were freed, 2 more escaped…)
//   it ends        when the news or an admin says so, or after 90 days without any news
//                  (30 when the news never said how many were taken)
const HOUR = 3600e3;
export const HELD = { freshHours: 72, quietDays: 90, unknownDays: 30 };

const ms = (t) => (t?.toMillis ? t.toMillis() : t instanceof Date ? t.getTime() : typeof t === "number" ? t : 0);

// { n: people still held (null = not said), word: "held" | "missing", since } or null.
export function heldCase(r) {
  if (!r || r.typeValue !== "kidnapping" || r.reporterKind !== "news") return null;
  const c = r.source?.casualties || {};
  const taken = Number(c.abducted) || Number(c.missing) || 0;
  const back = (Number(c.rescued) || 0) + (Number(c.released) || 0) + (Number(c.escaped) || 0);
  const n = taken ? Math.max(0, taken - back) : null;
  if (n === 0 || (n === null && back)) return null;
  const known = r.incidentPrecision && r.incidentPrecision !== "unknown";
  return { n, word: !Number(c.abducted) && Number(c.missing) ? "missing" : "held", since: (known && ms(r.incidentAt)) || ms(r.createdAt) || r.createdMs || 0 };
}

const open = (r) => r.status !== "resolved" && r.status !== "false" && !r.binnedAt && !r.endedAt;

// Open for more than three days with people still held: { n, word, since, day } or null.
export function stillHeld(r, now = Date.now()) {
  const h = heldCase(r);
  if (!h || !open(r) || !h.since || now - h.since < HELD.freshHours * HOUR) return null;
  return { ...h, day: Math.floor((now - h.since) / (24 * HOUR)) + 1 };
}

// How long it may go without news before the auto-close rule ends it, in hours.
export function heldQuietHours(r) {
  const h = heldCase(r);
  return h ? (h.n === null ? HELD.unknownDays : HELD.quietDays) * 24 : 0;
}
