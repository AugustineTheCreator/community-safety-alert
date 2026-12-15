// Areas the person watches for alerts, and when they last opened Alerts. Saved on this phone.
import { readJson, writeJson } from "./storage";

const WATCH_KEY = "csa.watch.v1";
const SEEN_KEY = "csa.alertsSeen.v1";
export const MAX_WATCHED = 4;

// [{ id, name, label, lat, lng, radiusKm, keys, kind }]
export function getWatched() {
  const list = readJson(WATCH_KEY, null);
  return Array.isArray(list) ? list.filter((a) => Number.isFinite(a?.lat) && Number.isFinite(a?.lng)) : null;
}
export const saveWatched = (list) => writeJson(WATCH_KEY, list.slice(0, MAX_WATCHED));

// { at, ids }: when Alerts was last opened and which items were on screen then.
export function getAlertsSeen() {
  const v = readJson(SEEN_KEY, null);
  return v && Array.isArray(v.ids) ? v : { at: 0, ids: [] };
}
export function markAlertsSeen(ids) {
  const seen = { at: Date.now(), ids: ids.slice(0, 200) };
  writeJson(SEEN_KEY, seen);
  return seen;
}
