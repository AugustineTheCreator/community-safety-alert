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

// navigator.geolocation as a promise, with friendly error messages.
// Phones often fail the first try (location just switched on, no GPS fix yet, network location
// slow), so this tries up to three ways before giving up:
//   1. a quick answer (a recent fix the phone already has is fine)
//   2. the other accuracy mode (GPS if the first was network, or the reverse), with longer to wait
//   3. watching for the first position that arrives
export const LOCATION_DENIED =
  "Location is blocked for this site. Tap the icon to the left of the address bar, choose Permissions (or Site settings), and allow Location. Then try again.";
export const LOCATION_OFF =
  "Your phone couldn't find where you are. Check that Location is turned on (swipe down from the top of the screen and tap Location), then try again.";
export const LOCATION_SLOW = "Finding your location took too long. Try again near a window or with Wi-Fi on.";

function once(options) {
  return new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, options));
}

function firstWatch(options, ms) {
  return new Promise((resolve, reject) => {
    let id = null;
    const timer = setTimeout(() => {
      if (id !== null) navigator.geolocation.clearWatch(id);
      reject({ code: 3 });
    }, ms);
    id = navigator.geolocation.watchPosition(
      (pos) => {
        clearTimeout(timer);
        navigator.geolocation.clearWatch(id);
        resolve(pos);
      },
      (err) => {
        // Keep waiting on "unavailable" (the phone may still be getting a fix); stop on "denied".
        if (err.code === 1) {
          clearTimeout(timer);
          navigator.geolocation.clearWatch(id);
          reject(err);
        }
      },
      options
    );
  });
}

async function permissionState() {
  try {
    return (await navigator.permissions?.query({ name: "geolocation" }))?.state || "prompt";
  } catch {
    return "prompt";
  }
}

export async function getMyPosition({ precise = false } = {}) {
  if (!navigator.geolocation) throw new Error("Your browser doesn't support location.");
  if ((await permissionState()) === "denied") throw new Error(LOCATION_DENIED);
  const toPoint = (pos) => ({ lat: pos.coords.latitude, lng: pos.coords.longitude });
  const attempts = [
    () => once({ enableHighAccuracy: precise, timeout: 8000, maximumAge: precise ? 60 * 1000 : 10 * 60 * 1000 }),
    () => once({ enableHighAccuracy: !precise, timeout: 15000, maximumAge: precise ? 5 * 60 * 1000 : 60 * 1000 }),
    () => firstWatch({ enableHighAccuracy: true, maximumAge: 0 }, 15000),
  ];
  let last = null;
  for (const attempt of attempts) {
    try {
      return toPoint(await attempt());
    } catch (err) {
      last = err;
      if (err?.code === 1) throw new Error(LOCATION_DENIED);
    }
  }
  throw new Error(last?.code === 3 ? LOCATION_SLOW : LOCATION_OFF);
}
