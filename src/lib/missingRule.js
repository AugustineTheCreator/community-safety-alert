// Missing persons: rules shared by the app and the news runner (scripts/news/missing.js). No imports.
export const MISSING = {
  tellKm: 40, // phones watching an area this close to the last place are told
  nearKm: 100, // shown on Home this close
  renewDays: 60, // the family is asked "still missing?" after this
  endDays: 90, // and the post is deleted after this, unless they say yes
  foundDays: 7, // a "found" note stays this long, then everything is deleted
  waitingDays: 30, // never approved: deleted
};
const rad = (d) => (d * Math.PI) / 180;
export function kmApart(a, b) {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
export const isNear = (m, area, km) => Boolean(m?.coords && Number.isFinite(area?.lat)) && kmApart(m.coords, area) <= Math.max(km, area.radiusKm || 0);
// "Ada Obi, 8"
export const nameAge = (m) => `${m.name}${Number.isFinite(m.age) ? `, ${m.age}` : ""}`;
