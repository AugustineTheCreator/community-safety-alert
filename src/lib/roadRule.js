// Major roads people can watch for alerts, and whether a report is on one. Plain functions with no
// imports, shared by the app and the phone-notification sender (scripts/news/push.js).
// News rarely gives a map point on a road, so a report counts by its words:
//   - the road is named ("Lagos-Ibadan Expressway", "Ibadan–Lagos road"), or
//   - it's in a town on the road, in one of the road's states.
const R = (id, name, pairs, towns, states, lat, lng) => ({ id, name, pairs, towns, states, lat, lng });
export const ROADS = [
  R("lagos-ibadan", "Lagos–Ibadan Expressway", ["Lagos|Ibadan"], ["Arepo", "Magboro", "Mowe", "Ibafo", "Redemption City", "Redemption Camp", "Sagamu", "Shagamu", "Ogere"], ["Lagos", "Ogun", "Oyo"], 6.95, 3.6),
  R("sagamu-benin", "Sagamu–Ore–Benin Expressway", ["Benin|Ore", "Sagamu|Benin", "Shagamu|Benin", "Sagamu|Ore", "Shagamu|Ore", "Ijebu-Ode|Ore", "Ijebu Ode|Ore", "Sagamu|Ijebu-Ode", "Lagos|Benin"], ["Ore", "Ofosu", "Okada", "Ogbere", "Omotosho", "Ajebandele", "Odigbo", "Ijebu-Ode", "Ijebu Ode"], ["Ogun", "Ondo", "Edo"], 6.75, 4.9),
  R("abuja-kaduna", "Abuja–Kaduna Expressway", ["Abuja|Kaduna"], ["Rijana", "Katari", "Kateri", "Jere", "Tafa"], ["Kaduna", "Niger", "FCT", "Abuja"], 9.95, 7.4),
  R("abuja-lokoja", "Abuja–Lokoja Road", ["Abuja|Lokoja"], ["Gwagwalada", "Kwali", "Abaji", "Koton Karfe", "Koton-Karfe", "Kotonkarfe"], ["FCT", "Abuja", "Kogi"], 8.5, 6.9),
  R("lokoja-benin", "Lokoja–Okene–Auchi–Benin Road", ["Lokoja|Okene", "Okene|Auchi", "Auchi|Benin", "Lokoja|Benin", "Abuja|Benin"], ["Okene", "Itakpe", "Okpella", "Auchi", "Ewu", "Ekpoma", "Ehor"], ["Kogi", "Edo"], 7.1, 6.2),
  R("benin-asaba", "Benin–Asaba Expressway", ["Benin|Asaba", "Benin|Agbor", "Agbor|Asaba", "Benin|Onitsha"], ["Abudu", "Agbor", "Umunede", "Issele-Uku", "Issele Uku", "Ogwashi-Uku", "Ogwashi Uku"], ["Edo", "Delta"], 6.25, 6.15),
  R("onitsha-enugu", "Onitsha–Enugu Expressway", ["Onitsha|Enugu", "Onitsha|Awka", "Awka|Enugu"], ["Awka", "Amansea", "Ugwuoba", "Oji River", "Udi", "Ninth Mile", "9th Mile"], ["Anambra", "Enugu"], 6.28, 7.1),
  R("enugu-ph", "Enugu–Aba–Port Harcourt Expressway", ["Enugu|Port Harcourt", "Aba|Port Harcourt", "Enugu|Aba", "Umuahia|Aba", "Enugu|Umuahia", "Okigwe|Umuahia"], ["Lokpanta", "Umunneochi", "Leru", "Ihube", "Okigwe", "Osisioma", "Oyigbo"], ["Enugu", "Abia", "Imo", "Rivers"], 5.7, 7.4),
  R("east-west", "East–West Road", ["East|West"], ["Ughelli", "Patani", "Kaiama", "Mbiama", "Ahoada", "Emuoha", "Eleme"], ["Delta", "Bayelsa", "Rivers", "Akwa Ibom"], 5.0, 6.5),
  R("benin-warri", "Benin–Sapele–Warri Road", ["Benin|Warri", "Benin|Sapele", "Sapele|Warri"], ["Ologbo", "Sapele", "Oghara"], ["Edo", "Delta"], 5.95, 5.7),
  R("kaduna-kano", "Kaduna–Zaria–Kano Road", ["Kaduna|Kano", "Kaduna|Zaria", "Zaria|Kano"], ["Rigachikun", "Birnin Yero", "Jaji", "Tashar Yari", "Chiromawa", "Kwanar Dangora"], ["Kaduna", "Kano"], 11.2, 7.9),
  R("birnin-gwari", "Kaduna–Birnin Gwari Road", ["Kaduna|Birnin Gwari", "Birnin Gwari|Funtua"], ["Birnin Gwari", "Birnin-Gwari", "Buruku", "Udawa"], ["Kaduna", "Katsina", "Niger"], 10.8, 6.9),
  R("abuja-jos", "Abuja–Keffi–Jos Road", ["Abuja|Keffi", "Keffi|Akwanga", "Akwanga|Jos", "Abuja|Jos", "Keffi|Jos"], ["Nyanya", "Mararaba", "Keffi", "Garaku", "Akwanga", "Riyom", "Hawan Kibo"], ["FCT", "Abuja", "Nasarawa", "Plateau"], 9.1, 8.2),
  R("lafia-makurdi", "Akwanga–Lafia–Makurdi Road", ["Akwanga|Lafia", "Lafia|Makurdi", "Makurdi|Otukpo"], ["Lafia", "Daudu"], ["Nasarawa", "Benue"], 8.1, 8.5),
  R("ibadan-ilorin", "Ibadan–Ogbomoso–Ilorin Road", ["Ibadan|Oyo", "Ibadan|Ogbomoso", "Oyo|Ogbomoso", "Ogbomoso|Ilorin", "Ogbomosho|Ilorin", "Ibadan|Ilorin"], ["Moniya", "Fiditi", "Ogbomoso", "Ogbomosho"], ["Oyo", "Kwara"], 8.0, 4.1),
  R("ibadan-akure", "Ibadan–Ife–Ilesa–Akure Road", ["Ibadan|Ife", "Ife|Ilesa", "Ilesa|Akure", "Ibadan|Akure", "Ife|Ilesha", "Ilesha|Akure"], ["Asejire", "Ikire", "Gbongan", "Ipetu-Ijesa", "Ipetu Ijesa"], ["Oyo", "Osun", "Ondo"], 7.4, 4.5),
  R("akure-benin", "Akure–Owo–Benin Road", ["Akure|Owo", "Owo|Benin", "Owo|Ifon", "Akure|Benin"], ["Owo", "Emure-Ile", "Ifon", "Elegbeka"], ["Ondo", "Edo"], 7.0, 5.7),
  R("lagos-abeokuta", "Lagos–Abeokuta Expressway", ["Lagos|Abeokuta"], ["Sango Ota", "Sango-Ota", "Ifo", "Papalanto", "Ewekoro", "Itori"], ["Lagos", "Ogun"], 6.9, 3.25),
  R("lagos-badagry", "Lagos–Badagry Expressway", ["Lagos|Badagry", "Mile 2|Badagry"], ["Iyana Iba", "Okokomaiko", "Agbara", "Badagry", "Seme"], ["Lagos", "Ogun"], 6.45, 3.0),
  R("lekki-epe", "Lekki–Epe Expressway", ["Lekki|Epe"], ["Ajah", "Sangotedo", "Abijo", "Awoyaya", "Bogije", "Eleko", "Ibeju-Lekki", "Ibeju Lekki"], ["Lagos"], 6.46, 3.7),
  R("maiduguri-damaturu", "Maiduguri–Damaturu Road", ["Maiduguri|Damaturu"], ["Jakana", "Mainok", "Benisheikh", "Ngamdu"], ["Borno", "Yobe"], 11.75, 12.5),
  R("gusau", "Sokoto–Gusau–Funtua Road", ["Gusau|Funtua", "Sokoto|Gusau"], ["Talata Mafara", "Bungudu", "Tsafe", "Kucheri", "Yankara"], ["Sokoto", "Zamfara", "Katsina"], 12.2, 6.6),
];
export const roadById = (id) => BY_ID.get(id) || null;
const BY_ID = new Map(ROADS.map((r) => [r.id, r]));

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const word = (name, text) => new RegExp(`(?<![\\p{L}\\d])${esc(name)}(?![\\p{L}\\d])`, "iu").test(text);
const plain = (s) => String(s || "").replace(/[‐-―]/g, "-").replace(/\s*-\s*/g, "-");
const ROAD_WORD = "(?:-[\\p{L} ]+?)?\\s*(?:express\\s?way|express|highway|motorway|road|axis|route|corridor|way|bridge)";
const NOT_ON_ROADS = new Set(["medical"]);

const wordsOf = (report) => {
  const place = plain(`${report.location || ""}, ${report.locationName || ""}, ${report.source?.exactPlace || ""}`);
  return { place, all: `${place}. ${plain(report.description)}. ${plain(report.source?.headline)}` };
};
// The part of the road the report names, as in its list ("Lagos|Ibadan"), or null.
function pairIn(road, all) {
  for (const p of road.pairs) {
    const [a, b] = p.split("|").map(esc);
    // "Lagos-Ibadan Expressway", "Ibadan/Lagos road", "Lagos-Sagamu-Ibadan highway", "Auchi to Benin road"
    if (new RegExp(`(?<![\\p{L}\\d])(?:${a}(?:-|/| to )(?:[\\p{L}]+(?:-|/))?${b}|${b}(?:-|/| to )(?:[\\p{L}]+(?:-|/))?${a})(?![\\p{L}\\d])${ROAD_WORD}`, "iu").test(all)) return p;
  }
  return null;
}
export const roadNamed = (report, road) => pairIn(road, wordsOf(report).all);

// area: { kind: "road", road: id }
export function onRoad(report, area) {
  const road = BY_ID.get(area?.road);
  if (!road || !report) return false;
  const { place, all } = wordsOf(report);
  if (pairIn(road, all)) return true;
  if (NOT_ON_ROADS.has(report.typeValue)) return false;
  return road.states.some((s) => word(s, place)) && road.towns.some((t) => word(t, place));
}

export function areaFromRoad(road) {
  return { kind: "road", road: road.id, label: road.name, lat: road.lat, lng: road.lng, radiusKm: 1, keys: [] };
}
