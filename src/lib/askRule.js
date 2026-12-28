// "Can you confirm this?": who is asked about a report somebody just made. Used by the app (Home and the
// report page) and by the news runner (phone notifications). Only for reports people make: news has its
// own checks. An answer needs a member's account, and one given from far away isn't counted.
import { distanceKm } from "./distance.js";

export const ASK = { km: 3, hours: 3, farKm: 5 };
const ms = (t) => (t?.toMillis ? t.toMillis() : typeof t === "number" ? t : 0);
const point = (c) => c && Number.isFinite(c.lat) && Number.isFinite(c.lng);

export const askable = (r, now = Date.now()) =>
  Boolean(r) && r.reporterKind !== "news" && r.status === "unverified" && !r.hidden && !r.binnedAt && !r.endedAt && point(r.coords) && now - (r.createdMs || ms(r.createdAt)) < ASK.hours * 3600e3;

// at: a place the person watches or stands at (a road isn't one).
export const closeBy = (r, at) => Boolean(at) && at.kind !== "road" && point(at) && point(r.coords) && distanceKm(at, r.coords) <= ASK.km;

// fix: { lat, lng, accuracy in metres }. How far away they are when that's clearly too far to see it, else 0.
export function tooFar(r, fix) {
  if (!point(fix) || !point(r.coords)) return 0;
  const km = distanceKm(fix, r.coords) - (fix.accuracy || 0) / 1000;
  return km > ASK.farKm ? km : 0;
}
