// Areas the person watches for alerts (also saved to their account when signed in, see
// cloudPrefs.js), and when they last opened Alerts (also synced, so a badge read on one phone
// clears on the others).
import { readJson } from "./storage";
import { savePref } from "./cloudPrefs";

const WATCH_KEY = "csa.watch.v1";
const SEEN_KEY = "csa.alertsSeen.v1";
export const MAX_WATCHED = 4;

// [{ id, name, label, lat, lng, radiusKm, keys, kind }]
export function getWatched() {
  const list = readJson(WATCH_KEY, null);
  return Array.isArray(list) ? list.filter((a) => Number.isFinite(a?.lat) && Number.isFinite(a?.lng)) : null;
}
export const saveWatched = (list) => savePref("watched", list.slice(0, MAX_WATCHED));

// { at, ids }: when Alerts was last opened and which items were on screen then.
export function getAlertsSeen() {
  const v = readJson(SEEN_KEY, null);
  return v && Array.isArray(v.ids) ? v : { at: 0, ids: [] };
}
export function markAlertsSeen(ids) {
  const seen = { at: Date.now(), ids: ids.slice(0, 200) };
  savePref("alertsSeen", seen);
  return seen;
}
