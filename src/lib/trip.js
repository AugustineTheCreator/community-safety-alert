// "I'm travelling": a road someone is on until they arrive. It's one of their watched areas with
// trip: when it ends, so High and Critical reports on it reach them, it follows them to their other
// phones, and it goes away by itself. keep: they were already watching that road, so it stays.
import { MAX_WATCHED } from "./watch";
import { ROADS, areaFromRoad } from "./roadRule";

export const tripOf = (watched, now = Date.now()) => (watched || []).find((w) => Number(w.trip) > now) || null;
export const roadTaken = (watched, roadId) => (watched || []).some((w) => w.road === roadId);
export const canTravel = (watched, roadId) => roadTaken(watched, roadId) || (watched || []).filter((w) => !w.trip).length < MAX_WATCHED;

export function startTrip(watched, roadId, until) {
  const list = endTrip(watched);
  const at = list.findIndex((w) => w.road === roadId);
  if (at >= 0) return list.map((w, i) => (i === at ? { ...w, trip: until, keep: true } : w));
  const road = ROADS.find((r) => r.id === roadId);
  return [...list, { ...areaFromRoad(road), id: `trip-${Date.now()}`, name: road.name, trip: until }];
}
export const endTrip = (watched) =>
  (watched || [])
    .filter((w) => !w.trip || w.keep)
    .map((w) => {
      if (!w.trip) return w;
      const rest = { ...w };
      delete rest.trip;
      delete rest.keep;
      return rest;
    });
// Trips whose time is up.
export const dropOldTrips = (watched, now = Date.now()) => ((watched || []).some((w) => w.trip && w.trip <= now) ? endTrip(watched) : null);

// "Today" ends at midnight tonight plus a few hours: people arrive late.
export function untilFor(days, now = Date.now()) {
  const d = new Date(now);
  d.setHours(24 * days + 27, 0, 0, 0);
  return d.getTime();
}
