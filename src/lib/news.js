// Reports the news runner published ("From the news"). Their place comes from the story's
// words, so it is often only a town or a state: shown on maps as a circle, not a pin point.
import { getCategory } from "../constants/categories";
import { tr } from "../i18n";

export const isNews = (r) => r?.reporterKind === "news";

// How far off the pin may be, in km (0 = a neighbourhood or landmark, close enough for a pin).
export function approxRadiusKm(r) {
  if (!isNews(r)) return 0;
  const p = r.source?.precision;
  return p === "state" ? 60 : p === "town" ? 6 : 0;
}

export function approxLabel(r) {
  const p = r.source?.precision;
  return p === "state" ? tr("Somewhere in this state") : p === "town" ? tr("Somewhere in or near this town") : "";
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

// Past incidents the runner keeps on record (rescues, arrests, old stories): not live alerts.
export const isRecord = (r) => isNews(r) && Boolean(r.source?.record);
export const RECORD_TEXT = {
  outcome: "It was already over when the news reported it (victims freed or rescued, fire put out).",
  aftermath: "The news reported what came after (arrests, court, burial), so the danger had passed.",
  ongoing: "A long-running case: it started earlier than this report.",
  reaction: "Reported through leaders' reactions after it happened.",
  live: "It happened more than 3 days before the app found it.",
};

// Kidnappings: taken, back (rescued, released or escaped) and still held.
export function kidnapTally(r) {
  const c = r?.source?.casualties || r?.casualties || {};
  const taken = c.abducted || 0;
  const rescued = c.rescued || 0;
  const released = c.released || 0;
  const escaped = c.escaped || 0;
  const back = rescued + released + escaped;
  if (!taken && !back) return null;
  return { taken, rescued, released, escaped, back, held: taken ? Math.max(0, taken - back) : null, killed: c.killed || 0 };
}
