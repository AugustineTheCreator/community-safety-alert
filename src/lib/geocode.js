// Reverse geocoding: turns GPS coordinates into a readable address.
//
// Which service is used is chosen by an admin on the Admin page (settings/geocoding):
//   "osm"    → OpenStreetMap Nominatim (free, no key) — the default
//   "google" → Google (needs billing enabled on the Google Cloud project)
//   "off"    → no lookup; the person types the address, GPS point is still saved
//
// Google strategy:
// 1. Google Maps JavaScript API Geocoder — works with an HTTP-referrer-restricted key,
//    which is the safe way to ship a key in a public website.
// 2. Fallback: Google Geocoding REST endpoint — only works with an unrestricted key.
// If lookup fails, the caller gets an error and must NOT show raw coordinates as the address.

import { getGeocodingProvider } from "./geocodeSettings";
import { nominatimReverse } from "./nominatim";
import { fromGoogle } from "./areaTag";
import { areaOfPoint, nameOfPoint } from "./places";
import { EXACT_M } from "./geo";

export class GeocodingDisabledError extends Error {
  constructor() {
    super("Address lookup is turned off");
    this.name = "GeocodingDisabledError";
  }
}

const API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;

let mapsLoader = null;

export function loadMapsGeocoding() {
  if (window.google?.maps?.Geocoder) return Promise.resolve(window.google.maps);
  if (mapsLoader) return mapsLoader;

  mapsLoader = new Promise((resolve, reject) => {
    const callbackName = "__csaMapsReady";
    const timer = setTimeout(() => {
      mapsLoader = null;
      reject(new Error("Google Maps took too long to load"));
    }, 10000);

    window[callbackName] = () => {
      clearTimeout(timer);
      resolve(window.google.maps);
    };

    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      API_KEY
    )}&loading=async&libraries=geocoding&callback=${callbackName}`;
    script.async = true;
    script.onerror = () => {
      clearTimeout(timer);
      mapsLoader = null;
      reject(new Error("Could not load Google Maps"));
    };
    document.head.appendChild(script);
  });

  return mapsLoader;
}

// Builds a short, human-friendly place name, e.g. "Owina Street, Benin City".
export function shortNameFrom(result) {
  const comps = result.address_components || [];
  const pick = (...types) =>
    comps.find((c) => types.some((t) => c.types.includes(t)))?.long_name;

  const place =
    pick("point_of_interest", "establishment", "premise") ||
    pick("route") ||
    pick("neighborhood", "sublocality", "sublocality_level_1");
  const town = pick("locality", "administrative_area_level_2");

  const parts = [place, town].filter(Boolean);
  if (parts.length) return [...new Set(parts)].join(", ");
  return result.formatted_address.split(",").slice(0, 2).join(",").trim();
}

function broadFrom(comps) {
  const pick = (...types) => comps.find((c) => types.some((t) => c.types.includes(t)))?.long_name;
  const parts = [...new Set([pick("neighborhood", "sublocality_level_1", "sublocality"), pick("locality", "administrative_area_level_2"), pick("administrative_area_level_1")].filter(Boolean))];
  return parts.length ? { name: parts.slice(0, 2).join(", "), address: parts.join(", ") } : null;
}

function toResult(result) {
  return {
    address: result.formatted_address,
    locationName: shortNameFrom(result),
    area: fromGoogle(result.address_components || []),
    broad: broadFrom(result.address_components || []),
  };
}

// Google calls window.gm_authFailure when the key is rejected (e.g. the site URL
// isn't in the key's allowed referrers). In that case geocode() never settles,
// so we remember the failure and stop waiting on the JavaScript API.
let mapsAuthFailed = false;
const authWaiters = new Set();
window.gm_authFailure = () => {
  mapsAuthFailed = true;
  authWaiters.forEach((reject) => reject(new Error("Google Maps rejected the API key for this site")));
  authWaiters.clear();
};

export function withTimeout(promise, ms, label) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

export function googleKeyRejected() {
  return mapsAuthFailed;
}

export const HAS_GOOGLE_KEY = Boolean(API_KEY);

async function viaMapsJs(lat, lng) {
  if (mapsAuthFailed) throw new Error("Google Maps rejected the API key for this site");
  const maps = await loadMapsGeocoding();
  const geocoder = new maps.Geocoder();

  let rejectOnAuth;
  const authFailure = new Promise((_, reject) => {
    rejectOnAuth = reject;
    authWaiters.add(reject);
  });

  try {
    const { results } = await withTimeout(
      Promise.race([geocoder.geocode({ location: { lat, lng } }), authFailure]),
      8000,
      "Google Maps geocoding"
    );
    if (!results?.length) throw new Error("No address found for this location");
    return toResult(results[0]);
  } finally {
    authWaiters.delete(rejectOnAuth);
  }
}

async function viaRest(lat, lng) {
  const res = await withTimeout(fetch(
    `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${encodeURIComponent(
      API_KEY
    )}`
  ), 8000, "Geocoding request");
  const data = await res.json();
  if (data.status !== "OK" || !data.results?.length) {
    throw new Error(
      `Geocoding failed: ${data.status}${data.error_message ? ` — ${data.error_message}` : ""}`
    );
  }
  return toResult(data.results[0]);
}

// Never says more than is known: a rough point is only given its area's name, and a street that's far from the
// point is called "Near …".
const FAR_M = 120;
export function honestName(r, accuracy = 0) {
  if (accuracy > EXACT_M && r.broad) return { ...r, locationName: `Around ${r.broad.name}`, address: `Around ${r.broad.address} (within about ${metres(accuracy)})` };
  if (r.away > FAR_M) return { ...r, locationName: `Near ${r.locationName}`, address: `Near ${r.address}` };
  return r;
}
export const metres = (m) => (m < 1000 ? `${Math.max(5, Math.round(m / (m < 100 ? 5 : 50)) * (m < 100 ? 5 : 50))} m` : `${(m / 1000).toFixed(1)} km`);

// accuracy: how exact the point is, in metres (0 for a pin someone placed).
// Returns { address, locationName, provider } or throws.
export async function reverseGeocode(lat, lng, { accuracy = 0 } = {}) {
  return honestName(await lookUp(lat, lng, accuracy), accuracy);
}
async function lookUp(lat, lng, accuracy) {
  const provider = await getGeocodingProvider();
  if (provider === "off") throw new GeocodingDisabledError();
  if (provider === "google") {
    const r = await googleReverseGeocode(lat, lng);
    return { ...r, area: (await areaOfPoint(lat, lng)) || r.area, provider: "google" };
  }
  // Our own list first: the street the point is on, or the nearest landmark, and the real local government.
  let ours = null;
  try {
    ours = await nameOfPoint(lat, lng, accuracy);
  } catch (err) {
    console.warn("[geocode] our place list didn't answer:", err);
  }
  if (ours && ours.sure !== "area") return { ...ours, provider: "osm" };
  try {
    const r = await nominatimReverse(lat, lng);
    // It knows something close by that we don't: use its name, but our area.
    if (!ours || r.away <= FAR_M) return { ...r, area: ours?.area || r.area, broad: ours?.broad || r.broad, provider: "osm" };
  } catch (err) {
    if (!ours) throw err;
  }
  return { ...ours, provider: "osm" };
}

async function googleReverseGeocode(lat, lng) {
  if (!API_KEY) {
    throw new Error("Google Maps API key is missing (VITE_GOOGLE_MAPS_API_KEY)");
  }
  try {
    return await viaMapsJs(lat, lng);
  } catch (jsErr) {
    console.warn("[geocode] Maps JavaScript API failed, trying REST:", jsErr);
    try {
      return await viaRest(lat, lng);
    } catch (restErr) {
      console.error("[geocode] REST geocoding failed:", restErr);
      throw restErr;
    }
  }
}
