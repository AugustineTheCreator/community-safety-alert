// feed/history: every public report of the last 12 months in one small document, for "Check a place"
// (src/pages/PlacePage.jsx). Made by the nightly job from the same reads as the backup, so it costs nothing
// more, and the app reads it with a single read.
import { gzipSync } from "node:zlib";
import { whenMs } from "../../src/lib/happenedAt.js";

const DAY = 864e5;
export const HISTORY_DAYS = 365;
const MAX_BYTES = 950e3;

export const isPublic = (r) => r.hidden === false && !r.binnedAt && !r.mergedInto && r.status !== "false";

// One line per report: [id, kind, severity, day it happened, lat, lng, place in words]
export function buildHistory(incidents, now) {
  const made = incidents.map((x) => x.data.createdAt?.toMillis?.() || 0).filter(Boolean);
  const rows = incidents
    .filter((x) => isPublic(x.data))
    .map(({ id, data: r }) => {
      const c = r.coords || {};
      const text = [...new Set([r.locationName, r.location].filter(Boolean))].join(" · ").slice(0, 160);
      return [id, r.typeValue, r.severity || "medium", Math.floor(whenMs(r) / DAY), Math.round(c.lat * 1000) / 1000 || null, Math.round(c.lng * 1000) / 1000 || null, text];
    })
    .filter((x) => x[3] > now / DAY - HISTORY_DAYS && x[3] <= now / DAY)
    .sort((a, b) => b[3] - a[3]);
  let list = rows;
  let data = gzipSync(JSON.stringify(list));
  while (data.length > MAX_BYTES) {
    list = list.slice(0, Math.floor(list.length * 0.85));
    data = gzipSync(JSON.stringify(list));
  }
  return { n: list.length, since: made.length ? Math.min(...made) : now, data };
}

export async function historyOnce({ db, Timestamp, incidents, now = Date.now(), log = console.log }) {
  const h = buildHistory(incidents, now);
  await db.doc("feed/history").set({ version: 1, at: Timestamp.fromMillis(now), since: Timestamp.fromMillis(h.since), n: h.n, data: h.data });
  log(`Place history: ${h.n} reports, ${Math.round(h.data.length / 1024)} KB.`);
  return h;
}
