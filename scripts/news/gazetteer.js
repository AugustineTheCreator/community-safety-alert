// Nigerian places the runner can recognise in a story, with a map point for each:
//   states and the FCT (from the app's own list), Lagos neighbourhoods (the app's list),
//   and about 900 towns and LGA seats (GeoNames, via the all-the-cities package).
// No address lookups are made while running: everything is in this list.
import { createRequire } from "node:module";
import { LAGOS_AREAS, STATES } from "../../src/constants/places.js";

const require = createRequire(import.meta.url);

const stateName = (s) => (s.name === "Abuja (FCT)" ? "FCT" : s.name);
// These state names are also ordinary words or other countries, so they only count as
// "X State" ("Niger State", "Delta State").
const STATE_NEEDS_SUFFIX = new Set(["Niger", "Delta", "Rivers", "Plateau", "Cross River", "Imo", "Edo", "Ondo", "Oyo", "Kogi"]);

function nearestState(lat, lng) {
  let best = null;
  for (const s of STATES) {
    const d = (s.lat - lat) ** 2 + ((s.lng - lng) * Math.cos((lat * Math.PI) / 180)) ** 2;
    if (!best || d < best.d) best = { s, d };
  }
  return best.s;
}

let cache = null;

const LANDMARKS = [
  { name: "Third Mainland Bridge", kind: "hood", state: "Lagos", lat: 6.4985, lng: 3.4013 },
  { name: "Eko Bridge", kind: "hood", state: "Lagos", lat: 6.4635, lng: 3.3863 },
  { name: "Carter Bridge", kind: "hood", state: "Lagos", lat: 6.4677, lng: 3.3907 },
  { name: "Otedola Bridge", kind: "hood", state: "Lagos", lat: 6.6386, lng: 3.3598 },
  { name: "Lekki-Epe Expressway", aliases: ["Lekki–Epe Expressway", "Lekki Expressway"], kind: "hood", state: "Lagos", lat: 6.4413, lng: 3.5317 },
  { name: "Lagos-Ibadan Expressway", aliases: ["Lagos–Ibadan Expressway"], kind: "town", state: "Ogun", lat: 6.8429, lng: 3.4573 },
  { name: "Abuja-Kaduna Expressway", aliases: ["Abuja–Kaduna Expressway", "Kaduna-Abuja Expressway", "Abuja-Kaduna highway"], kind: "town", state: "Kaduna", lat: 9.9935, lng: 7.3456 },
  { name: "Benin-Ore Road", aliases: ["Benin-Ore Expressway", "Ore-Benin Road"], kind: "town", state: "Ondo", lat: 6.6735, lng: 5.1004 },
  { name: "Apapa-Oshodi Expressway", kind: "hood", state: "Lagos", lat: 6.4872, lng: 3.3352 },
];

export function loadGazetteer(cities = null) {
  if (cache && !cities) return cache;
  const entries = [];
  const states = [];

  for (const s of STATES) {
    const name = stateName(s);
    const aliases = name === "FCT" ? ["FCT", "Federal Capital Territory", "Abuja"] : STATE_NEEDS_SUFFIX.has(name) ? [`${name} State`] : [name, `${name} State`];
    const e = { name, aliases, kind: "state", state: name, lat: s.lat, lng: s.lng, pop: 1e9 };
    states.push(e);
    entries.push(e);
  }

  for (const a of LAGOS_AREAS) {
    const names = [...new Set([...a.name.split(" / "), ...(a.keys || [])])].filter((n) => n.length >= 3 && n !== "Lagos");
    entries.push({ name: a.name.split(" / ")[0], aliases: names, kind: "hood", state: "Lagos", lat: a.lat, lng: a.lng, pop: 1e6 });
  }

  // Well-known roads and bridges that news stories name instead of a town.
  // Stories often write "the Abuja-Kaduna expressway", so the road word is matched in either case.
  const lowerLast = (n) => n.replace(/ (\w+)$/, (_, w) => ` ${w.toLowerCase()}`);
  for (const l of LANDMARKS) {
    const names = [l.name, ...(l.aliases || [])];
    entries.push({ ...l, aliases: [...new Set([...names, ...names.map(lowerLast)])], pop: 5e5 });
  }

  // Towns: GeoNames admin codes → our states, by majority of nearest state centres.
  const list = (cities || require("all-the-cities")).filter((c) => c.country === "NG");
  const votes = {};
  for (const c of list) {
    const [lng, lat] = c.loc.coordinates;
    const st = stateName(nearestState(lat, lng));
    ((votes[c.adminCode] ||= {})[st] = (votes[c.adminCode][st] || 0) + 1);
  }
  const codeState = Object.fromEntries(Object.entries(votes).map(([code, v]) => [code, Object.entries(v).sort((a, b) => b[1] - a[1])[0][0]]));
  const stateNames = new Set(states.map((s) => s.name));
  for (const c of list) {
    const [lng, lat] = c.loc.coordinates;
    if (stateNames.has(c.name)) continue; // state capitals named like the state are matched as the state
    entries.push({
      name: c.name,
      aliases: [c.name],
      kind: c.featureCode === "PPLA2" ? "lga" : "town",
      state: codeState[c.adminCode] || stateName(nearestState(lat, lng)),
      lat,
      lng,
      pop: c.population || 0,
    });
  }

  const result = { entries, states };
  if (!cities) cache = result;
  return result;
}
