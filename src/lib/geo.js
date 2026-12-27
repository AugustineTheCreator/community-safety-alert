// Distance helpers for "Near me".
import { tr } from "../i18n";
import { distanceKm } from "./distance";

// Great-circle distance between two {lat, lng} points, in kilometres.
// Plain distance maths lives in distance.js so the news runner (Node) can use it too.
export { distanceKm } from "./distance";

// "350 m away", "2.4 km away"; { bare: true } leaves out "away".
export function formatDistance(km, { bare = false } = {}) {
  const d = km < 1 ? `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m` : km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`;
  return bare ? d : tr("{0} away", d);
}

export const RADII = [
  { value: "any", label: "Any distance", km: null },
  { value: "1", label: "Within 1 km", km: 1 },
  { value: "5", label: "Within 5 km", km: 5 },
  { value: "10", label: "Within 10 km", km: 10 },
  { value: "25", label: "Within 25 km", km: 25 },
];

// Finding the person. Phones are slow and moody about location (GPS indoors, location just
// switched on, network location off), so instead of one try after another we ask two ways at
// once and take whatever arrives first:
//   - a quick, rough answer (Wi-Fi / mobile network, or a recent fix the phone already has)
//   - a precise GPS answer, kept watching so the pin gets better as the fix improves
// The best fix is remembered on this phone, so a slow day can fall back to "where you were a few
// minutes ago".
export const LOCATION_DENIED =
  "Location is blocked for this site. Tap the icon to the left of the address bar, choose Permissions (or Site settings), and allow Location. Then try again.";
export const LOCATION_OFF =
  "Your phone couldn't find where you are. Check that Location is turned on (swipe down from the top of the screen and tap Location), then try again.";
export const LOCATION_SLOW = "Finding your location took too long. Try again near a window or with Wi-Fi on.";

// A fix this rough (in metres) is a guess, usually from the internet connection rather than GPS
// or Wi-Fi (laptops, or a phone with location set to low accuracy). It can point to another city
// (an internet provider's office in Lagos for someone in Benin City), so it's never used as "you".
export const ROUGH_M = 5000;
// For a report the place matters more. Phones that only share an approximate location (iPhone: "Precise
// Location" off; Android: "approximate") give the same middle point to everyone nearby, 1 km or more off.
//   up to EXACT_M: a street can be named · up to PIN_M: a pin with a circle, and only the area is named ·
//   above that: not used at all
export const EXACT_M = 150;
export const PIN_M = 1000;
export const LOCATION_ROUGH =
  "Your device could only make a rough guess of where you are (often from your internet connection, which can point to another city), so we didn't use it.";

const LAST_KEY = "csa.lastFix.v1";

export function lastFix(maxAgeMs = 30 * 60 * 1000, withinM = ROUGH_M) {
  try {
    const f = JSON.parse(localStorage.getItem(LAST_KEY) || "null");
    if (f && Number.isFinite(f.lat) && Number.isFinite(f.lng) && !(f.accuracy > withinM) && Date.now() - f.at <= maxAgeMs) return f;
  } catch {
    /* no storage */
  }
  return null;
}
function remember(fix) {
  if (!(fix.accuracy <= ROUGH_M)) return;
  try {
    localStorage.setItem(LAST_KEY, JSON.stringify({ lat: fix.lat, lng: fix.lng, accuracy: fix.accuracy, at: Date.now() }));
  } catch {
    /* no storage */
  }
}

async function permissionState() {
  try {
    return (await navigator.permissions?.query({ name: "geolocation" }))?.state || "prompt";
  } catch {
    return "prompt";
  }
}

// Streams fixes as they get better. onFix({ lat, lng, accuracy }) runs for the first fix and for
// each clearly better one; onFail(message) only if nothing at all arrived in maxMs (or location is
// blocked). Stops by itself once a fix is within goodM metres, or after maxMs. Returns stop().
export function locate({ onFix, onFail = () => {}, maxMs = 45000, goodM = 40, maxAgeMs = 2 * 60 * 1000 } = {}) {
  let best = null;
  let done = false;
  let watchId = null;
  let lastError = null;
  const timers = [];
  const stop = () => {
    if (done) return;
    done = true;
    if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    timers.forEach(clearTimeout);
  };
  if (!navigator.geolocation) {
    setTimeout(() => onFail(tr("Your browser doesn't support location.")), 0);
    return stop;
  }
  const take = (pos) => {
    if (done) return;
    // Where the phone was a while ago isn't where it is now. (Some iPhones count time from another year: ignored.)
    const age = Date.now() - pos.timestamp;
    if (age > maxAgeMs + 5000 && age < 7 * 864e5) return;
    const fix = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy ?? 9999) };
    // First fix, one at least a third more accurate than what we have, or the phone has clearly moved.
    if (best && fix.accuracy > best.accuracy * 0.67 && !(distanceKm(best, fix) * 1000 > best.accuracy + fix.accuracy)) return;
    best = fix;
    remember(fix);
    onFix(fix);
    if (fix.accuracy <= goodM) stop();
  };
  const fail = (err) => {
    lastError = err;
    if (err?.code === 1) {
      stop();
      onFail(LOCATION_DENIED);
    }
  };
  permissionState().then((state) => {
    if (done) return;
    if (state === "denied") {
      stop();
      onFail(LOCATION_DENIED);
      return;
    }
    // Quick and rough: a fix the phone already has (up to maxAgeMs old) or network location.
    navigator.geolocation.getCurrentPosition(take, fail, { enableHighAccuracy: false, timeout: maxMs, maximumAge: maxAgeMs });
    // Precise, and keeps improving.
    watchId = navigator.geolocation.watchPosition(take, fail, { enableHighAccuracy: true, timeout: maxMs, maximumAge: 0 });
    timers.push(
      setTimeout(() => {
        const had = best;
        stop();
        if (!had) onFail(lastError?.code === 2 ? LOCATION_OFF : LOCATION_SLOW);
      }, maxMs)
    );
  });
  return stop;
}

// One answer, as a promise. precise: wait a little for a good fix (reports); otherwise the first
// rough fix is fine (choosing an area, Near me). allowLast: on a slow day, fall back to where the
// phone was in the last 30 minutes (marked last: true).
export function getMyPosition({ precise = false, maxMs = precise ? 25000 : 15000, allowLast = true } = {}) {
  const limit = precise ? PIN_M : ROUGH_M;
  return new Promise((resolve, reject) => {
    let best = null;
    let settled = false;
    let settleTimer = null;
    let roughTimer = null;
    const finish = (fix) => {
      if (settled) return;
      settled = true;
      clearTimeout(settleTimer);
      clearTimeout(roughTimer);
      stop();
      resolve({ lat: fix.lat, lng: fix.lng, accuracy: fix.accuracy, ...(fix.last ? { last: true } : {}) });
    };
    const stop = locate({
      maxMs,
      goodM: precise ? 60 : 3000,
      maxAgeMs: precise ? 20 * 1000 : 2 * 60 * 1000,
      onFix: (fix) => {
        // Only a rough guess so far: wait a little for a real fix, then give up on it.
        if (fix.accuracy > limit) {
          if (!roughTimer)
            roughTimer = setTimeout(() => {
              if (settled) return;
              const last = allowLast ? lastFix(undefined, limit) : null;
              if (last) return finish({ ...last, last: true });
              settled = true;
              stop();
              reject(new Error(LOCATION_ROUGH));
            }, precise ? 10000 : 6000);
          return;
        }
        best = fix;
        if (!precise || !(fix.accuracy > EXACT_M)) return finish(fix);
        // A rough fix arrived: give GPS a few more seconds to do better, then use the best.
        if (!settleTimer) settleTimer = setTimeout(() => finish(best), 6000);
      },
      onFail: (message) => {
        if (settled) return;
        const last = allowLast && message !== LOCATION_DENIED ? lastFix(undefined, limit) : null;
        if (last) return finish({ ...last, last: true });
        settled = true;
        reject(new Error(message));
      },
    });
  });
}
