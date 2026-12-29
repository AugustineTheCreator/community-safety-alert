// Search-as-you-type for the report location. Follows the same admin switch as the
// address lookup (settings/geocoding):
//   "osm"    → Photon by komoot (free OpenStreetMap search built for autocomplete).
//              Nominatim's own rules forbid autocomplete, so it isn't used for this.
//   "google" → Google Maps geocoder (needs billing); called less often (longer pause).
//   "off"    → no search: GPS or "Pick on the map" only.
import { getGeocodingProvider } from "./geocodeSettings";
import { loadMapsGeocoding, shortNameFrom, withTimeout } from "./geocode";
import { areaTag, fromGoogle, fromPhoton } from "./areaTag";
import { searchList } from "./places";
import { findAddress, readAddress } from "./placeNames";
import { knownPlaces, localMatches, splitPlace, tidy, withoutLead, wordsFound } from "./placeWords";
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

const box = (p) => {
  const d = p.km / 111;
  return [p.lng - d, p.lat - d, p.lng + d, p.lat + d].map((x) => x.toFixed(3)).join(",");
};
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

// One question to the service, asked twice if it doesn't answer. within: { lat, lng, km }.
async function ask(q, { near = null, within = null } = {}) {
  const params = new URLSearchParams({ q, limit: "10", lang: "en", bbox: within ? box(within) : NIGERIA_BBOX });
  const by = within || near;
  if (by) {
    params.set("lat", by.lat.toFixed(4));
    params.set("lon", by.lng.toFixed(4));
  }
  const once = async () => {
    const res = await withTimeout(fetch(`https://photon.komoot.io/api/?${params}`), 8000, "Place search");
    if (!res.ok) throw new Error(tr("Place search failed (HTTP {0})", res.status));
    return res.json();
  };
  const data = await once().catch(async () => {
    await pause(800);
    return once();
  });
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

const asResult = (p) => {
  const title = p.kind === "state" ? (/FCT/.test(p.name) ? "Abuja (FCT)" : `${p.name} State`) : p.label || p.name;
  const detail = p.kind === "state" ? "" : /FCT/.test(p.state) ? "Abuja (FCT)" : `${p.state} State`;
  return { id: `ng-${p.kind}-${p.name}-${p.state}`, title, detail, lat: p.lat, lng: p.lng, address: [title, detail].filter(Boolean).join(", "), locationName: [title, p.kind === "state" ? "" : p.state].filter(Boolean).join(", "), area: areaTag({ state: p.state, lga: p.kind === "lga" ? p.name : "" }), wide: true };
};

const ownResult = (r) => {
  const parts = r.place.split(", ");
  return {
    id: `own-${r.kind}-${r.lat}-${r.lng}-${r.name}`,
    title: r.name,
    detail: [r.beside && `off ${r.beside}`, r.place].filter(Boolean).join(", "),
    lat: r.lat,
    lng: r.lng,
    address: [r.name, r.beside && `off ${r.beside}`, r.place].filter(Boolean).join(", "),
    locationName: [...new Set([r.name, parts[0]])].join(", "),
    area: areaTag({ state: parts[parts.length - 1], lga: parts[parts.length - 2] }),
    wide: r.kind === "t" || r.kind === "s",
    about: r.kind === "l" || r.kind === "h", // learned from addresses, or a house number: only roughly there
  };
};
const ENOUGH = 5; // our own results; with fewer, the map service is asked too

// First as typed, then in simpler ways until something fits: "Shoprite Lagos" is also looked for as
// "shoprite" around Lagos, and "opposite GTB Ring Road" as "gtb ring road".
async function photon(q, near) {
  const places = await knownPlaces();
  const { what, where } = splitPlace(q, places);
  const local = localMatches(q, places).map(asResult);
  const core = withoutLead(what) || what;
  const found = (await searchList(q, { what, where, near: where || near }).catch(() => [])).map(ownResult);
  // "92 Owina Street, off Akpakpava Road, Benin": the number, the street and what it's off, each on its own.
  const address = readAddress(q, places);
  if (address) {
    const placed = await findAddress(address, searchList, near).catch(() => []);
    for (const r of placed.map(ownResult)) if (!found.some((x) => x.id === r.id)) found.push(r);
    if (placed.length) return { results: found.slice(0, 8), failed: false };
  }
  const plain = address?.number ? q.replace(/^\D*\d+\w*\W+/, "") : q; // the map service doesn't know house numbers here
  let failed = null;
  const add = (list) => {
    for (const r of list) if (!found.some((x) => x.id === r.id || (x.title === r.title && Math.abs(x.lat - r.lat) < 0.005 && Math.abs(x.lng - r.lng) < 0.005))) found.push(r);
  };
  const fits = (r) => wordsFound(core, `${r.title} ${r.detail}`);
  const good = () => found.filter((r) => fits(r) === 1).length;
  const tries = [
    () => ask(plain, { near: where || near }),
    where && (() => ask(core, { within: where })),
    !where && core !== tidy(q) && (() => ask(core, { near })),
    // Last: the most telling word alone, around the place named (or around here).
    core.includes(" ") && (where || near) && (() => ask(core.split(" ").sort((a, b) => b.length - a.length)[0], { within: where || { ...near, km: 40 } })),
  ].filter(Boolean);
  for (const [i, t] of found.length >= ENOUGH ? [] : tries.entries()) {
    if (good() >= 3 || (i === tries.length - 1 && i > 1 && found.length)) break;
    try {
      add(await t());
    } catch (err) {
      failed = err;
      break; // it isn't answering: no use asking again in other words
    }
  }
  if (failed && !found.length && !local.length) throw failed;
  const order = found.map((r, i) => [r, fits(r), i]).sort((a, b) => b[1] - a[1] || a[2] - b[2]).map(([r]) => r);
  return { results: [...local, ...order.filter((r) => !local.some((l) => l.title === r.title && wordsFound(l.area?.state || "", r.detail) === 1))].slice(0, 8), failed: Boolean(failed) };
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

// Returns { provider, results, failed }. provider "off" means search is switched off; failed means the service
// didn't answer (not that nothing was found). Throws when there's nothing at all to show for that.
export async function searchPlaces(q, near = null) {
  const provider = await getGeocodingProvider();
  const query = q.trim();
  if (provider === "off" || query.length < 3) return { provider, results: [], failed: false };
  const key = `${provider}|${query.toLowerCase()}|${near ? `${near.lat.toFixed(1)},${near.lng.toFixed(1)}` : ""}`;
  if (cache.has(key)) return { provider, results: cache.get(key), failed: false };
  const { results, failed } = provider === "google" ? { results: await google(query), failed: false } : await photon(query, near);
  if (!failed) cache.set(key, results);
  return { provider, results, failed };
}
