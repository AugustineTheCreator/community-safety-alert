// "My area": where the person wants to see reports for. Saved on this device, and to the
// member's account when signed in (cloudPrefs.js).
import { distanceKm } from "./geo";
import { savePref } from "./cloudPrefs";
import { onRoad } from "./roadRule";
import { DEFAULT_AREA_RADIUS_KM, DEFAULT_STATE_RADIUS_KM } from "../constants/places";

const AREA_KEY = "csa.area.v1";
const WELCOMED_KEY = "csa.welcomed.v1";

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}
function write(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable (private mode): the choice lasts for this visit only */
  }
}

// Area shape: { label, lat, lng, radiusKm, keys: [names to match in addresses], kind: "gps" | "place" }
export function getSavedArea() {
  const a = read(AREA_KEY);
  return a && Number.isFinite(a.lat) && Number.isFinite(a.lng) && a.radiusKm > 0 ? a : null;
}
export const saveArea = (area) => savePref("area", area);
export const hasBeenWelcomed = () => read(WELCOMED_KEY) === true || getSavedArea() !== null;
export const markWelcomed = () => write(WELCOMED_KEY, true);

export function areaFromGps(pos) {
  return { label: "Around your location", lat: pos.lat, lng: pos.lng, radiusKm: DEFAULT_AREA_RADIUS_KM, keys: [], kind: "gps" };
}

export function areaFromState(state) {
  return {
    label: state.name === "Abuja (FCT)" ? "Abuja (FCT)" : `${state.name} State`,
    lat: state.lat,
    lng: state.lng,
    radiusKm: state.radiusKm || DEFAULT_STATE_RADIUS_KM,
    keys: state.keys || [state.name, state.capital],
    kind: "place",
  };
}

export function areaFromLagosArea(place) {
  return {
    label: `${place.name}, Lagos`,
    lat: place.lat,
    lng: place.lng,
    radiusKm: place.radiusKm || DEFAULT_AREA_RADIUS_KM,
    keys: place.keys || place.name.split(" / "),
    kind: "place",
  };
}

// Whole words only: "Auchi" must not match "Bauchi", "Ife" must not match "Ifelodun".
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export function nameIn(name, text) {
  return new RegExp(`(?<![\\p{L}\\d])${esc(name.trim())}(?![\\p{L}\\d])`, "iu").test(text);
}

// An LGA: its centre, 20 km around, and its name matched in addresses.
export function areaFromLga([name, state, lat, lng]) {
  return {
    label: `${name}, ${state === "Lagos" ? "Lagos" : state === "Abuja (FCT)" ? "FCT" : `${state} State`}`,
    lat,
    lng,
    radiusKm: 20,
    keys: [name],
    kind: "place",
  };
}

const hasGps = (r) => r.coords && Number.isFinite(r.coords.lat) && Number.isFinite(r.coords.lng);

// Is this report inside the area? Within the radius (GPS reports), or its address
// names the area (e.g. "Lekki", "Lagos").
export function inArea(report, area) {
  if (!area) return true;
  if (area.kind === "road") return onRoad(report, area);
  if (hasGps(report) && distanceKm(area, report.coords) <= area.radiusKm) return true;
  const text = `${report.location || ""} ${report.locationName || ""}`;
  return (area.keys || []).some((k) => k && nameIn(k, text));
}

// Distance is only meaningful from the person's own location, not from a city centre.
export function distanceFromArea(report, area) {
  return area?.kind === "gps" && hasGps(report) ? distanceKm(area, report.coords) : null;
}

export const isLagos = (area) => !!area && (area.label?.includes("Lagos") || area.keys?.includes("Lagos"));
