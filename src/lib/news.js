// Reports the news runner published ("From the news"). Their place comes from the story's
// words, so it is often only a town or a state: shown on maps as a circle, not a pin point.
import { getCategory } from "../constants/categories";

export const isNews = (r) => r?.reporterKind === "news";

// How far off the pin may be, in km (0 = a neighbourhood or landmark, close enough for a pin).
export function approxRadiusKm(r) {
  if (!isNews(r)) return 0;
  const p = r.source?.precision;
  return p === "state" ? 60 : p === "town" ? 6 : 0;
}

export function approxLabel(r) {
  const p = r.source?.precision;
  return p === "state" ? "Somewhere in this state" : p === "town" ? "Somewhere in or near this town" : "";
}

// The zoom that shows the whole circle on a small map.
export const approxZoom = (r) => ({ state: 7, town: 11 })[r.source?.precision] || 15;

export const circleStyle = (r) => {
  const c = getCategory(r.typeValue).colorHex;
  return { color: c, weight: 1, fillColor: c, fillOpacity: 0.08, dashArray: "4 4" };
};

// Outlets that reported it, first one first.
export function newsOutlets(r) {
  const list = r.source?.outlets?.length ? r.source.outlets : r.source?.url ? [{ name: r.source.outlet, url: r.source.url, headline: r.source.headline }] : [];
  const seen = new Set();
  return list.filter((o) => o?.url && !seen.has(o.url) && seen.add(o.url));
}
