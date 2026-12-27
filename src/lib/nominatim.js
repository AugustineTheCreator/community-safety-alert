// OpenStreetMap Nominatim reverse geocoding (free, no API key).
//
// Usage policy: https://operations.osmfoundation.org/policies/nominatim/
// This client follows it by:
//  - only calling it when a person presses "Use My Location" (no autocomplete, no bulk)
//  - never sending more than 1 request per second from this browser
//  - caching results (rounded to ~10 m) so repeat presses don't hit their servers
//  - identifying the site via the browser's Referer header (sent automatically)
//  - showing "© OpenStreetMap contributors" next to looked-up addresses and on the map
//  - letting admins switch it off instantly (settings/geocoding) without a redeploy

import { fromNominatim } from "./areaTag";
import { distanceKm } from "./distance";

const ENDPOINT = "https://nominatim.openstreetmap.org/reverse";
const CACHE_KEY = "csa-geocode-cache-v3"; // v3 adds how far the named thing is, and the area's name
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const CACHE_MAX = 200;
const MIN_INTERVAL_MS = 1100;

let lastRequestAt = 0;

function readCache() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || "{}");
  } catch {
    return {};
  }
}

function writeCache(cache) {
  try {
    const entries = Object.entries(cache).sort((a, b) => b[1].t - a[1].t).slice(0, CACHE_MAX);
    localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    /* storage unavailable — caching is best-effort */
  }
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Short, human-friendly place name, e.g. "Admiralty Way, Lekki".
function shortName(a, displayName) {
  const place = a.amenity || a.building || a.shop || a.road || a.pedestrian || a.neighbourhood || a.suburb;
  const area = a.suburb || a.neighbourhood || a.city_district || a.town || a.city || a.county;
  const parts = [...new Set([place, area].filter(Boolean))];
  if (parts.length) return parts.join(", ");
  return displayName.split(",").slice(0, 2).join(",").trim();
}

// Only the area ("Ugbowo, Benin City"), for a point that's known roughly.
export function areaOnly(a) {
  const parts = [...new Set([a.suburb || a.neighbourhood || a.village || a.quarter, a.city || a.town || a.county, a.state].filter(Boolean))];
  return parts.length ? { name: parts.slice(0, 2).join(", "), address: parts.join(", ") } : null;
}
// Metres from the point to what the map named. Many streets here aren't on the map yet, so the nearest named
// one can be far away, and the same for everybody around.
export function metresTo(lat, lng, box) {
  const [s, n, w, e] = (box || []).map(Number);
  if (![s, n, w, e].every(Number.isFinite)) return 0;
  return Math.round(distanceKm({ lat, lng }, { lat: Math.min(n, Math.max(s, lat)), lng: Math.min(e, Math.max(w, lng)) }) * 1000);
}

export async function nominatimReverse(lat, lng) {
  const key = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  const cache = readCache();
  const hit = cache[key];
  if (hit && Date.now() - hit.t < CACHE_TTL_MS) return hit.v;

  // Never more than 1 request per second from this browser.
  const since = Date.now() - lastRequestAt;
  if (since < MIN_INTERVAL_MS) await wait(MIN_INTERVAL_MS - since);
  lastRequestAt = Date.now();

  const url = `${ENDPOINT}?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1&accept-language=en`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  let data;
  try {
    const res = await fetch(url, { signal: controller.signal, headers: { Accept: "application/json" } });
    if (!res.ok) throw new Error(`OpenStreetMap lookup failed (HTTP ${res.status})`);
    data = await res.json();
  } finally {
    clearTimeout(timer);
  }
  if (!data || data.error || !data.display_name) {
    throw new Error(`OpenStreetMap lookup failed: ${data?.error || "no address found"}`);
  }

  const value = {
    address: data.display_name,
    locationName: shortName(data.address || {}, data.display_name),
    area: fromNominatim(data.address || {}),
    away: metresTo(lat, lng, data.boundingbox),
    broad: areaOnly(data.address || {}),
  };
  cache[key] = { t: Date.now(), v: value };
  writeCache(cache);
  return value;
}
