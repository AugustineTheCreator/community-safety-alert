// Distance helpers for "Near me".

// Great-circle distance between two {lat, lng} points, in kilometres.
export function distanceKm(a, b) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function formatDistance(km) {
  if (km < 1) return `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m away`;
  if (km < 10) return `${km.toFixed(1)} km away`;
  return `${Math.round(km)} km away`;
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

const LAST_KEY = "csa.lastFix.v1";

export function lastFix(maxAgeMs = 30 * 60 * 1000) {
  try {
    const f = JSON.parse(localStorage.getItem(LAST_KEY) || "null");
    if (f && Number.isFinite(f.lat) && Number.isFinite(f.lng) && Date.now() - f.at <= maxAgeMs) return f;
  } catch {
    /* no storage */
  }
  return null;
}
function remember(fix) {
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
export function locate({ onFix, onFail = () => {}, maxMs = 45000, goodM = 40 } = {}) {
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
    setTimeout(() => onFail("Your browser doesn't support location."), 0);
    return stop;
  }
  const take = (pos) => {
    if (done) return;
    const fix = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy ?? 9999) };
    // First fix, or one at least a third more accurate than what we have.
    if (best && fix.accuracy > best.accuracy * 0.67) return;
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
    // Quick and rough: a fix the phone already has (up to 10 minutes old) or network location.
    navigator.geolocation.getCurrentPosition(take, fail, { enableHighAccuracy: false, timeout: maxMs, maximumAge: 10 * 60 * 1000 });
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
  return new Promise((resolve, reject) => {
    let best = null;
    let settled = false;
    let settleTimer = null;
    const finish = (fix) => {
      if (settled) return;
      settled = true;
      clearTimeout(settleTimer);
      stop();
      resolve({ lat: fix.lat, lng: fix.lng, accuracy: fix.accuracy, ...(fix.last ? { last: true } : {}) });
    };
    const stop = locate({
      maxMs,
      goodM: precise ? 60 : 3000,
      onFix: (fix) => {
        best = fix;
        if (!precise || !(fix.accuracy > 150)) return finish(fix);
        // A rough fix arrived: give GPS a few more seconds to do better, then use the best.
        if (!settleTimer) settleTimer = setTimeout(() => finish(best), 6000);
      },
      onFail: (message) => {
        if (settled) return;
        const last = allowLast && message !== LOCATION_DENIED ? lastFix() : null;
        if (last) return finish({ ...last, last: true });
        settled = true;
        reject(new Error(message));
      },
    });
  });
}
