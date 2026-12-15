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
export function getMyPosition({ precise = false } = {}) {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Your browser doesn't support location."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) =>
        reject(
          new Error(
            err.code === err.PERMISSION_DENIED
              ? "Location permission was denied. Allow location access in your browser settings."
              : "We couldn't get your location. Please try again."
          )
        ),
      precise
        ? { enableHighAccuracy: true, timeout: 15000, maximumAge: 60 * 1000 }
        : { enableHighAccuracy: false, timeout: 15000, maximumAge: 5 * 60 * 1000 }
    );
  });
}
