// Reverse geocoding: turns GPS coordinates into a readable address.
//
// Strategy:
// 1. Google Maps JavaScript API Geocoder — works with an HTTP-referrer-restricted key,
//    which is the safe way to ship a key in a public website.
// 2. Fallback: Google Geocoding REST endpoint — only works with an unrestricted key,
//    kept so geocoding still works while the key's settings are being changed.
// If both fail, the caller gets an error and must NOT show raw coordinates as the address.

const API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;

let mapsLoader = null;

function loadMapsGeocoding() {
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
function shortNameFrom(result) {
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

function toResult(result) {
  return {
    address: result.formatted_address,
    locationName: shortNameFrom(result),
  };
}

async function viaMapsJs(lat, lng) {
  const maps = await loadMapsGeocoding();
  const geocoder = new maps.Geocoder();
  const { results } = await geocoder.geocode({ location: { lat, lng } });
  if (!results?.length) throw new Error("No address found for this location");
  return toResult(results[0]);
}

async function viaRest(lat, lng) {
  const res = await fetch(
    `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${encodeURIComponent(
      API_KEY
    )}`
  );
  const data = await res.json();
  if (data.status !== "OK" || !data.results?.length) {
    throw new Error(
      `Geocoding failed: ${data.status}${data.error_message ? ` — ${data.error_message}` : ""}`
    );
  }
  return toResult(data.results[0]);
}

export async function reverseGeocode(lat, lng) {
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
