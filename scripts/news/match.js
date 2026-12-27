// Are two stories about the same incident? Every outlet words it differently ("widow, son, relative
// abducted in Ondo", "Gunmen kidnap mother, son, 1 other"), so several details are compared and
// scored: who and what (in the same words or words that mean the same), how many people, the place,
// and when. Used for a new story against recent reports (pipeline.js), and to join reports that
// were already posted separately (consolidate.js).
//   score ≥ SAME     the same incident
//   score ≥ MAYBE    could be: the AI decides, when there is one
//   below            different
import { distanceKm } from "../../src/lib/distance.js";

const HOUR = 3600e3;
export const SAME = 4;
export const MAYBE = 1.5;

const RELATED = new Set(["violence|kidnapping", "fire|hazard", "accident|disaster", "crime|violence", "crime|kidnapping"].flatMap((x) => [x, x.split("|").reverse().join("|")]));
export const sameKind = (a, b) => a === b || RELATED.has(`${a}|${b}`);
// Things outlets file under different kinds: the same rare word in both headlines says more than the kind.
const EVENTS = [/\bstampede\b|\bcrowd (?:crush|surge)\b/i, /\bexplo(?:sion|des?|ded)\b|\bblast\b/i, /\bcollapse[sd]?\b/i, /\bboat\b|\bcanoe\b|\bcapsize[sd]?\b/i, /\btrain\b/i, /\bpoison\w*/i];
export const alike = (a, b) => sameKind(a.typeValue, b.typeValue) || EVENTS.some((re) => [a, b].every((x) => [x.headlines].flat().some((h) => re.test(h || ""))));

// Words that mean the same person or thing in headlines.
const GROUPS = {
  woman: "woman women mother mothers widow wife housewife lady",
  child: "son daughter child children boy girl teenager teen teenage toddler ward minor baby sibling siblings sister sisters brother brothers",
  student: "student students pupil pupils schoolchildren schoolboy schoolgirl schoolgirls",
  school: "school college classroom classrooms secondary",
  truck: "truck lorry trailer tanker",
  rider: "okada tricycle keke motorcyclist",
  shop: "shop shops store stores",
  house: "house building residential apartment home homes storey",
  market: "market mall plaza",
  station: "station filling petrol fuel nipco nnpc",
  soldier: "soldier soldiers army troops military",
  farmer: "farmer farmers farm",
  worship: "church mosque worshipper worshippers choir pastor priest imam palace monarch chief chiefs",
  boat: "boat canoe capsize capsizes capsized",
  driver: "driver drivers",
  passenger: "passenger passengers traveller travellers commuters",
  politician: "chairman candidate chieftain aspirant senatorial",
  convoy: "convoy rally campaign campaigners supporters supporter thugs",
};
const CANON = new Map(Object.entries(GROUPS).flatMap(([k, v]) => v.split(" ").map((w) => [w, k])));
// Words nearly every incident headline has: they say nothing about which incident it is.
const COMMON = new Set(
  ("the and for with from into over after before amid during while when again fresh another other others more many several scores some suspected alleged allegedly breaking video photos just update updated news state states nigeria nigerian local government area lga community communities village villages town residents resident people persons person victims victim man men north south east west central northern southern " +
    "gunmen gunman bandit bandits kidnapper kidnappers terrorist terrorists insurgents attackers attacker hoodlums assailants armed unknown attack attacks attacked abduct abducts abducted abducting abduction kidnap kidnaps kidnapped kidnapping kill kills killed killing dead die dies died death deaths injure injures injured injury injuries wounded hurt lives life lost claims leaves left shot shoot murder murdered raid invade invaded storm stormed " +
    "fire fires blaze inferno guts gut razes raze destroys destroy destroyed burn burnt engulfs explosion explodes blast crash crashes crashed accident collision collide mishap road highway expressway flood floods rescue rescues rescued rescuing free freed freedom regain release released police arrest arrests arrested suspect suspects operatives security report reports reported says say said confirms confirmed seeks demand demands ransom million billion naira " +
    "one two three four five six seven eight nine ten eleven twelve how what who why that this their his her they them its was were are has have had been being not new day days week month months year years old property goods worth million alarm raises panic tragedy least")
    .split(" "),
);

const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18 };
const toNum = (s) => Number(s) || NUM[String(s).toLowerCase()] || 0;

// People listed one by one: "mother, son, 1 other", "widow, son and teenager", "woman, two children" = 3.
const WHO = "(?:woman|mother|widow|wife|housewife|man|father|husband|son|daughter|child|children|boy|girl|teenager|ward|relative|brother|sister|driver|pastor|priest|others?|resident|friend|neighbou?r)";
export function listed(headline) {
  const h = String(headline || "").toLowerCase().replace(/\b(?:after|months after|days after|who|whose)\b.*$/, "");
  const run = h.match(new RegExp(`(?:(?:\\w+ )?${WHO})(?:\\s*(?:,|and|&|,\\s*and)\\s*(?:\\w+ ){0,2}${WHO})+`));
  if (!run) return 0;
  return run[0].split(/,|\band\b|&/).reduce((n, part) => (part.trim() ? n + (toNum(part.trim().split(/\s+/)[0]) || 1) : n), 0);
}

export function details(headlines, places = []) {
  const skip = new Set(places.flatMap((p) => String(p || "").toLowerCase().split(/[^a-z]+/)));
  const out = new Set();
  for (const h of [headlines].flat()) {
    // "7-year-old", "seven-year-old"; "N10bn", "₦10bn": hardly ever shared by two incidents.
    for (const m of String(h || "").matchAll(/\b(\d{1,2}|[a-z]+)[- ]years?[- ]old\b/gi)) if (toNum(m[1])) out.add(`aged ${toNum(m[1])}`);
    for (const m of String(h || "").matchAll(/(?:₦|\bN)\s?(\d[\d.,]*)\s?(bn|billion|m|million|k)?\b/gi)) out.add(`N${m[1]}${(m[2] || "").toLowerCase()[0] || ""}`);
    for (const w of String(h || "").toLowerCase().replace(/[’']s\b/g, "").split(/[^a-z]+/)) {
      if (w.length < 3 || COMMON.has(w) || skip.has(w)) continue;
      out.add(CANON.get(w) || w.replace(/(sh|ch|ss|x)es$/, "$1").replace(/(?:ies)$/, "y").replace(/([^s])s$/, "$1"));
    }
  }
  return out;
}

// Cities where two fires or robberies on one day are quite possible: sharing the name says less.
const BIG = /^(?:lagos|abuja|kano|ibadan|kaduna|benin|port harcourt|jos|enugu|aba|onitsha|maiduguri|ilorin|abeokuta|zaria|warri|akure|osogbo|owerri|sokoto|makurdi|lokoja|calabar|uyo|bauchi|katsina|yola|minna|asaba)\b/i;
const norm = (s) => String(s || "").toLowerCase().replace(/\b(?:community|village|area|town|local government|lga|council|axis|state|quarters|the)\b/g, " ").replace(/[^a-z]+/g, " ").trim();
const spots = (s) => String(s || "").split(/,|\band\b|\//).map(norm).filter((x) => x.length > 2);

// a, b: { typeValue, headlines, state, placeName, precision, coords, exactPlace, counts, at, atKnown, pubAt }
//   exactPlace: the place in the AI's words ("Ilu-Abo community"), which our map may not know.
export function likeness(a, b) {
  if (!alike(a, b)) return { score: -9, why: "different kinds" };
  const why = [];
  let score = 0;
  const add = (n, w) => {
    score += n;
    why.push(w);
  };

  const names = [a.placeName, b.placeName, a.state, b.state, a.exactPlace, b.exactPlace];
  const [da, db] = [details(a.headlines, names), details(b.headlines, names)];
  const shared = [...da].filter((w) => db.has(w));
  if (!sameKind(a.typeValue, b.typeValue)) add(-0.5, "filed under different kinds");
  else if (a.typeValue !== b.typeValue) add(-1, "not quite the same kind");
  if (shared.length) add(Math.min(4.5, shared.length * 1.5), `both mention ${shared.slice(0, 4).join(", ")}`);

  // How many people. Tolls rise as news comes in, so only a clear difference counts against.
  const taken = (x) => ({ ...(x.counts || {}), ...(x.typeValue === "kidnapping" && !((x.counts || {}).abducted > 1) ? { abducted: Math.max(0, ...[x.headlines].flat().map(listed)) || (x.counts || {}).abducted } : {}) });
  const ca = taken(a);
  const cb = taken(b);
  for (const k of ["abducted", "killed", "injured"]) {
    const [x, y] = [Number(ca[k]) || 0, Number(cb[k]) || 0];
    if (!x || !y) continue;
    if (x === y) add(x > 1 ? (x > 4 ? 2.5 : 1.5) : 0.5, `${x} ${k}`);
    else if (Math.abs(x - y) >= 3 && Math.max(x, y) >= 2 * Math.min(x, y)) add(-2, `${x} and ${y} ${k}`);
    else if (k === "abducted" && Math.abs(x - y) > 1) add(-1, `${x} and ${y} ${k}`);
  }

  // Where.
  if (a.state && b.state && a.state !== b.state) add(-4, "different states");
  else if (a.typeValue === b.typeValue && !/^(?:lagos|fct)$/i.test(a.state || "")) add(0.5, "same state");
  const [sa, sb] = [spots(a.exactPlace).filter((x) => x !== norm(a.state)), spots(b.exactPlace).filter((x) => x !== norm(b.state))];
  const [pa, pb] = [a, b].map((x) => (x.precision && x.precision !== "state" ? norm(x.placeName) : ""));
  const all = [[...sa, pa].filter(Boolean), [...sb, pb].filter(Boolean)];
  const spot = all[0].find((x) => all[1].includes(x));
  if (spot) add(BIG.test(spot) ? 1 : 3.5, `both in ${spot}`);
  else if (pa && pb && a.coords && b.coords) {
    const km = distanceKm(a.coords, b.coords);
    if (km > 60) add(-3, `${Math.round(km)} km apart`);
    else if (km > 15 && a.precision === "hood") add(-2, `${Math.round(km)} km apart`);
  } else if (sa.length && sb.length) add(-1, "different places named");

  // When: by the time in the stories if both give one, otherwise by when they were published.
  if (a.atKnown && b.atKnown) {
    const h = Math.abs(a.at - b.at) / HOUR;
    if (h <= 14) add(1, "same day");
    else if (h > 40) add(-3, `${Math.round(h / 24)} days apart`);
  } else if (Math.abs((a.pubAt || a.at) - (b.pubAt || b.at)) <= 24 * HOUR) add(0.5, "published the same day");
  return { score: Math.round(score * 10) / 10, why: why.join("; ") };
}
