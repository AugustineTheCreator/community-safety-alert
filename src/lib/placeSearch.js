// Search-as-you-type for the report location. Follows the same admin switch as the
// address lookup (settings/geocoding):
//   "osm"    → Photon by komoot (free OpenStreetMap search built for autocomplete).
//              Nominatim's own rules forbid autocomplete, so it isn't used for this.
//   "google" → Google Maps geocoder (needs billing); called less often (longer pause).
//   "off"    → no search: GPS or "Pick on the map" only.
import { getGeocodingProvider } from "./geocodeSettings";
import { loadMapsGeocoding, shortNameFrom, withTimeout } from "./geocode";
import { fromGoogle, fromPhoton } from "./areaTag";
import { tr } from "../i18n";

const NIGERIA_BBOX = "2.6,4.2,14.7,13.95"; // minLon,minLat,maxLon,maxLat
const cache = new Map(); // query → results, for this visit

export const SEARCH_PAUSE_MS = { osm: 350, google: 700 };

function photonLabel(p) {
  const street = [p.housenumber, p.street].filter(Boolean).join(" ");
  const title = p.name || street || p.district || p.city || p.county || p.state || "Unnamed place";
  const parts = [p.name && street ? street : null, p.district, p.city || p.county, p.state].filter((x, i, a) => x && x !== title && a.indexOf(x) === i);
  return { title, detail: parts.join(", ") };
}

async function photon(q, near) {
  const params = new URLSearchParams({ q, limit: "6", lang: "en", bbox: NIGERIA_BBOX });
  if (near) {
    params.set("lat", near.lat.toFixed(4));
    params.set("lon", near.lng.toFixed(4));
  }
  const res = await withTimeout(fetch(`https://photon.komoot.io/api/?${params}`), 8000, "Place search");
  if (!res.ok) throw new Error(tr("Place search failed (HTTP {0})", res.status));
  const data = await res.json();
  return (data.features || [])
    .filter((f) => f.properties?.countrycode === "NG" || f.properties?.country === "Nigeria")
    .map((f) => {
      const { title, detail } = photonLabel(f.properties);
      const [lng, lat] = f.geometry.coordinates;
      return {
        id: `${f.properties.osm_type}${f.properties.osm_id}`,
        title,
        detail,
        lat,
        lng,
        address: [title, detail].filter(Boolean).join(", "),
        locationName: [title, f.properties.district || f.properties.city].filter((x, i, a) => x && a.indexOf(x) === i).join(", "),
        area: fromPhoton(f.properties),
      };
    });
}

async function google(q) {
  const maps = await loadMapsGeocoding();
  const geocoder = new maps.Geocoder();
  const request = { address: q, componentRestrictions: { country: "NG" } };
  const { results } = await withTimeout(geocoder.geocode(request), 8000, "Google search");
  return (results || []).slice(0, 6).map((r) => {
    const short = shortNameFrom(r);
    return {
      id: r.place_id,
      title: short.split(",")[0],
      detail: r.formatted_address,
      lat: r.geometry.location.lat(),
      lng: r.geometry.location.lng(),
      address: r.formatted_address,
      locationName: short,
      area: fromGoogle(r.address_components || []),
    };
  });
}

// Returns { provider, results }. provider "off" means search is switched off.
export async function searchPlaces(q, near = null) {
  const provider = await getGeocodingProvider();
  const query = q.trim();
  if (provider === "off" || query.length < 3) return { provider, results: [] };
  const key = `${provider}|${query.toLowerCase()}`;
  if (cache.has(key)) return { provider, results: cache.get(key) };
  const results = provider === "google" ? await google(query) : await photon(query, near);
  cache.set(key, results);
  return { provider, results };
}
