// Nigerian places the runner can recognise in a story, with a map point for each:
//   states and the FCT (from the app's own list), Lagos neighbourhoods (the app's list),
//   all 774 LGAs at their centre point (@some19ice/nigeria-geo-core),
//   (its points are checked against the real boundaries: src/constants/lgas.json, scripts/places/lgas.py),
//   named areas outside Lagos (nigeria-location-data), at their real spot when the map has it (towns.json),
//   else at their LGA's centre,
//   about 900 towns and LGA seats (GeoNames, via the all-the-cities package),
//   and the main highways and bridges where crashes and attacks are often reported.
// No address lookups are made while running: everything is in this list.
import { createRequire } from "node:module";
import { LAGOS_AREAS, STATES } from "../../src/constants/places.js";
import { getLGAs } from "@some19ice/nigeria-geo-core";
import { getPlaces } from "nigeria-location-data";

const require = createRequire(import.meta.url);

const LGA_POINTS = require("../../src/constants/lgas.json");
const TOWN_POINTS = require("./towns.json");
// Local governments the package gives by another name.
const RENAMED = { "Osun|Ataoja": "Osogbo", "Osun|Ayedaade East": "Ifedayo", "Ondo|Oko Igbo": "Okitipupa" };
const pointOf = Object.fromEntries(LGA_POINTS.map(([n, s, lat, lng]) => [`${s === "Abuja (FCT)" ? "FCT" : s}|${n}`, { lat, lng }]));

const stateName = (s) => (s.name === "Abuja (FCT)" ? "FCT" : s.name);
// These state names are also ordinary words or other countries, so they only count as
// "X State" ("Niger State", "Delta State").
const STATE_NEEDS_SUFFIX = new Set(["Niger", "Delta", "Rivers", "Plateau", "Cross River"]);
// Other names papers use for big places.
const EXTRA_ALIASES = { "Port Harcourt": ["P'Harcourt", "P’Harcourt", "Port-Harcourt"], Festac: ["FESTAC Town", "Festac Town"] };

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
  { name: "Nyanya", kind: "town", state: "FCT", lat: 9.0216, lng: 7.5689 },
  { name: "Kunchin Kalgo", aliases: ["Kunchin-Kalgo", "Kuncin Kalgo", "Kuncin-Kalgo"], kind: "town", state: "Zamfara", lat: 11.96, lng: 6.92 },
  { name: "Igbokoda", kind: "town", state: "Ondo", lat: 6.3503, lng: 4.8042 },
  { name: "Great Nigeria House", aliases: ["Great Nigeria Insurance building", "Great Nigeria Insurance House", "GNI building", "GNI House"], kind: "hood", state: "Lagos", lat: 6.4549, lng: 3.3897 },
  { name: "Third Mainland Bridge", kind: "hood", state: "Lagos", lat: 6.4985, lng: 3.4013 },
  { name: "Eko Bridge", kind: "hood", state: "Lagos", lat: 6.4635, lng: 3.3863 },
  { name: "Carter Bridge", kind: "hood", state: "Lagos", lat: 6.4677, lng: 3.3907 },
  { name: "Otedola Bridge", kind: "hood", state: "Lagos", lat: 6.6386, lng: 3.3598 },
  { name: "Lekki-Epe Expressway", aliases: ["Lekki–Epe Expressway", "Lekki Expressway"], kind: "hood", state: "Lagos", lat: 6.4413, lng: 3.5317 },
  { name: "Lagos-Ibadan Expressway", aliases: ["Lagos–Ibadan Expressway"], kind: "town", state: "Ogun", lat: 6.8429, lng: 3.4573 },
  { name: "Abuja-Kaduna Expressway", aliases: ["Abuja–Kaduna Expressway", "Kaduna-Abuja Expressway", "Abuja-Kaduna highway"], kind: "town", state: "Kaduna", lat: 9.9935, lng: 7.3456 },
  { name: "Benin-Ore Road", aliases: ["Benin-Ore Expressway", "Ore-Benin Road"], kind: "town", state: "Ondo", lat: 6.6735, lng: 5.1004 },
  { name: "Apapa-Oshodi Expressway", kind: "hood", state: "Lagos", lat: 6.4872, lng: 3.3352 },
  { name: "Lagos-Badagry Expressway", kind: "hood", state: "Lagos", lat: 6.4612, lng: 3.2201 },
  { name: "Ikorodu Road", kind: "hood", state: "Lagos", lat: 6.5532, lng: 3.3779 },
  { name: "Lagos-Abeokuta Expressway", kind: "town", state: "Ogun", lat: 6.7561, lng: 3.2862 },
  { name: "Sagamu-Benin Expressway", aliases: ["Ore-Sagamu Expressway", "Sagamu-Ore Road"], kind: "town", state: "Ondo", lat: 6.7489, lng: 4.8762 },
  { name: "Kaduna-Zaria Expressway", aliases: ["Kaduna-Zaria Road", "Zaria-Kaduna Expressway"], kind: "town", state: "Kaduna", lat: 10.7512, lng: 7.5689 },
  { name: "Kaduna-Kano Expressway", aliases: ["Zaria-Kano Road", "Kano-Zaria Road", "Kano-Kaduna Expressway"], kind: "town", state: "Kano", lat: 11.5167, lng: 8.0331 },
  { name: "Abuja-Lokoja Road", aliases: ["Abuja-Lokoja Expressway", "Lokoja-Abuja Road"], kind: "town", state: "Kogi", lat: 8.4521, lng: 6.9587 },
  { name: "Lokoja-Okene Road", aliases: ["Okene-Lokoja Road", "Lokoja-Okene Expressway"], kind: "town", state: "Kogi", lat: 7.7516, lng: 6.4479 },
  { name: "Benin-Auchi Road", aliases: ["Auchi-Benin Road", "Benin-Auchi Expressway"], kind: "town", state: "Edo", lat: 6.7486, lng: 6.1513 },
  { name: "Benin-Asaba Expressway", aliases: ["Asaba-Benin Expressway", "Benin-Agbor Road"], kind: "town", state: "Delta", lat: 6.2476, lng: 6.1925 },
  { name: "Onitsha-Enugu Expressway", aliases: ["Enugu-Onitsha Expressway"], kind: "town", state: "Anambra", lat: 6.2535, lng: 7.1014 },
  { name: "Enugu-Port Harcourt Expressway", aliases: ["Port Harcourt-Enugu Expressway", "Enugu-PH Expressway"], kind: "town", state: "Abia", lat: 5.6012, lng: 7.3529 },
  { name: "Port Harcourt-Aba Expressway", aliases: ["Aba-Port Harcourt Expressway", "PH-Aba Expressway"], kind: "town", state: "Rivers", lat: 4.8823, lng: 7.1388 },
  { name: "East-West Road", kind: "town", state: "Rivers", lat: 4.8951, lng: 6.9104 },
  { name: "Kano-Maiduguri Road", aliases: ["Maiduguri-Kano Road", "Kano-Maiduguri Expressway"], kind: "town", state: "Yobe", lat: 11.7468, lng: 11.0012 },
  { name: "Ilorin-Jebba Road", aliases: ["Jebba-Ilorin Road"], kind: "town", state: "Kwara", lat: 8.9014, lng: 4.6188 },
  { name: "Gusau-Sokoto Road", aliases: ["Sokoto-Gusau Road"], kind: "town", state: "Zamfara", lat: 12.4031, lng: 6.4219 },
];

// Area names in the place lists that are too common to mean one place.
const GENERIC = new Set(
  "garage market sabo agric railway junction airport estate central village station road park layout gra government reservation new extension phase quarters barracks motor tollgate express bridge roundabout beach mile school university hospital stadium plaza mall".split(" ")
);
// Peoples and languages, not places ("killings in Idoma communities", "Urhobo youths").
const PEOPLES = new Set(
  "idoma tiv igala ebira igbira berom jukun nupe kanuri hausa fulani yoruba igbo ijaw ijo itsekiri urhobo isoko ibibio efik annang ogoni ikwerre kalabari edo bini esan etsako afemai tarok mwaghavul ngas goemai bachama margi bura chamba mumuye kuteb kataf atyap bajju gbagyi gwari koro eggon alago mada".split(" ")
);
// Settlement names that are also everyday English words; a headline using them rarely means the town.
const COMMON_WORDS = new Set(
  "gold bank federal mission police army camp hill hills river rivers lake ferry gate farm farms ranch forest station market island islands port bridge state central kings queens victory hope unity peace liberty freedom".split(" ")
);
const isGeneric = (n) => n.split(/[\s/-]+/).every((w) => GENERIC.has(w.toLowerCase()) || /^\d+$/.test(w));

// The geo-core package spells state ids like "akwa-ibom" and "fct".
const STATE_BY_ID = Object.fromEntries(
  STATES.map((s) => [s.name === "Abuja (FCT)" ? "fct" : s.name.toLowerCase().replace(/\s+/g, "-"), s.name === "Abuja (FCT)" ? "FCT" : s.name])
);
const placesState = (n) => (n === "Abuja" || n === "FCT" || n === "Federal Capital Territory" ? "FCT" : n);

export function loadGazetteer(cities = null, wikidataTowns = null) {
  if (cache && !cities && !wikidataTowns) return cache;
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

  // All 774 LGAs at their centre point. An LGA named like a state ("Ekiti" in Kwara) is
  // skipped, because the story almost always means the state.
  const lgaByKey = {};
  const stateNamesAll = new Set(STATES.map(stateName));
  for (const l of getLGAs()) {
    const state = STATE_BY_ID[l.stateId];
    if (!state || stateNamesAll.has(l.name) || !l.coordinates) continue;
    const name = RENAMED[`${state}|${l.name}`] || l.name;
    const names = new Set([name]);
    if (name.includes("/")) {
      names.add(name.replace(/\//g, "-"));
      names.add(name.replace(/\//g, " "));
    }
    if (name.includes("-")) names.add(name.replace(/-/g, " "));
    const at = pointOf[`${state}|${name}`] || { lat: l.coordinates.latitude, lng: l.coordinates.longitude };
    const e = { name, aliases: [...names], kind: "lga", state, ...at, was: { lat: l.coordinates.latitude, lng: l.coordinates.longitude }, pop: 2e5 };
    lgaByKey[`${state}|${l.name.toLowerCase()}`] = e;
    entries.push(e);
  }

  // Named areas outside Lagos (Lagos has its own, more exact list above), pinned to their LGA.
  for (const p of getPlaces()) {
    const state = placesState(p.state);
    if (state === "Lagos" || !p.lga || !p.name || p.name.length < 4 || isGeneric(p.name) || PEOPLES.has(p.name.toLowerCase())) continue;
    const lga = lgaByKey[`${state}|${p.lga.toLowerCase()}`];
    if (!lga || p.name === lga.name) continue;
    const spot = TOWN_POINTS[`${state === "FCT" ? "Abuja (FCT)" : state}|${p.name}`];
    entries.push({ name: p.name, aliases: [p.name], kind: "town", state, lat: spot?.[0] ?? lga.lat, lng: spot?.[1] ?? lga.lng, was: lga.was, pop: 1e5 });
  }

  // Towns: GeoNames admin codes → our states, by majority of each town's nearest LGA (state
  // centres alone put long states' towns in the wrong one: Calabar came out in Ebonyi).
  const list = (cities || require("all-the-cities")).filter((c) => c.country === "NG");
  const lgaPoints = Object.values(lgaByKey);
  const nearestLgaState = (lat, lng) => {
    let best = null;
    for (const l of lgaPoints) {
      const d = (l.lat - lat) ** 2 + ((l.lng - lng) * Math.cos((lat * Math.PI) / 180)) ** 2;
      if (!best || d < best.d) best = { d, state: l.state };
    }
    return best?.state || stateName(nearestState(lat, lng));
  };
  const votes = {};
  for (const c of list) {
    const [lng, lat] = c.loc.coordinates;
    const st = nearestLgaState(lat, lng);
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

  // More towns from Wikidata (@geomelon/nigeria, CC0): about 5,400 settlements. Each goes to the
  // state of its nearest LGA centre (within 40 km), and is skipped if we already know a place of
  // that name nearby. Like other towns, they only count when the story says "in X", "X community"…
  const lgaList = Object.values(lgaByKey);
  const known = new Map();
  for (const e of entries) for (const a of e.aliases) (known.get(a.toLowerCase()) || known.set(a.toLowerCase(), []).get(a.toLowerCase())).push(e);
  const km = (a, b) => Math.hypot(a.lat - b.lat, (a.lng - b.lng) * Math.cos((a.lat * Math.PI) / 180)) * 111;
  const wd = wikidataTowns ? { cities: wikidataTowns, regions: [] } : require("@geomelon/nigeria/data.json");
  const regionState = Object.fromEntries(
    (wd.regions || []).map((r) => [r.id, /capital territory/i.test(r.name) ? "FCT" : String(r.name).replace(/ State$/, "")])
  );
  for (const c of wd.cities) {
    const name = String(c.name || "").trim();
    // Skip post offices, "X, Y State", codes, ALL CAPS and long descriptions.
    if (name.length < 4 || name.length > 28 || !/^[A-Z][a-z]/.test(name) || /[,()&\d.]|\s-\s|post office|office|campus|area \d/i.test(name)) continue;
    if (isGeneric(name) || stateNames.has(name) || COMMON_WORDS.has(name.toLowerCase()) || PEOPLES.has(name.toLowerCase())) continue;
    if (!Number.isFinite(c.latitude) || !Number.isFinite(c.longitude)) continue;
    const pt = { lat: c.latitude, lng: c.longitude };
    let near = null;
    for (const l of lgaList) {
      const d = km(pt, l);
      if (!near || d < near.d) near = { l, d };
    }
    if (!near || near.d > 40) continue;
    // The town's own state when the data has it; otherwise its nearest LGA's.
    const rs = regionState[c.regionId];
    const state = rs && stateNames.has(rs) ? rs : near.l.state;
    // Already known in this state (or very close by): keep ours.
    if ((known.get(name.toLowerCase()) || []).some((e) => e.state === state || km(pt, e) < 15)) continue;
    const e = { name, aliases: [name], kind: "town", state, lat: pt.lat, lng: pt.lng, pop: c.population || 0, src: "wikidata" };
    entries.push(e);
    (known.get(name.toLowerCase()) || known.set(name.toLowerCase(), []).get(name.toLowerCase())).push(e);
  }

  const result = { entries, states };
  for (const e of result.entries) {
    const extra = EXTRA_ALIASES[e.name];
    if (extra) e.aliases = [...new Set([...e.aliases, ...extra])];
  }
  if (!cities) cache = result;
  return result;
}
