// The checks a news story goes through, as plain functions (no network, no database),
// so they can be tested on sample stories:
//   clean → skip sections → classify → severity → place → time → duplicate → confidence
import { CATEGORIES, SKIP_SECTIONS, SKIP_TAGS, STALE } from "./lexicon.js";
import { MAX_AGE_HOURS, MERGE_HOURS, NEAR_MISS_SCORE, PUBLISH_SCORE } from "./config.js";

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
  return {
    title: stripHtml(raw.title).slice(0, 300),
    summary: stripHtml(raw.summary).slice(0, 600),
    url: canonicalUrl(raw.url),
    outlet: raw.outlet || outlet?.name || "",
    outletId: outlet?.id || raw.outletId || "gdelt",
    publishedAt: raw.publishedAt ? new Date(raw.publishedAt).getTime() || null : null,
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
    .replace(/\b\d+[- ](?:years?|months?)[- ]old\b/gi, "aged")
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
const CONTEXT_BEFORE = "(?:\\bin|\\bat|\\bon|\\bnear|\\baround|\\balong|\\bof|\\bfrom|\\binto|\\bwithin|\\bacross)\\s+(?:the\\s+)?";
const CONTEXT_AFTER = "\\s+(?:community|area|town|village|local government|LGA|council|axis|junction|market|estate|street|road|expressway|highway|bridge|motor park|park|quarters|settlement|metropolis|city|state)";
const RANK = { hood: 4, lga: 3, town: 3, state: 1 };

let compiled = null;
function compile(gaz) {
  if (compiled?.gaz === gaz) return compiled;
  const items = [];
  for (const e of gaz.entries) {
    for (const alias of e.aliases) {
      if (alias.length < 3) continue;
      const a = esc(alias);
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
const ROAD_RE = /\b([A-Z][a-z]+(?:[- ][A-Z][a-z]+)?)\s*[-–]\s*([A-Z][a-z]+(?:[- ][A-Z][a-z]+)?)\s+(Road|Expressway|Highway|Express Road)\b/g;
function townPoint(name, gaz) {
  const n = name.toLowerCase();
  const exact = gaz.entries.filter((e) => e.kind !== "state" && e.aliases.some((a) => a.toLowerCase() === n || a.toLowerCase() === `ile-${n}`));
  if (exact.length) return exact;
  // "Ife" → Ife Central, Ife East...; "Ede" → Ede North, Ede South
  return gaz.entries.filter((e) => e.kind === "lga" && new RegExp(`^${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} (north|south|east|west|central)$`, "i").test(e.name));
}
export function roadPlace(text, gaz) {
  for (const m of text.matchAll(ROAD_RE)) {
    const a = townPoint(m[1], gaz);
    const b = townPoint(m[2], gaz);
    if (!a.length && !b.length) continue;
    // Prefer the pair of points in the same state.
    let pa = a[0];
    let pb = b[0];
    if (a.length && b.length) {
      const pair = a.flatMap((x) => b.filter((y) => y.state === x.state).map((y) => [x, y]))[0];
      if (pair) [pa, pb] = pair;
    }
    const pts = [pa, pb].filter(Boolean);
    const lat = pts.reduce((t, p) => t + p.lat, 0) / pts.length;
    const lng = pts.reduce((t, p) => t + p.lng, 0) / pts.length;
    const state = pts[0].state;
    const name = `${m[1]}-${m[2]} ${m[3]}`;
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

export function findPlace(text, gaz, blocked = null) {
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
    if (!ctx && (it.alias.length < 5 || (it.e.kind === "town" && !bigCity))) continue;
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
  if (now - at > maxAgeHours * HOUR) return { at, stale: `more than ${maxAgeHours} hours old` };
  return { at, stale: null };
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

// Kinds that often describe the same incident ("gunmen attack" then "12 abducted").
const RELATED = new Set(["violence|kidnapping", "kidnapping|violence", "fire|hazard", "hazard|fire", "accident|disaster", "disaster|accident"]);
const sameKind = (a, b) => a === b || RELATED.has(`${a}|${b}`);

// existing: recent news reports, each { id, typeValue, placeKey, at, headlines: [..] }
export function findDuplicate(candidate, existing) {
  const sh = shingles(candidate.title);
  for (const r of existing) {
    // Close in time: by when it happened, or (when one date is a guess) by when it was published.
    const near = Math.abs((r.at || 0) - candidate.at) <= MERGE_HOURS * HOUR || (r.pubAt && candidate.pubAt && Math.abs(r.pubAt - candidate.pubAt) <= 24 * HOUR);
    if (!near) continue;
    if (r.headlines.some((h) => jaccard(sh, shingles(h)) >= 0.6)) return { report: r, why: "same headline" };
    if (sameKind(r.typeValue, candidate.typeValue) && r.placeKey && r.placeKey === candidate.placeKey) return { report: r, why: "same kind, place and time" };
    // One story names only the state, the other a place in that state.
    if (r.typeValue === candidate.typeValue && r.placeKey && candidate.placeKey) {
      const [s1, n1] = r.placeKey.split("|");
      const [s2, n2] = candidate.placeKey.split("|");
      if (s1 === s2 && (s1 === n1 || s2 === n2) && Math.abs((r.at || 0) - candidate.at) <= 24 * HOUR + Math.abs((r.pubAt || 0) - (candidate.pubAt || 0)))
        return { report: r, why: "same kind and state, same day" };
    }
  }
  return null;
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

export function describe(story, cls, place, c) {
  return describeFrom({ typeValue: cls.value, fallback: cls.label, label: place.label, placeName: place.name, casualties: c, outlet: story.outlet });
}

export function describeFrom({ typeValue, fallback = "Incident", label, placeName = "", casualties: c = {}, outlet }) {
  const parts = [];
  if (c.killed) parts.push(`${c.killed} killed`);
  if (c.abducted) parts.push(`${c.abducted} abducted`);
  if (c.injured) parts.push(`${c.injured} injured`);
  if (c.missing) parts.push(`${c.missing} missing`);
  const counts = parts.length ? `: ${parts.join(", ")}` : "";
  const on = /\b(?:expressway|highway|road|bridge|way)\b/i.test(placeName) ? "on the" : "in";
  return `${SHORT[typeValue] || fallback} reported ${on} ${label}${counts}, according to ${outlet || "the news"}.`.slice(0, 1000);
}

// ---- Follow-up stories ----

// A later story saying the incident is over.
const OUTCOMES = [
  { kinds: ["kidnapping"], re: /\b(?:(?<!to )(?:rescue[sd]?|frees?|freed|release[sd]?)\s+(?:[\w-]+\s+){0,4}(?:victims?|captives?|hostages?|abductees?|students?|pupils?|passengers?|travell?ers?|farmers?|villagers?|worshippers?|residents?|wom[ae]n|m[ae]n|boys?|girls?|children|persons?|people|kids|teachers?|chieftains?|monarchs?|priests?|pastors?)|(?:victims?|captives?|hostages?|abductees?|students?|pupils?|passengers?|travell?ers?|farmers?|villagers?|worshippers?|residents?|wom[ae]n|m[ae]n|boys?|girls?|children|persons?|people|kids|teachers?|chieftains?|monarchs?|priests?|pastors?)\s+(?:[\w-]+\s+){0,3}(?:were|have been|has been|are|now)\s+(?:rescued|freed|released)|regain(?:ed|s)? (?:their )?freedom|reunited with)\b/i, text: "victims rescued or released" },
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
  // "Measles kills 119 in 10 months – Report", "42 Nigerians killed every day… – ACLED"
  { re: /\b(?:in|over|within) (?:the )?(?:\d+|past|last|first|two|three|six|ten|twelve) (?:\w+ )?(?:months|years|weeks)\b|\bevery (?:day|week|month|year)\b|\b(?:annually|so far this year|since january)\b|\bin (?:19|20)\d\d\b|[–—-]\s*(?:report|study|survey|data|acled|amnesty|unicef|ncdc|nbs)\s*$/i, decision: "drop", reason: "statistics or a report, not one incident" },
  // "Six months in captivity…", "78 days after…", "500 abducted after 119 days"
  { re: /\b\d+ (?:days|weeks|months|years) (?:in captivity|after|later)\b|\b(?:months|weeks|days) in captivity\b|\bafter \d+ (?:days|weeks|months)\b|\bstill in captivity\b/i, decision: "drop", reason: "an old incident, still going on" },
  // "To be buried December 22", "Five more victims buried"
  { re: /\b(?:to be buried|buried|burial|laid to rest|funeral|mass burial)\b/i, decision: "drop", reason: "a burial story, the incident is past" },
  // "Troops kill 21 terrorists, destroy camps", "Joint military offensive neutralize terrorists"
  { re: /^(?:[\w’'.-]+\s+){0,3}(?:troops|army|soldiers|military|naf|air force|police|operatives|dss|nscdc|amotekun|vigilantes?|hunters)\b[^.]{0,30}\b(?:neutrali[sz]es?|neutrali[sz]ed|kill(?:s|ed)? \d+ (?:terrorists|bandits|insurgents)|destroy(?:s|ed)? (?:\w+ ){0,2}camps?|repel(?:s|led)?|foil(?:s|ed)?|offensive|clearance operation)\b/i, decision: "drop", reason: "a security forces' operation, not an attack on people" },
  // "Adeleke mourns…", "Tinubu redeems pledge to fire victims", "Regulators probe…", "police deny…", "FG committed to rescuing…"
  { re: /^(?:[\w’'.,:&-]+\s+){0,4}(?:mourns?|condoles?|commiserates?|sympathi[sz]es?|condemns?|redeems?|pledges?|donates?|relief materials|probes?|investigates?|den(?:y|ies)|vows?|assures?|urges?|calls? for|appeals?|begs?|accuses?|committed to|reacts?|visits?|demands?)\b/i, decision: "near", reason: "a reaction or statement; check before publishing" },
];
export function storyKind(title) {
  return STORY_KINDS.find((k) => k.re.test(title)) || null;
}
// "Police arrest two suspected kidnappers…", "Court remands 3 over…": the danger has passed.
const AFTERMATH_RE = /^(?:[\w’'.-]+\s+){0,4}(?:arrests?|arrested|nabs?|nabbed|apprehends?|apprehended|parades?|paraded|arraigns?|arraigned|sentences?|sentenced|convicts?|convicted|remands?|remanded|jails?|jailed|bursts?|busts?|busted)\b|^suspected\b.{0,60}\b(?:arrested|nabbed|paraded|arraigned|in custody)\b/i;
export function isAftermath(title) {
  return AFTERMATH_RE.test(title.trim());
}

// For reports already posted under older rules: the reason it would be skipped today, from the
// headline alone. Only clear-cut reasons; anything that needs judgement is left alone.
export function recheckReason(headline, typeValue) {
  const t = String(headline || "").trim();
  if (!t) return null;
  if (isQuote(t)) return "a quote or personal account, not a report of an incident";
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

const SEV_RANK = { low: 1, medium: 2, high: 3, critical: 4 };
// What a follow-up story changes: higher counts, higher seriousness, or an outcome.
export function followUp(prev, next) {
  const before = prev.casualties || {};
  const after = {};
  const changed = [];
  for (const k of ["killed", "injured", "abducted", "missing"]) {
    after[k] = Math.max(before[k] || 0, next.casualties?.[k] || 0);
    if (after[k] > (before[k] || 0)) changed.push(`${after[k]} ${k}`);
  }
  const severity = (SEV_RANK[next.severity] || 0) > (SEV_RANK[prev.severity] || 0) ? next.severity : prev.severity;
  return { casualties: after, severity, changed, outcome: next.outcome || null, any: changed.length > 0 || severity !== prev.severity || Boolean(next.outcome) };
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
  const firstPara = article.split(/(?<=\.)\s+/).slice(0, 3).join(" ");
  const text = `${story.title}. ${story.summary}`;
  const learn = ctx.learn;
  if (!ctx.force && learn?.notShingles.some((sh) => jaccard(shingles(story.title), sh) >= 0.5)) {
    return { ...base, decision: "drop", reason: "like a story admins marked not an incident" };
  }
  let cls = classify(text);
  if (!cls.value && article) cls = classify(`${text} ${firstPara}`);
  if (cls.value && learn?.penalized.size && !ctx.force) {
    const hits = cls.matched.filter((m) => learn.penalized.has(m.toLowerCase()));
    if (hits.length) {
      cls = { ...cls, score: cls.score - 3 * hits.length };
      if (cls.score < 3) return { ...base, decision: "drop", reason: `learned: "${hits[0]}" was not an incident before`, category: cls.value };
    }
  }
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
  // The article often names the exact place when the headline only names the state.
  if (article && (!place || place.precision === "state")) {
    const better = findPlace(`${text} ${article}`, ctx.gazetteer, blocked);
    if (better && (!place || (better.state === place.state && better.precision !== "state"))) place = better;
  }
  if (!place) return { ...base, decision: "drop", reason: "no Nigerian place found", category: cls.value };
  const maxAge = ctx.maxAgeHours || MAX_AGE_HOURS;
  const publishAt = ctx.publishScore || PUBLISH_SCORE;
  const when = incidentTime(firstPara ? `${text} ${firstPara}` : text, story.publishedAt, now, maxAge);
  if (when.stale) return { ...base, decision: "drop", reason: `old: ${when.stale}`, category: cls.value };
  const c = casualties(article ? `${text} ${article}` : text);
  const severity = severityOf(cls.value, article ? `${text} ${firstPara}` : text, c);
  const outcome = detectOutcome(article ? `${text} ${firstPara}` : text, cls.value);
  const placeKey = `${place.state}|${place.name}`.toLowerCase();
  const candidate = { ...story, typeValue: cls.value, placeKey, at: when.at, pubAt: story.publishedAt || now };
  const dup = ctx.force ? null : findDuplicate(candidate, ctx.existing || []);
  const trackRecord = ctx.trackRecord?.[story.outletId] ?? 0.7;
  const score = confidence({ score: cls.score, precision: place.precision, at: when.at, outlets: dup ? (dup.report.outlets || 1) + 1 : 1, trackRecord }, now, maxAge);
  const out = {
    ...base,
    story,
    category: cls.value,
    categoryLabel: cls.label,
    matched: cls.matched.slice(0, 8),
    severity,
    casualties: c,
    place,
    placeKey,
    at: when.at,
    confidence: score,
    outcome,
    readArticle: Boolean(article),
    description: describe(story, cls, place, c),
  };
  if (dup) return { ...out, decision: "merge", reason: dup.why, into: dup.report.id };
  if (!ctx.force && isQuote(story.title)) return { ...out, decision: "drop", reason: "a quote or opinion, not a report of an incident" };
  if (!ctx.force && isAftermath(story.title)) return { ...out, decision: "drop", reason: "arrest or court story, not a live incident" };
  const kind = ctx.force ? null : storyKind(story.title);
  if (kind?.decision === "drop") return { ...out, decision: "drop", reason: kind.reason };
  if (kind?.decision === "near" && score >= Math.min(NEAR_MISS_SCORE, publishAt - 10)) return { ...out, decision: "near", reason: kind.reason };
  if (kind?.decision === "near") return { ...out, decision: "drop", reason: kind.reason };
  // "Bandits free six victims": the incident is already over and we never posted it.
  if (outcome && !ctx.force) return { ...out, decision: "drop", reason: `already over (${outcome}), no earlier report to update` };
  if (ctx.force) return { ...out, decision: "publish", reason: "published by an admin (Publish anyway)" };
  // "ADC alleges…", "claims 2 killed": one side's claim; let an admin decide.
  if (/\b(?:alleges?|alleged(?! to)|claims?)\b(?!\s+(?:\w+\s+)?lives?\b)(?!\s+the lives\b)/i.test(story.title) && score >= publishAt)
    return { ...out, decision: "near", reason: "a claim by one side; check before publishing" };
  if (score >= publishAt) return { ...out, decision: "publish", reason: `score ${score}` };
  if (score >= Math.min(NEAR_MISS_SCORE, publishAt - 10)) return { ...out, decision: "near", reason: `score ${score} (needs ${publishAt})` };
  return { ...out, decision: "drop", reason: `low score ${score}` };
}
