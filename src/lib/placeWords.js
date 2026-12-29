// Understanding what somebody typed in the place search, before asking the map service.
//   "Shoprite Lagos"         → look for "Shoprite", around Lagos
//   "opp. GTB, Ring Rd Benin" → "GTB, Ring Road", around Benin City
// Also finds states, local governments and main areas by itself (no internet needed).
import { DEFAULT_AREA_RADIUS_KM, DEFAULT_STATE_RADIUS_KM, LAGOS_AREAS, STATES } from "../constants/places.js";

const fold = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const SHORT = { rd: "road", st: "street", str: "street", ave: "avenue", av: "avenue", cres: "crescent", crs: "crescent", expy: "expressway", exp: "expressway", jnc: "junction", jn: "junction", mkt: "market", hosp: "hospital", sch: "school", uni: "university", bstop: "bus stop", ph: "port harcourt", vi: "victoria island" };
// Words that say where from the landmark, not which landmark.
const LEAD = /\b(?:opposite|opp|beside|near|close to|behind|by|off|along|inside|in front of|before|after|around|at)\b/g;

export function tidy(q) {
  const t = fold(q).replace(/\bb (?:stop|s)\b/g, "bus stop").replace(/\bbstop\b/g, "bus stop");
  return t.split(" ").map((w, i) => (w === "st" && i === 0 ? w : SHORT[w] || w)).join(" ").trim() // "St Mary" stays
    .replace(/\b1st\b/g, "first").replace(/\b2nd\b/g, "second").replace(/\b3rd\b/g, "third")
    .replace(/(?<= )iii\b/g, "3").replace(/(?<= )ii\b/g, "2").replace(/\b(phase|zone|estate|layout|extension) i\b/g, "$1 1"); // "Lekki Phase I"
}
export const withoutLead = (q) => q.replace(LEAD, " ").replace(/\s+/g, " ").trim();

const CAPITALS = STATES.filter((s) => s.capital).map((s) => ({ name: s.capital, state: s.name, lat: s.lat, lng: s.lng, km: 20, kind: "city" }));
const BASE = [
  ...STATES.map((s) => ({ name: s.name, state: s.name, lat: s.lat, lng: s.lng, km: s.radiusKm || DEFAULT_STATE_RADIUS_KM, kind: "state" })),
  ...CAPITALS,
  { name: "Benin", label: "Benin City", state: "Edo", lat: 6.335, lng: 5.6037, km: 20, kind: "city" },
  { name: "Abuja", state: "FCT", lat: 9.0765, lng: 7.3986, km: 35, kind: "city" },
  ...LAGOS_AREAS.flatMap((a) => [...new Set([...(a.name.includes("/") ? a.name.split("/").map((x) => x.trim()) : [a.name]), ...(a.keys || [])])].map((name) => ({ name, state: "Lagos", lat: a.lat, lng: a.lng, km: a.radiusKm || DEFAULT_AREA_RADIUS_KM, kind: "area", part: !a.name.includes(name) }))),
];
let lgas = null;
export async function knownPlaces(load = () => import("../constants/lgas.json")) {
  if (!lgas) {
    try {
      lgas = (await load()).default.map(([name, state, lat, lng]) => ({ name, state, lat, lng, km: 15, kind: "lga" }));
    } catch {
      return BASE;
    }
  }
  return [...BASE, ...lgas];
}

// The place named at the end (or the start) of the words, and what is left: { what, where } (where may be null).
export function splitPlace(q, places) {
  const words = tidy(q);
  let best = null;
  for (const p of places) {
    const n = tidy(p.name);
    if (n.length < 3) continue;
    for (const [hit, what] of [
      [words.endsWith(` ${n}`), words.slice(0, -n.length - 1)],
      [words.endsWith(` ${n} state`), words.slice(0, -n.length - 7)],
      [words.startsWith(`${n} `), words.slice(n.length + 1)],
    ])
      // At the end counts more ("Ikeja City Mall Lagos" is in Lagos), then the longer name.
      if (hit && what && (!best || Number(words.endsWith(what)) - Number(words.endsWith(best.what)) < 0 || (words.endsWith(what) === words.endsWith(best.what) && n.length > best.n))) best = { what, where: p, n: n.length };
  }
  if (!best) return { what: words, where: null };
  // "Allen Avenue Ikeja Lagos": the smaller place too is only used to look around.
  return { what: best.what.replace(/\s+state$/, "").trim(), where: best.where };
}

// Towns, local governments and states whose name begins with what was typed.
export function localMatches(q, places, max = 3) {
  const t = tidy(q).replace(/\s+(?:state|lga|local government)$/, "");
  if (t.length < 3) return [];
  const seen = new Set();
  return places
    .filter((p) => !p.part && (tidy(p.name).startsWith(t) || tidy(`${p.name} ${p.state}`) === t))
    .sort((a, b) => Number(tidy(b.name) === t) - Number(tidy(a.name) === t) || a.name.length - b.name.length)
    .filter((p) => {
      const k = `${tidy(p.label || p.name)}|${p.state}`;
      return !seen.has(k) && seen.add(k);
    })
    .slice(0, max);
}

// How much of what was typed is in a result: the ones with every word come first.
export function wordsFound(what, text) {
  const have = ` ${tidy(text)} `;
  const words = withoutLead(tidy(what)).split(" ").filter((w) => w.length > 1);
  return words.length ? words.filter((w) => have.includes(` ${w}`)).length / words.length : 0;
}
