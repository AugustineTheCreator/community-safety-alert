// The checks a news story goes through, as plain functions (no network, no database),
// so they can be tested on sample stories:
//   clean → skip sections → classify → severity → place → time → duplicate → confidence
import { MAYBE, SAME, alike, likeness } from "./match.js";
import { aboutSeveral, settleNumbers } from "./numbers.js";
import { CATEGORIES, SKIP_SECTIONS, SKIP_TAGS, STALE } from "./lexicon.js";
import { MAX_AGE_HOURS, MERGE_HOURS, NEAR_MISS_SCORE, PUBLISH_SCORE } from "./config.js";
import { understand } from "./understand.js";
import { better, fromAi, withClock } from "./eventTime.js";
import { clearHarm } from "./evidence.js";
import { whatFrom, whatFromAi, whatLabel } from "../../src/lib/whatRule.js";
import { foreignCountry } from "./foreign.js";

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;

// ---- 2. Clean up ----

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"', ndash: "–", mdash: "—", hellip: "…" };
export function stripHtml(s) {
  return String(s || "")
    .replace(/<!\[CDATA\[|\]\]>/g, "")
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m)
    .replace(/\s+/g, " ")
    .trim();
}

export function canonicalUrl(url) {
  try {
    const u = new URL(url);
    u.hash = "";
    for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid|amp|ref|s$|share)/i.test(k)) u.searchParams.delete(k);
    u.host = u.host.toLowerCase().replace(/^www\./, "");
    u.pathname = u.pathname.replace(/\/amp\/?$/, "/").replace(/\/+$/, "");
    return `${u.protocol}//${u.host}${u.pathname}${u.search}`;
  } catch {
    return String(url || "");
  }
}

// A short, stable id for a link (Firestore document ids can't contain "/").
export function linkKey(url) {
  let h = 5381;
  const s = canonicalUrl(url);
  for (let i = 0; i < s.length; i += 1) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  let h2 = 52711;
  for (let i = s.length - 1; i >= 0; i -= 1) h2 = ((h2 * 31) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36) + h2.toString(36);
}

export function normalize(raw, outlet) {
  const fed = raw.publishedAt ? new Date(raw.publishedAt).getTime() || null : null;
  // Google News shows old stories as new. The page's own date wins when it's clearly earlier.
  const redated = Boolean(raw.pageDate) && (!fed || raw.pageDate < fed - 36 * HOUR);
  return {
    title: stripHtml(raw.title).slice(0, 300),
    summary: stripHtml(raw.summary).slice(0, 600),
    url: canonicalUrl(raw.url),
    outlet: raw.outlet || outlet?.name || "",
    outletId: outlet?.id || raw.outletId || "gnews",
    publishedAt: redated ? raw.pageDate : fed,
    redated,
    tags: (raw.tags || []).map((t) => stripHtml(t)),
  };
}

export function skipReason(story) {
  if (!story.title || !story.url) return "no headline or link";
  if (SKIP_SECTIONS.test(story.url)) return "section: sport, business, opinion or entertainment";
  if (story.tags.some((t) => SKIP_TAGS.test(t))) return "section: sport, business, opinion or entertainment";
  return null;
}

// ---- 3–4. Is it an incident, and what kind? ----

const HURT = /\b(?:\d+|two|three|four|five|six|seven|eight|nine|ten|several|many|scores) (?:\w+ ){0,2}(?:dead|killed|died|injured|hospitali[sz]ed|missing)\b|\b(?:feared dead|lives lost|loses? (?:his|her|their) li(?:fe|ves)|burnt to death|crushed to death)\b/i;

export function classify(text) {
  const results = [];
  for (const c of CATEGORIES) {
    let score = 0;
    let strongHit = false;
    const matched = [];
    for (const r of c.strong) {
      const m = text.match(r);
      if (m) {
        score += 3;
        strongHit = true;
        matched.push(m[0]);
      }
    }
    for (const r of c.weak) {
      const m = text.match(r);
      if (m) {
        score += 1;
        matched.push(m[0]);
      }
    }
    // A kind word plus people hurt ("accident leaves 3 dead") is an incident even without a strong phrase.
    if (score >= 1 && score < 3 && HURT.test(text)) {
      score += 2;
      matched.push(text.match(HURT)[0]);
    }
    const cancelled = c.cancel.map((r) => text.match(r)).filter(Boolean).map((m) => m[0]);
    if (cancelled.length) score -= 3 * cancelled.length;
    results.push({ value: c.value, label: c.label, score, matched, cancelled, strongHit });
  }
  // The first (most serious) category with a strong match wins; otherwise the highest score.
  const strong = results.find((r) => r.strongHit && r.score >= 3);
  let best = strong || results.slice().sort((a, b) => b.score - a.score)[0];
  // "Two killed in bus-truck collision": deaths in a crash are an accident, not violence,
  // unless attackers are named.
  const acc = results.find((r) => r.value === "accident");
  if (best?.value === "violence" && !best.strongHit && acc && (acc.strongHit || acc.score >= 1)) best = { ...acc, score: Math.max(acc.score, best.score) };
  return best && best.score >= 3 ? best : { ...(best || {}), value: null, score: best?.score || 0 };
}

// ---- 5. How serious? ----

const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, several: 3, many: 5, scores: 20, dozens: 24, hundreds: 100, some: 2 };
const toNum = (s) => (/^\d+$/.test(s) ? Number(s) : NUM[s.toLowerCase()] || 0);

export function casualties(text) {
  const out = { killed: 0, injured: 0, abducted: 0, missing: 0 };
  // Ages, money and dates aren't counts of people: "injured 50-year-old man", "N5bn", "2026".
  text = String(text)
    .replace(/\b(?:\d+|[a-z]+)[- ](?:years?|months?)[- ]old\b/gi, "aged")
    .replace(/\b(?:N|₦)\d[\d.,]*\s*(?:bn|billion|m|million|k)?\b/gi, "money")
    .replace(/\b(?:19|20)\d\d\b/g, "year");
  const re = /\b(\d+|an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|several|many|scores|dozens|hundreds|some)\b(?:\s+(?:other|more|persons?|people|passengers|residents|villagers|students|pupils|worshippers|travellers|farmers|soldiers|policemen|officers|women|children|men|family members|occupants|traders|others))?(?:\s+(?:were|have been|are|was|reportedly|allegedly))?\s+(killed|dead|died|die|feared dead|burnt to death|murdered|slaughtered|abducted|kidnapped|injured|wounded|hospitali[sz]ed)\b/gi;
  for (const m of text.matchAll(re)) {
    const n = toNum(m[1]);
    const what = m[2].toLowerCase();
    if (/abduct|kidnap/.test(what)) out.abducted = Math.max(out.abducted, n);
    else if (/injur|wound|hospital/.test(what)) out.injured = Math.max(out.injured, n);
    else out.killed = Math.max(out.killed, n);
  }
  // "kills 3", "claims 4 lives", "has killed four people"
  for (const m of text.matchAll(/\b(?:kills?|killed|claims?|claimed)\s+(\d+|two|three|four|five|six|seven|eight|nine|ten|several|many|scores)(?:\s+(?:lives|people|persons|residents|villagers|passengers))?\b/gi)) out.killed = Math.max(out.killed, toNum(m[1]));
  // "abduct 5 travellers", "killed three villagers"
  for (const m of text.matchAll(/\b(abduct(?:s|ed|ing)?|kidnap(?:s|ped|ping)?|kill(?:s|ed|ing)?|injur(?:e|es|ed|ing))\s+(?:at least\s+|about\s+|over\s+)?(\d+|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|several|many|scores|dozens)\b/gi)) {
    const n = toNum(m[2]);
    const v = m[1].toLowerCase();
    if (/abduct|kidnap/.test(v)) out.abducted = Math.max(out.abducted, n);
    else if (/injur/.test(v)) out.injured = Math.max(out.injured, n);
    else out.killed = Math.max(out.killed, n);
  }
  // "20 missing" after a boat accident or flood
  for (const m of text.matchAll(/\b(\d+|two|three|four|five|six|seven|eight|nine|ten|several|many|scores|dozens)\s+(?:\w+\s+){0,2}(?:missing|unaccounted for|drowned)\b/gi)) out.missing = Math.max(out.missing || 0, toNum(m[1]));
  return out;
}

export function severityOf(category, text, c) {
  if (c.killed > 0 || c.abducted > 0 || c.missing > 0) return "critical";
  if (category === "kidnapping") return "critical";
  if (/\bexplosion\b/i.test(text) && (category === "hazard" || category === "fire")) return "critical";
  if (c.injured > 0 || /\b(?:shot|shooting|gunshots?|stabbed|machete)\b/i.test(text)) return "high";
  if (category === "fire" && /\b(?:market|razes|guts|inferno|plaza|shops)\b/i.test(text)) return "high";
  if (category === "hazard" && /\bcollaps/i.test(text)) return "high";
  if (category === "violence") return "high";
  return "medium";
}

// ---- 6. Where? ----

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Either case: headlines Often Capitalise Every Word ("Killing Passerby At Ogba").
const CONTEXT_BEFORE = "\\b(?:[Ii]n|[Aa]t|[Oo]n|[Nn]ear|[Aa]round|[Aa]long|[Oo]f|[Ff]rom|[Ii]nto|[Ww]ithin|[Aa]cross)\\s+(?:[Tt]he\\s+)?";
const CONTEXT_AFTER = "\\s+(?:[Cc]ommunity|[Aa]rea|[Tt]own|[Vv]illage|[Ll]ocal [Gg]overnment|LGA|[Cc]ouncil|[Aa]xis|[Jj]unction|[Mm]arket|[Ee]state|[Ss]treet|[Rr]oad|[Ee]xpressway|[Hh]ighway|[Bb]ridge|[Mm]otor [Pp]ark|[Pp]ark|[Qq]uarters|[Ss]ettlement|[Mm]etropolis|[Cc]ity|[Ss]tate)";
const RANK = { hood: 4, lga: 3, town: 3, state: 1 };

let compiled = null;
function compile(gaz) {
  if (compiled?.gaz === gaz) return compiled;
  const items = [];
  // "Ode" in "Ijebu Ode" is part of a longer name, not the town of Ode.
  const longer = new Map();
  for (const e of gaz.entries)
    for (const alias of e.aliases) {
      const m = /^([A-Z][a-z]+)[ -]([A-Z][a-z]+)$/.exec(alias);
      if (m) (longer.get(m[2]) || longer.set(m[2], new Set()).get(m[2])).add(m[1]);
    }
  for (const e of gaz.entries) {
    for (const alias of e.aliases) {
      if (alias.length < 3) continue;
      const before = e.kind !== "state" && longer.get(alias);
      const a = `${before ? `(?<!\\b(?:${[...before].map(esc).join("|")})[ -])` : ""}${esc(alias)}`;
      items.push({
        e,
        alias,
        bare: new RegExp(`(?<![\\w-])${a}(?![\\w-])`), // case-sensitive: place names are capitalised
        // ALL-CAPS headlines ("FESTAC GAS EXPLOSION"): only longer names, to avoid acronyms.
        upper: alias.length >= 4 ? new RegExp(`(?<![\\w-])${esc(alias.toUpperCase())}(?![\\w-])`) : null,
        context: new RegExp(`(?:${CONTEXT_BEFORE}${a}(?![\\w-])|(?<![\\w-])${a}${CONTEXT_AFTER}\\b)`),
      });
    }
  }
  compiled = { gaz, items };
  return compiled;
}

// "along Ife-Ede Road", "on the Ibadan–Oyo Expressway": a road named after two towns we know
// is placed between them (or at the one we know).
const ROAD_RE = /\b([A-Z][a-z]+(?:[- ][A-Z][a-z]+)?(?:\s*[-–]\s*[A-Z][a-z]+(?: [A-Z][a-z]+)?){1,3})\s+([Rr]oad|[Ee]xpressway|[Hh]ighway|[Ee]xpress [Rr]oad|[Ff]ederal [Hh]ighway)\b/g;
function townPoint(name, gaz) {
  const n = name.toLowerCase().replace(/-/g, " ");
  const exact = gaz.entries.filter((e) => e.kind !== "state" && e.aliases.some((a) => a.toLowerCase().replace(/-/g, " ") === n || a.toLowerCase() === `ile-${n}`));
  if (exact.length) return exact;
  // "Ife" → Ife Central, Ife East...; "Ede" → Ede North, Ede South
  return gaz.entries.filter((e) => e.kind === "lga" && new RegExp(`^${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} (north|south|east|west|central)$`, "i").test(e.name));
}
export function roadPlace(text, gaz) {
  for (const m of text.matchAll(ROAD_RE)) {
    // "Sagamu-Ijebu-Ode": Sagamu to Ijebu-Ode, not Sagamu-Ijebu to Ode. Every way of splitting it is
    // tried; two towns we know in the same state is best, then two we know, then one.
    let found = null;
    for (const d of m[1].matchAll(/\s*[-–]\s*/g)) {
      const names = [m[1].slice(0, d.index), m[1].slice(d.index + d[0].length)];
      const [a, b] = names.map((n) => townPoint(n, gaz));
      if (!a.length && !b.length) continue;
      const pair = a.flatMap((x) => b.filter((y) => y.state === x.state).map((y) => [x, y]))[0];
      const rank = pair ? 3 : a.length && b.length ? 2 : 1;
      if (!found || rank > found.rank) found = { rank, names, pa: pair ? pair[0] : a[0], pb: pair ? pair[1] : b[0] };
    }
    if (!found) continue;
    const { pa, pb, names } = found;
    const pts = [pa, pb].filter(Boolean);
    const lat = pts.reduce((t, p) => t + p.lat, 0) / pts.length;
    const lng = pts.reduce((t, p) => t + p.lng, 0) / pts.length;
    const state = pts[0].state;
    const name = `${names[0]}-${names[1]} ${m[2].replace(/\b\w/g, (c) => c.toUpperCase())}`;
    return {
      name,
      state,
      lat,
      lng,
      precision: "town",
      label: state === "Lagos" ? `${name}, Lagos` : `${name}, ${state === "FCT" ? "FCT" : `${state} State`}`,
      area: { state, lga: pts[0].name },
    };
  }
  return null;
}

// "Plateau", "Delta", "Rivers", "Niger" and "Cross River" are also ordinary words (and Niger is a
// country), so they only mean the state next to words like these: "Plateau communities",
// "Delta communal crisis", "in Rivers", "Niger govt". They're rewritten as "X State" so the
// rest of the place finding treats them like any other state.
const AMBIGUOUS_STATE_NEXT =
  "State|communit(?:y|ies)|villages?|towns?|attacks?|killings?|massacre|farmers?|youths?|residents|indigenes|natives|govt|government|governor|gov|deputy governor|police|command|CP|assembly|lawmakers?|LG|LGAs?|council|chairmen|monarchs?|traditional rulers?|emirate|boat|crisis|clash|NSCDC|Amotekun|NURTW|APC|PDP|ADC|LP|NDC|chapter|hospital|university|polytechnic|commissioner|cultists?|gunmen|bandits|herders|militants|vigilante|riverine|waterways?|creeks?";
// Case-insensitive, but the state's own name must be written with a capital ("the plateau of
// growth" is not Plateau State); headlines Capitalise Every Word, so the next word can be either.
const AMBIGUOUS_RE = new RegExp(`\\b(plateau|delta|rivers|cross river|niger)(?!\\s+state\\b)(?=\\s+(?:${AMBIGUOUS_STATE_NEXT})\\b)`, "gi");
const AMBIGUOUS_AFTER_RE = /\b(?:in|across|from|of|to|around|at)\s+(plateau|delta|rivers|cross river)\b(?!\s+(?:state|of|and|to|in|that|which|where|flowing|bank|basin|region)\b)/gi;
const AMBIGUOUS_LEAD_RE = /^(Plateau|Delta|Rivers|Cross River|Niger)\s*:/;
const capital = (s) => /^[A-Z]/.test(s);
// "Bandits abduct wedding guests in Niger": the state, unless the country next door is meant.
const IN_NIGER = /\bin Niger(?=\s*(?:$|[.,;:–-]))/g;
const NIGER_STATE_NEWS = /\b(?:bandits?|gunmen|abduct\w*|kidnap\w*|boat|crash\w*|tanker|flood\w*|police|thugs?|vigilant\w*|rally|campaign|APC|PDP|NDC|ADC|governor|LGA|farmers|villagers|communit(?:y|ies)|Minna|Suleja|Bida|Kontagora|Shiroro|Mariga|Rafi)\b/i;
const NIGER_COUNTRY = /\b(?:Niger Republic|Republic of Niger|Niamey|Nigeriens?|junta|Agadez|Diffa|Tahoua|Maradi|Zinder)\b/i;
export function statesInContext(text) {
  if (NIGER_STATE_NEWS.test(text) && !NIGER_COUNTRY.test(text)) text = String(text).replace(IN_NIGER, "in Niger State");
  return String(text)
    .replace(/\bHong Kong\b/g, "") // not Hong in Adamawa
    .replace(/\bC[’'‘]\s?River\b/g, "Cross River State")
    .replace(/\bA[’'‘]\s?Ibom\b/g, "Akwa Ibom")
    .replace(AMBIGUOUS_LEAD_RE, "$1 State:")
    .replace(AMBIGUOUS_RE, (m, st) => (capital(st) ? `${st} State` : m))
    .replace(AMBIGUOUS_AFTER_RE, (m, st) => (capital(st) ? `${m} State` : m));
}

// Universities say where they are.
const CAMPUS = { "BUK|Bayero University": "Kano", "UNILAG|LASU|LASUSTECH|YABATECH": "Lagos", "OAU|Obafemi Awolowo University": "Osun", "UNN": "Enugu", "ESUT": "Enugu", "UNIZIK": "Anambra", "UNIBEN|AAU Ekpoma": "Edo", "UNIPORT": "Rivers", "UNICAL": "Cross River", "UNIJOS": "Plateau", "UNIMAID": "Borno", "UNILORIN|KWASU": "Kwara", "FUTA|AAUA": "Ondo", "FUNAAB|OOU": "Ogun", "EKSU|FUOYE": "Ekiti", "FUTO|IMSU": "Imo", "FUTMINNA": "Niger", "UDUS": "Sokoto", "KASU|ABU Zaria": "Kaduna", "FUGUS": "Zamfara" };
const CAMPUSES = Object.entries(CAMPUS).map(([k, state]) => [new RegExp(`\\b(?:${k})\\b`), state]);
// "ABUJA, Nigeria (AP) —": where the reporter sat.
const DATELINE = /(^|[.\s])[A-Z][A-Za-z ]{2,20}, Nigeria \((?:AP|AFP|Reuters)\)\s*[—–-]+/g;
export function findPlace(rawText, gaz, blocked = null) {
  let raw = String(rawText || "").replace(DATELINE, "$1 ");
  const campus = CAMPUSES.find(([re]) => re.test(raw));
  if (campus) raw = raw.replace(campus[0], `in ${campus[1]} State`);
  const text = statesInContext(raw);
  const road = roadPlace(text, gaz);
  const general = findPlaceGeneral(text, gaz, blocked);
  // A known landmark or neighbourhood beats a road guess; a road beats a state or a whole LGA.
  if (road && (!general || general.precision === "state" || (general.precision !== "hood" && general.state === road.state && !/(?:road|expressway|highway|bridge)\b/i.test(general.name))))
    return road;
  return general;
}

function findPlaceGeneral(text, gaz, blocked = null) {
  const { items } = compile(gaz);
  const found = new Map();
  for (const it of items) {
    if (blocked?.has(it.e.name.toLowerCase())) continue;
    const bare = it.bare.test(text);
    if (!bare && !it.upper?.test(text)) continue;
    const ctx = it.context.test(bare ? text : text.replace(it.upper, it.alias));
    // Short names (Jos, Uyo, Epe) and small towns only count when the story says "in X", "X area"...
    // Big cities (Ibadan, Ilorin) count anywhere.
    const bigCity = it.e.kind === "town" && it.e.pop >= 250000;
    // State names (Osun, Imo, Edo…) count anywhere; the ones that are also ordinary words are
    // handled by statesInContext() below.
    if (!ctx && it.e.kind !== "state" && (it.alias.length < 5 || (it.e.kind === "town" && !bigCity))) continue;
    const prev = found.get(it.e);
    const score = (ctx ? 2 : 1) + RANK[it.e.kind];
    if (!prev || prev.score < score) found.set(it.e, { e: it.e, score, alias: it.alias, ctx });
  }
  const all = [...found.values()];
  if (!all.length) return null;
  const statesNamed = new Set(all.filter((f) => f.e.kind === "state").map((f) => f.e.state));
  const local = all
    .filter((f) => f.e.kind !== "state")
    .map((f) => ({ ...f, score: f.score + (statesNamed.has(f.e.state) ? 3 : 0) - (statesNamed.size && !statesNamed.has(f.e.state) ? 2 : 0) }))
    .sort((a, b) => b.score - a.score || b.e.pop - a.e.pop);
  const best = local[0];
  if (best && (best.ctx || statesNamed.has(best.e.state) || best.e.kind === "hood" || (best.e.kind === "town" && best.e.pop >= 250000))) {
    const e = best.e;
    return {
      name: e.name,
      state: e.state,
      lat: e.lat,
      lng: e.lng,
      precision: e.kind === "hood" ? "hood" : "town",
      label: e.kind === "hood" || e.state === "Lagos" ? `${e.name}, Lagos` : `${e.name}, ${e.state === "FCT" ? "FCT" : `${e.state} State`}`,
      area: e.kind === "hood" ? { state: "Lagos", hood: e.name } : { state: e.state, lga: e.name },
    };
  }
  const st = all.filter((f) => f.e.kind === "state").sort((a, b) => b.score - a.score)[0];
  if (!st) return null;
  return {
    name: st.e.name,
    state: st.e.state,
    lat: st.e.lat,
    lng: st.e.lng,
    precision: "state",
    label: st.e.state === "FCT" ? "Abuja (FCT)" : `${st.e.state} State`,
    area: { state: st.e.state },
  };
}

// ---- 7. When? ----

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

export function incidentTime(text, publishedAt, now = Date.now(), maxAgeHours = MAX_AGE_HOURS) {
  const pub = publishedAt || now;
  const lower = text.toLowerCase();
  const day = /\b(?:today|yesterday|this (?:morning|afternoon|evening)|(?:sun|mon|tues|wednes|thurs|fri|satur)day)\b/i.test(text);
  if (STALE.some((r) => r.test(text))) return { at: null, stale: "about something long past" };
  const year = new Date(now).getUTCFullYear();
  const years = [...text.matchAll(/\b(19|20)(\d\d)\b/g)].map((m) => Number(m[1] + m[2]));
  if (years.length && years.every((y) => y < year) && !/\b(?:this|today|yesterday|on (?:sun|mon|tues|wednes|thurs|fri|satur)day)\b/i.test(text)) {
    return { at: null, stale: "about an earlier year" };
  }
  let at = pub;
  if (/\byesterday\b/.test(lower)) at = pub - DAY;
  const wd = lower.match(/\b(?:on|last|early hours of|night of)\s+(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/);
  if (wd) {
    const target = WEEKDAYS.indexOf(wd[1]);
    const lagos = new Date(pub + HOUR);
    const diff = (lagos.getUTCDay() - target + 7) % 7;
    at = pub - diff * DAY;
  }
  // The clock time or part of the day, when the story gives one.
  const w = withClock(at, text, day, pub);
  if (now - w.at > maxAgeHours * HOUR) return { ...w, stale: `more than ${maxAgeHours} hours old` };
  return { ...w, stale: null };
}

// ---- 8. Already reported? ----

export function shingles(title) {
  const words = String(title || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((x) => x && !["the", "a", "an", "in", "of", "on", "at", "to", "and", "as", "for", "with", "by"].includes(x));
  const out = new Set();
  for (let i = 0; i + 2 < words.length; i += 1) out.add(words.slice(i, i + 3).join(" "));
  if (!out.size && words.length) out.add(words.join(" "));
  return out;
}
export function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter += 1;
  return inter / (a.size + b.size - inter);
}

// existing: recent news reports, each { id, typeValue, placeKey, at, headlines: [..], ... }. The report this
// story is most likely about (match.js), with how sure that is.
const facts = (x) => {
  const [state, name] = String(x.placeKey || "").split("|");
  return {
    typeValue: x.typeValue,
    headlines: x.headlines || [x.title],
    state,
    placeName: name,
    precision: x.precision || (state && state === name ? "state" : name ? "town" : null),
    coords: x.coords || null,
    exactPlace: x.exactPlace || "",
    counts: x.casualties || {},
    at: x.at,
    atKnown: ["time", "part", "day"].includes(x.whenPrecision),
    pubAt: x.pubAt,
  };
};
export const compareReports = (a, b) => likeness(facts(a), facts(b));
// A story about people taken weeks ago ("freed after 21 days"): the dates are far apart on purpose,
// so they say nothing for or against.
const LATER = /\b(?:regain\w*|freed?|frees|release[sd]?|rescue[sd]?|escape[sd]?|reunite[sd]?|in captivity|still (?:held|missing)|remaining|(?:days?|weeks?|months?) after|yet to be|ransom)\b/i;
const FRESH = /\b(?:abducts?|kidnaps?|whisks?|seizes?|strikes? again|fresh (?:attack|abduction|kidnap))\b/i;
const isHeldMatch = (candidate, r) => Boolean(r.held && candidate.typeValue === "kidnapping" && (candidate.pubAt || 0) > (r.pubAt || 0) && !FRESH.test(candidate.title) && (candidate.later || LATER.test(candidate.title)));
const compareLater = (a, b) => likeness({ ...facts(a), atKnown: false, pubAt: 1, at: 1 }, { ...facts(b), atKnown: false, pubAt: 1e13, at: 1e13 });
export function findDuplicate(candidate, existing) {
  const sh = shingles(candidate.title);
  let best = null;
  for (const r of existing) {
    // Close in time: by when it happened, or (when one date is a guess) by when it was published.
    const near = Math.abs((r.at || 0) - candidate.at) <= MERGE_HOURS * HOUR || (r.pubAt && candidate.pubAt && Math.abs(r.pubAt - candidate.pubAt) <= 24 * HOUR);
    if (!near) {
      // Needs clear details in common: another kidnapping in the same state is not a follow-up.
      if (!isHeldMatch(candidate, r)) continue;
      const m = compareLater(candidate, r);
      if (m.score >= SAME && (!best || m.score > best.score)) best = { report: r, why: `follow-up: ${m.why}`.slice(0, 160), score: m.score };
      continue;
    }
    if (r.headlines.some((h) => jaccard(sh, shingles(h)) >= 0.6)) return { report: r, why: "same headline", score: 9 };
    const m = compareReports(candidate, r);
    if (m.score >= MAYBE && (!best || m.score > best.score)) best = { report: r, why: `same incident: ${m.why}`.slice(0, 160), score: m.score };
  }
  return best;
}

// ---- 9. How sure are we? ----

export function confidence({ score, precision, at, outlets = 1, trackRecord = 0.7 }, now = Date.now(), maxAgeHours = MAX_AGE_HOURS) {
  const words = Math.min(35, score * 7);
  const place = { hood: 25, town: 20, state: 10 }[precision] || 0;
  const age = now - at;
  const recent = age < 6 * HOUR ? 15 : age < 24 * HOUR ? 10 : age < maxAgeHours * HOUR ? 5 : 0;
  const many = outlets >= 3 ? 15 : outlets === 2 ? 10 : 5;
  const record = Math.round(10 * Math.max(0, Math.min(1, trackRecord)));
  return Math.round(words + place + recent + many + record);
}

const SHORT = { kidnapping: "Kidnapping", violence: "Attack", hazard: "Hazard", fire: "Fire", disaster: "Flood or storm", accident: "Accident", medical: "Health emergency", crime: "Robbery or theft" };

export function describe(story, cls, place, c, what = null) {
  return describeFrom({ typeValue: cls.value, what, fallback: cls.label, label: place.label, placeName: place.name, casualties: c, outlet: story.outlet });
}

// Kidnappings: how many were taken, how many are back, how many are still held.
export function tally(c = {}) {
  const taken = c.abducted || 0;
  const back = (c.rescued || 0) + (c.released || 0) + (c.escaped || 0);
  return { taken, back, held: taken ? Math.max(0, taken - back - (c.killedCaptives || 0)) : null };
}

export function describeFrom({ typeValue, what = null, fallback = "Incident", label, placeName = "", casualties: c = {}, outlet, record = null }) {
  const parts = [];
  if (c.killed) parts.push(`${c.killed} killed`);
  if (c.abducted) parts.push(`${c.abducted} abducted`);
  if (c.injured) parts.push(`${c.injured} injured`);
  if (c.missing) parts.push(`${c.missing} missing`);
  const t = tally(c);
  if (typeValue === "kidnapping" && t.back) parts.push(`${t.back} ${c.rescued ? "rescued" : c.released ? "released" : "escaped"}${t.held !== null ? `, ${t.held ? `${t.held} still held` : "none still held"}` : ""}`);
  const counts = parts.length ? `: ${parts.join(", ")}` : "";
  const on = /\b(?:expressway|highway|road|bridge|way)\b/i.test(placeName) ? "on the" : "in";
  const verb = record ? "recorded" : "reported";
  return `${whatLabel(what, typeValue) || SHORT[typeValue] || fallback} ${verb} ${on} ${label}${counts}, according to ${outlet || "the news"}.`.slice(0, 1000);
}

// ---- Follow-up stories ----

// A later story saying the incident is over.
const OUTCOMES = [
  { kinds: ["kidnapping"], re: /\b(?:(?<!to )(?:rescue[sd]?|frees?|freed|release[sd]?)\s+(?:[\w-]+\s+){0,4}(?:victims?|captives?|hostages?|abductees?|students?|pupils?|passengers?|travell?ers?|farmers?|villagers?|worshippers?|residents?|wom[ae]n|m[ae]n|boys?|girls?|children|persons?|people|kids|teachers?|chieftains?|monarchs?|priests?|pastors?)|(?:victims?|captives?|hostages?|abductees?|students?|pupils?|passengers?|travell?ers?|farmers?|villagers?|worshippers?|residents?|wom[ae]n|m[ae]n|boys?|girls?|children|persons?|people|kids|teachers?|chieftains?|monarchs?|priests?|pastors?)\s+(?:[\w-]+\s+){0,3}(?:were|have been|has been|are|now)\s+(?:rescued|freed|released)|regain(?:ed|s)? (?:their |his |her )?freedom|reunited with)\b/i, text: "victims rescued or released" },
  // Further down the story: "the victim has since been rescued", "the 15-year-old was rescued on Sunday",
  // "was found alive", "has returned home". Not "efforts to rescue" or "yet to be released".
  { kinds: ["kidnapping"], re: /\b(?:victims?|captives?|hostages?|abductees?|teen(?:ager)?s?|girls?|boys?|students?|pupils?|children|kids|wom[ae]n|m[ae]n|minors?|she|he|they|all (?:the )?\w+|\d+-year-old|\d+ of them)\s+(?:[\w-]+\s+){0,3}?(?:was|were|has|have|had|is|are)\s+(?:since\s+|now\s+|finally\s+|safely\s+|eventually\s+)?(?:been\s+)?(?:since\s+|safely\s+)?(?:rescued|freed|released|found alive|found safe|reunited)\b(?![^.]{0,25}\b(?:from (?:hospital|custody|detention|prison)|on bail)\b)|\b(?:found alive|returned home safely|returned safely|regained (?:their |his |her )?freedom)\b/i, text: "victims rescued or released" },
  { kinds: ["fire", "hazard"], re: /\b(?:put out|extinguished|brought under control|contained the fire|fire was contained)\b|\b(?:contains?|contained|puts? out|extinguish(?:es|ed)?|quells?|quelled)\b.{0,30}\b(?:fire|inferno|blaze)\b/i, text: "fire put out" },
  { kinds: ["accident", "disaster", "hazard"], re: /\b(?:road (?:has been )?(?:re)?opened|traffic (?:has been )?restored|rescue operation (?:has )?ended|search (?:has been )?called off)\b/i, text: "rescue over / road reopened" },
];
export function detectOutcome(text, typeValue) {
  return OUTCOMES.find((o) => o.kinds.includes(typeValue) && o.re.test(text))?.text || null;
}

// "‘We can’t aid terrorists killing our children’": someone's words, not a report.
export function isQuote(title) {
  const t = title.trim();
  if (/^[‘'“"]/.test(t) && /[’'”"]$/.test(t)) return true;
  // First-person accounts: "Bandits cut off my son's hand… — Plateau farmer", "victims recount ordeal"
  const body = t.replace(/^[^:]{0,20}:\s*/, "");
  return /\b(?:my|our|we)\b/i.test(body) || /\b(?:I|I’m|I'm|I’ve|I've)\s/.test(body) || /\b(?:recounts?|narrates?|ordeals?)\b/i.test(t);
}
// What kind of story it is, when it isn't a fresh incident.
const STORY_KINDS = [
  // "Solar panels caused Sokoto market fire – NEMA": the finding, not the fire.
  { re: /\bcaused\b.{0,50}\b(?:fire|explosion|collapse|crash|blast)\b\s*(?:[–—-]|,|:)/i, decision: "near", reason: "about the cause of something that already happened; check before publishing" },
  { re: /\b(?:recap|top stories|round-?up|reported across nigeria|and other stories|other top stories)\b/i, decision: "drop", reason: "a roundup of several stories" },
  // "FG names seven terror financiers", "FRSC deploys 1,015 officers", "commissions crash clinic", "decorates 14 officers"
  { re: /\b(?:names?|sanctions?|designates?|lists?)\b.{0,60}\b(?:financiers?|financing|sponsors?)\b|\bterror(?:ism)? financing\b|\bdeploys? [\d,]+ (?:\w+ )?(?:officers|personnel|men|operatives)\b|\b(?:commissions?|inaugurates?|decorates?|unveils?|launches)\b.{0,60}\b(?:clinic|officers?|stations?|trucks?|cent(?:re|er)s?|vehicles|laborator(?:y|ies))\b|\b(?:security|n\d+(?:\.\d+)?\s?(?:bn|billion)) (?:\w+ )?budget\b/i, decision: "drop", reason: "an announcement, not an incident" },
  // "US warns of possible Christmas attacks", "Fears of Christmas attacks", "Fresh attacks on Plateau coming", "raise the alarm over"
  { re: /^fears? of\b|\bwarns? (?:of|against)\b|\b(?:possible|potential(?:ly)?|imminent|planned|looming|impending)\b.{0,40}\b(?:attacks?|violence|terror\w*|invasion)\b|\battacks?\b.{0,30}\b(?:coming|looming|imminent)\b|\bthreat level\b|\bsighted\b|\braises? (?:the )?alarm over\b/i, decision: "near", reason: "a warning, not something that happened; check before publishing" },
  // "Measles kills 119 in 10 months – Report", "42 Nigerians killed every day… – ACLED"
  { re: /\b(?:in|over|within) (?:the )?(?:\d+|past|last|first|two|three|six|ten|twelve) (?:\w+ )?(?:months|years|weeks)\b|\bevery (?:day|week|month|year)\b|\b(?:annually|so far this year|since january)\b|\bin (?:19|20)\d\d\b|[–—-]\s*(?:report|study|survey|data|acled|amnesty|unicef|ncdc|nbs)\s*$/i, decision: "drop", reason: "statistics or a report, not one incident" },
  // "Six months in captivity…", "78 days after…", "500 abducted after 119 days"
  { re: /\b\d+ (?:days|weeks|months|years) (?:in captivity|after|later)\b|\b(?:months|weeks|days) in captivity\b|\bafter \d+ (?:days|weeks|months)\b|\bstill in captivity\b/i, decision: "drop", reason: "an old incident, still going on" },
  // "To be buried December 22", "Five more victims buried"
  { re: /\b(?:to be buried|buried|burial|laid to rest|funeral|mass burial)\b/i, decision: "drop", reason: "a burial story, the incident is past" },
  // "Troops kill 21 terrorists, destroy camps", "Joint military offensive neutralize terrorists"
  { re: /^(?:[\w’'.-]+\s+){0,3}(?:troops|army|soldiers|military|naf|air force|police|operatives|dss|nscdc|amotekun|vigilantes?|hunters)\b[^.]{0,30}\b(?:neutrali[sz]es?|neutrali[sz]ed|kill(?:s|ed)? (?:\w+ ){0,2}(?:terrorists|bandits|insurgents|militants|kidnappers|gunmen|criminals)|destroy(?:s|ed)? (?:\w+ ){0,2}camps?|dislodge[sd]?|bombard(?:s|ed)?|air ?strikes?|repel(?:s|led)?|foil(?:s|ed)?|offensive|clearance operation|raid(?:s|ed)? (?:\w+ ){0,2}(?:camps?|hideouts?|enclaves?|dens?))\b/i, decision: "drop", reason: "a security forces' operation, not an attack on people" },
  { re: /^(?:[\w’'.-]+\s+){0,3}(?:military|nigerian army|naf|air force)\b[^.]{0,20}\bair ?strikes?\b/i, decision: "drop", reason: "a security forces' operation, not an attack on people" },
  // "Adeleke mourns…", "Tinubu redeems pledge to fire victims", "Regulators probe…", "police deny…", "FG committed to rescuing…"
  { re: /^(?:[\w’'.,:&-]+\s+){0,4}(?:mourns?|condoles?|commiserates?|sympathi[sz]es?|condemns?|redeems?|pledges?|donates?|relief materials|probes?|investigates?|den(?:y|ies)|vows?|assures?|urges?|calls? for|appeals?|begs?|accuses?|committed to|reacts?|visits?|demands?)\b/i, decision: "near", reason: "a reaction or statement; check before publishing" },
];
// "Soldiers kill 14 terrorists in Adamawa", "14 terrorists killed as troops unleash ground, air firepower".
const FORCES = "(?:troops?|army|soldiers?|military|naf|air force|police|security (?:forces|operatives|agencies)|joint (?:military|task|security)[\\w ]*|dss|nscdc|mnjtf)";
const FIGHTERS = "(?:terrorists?|bandits?|insurgents?|militants?|kidnappers?|gunmen|boko haram|iswap)";
const DOWNED = "(?:kill(?:s|ed|ing)?|neutrali[sz]e[sd]?|eliminate[sd]?)";
const OPERATION = [new RegExp(`\\b${FORCES}\\b[^.]{0,40}\\b${DOWNED}\\b[^.]{0,25}\\b${FIGHTERS}\\b`, "i"), new RegExp(`\\b${FIGHTERS}\\b[^.]{0,12}\\b(?:killed|neutrali[sz]ed|eliminated)\\b (?:as|by|in|during|after)\\b[^.]{0,30}\\b${FORCES}\\b`, "i"), /^(?:[\w’'.-]+\s+){0,2}(?:police|troops|soldiers|army)\b[^.]{0,40}\b(?:recover|destroy)s?\b[^.]{0,40}\b(?:explosives?|ieds?|bomb-making|motorcycles|arms|ammunition|weapons)\b/i];
export function isOperation(title) {
  if (/\b(?:rescue[sd]?|free[sd]?|kidnapped|abduct\w*|residents|villagers|civilians?|farmers|ambush(?:es|ed)? (?:troops|soldiers|police)|(?:soldier|policem[ae]n|officer)s? killed)\b/i.test(title)) return false;
  return OPERATION.some((re) => re.test(title));
}
export function storyKind(title) {
  const k = STORY_KINDS.find((x) => x.re.test(title)) || null;
  // "Bandits demand N140m ransom", "Kidnappers vow…": the attackers acting is the incident itself.
  if (k?.decision === "near" && /^(?:[\w’'.,:&-]+\s+){0,4}?(?:bandits|kidnappers|abductors|gunmen|terrorists|herders|cultists|robbers|insurgents)\b/i.test(title)) return null;
  return k;
}
// "Christmas stampedes kill 52", "THE WEEK: … 40 dead, 100 abducted": a total over several incidents,
// each with a report of its own. As one report it puts everybody at one of the places.
const TALLY = /\b(?:stampedes|massacres|explosions|tragedies|disasters|incidents)\b/i;
// "11 killed in Ebonyi stampede as tragedies spread" is still about one: what follows "as" is left out.
const isTally = (title, t = String(title).replace(/\s+as\s.*$/i, "")) => /^(?:the|this|last) week\b|\bweek in review\b/i.test(t) || (TALLY.test(t) && /\b\d+\b/.test(t) && /\b(?:kill\w*|die[sd]?|dead|deaths?|toll|injur\w*|abduct\w*)\b/i.test(t));
// "Monarch seeks sustained operations on bandits", "Group faults peace claims after abduction": the news
// is what somebody said. "Tinubu condemns killing as bandits murder 12" does say what happened.
const TALKS = /^(?:[^:]{0,40}:\s*)?((?:[\w’'.,&-]+\s+){1,6}?)(?:seeks?|faults?|warns?|calls? (?:for|on)|urges?|demands?|tasks?|laments?|slams?|knocks|wants?|advocates?|decr(?:y|ies)|reacts?|reads? (?:the )?riot act)\b(.*)$/i;
const HAPPENED = /\b(?:kill(?:s|ed|ing|ings)?|die[sd]?|dead|deaths?|murder\w*|abduct(?:s|ed)?|kidnap(?:s|ped)?|attack(?:ed)?|shot|shoot|injured|wounded|burnt|razed?s?|guts?|missing|trapped|collapse[sd]?|drown\w*|crash(?:es|ed)?|hits?|outbreak)\b/i;
const ATTACKERS = /\b(?:bandits|kidnappers|abductors|gunmen|terrorists|herders|cultists|robbers|insurgents|captors)\b/i;
export function onlyTalk(title) {
  const m = TALKS.exec(String(title || ""));
  return Boolean(m) && !ATTACKERS.test(m[1]) && !HAPPENED.test(m[1]) && !HAPPENED.test(m[2]);
}
// "ADC alleges assassination attempt": a political side's word against another's.
const PARTY_CLAIM = /\b(?:ADC|APC|PDP|NDC|NNPP|LP|APGA|SDP|Labour Party|opposition|campaign|supporters|party|aide|spokes\w+)\b[^:]{0,30}\b(?:alleges?|claims?)\b/i;

// "Police arrest two suspected kidnappers…", "Court remands 3 over…": the danger has passed.
const AFTERMATH_RE = /^(?:[\w’'.-]+\s+){0,4}(?:arrests?|arrested|nabs?|nabbed|apprehends?|apprehended|parades?|paraded|arraigns?|arraigned|sentences?|sentenced|convicts?|convicted|remands?|remanded|jails?|jailed|bursts?|busts?|busted)\b|^suspected\b.{0,60}\b(?:arrested|nabbed|paraded|arraigned|in custody)\b/i;
// "Woman confesses to hiring hitmen", "six survivors conscious", "govt moves 3 victims to Calabar".
const AFTER_RE = /\bconfess(?:es|ed)?\b|\bI killed\b|\bsurvivors?\b.{0,40}\b(?:conscious|recover\w*|recuperat\w*|discharged)\b|\bmoves? (?:\w+ )?(?:victims|survivors)\b|\bvictims?\b.{0,20}\b(?:discharged|recuperat\w*|identified)\b/i;
export function isAftermath(title) {
  return AFTERMATH_RE.test(title.trim()) || AFTER_RE.test(title);
}

// For reports already posted under older rules: the reason it would be skipped today, from the
// headline alone. Only clear-cut reasons; anything that needs judgement is left alone.
export function recheckReason(headline, typeValue) {
  const t = String(headline || "").trim();
  if (!t) return null;
  if (isQuote(t)) return "a quote or personal account, not a report of an incident";
  const u = understand(t);
  if (u.not) return `not an incident (${u.not})`;
  if (isAftermath(t)) return "an arrest or court story";
  const k = storyKind(t);
  if (k?.decision === "drop") return k.reason;
  // Reaction-led stories ("Regulators probe…", "Governor mourns…") go to the review list today
  // instead of being posted, so ones posted under older rules are closed too.
  if (k) return "a reaction or follow-up story, not a new incident";
  const o = detectOutcome(t, typeValue);
  if (o) return `already over (${o})`;
  return null;
}

// Past incidents are kept on record if they're at most this old, and this sure.
export const RECORD_MAX_DAYS = 45;
export const RECORD_SCORE = 35;

const SEV_RANK = { low: 1, medium: 2, high: 3, critical: 4 };
const STAMPEDE = /\bstampede\b|\bcrowd (?:crush|surge)\b/i;
// What a follow-up story changes: higher counts, higher seriousness, or an outcome.
export function followUp(prev, next) {
  const before = prev.casualties || {};
  const after = {};
  const changed = [];
  // "The remaining 11 regain freedom", "another 5 rescued": these add to the ones before.
  const adds = /\b(?:remaining|other|another|additional|more|last|rest of the)\b/i.test(next.title || "");
  for (const k of ["killed", "injured", "abducted", "missing", "rescued", "released", "escaped", "displaced"]) {
    const was = before[k] || 0;
    const now = was && aboutSeveral(next.title) ? was : next.casualties?.[k] || 0;
    after[k] = adds && ["rescued", "released", "escaped"].includes(k) && now && was ? was + now : Math.max(was, now);
    if (k !== "abducted" && after.abducted && ["rescued", "released", "escaped"].includes(k)) after[k] = Math.min(after[k], after.abducted);
    if (after[k] > was) changed.push(`${after[k]} ${k}`);
  }
  const severity = (SEV_RANK[next.severity] || 0) > (SEV_RANK[prev.severity] || 0) ? next.severity : prev.severity;
  let outcome = next.outcome || null;
  // "7 of 18 rescued": good news, but not over while people are still held.
  if (outcome && prev.typeValue === "kidnapping") {
    // "Kaduna victims regain freedom after 3 weeks": no number, and nobody said to be left behind.
    const was = tally(before);
    const now = tally(after);
    if (now.held && now.back === was.back && detectOutcome(next.title || "", "kidnapping") && !/\b(?:some|one of|two of|\d+ of|few|part of|others?|remaining|still|yet to|more)\b/i.test(next.title || "")) {
      after.released = (after.released || 0) + now.held;
      changed.push("everyone released");
    }
    const t = tally(after);
    if (t.held) outcome = null;
    if (t.back) changed.push(t.held ? `${t.held} still held` : `all ${t.taken || t.back} back`);
  }
  const uniq = [...new Set(changed)];
  return { casualties: after, severity, changed: uniq, outcome, any: uniq.length > 0 || severity !== prev.severity || Boolean(outcome) };
}

// ---- What admins taught it (newsFeedback) ----

// feedback: [{ kind: "not-incident" | "wrong-kind" | "wrong-place", headline, matched, fromType, toType, fromPlace }]
export function learnFrom(feedback = []) {
  const notShingles = [];
  const phraseNeg = {};
  const kindFix = new Map();
  const placeWrong = {};
  for (const f of feedback) {
    const phrases = (f.matched || []).map((m) => String(m).toLowerCase());
    if (f.kind === "not-incident") {
      if (f.headline) notShingles.push(shingles(f.headline));
      for (const ph of phrases) phraseNeg[ph] = (phraseNeg[ph] || 0) + 1;
    } else if (f.kind === "wrong-kind" && f.fromType && f.toType) {
      for (const ph of phrases) kindFix.set(`${f.fromType}|${ph}`, f.toType);
    } else if (f.kind === "wrong-place" && f.fromPlace) {
      const k = String(f.fromPlace).toLowerCase();
      placeWrong[k] = (placeWrong[k] || 0) + 1;
    }
  }
  return {
    notShingles,
    penalized: new Set(Object.keys(phraseNeg).filter((k) => phraseNeg[k] >= 2)),
    kindFix,
    blockedPlaces: new Set(Object.keys(placeWrong).filter((k) => placeWrong[k] >= 2)),
    size: feedback.length,
  };
}

// The whole pipeline for one story. Returns { decision, reason, ... }:
//   decision "publish" | "merge" | "near" | "drop"
export function assess(raw, outlet, ctx) {
  const now = ctx.now || Date.now();
  const story = normalize(raw, outlet);
  const base = { title: story.title, url: story.url, outlet: story.outlet };
  if (!ctx.force && ctx.seen?.has(linkKey(story.url))) return { ...base, decision: "skip", reason: "already handled" };
  const skip = skipReason(story);
  if (skip) return { ...base, decision: "drop", reason: skip };
  const article = stripHtml(raw.article || "").slice(0, 3000);
  // Another country's news (the app covers Nigeria only), whatever the admins let the AI change.
  const abroad = ctx.force ? null : ctx.hint?.abroad || foreignCountry({ title: story.title, text: `${story.summary} ${article.slice(0, 900)}`, outlet: story.outlet, hasPlace: () => Boolean(findPlace(`${story.title}. ${story.summary}`, ctx.gazetteer)) });
  if (abroad) return { ...base, decision: "drop", reason: `outside Nigeria (${abroad})`, ...(ctx.hint ? { ai: ctx.hint } : {}) };
  const firstPara = article.split(/(?<=\.)\s+/).slice(0, 3).join(" ");
  const text = `${story.title}. ${story.summary}`;
  const learn = ctx.learn;
  if (!ctx.force && learn?.notShingles.some((sh) => jaccard(shingles(story.title), sh) >= 0.5)) {
    return { ...base, decision: "drop", reason: "like a story admins marked not an incident" };
  }
  let cls = classify(text);
  if (!cls.value && article) cls = classify(`${text} ${firstPara}`);
  // The fuller reading (verbs in every form, who, how many, where the story is in the incident's life).
  const u = understand(story.title, [story.summary, firstPara].filter(Boolean).join(" "));
  // The AI reader's verdict (ai.js), when there is one and it's sure: it has read the whole story.
  const hint = ctx.force ? null : ctx.hint || null;
  // The AI says no, but the headline says people were killed or taken, or a place burnt: an admin should
  // look, so it carries on and ends as a near miss (evidence.js).
  const doubted = hint?.notIncident && !hint.abroad && hint.raw?.incident === false && clearHarm(story.title);
  if (hint?.notIncident && !doubted) return { ...base, decision: "drop", reason: `AI: not an incident (${hint.why || "not a report of one"})`, ai: hint, ...(cls.value ? { category: cls.value } : {}) };
  if (hint?.phase) u.phase = hint.phase;
  const ruleCounts = { ...u.counts };
  if (hint?.counts) for (const [k, v] of Object.entries(hint.counts)) if (Number.isFinite(v) && v > (u.counts[k] || 0)) u.counts[k] = v;
  if (!ctx.force && u.not && !(hint?.incident && !hint.noAdd) && !(cls.value && cls.strongHit && !/sport|politics|life event/.test(u.not))) {
    return { ...base, decision: "drop", reason: `not an incident (${u.not})`, ...(cls.value ? { category: cls.value } : {}) };
  }
  if (!cls.value && u.kind) cls = { value: u.kind, label: u.kind, score: u.score, matched: u.signals, cancelled: [], strongHit: u.score >= 4, understood: true };
  if (cls.value && learn?.penalized.size && !ctx.force) {
    const hits = cls.matched.filter((m) => learn.penalized.has(m.toLowerCase()));
    if (hits.length) {
      cls = { ...cls, score: cls.score - 3 * hits.length };
      if (cls.score < 3) return { ...base, decision: "drop", reason: `learned: "${hits[0]}" was not an incident before`, category: cls.value };
    }
  }
  if (!cls.value && hint?.incident && hint.kind && !hint.noAdd) cls = { value: hint.kind, label: hint.kind, score: 4, matched: ["AI"], cancelled: [], strongHit: true, understood: true };
  if (hint?.incident && hint.kind && !hint.keepKind && cls.value && cls.value !== hint.kind && hint.sure >= 0.85) cls = { ...cls, value: hint.kind, label: hint.kind, relabelled: true };
  // "Truck kills military officer": a crash, not an attack.
  if (cls.value === "violence" && /\b(?:trucks?|trailers?|tankers?|lorry|bus|car|vehicle|train|reckless driver)\b(?:\s+\w+){0,2}\s+(?:kills?|crush(?:es)?|knocks?|hits?|runs? over)\b/i.test(story.title) && !/\b(?:bomb|gunm[ae]n|terror|bandit)/i.test(story.title)) cls = { ...cls, value: "accident", label: "accident", relabelled: true };
  // A crowd crush: outlets and the AI call it violence, medical or an accident; one type keeps them together.
  if (cls.value && STAMPEDE.test(story.title) && !/\b(?:gunm[ae]n|bandits|terrorists|shoot\w*|shot)\b/i.test(story.title)) cls = { ...cls, value: "disaster", label: "disaster", relabelled: true };
  if (!cls.value && ctx.force && ctx.forceCategory) cls = { value: ctx.forceCategory, label: ctx.forceCategory, score: 3, matched: [] };
  if (!cls.value) {
    return { ...base, decision: "drop", reason: cls.cancelled?.length ? `not an incident (${cls.cancelled[0]})` : "not about an incident" };
  }
  if (learn?.kindFix.size) {
    const fix = cls.matched.map((m) => learn.kindFix.get(`${cls.value}|${m.toLowerCase()}`)).find(Boolean);
    if (fix) cls = { ...cls, value: fix, label: fix, relabelled: true };
  }
  const blocked = learn?.blockedPlaces;
  let place = findPlace(text, ctx.gazetteer, blocked);
  // The AI names the place from the whole article ("Ijebu-Ode, Ogun"): look it up the same way.
  // It also replaces a place the rules picked wrongly (where a victim came from, where an official
  // spoke), but only when it's very sure and the story really names the AI's place.
  if (hint?.incident && (hint.place || hint.state)) {
    const aiState = /\b(?:abuja|fct|federal capital)\b/i.test(hint.state || "") ? "FCT" : hint.state || "";
    const all = `${text} ${article}`.toLowerCase();
    const said = (n) => n === "FCT" ? /\b(?:abuja|fct|federal capital)\b/.test(all) : n && n.length > 2 && all.includes(n.toLowerCase());
    const inState = aiState && (aiState === "FCT" ? "FCT" : `${aiState} State`);
    const named = [hint.place, inState && !hint.place.includes(aiState) && inState].filter(Boolean).join(", ");
    // A state the story never mentions is the AI's guess: the place itself knows better.
    const guessed = hint.place && aiState && !said(aiState);
    let fromAi = (guessed && findPlace(`in ${hint.place}`, ctx.gazetteer, blocked)) || findPlace(`in ${named}`, ctx.gazetteer, blocked);
    // "Abacha Bridge, Abuja" isn't Abacha in Anambra: a place of that name in another state than the one
    // the story gives is a different place, so only the state is used.
    if (fromAi && aiState && !guessed && fromAi.state !== aiState) {
      const parts = hint.place.split(",").map((x) => findPlace(`in ${x.trim()}, ${inState}`, ctx.gazetteer, blocked));
      fromAi = parts.find((x) => x?.state === aiState && x.precision !== "state") || findPlace(`in ${inState}`, ctx.gazetteer, blocked) || fromAi;
    }
    const inStory = fromAi && [hint.place.split(",")[0], fromAi.name].some((n) => n && n.length > 2 && all.includes(n.toLowerCase()));
    // Is it really in this story? The AI reads several at once and can mix up their places.
    const grounded = fromAi && (inStory || said(fromAi.state) || !place);
    const stateSaid = fromAi && said(fromAi.state) && place && !said(place.state);
    const better = grounded && place && (fromAi.state !== place.state || (fromAi.precision !== "state" && fromAi.name !== place.name));
    if (fromAi && !place) place = { ...fromAi, fromAi: true };
    else if (better && fromAi.state === place.state && place.precision === "state") place = { ...fromAi, fromAi: true };
    else if (better && inStory && (hint.sure >= 0.85 || stateSaid)) place = { ...fromAi, fromAi: true };
  }
  // The article often names the exact place when the headline only names the state.
  if (article && (!place || (place.precision === "state" && !place.fromAi))) {
    // The first paragraphs first: later ones often mention other places (where victims came from,
    // earlier attacks, the governor's hometown…).
    for (const chunk of [firstPara, article]) {
      const better = findPlace(`${text} ${chunk}`, ctx.gazetteer, blocked);
      if (better && (!place || (better.state === place.state && better.precision !== "state"))) {
        place = better;
        if (better.precision !== "state") break;
      }
    }
  }
  // Agencies that only work in one state.
  if (!place && /\b(?:LASTMA|LASEMA|LAWMA)\b/.test(`${text} ${firstPara}`)) place = findPlace("in Lagos", ctx.gazetteer, blocked);
  if (!place) {
    // A serious incident with no place we can put on the map: an admin should know about it.
    const serious = hint?.incident && !hint.noAdd && (["live", "ongoing"].includes(hint.phase) || (hint.phase === "outcome" && clearHarm(story.title))) && (u.counts.killed || u.counts.abducted || ["kidnapping", "violence"].includes(cls.value));
    if (serious) return { ...base, decision: "near", reason: "serious, but the story doesn't say where in Nigeria", category: cls.value, ai: hint };
    return { ...base, decision: "drop", reason: "no Nigerian place found", category: cls.value };
  }
  // The headline's own state wins over one picked up further down the story.
  const titlePlace = findPlace(story.title, ctx.gazetteer, blocked);
  const titleSays = titlePlace && (titlePlace.precision === "state" || statesInContext(story.title).includes(titlePlace.state));
  if (titlePlace && titlePlace.state !== place.state && !(place.fromAi && (hint.sure >= 0.9 || !titleSays))) place = titlePlace;
  const maxAge = ctx.maxAgeHours || MAX_AGE_HOURS;
  const publishAt = ctx.publishScore || PUBLISH_SCORE;
  const when = incidentTime(firstPara ? `${text} ${firstPara}` : text, story.publishedAt, now, maxAge);
  // The AI read the whole story: use its time when it's more exact, or it's very sure.
  const aiWhen = hint?.incident && hint.when ? fromAi(hint.when, story.publishedAt || now, `${text} ${article}`) : null;
  if (aiWhen && when.at && (better(aiWhen, when) || (hint.sure >= 0.85 && !better(when, aiWhen)))) {
    Object.assign(when, aiWhen);
    if (!when.stale && now - when.at > maxAge * HOUR) when.stale = `more than ${maxAge} hours old`;
  }
  // Old stories aren't live alerts, but they're still worth keeping on record (below).
  if (when.stale && story.redated) when.stale = `first published ${new Date(story.publishedAt + HOUR).toUTCString().slice(5, 16)}`;
  // The AI read that it happened long ago ("on 13 August 2024").
  const aiDay = hint?.when ? Date.parse(`${hint.when.date}T12:00:00+01:00`) : 0;
  if (!when.stale && aiDay && (story.publishedAt || now) - aiDay > RECORD_MAX_DAYS * DAY && !(cls.value === "kidnapping" && (ctx.existing || []).some((e) => e.held))) {
    const named = `${text} ${article}`.includes(hint.when.date.slice(0, 4));
    return { ...base, decision: named ? "drop" : "near", reason: named ? `old: it happened on ${hint.when.date}` : `the AI thinks it happened on ${hint.when.date}; check the date`, category: cls.value, ai: hint };
  }
  const stale = when.stale;
  // "about something long past", "about an earlier year": no date to record it under.
  const tooOld = stale && (!when.at || now - when.at > RECORD_MAX_DAYS * DAY);
  // …unless it could be news about people still held.
  if (tooOld && !(cls.value === "kidnapping" && (ctx.existing || []).some((e) => e.held))) return { ...base, decision: "drop", reason: `old: ${stale}`, category: cls.value };
  const c0 = casualties(article ? `${text} ${article}` : text);
  const found = { ...c0 };
  for (const k of Object.keys(ruleCounts)) if (ruleCounts[k] > (found[k] || 0)) found[k] = ruleCounts[k];
  const c = settleNumbers({ title: story.title, found, ai: hint?.incident ? hint.counts || {} : null });
  const severity = severityOf(cls.value, article ? `${text} ${firstPara}` : text, c);
  const outcome = hint?.phase === "live" && hint.sure >= 0.75 ? null : detectOutcome(article ? `${text} ${article.slice(0, 700)}` : text, cls.value);
  const placeKey = `${place.state}|${place.name}`.toLowerCase();
  const exactPlace = hint?.incident ? hint.place || "" : "";
  const candidate = { ...story, typeValue: cls.value, placeKey, precision: place.precision, coords: { lat: place.lat, lng: place.lng }, exactPlace, casualties: c, at: when.at || story.publishedAt || now, whenPrecision: when.precision, pubAt: story.publishedAt || now, later: ["ongoing", "outcome"].includes(u.phase) || Boolean(outcome) };
  let dup = ctx.force ? null : findDuplicate(candidate, ctx.existing || []);
  // The AI compared it with recent reports: the same incident told differently, or two separate
  // ones that only share a kind and a state.
  if (!ctx.force && hint?.same && dup?.report.id !== hint.same && !(dup?.score >= 6)) {
    const r = (ctx.existing || []).find((e) => e.id === hint.same);
    // The AI's word is enough unless the details clearly disagree.
    if (r && alike(facts(r), facts(candidate)) && (isHeldMatch(candidate, r) ? compareLater(candidate, r) : compareReports(candidate, r)).score >= 0) dup = { report: r, why: "AI: the same incident", score: SAME };
  }
  // Only a "maybe": without the AI it needs a bit more; the AI not recognising it keeps them apart
  // (consolidate.js looks at the pair again).
  if (dup && dup.score < SAME && hint?.same !== dup.report.id && (hint ? hint.incident : dup.score < 3)) dup = null;
  const trackRecord = ctx.trackRecord?.[story.outletId] ?? 0.7;
  const score = confidence({ score: cls.score, precision: place.precision, at: when.at, outlets: dup ? (dup.report.outlets || 1) + 1 : 1, trackRecord }, now, maxAge);
  // What exactly happened ("Food poisoning"), not only the broad type.
  const what = (hint?.incident && whatFromAi(hint.what, cls.value, `${text} ${article}`)) || whatFrom(cls.value, [story.title, story.summary, firstPara]);
  const out = {
    ...base,
    story,
    what,
    category: cls.value,
    categoryLabel: cls.label,
    matched: cls.matched.slice(0, 8),
    severity,
    casualties: c,
    place,
    placeKey,
    exactPlace,
    at: when.at || story.publishedAt || now,
    whenPrecision: when.precision || "unknown",
    confidence: score,
    outcome,
    phase: u.phase,
    readArticle: Boolean(article),
    ...(hint ? { ai: hint } : {}),
    description: describe(story, cls, place, c, what),
  };
  const kind = storyKind(story.title);
  // Before looking for the report it belongs to: an operation against bandits isn't news about the
  // attack people reported nearby.
  if (!ctx.force && isOperation(story.title) && !(c.rescued || c.abducted)) return { ...out, decision: "drop", reason: "a security forces' operation, not an attack on people" };
  if (!ctx.force && isTally(story.title)) return { ...out, decision: "drop", reason: "a total for several incidents, each reported on its own" };
  // A warning, roundup or announcement mustn't be added to a real incident because a word matches.
  if (dup && dup.score < 9 && /announcement|warning|roundup/.test(kind?.reason || "") && !(hint?.incident && hint.same === dup.report.id)) dup = null;
  if (dup) return { ...out, decision: "merge", reason: dup.why, into: dup.report.id, matchScore: dup.score };
  if (tooOld && !ctx.force) return { ...out, decision: "drop", reason: `old: ${stale}` };
  if (ctx.force) return { ...out, decision: "publish", reason: "published by an admin (Publish anyway)" };
  // The headline is a statement. If the text tells of people hurt, it's checked with other outlets.
  if (onlyTalk(story.title)) return { ...out, decision: hint?.incident && (c.killed || c.abducted || c.injured) ? "near" : "drop", reason: "somebody's statement, not a report of what happened" };
  if (PARTY_CLAIM.test(story.title)) return { ...out, decision: "near", reason: "a claim by one political side; check before publishing" };
  if (/burial/.test(kind?.reason || "")) return { ...out, decision: "drop", reason: kind.reason };
  if (isQuote(story.title)) return { ...out, decision: "drop", reason: "a quote or opinion, not a report of an incident" };
  if (hint?.phase === "stats") return { ...out, decision: "drop", reason: "AI: statistics or a report, not one incident" };
  if (u.phase === "stats" || /statistics/.test(kind?.reason || "")) return { ...out, decision: "drop", reason: "statistics or a report, not one incident" };
  if (/security forces/.test(kind?.reason || "")) return { ...out, decision: "drop", reason: kind.reason };
  // Past incidents: not a live alert, but kept on record (Resolved) for statistics and reference:
  // rescues and releases, arrests and court cases, burials, long-running kidnappings, old stories.
  // People taken in the last three days and not back yet: still live, however the story puts it.
  const stillHeld = !stale && cls.value === "kidnapping" && !outcome && c.abducted > (c.rescued || 0) + (c.released || 0) + (c.escaped || 0) && now - out.at <= 72 * HOUR;
  if (stillHeld && u.phase === "ongoing" && !/still going on/.test(kind?.reason || "")) u.phase = out.phase = "live";
  const recordAs = (why) =>
    score >= RECORD_SCORE && cls.score >= 3
      ? { ...out, decision: "record", reason: why, record: { why, phase: u.phase }, description: describeFrom({ typeValue: cls.value, what, fallback: cls.label, label: place.label, placeName: place.name, casualties: c, outlet: story.outlet, record: true }) }
      : { ...out, decision: "drop", reason: why };
  if (u.phase === "ongoing" || /still going on/.test(kind?.reason || "")) return recordAs("long-running: on record, not a new alert");
  if (outcome || u.phase === "outcome") return recordAs(`already over (${outcome || "victims back or fire out"}): on record`);
  if (isAftermath(story.title) || u.phase === "aftermath") return recordAs("arrest or court story: on record");
  if (stale) return recordAs(`old (${stale}): on record`);
  const aiLive = hint?.incident && !hint.noAdd && hint.phase === "live" && hint.sure >= 0.85;
  if ((kind?.decision === "near" && (!aiLive || /^about the cause/.test(kind.reason))) || u.phase === "reaction") {
    // A reaction that names what happened ("mourns man killed in Sekona attack") is on record;
    // one that doesn't waits for an admin.
    if (c.killed || c.abducted || c.injured) return recordAs("a reaction to an incident: on record");
    if (score >= Math.min(NEAR_MISS_SCORE, publishAt - 10)) return { ...out, decision: "near", reason: kind?.reason || "a reaction or statement; check before publishing" };
    return { ...out, decision: "drop", reason: kind?.reason || "a reaction or statement" };
  }
  // "ADC alleges…", "claims 2 killed": one side's claim; let an admin decide.
  if (!aiLive && !(["accident", "fire", "hazard", "disaster"].includes(cls.value) && /\bclaims?\b/i.test(story.title)) && /\b(?:alleges?|alleged(?! to)|claims?)\b(?!\s+(?:\w+\s+)?lives?\b)(?!\s+the lives\b)/i.test(story.title) && score >= publishAt)
    return { ...out, decision: "near", reason: "a claim by one side; check before publishing" };
  if (score >= publishAt) return { ...out, decision: "publish", reason: `score ${score}` };
  // Just short on points, but the AI read it and is sure, and we know the exact place.
  if (aiLive && place.precision !== "state" && score >= publishAt - 10) return { ...out, decision: "publish", reason: `score ${score}, AI sure it's a live incident` };
  if (score >= Math.min(NEAR_MISS_SCORE, publishAt - 10)) return { ...out, decision: "near", reason: `score ${score} (needs ${publishAt})` };
  return { ...out, decision: "drop", reason: `low score ${score}` };
}
