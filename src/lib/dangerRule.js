// Danger spots: what's been reported on a major road in the past 30 days, counted carefully so nobody is
// frightened for nothing. Plain functions, so they can be tested and used by the news runner too.
//   - only incidents that matter to a traveller: crashes, kidnappings, robberies, attacks, tanker fires, floods
//   - only from the news, or checked: verified, or confirmed by someone; nothing people say is false
//   - by when it happened, not when it was told. When the news didn't say, only a fresh report counts, by the
//     day it was published: never a past incident, a follow-up (arrests, rescues, court, families) or an appeal
//   - it must name the road, or be in a town on it and clearly about traffic or travellers
//   - a report that names another road counts only there, even in a town both roads pass
//   - two reports of the same kind close in time and place count once
import { ROADS, onRoad, roadNamed } from "./roadRule.js";

const HOUR = 3600e3;
const DAY = 24 * HOUR;
export const DANGER_DAYS = 30;
const MANY = 3; // fewer than this isn't a pattern…
const MANY_ATTACKS = 2; // …unless it's people attacking travellers
const SPOT = 2;
const SAME_HOURS = 18;
const ms = (t) => (t?.toMillis ? t.toMillis() : t instanceof Date ? t.getTime() : typeof t === "number" ? t : 0);
// The runner writes the type into its own descriptions ("Road accident reported in…"), so for news only the headline counts.
const text = (r) => r.source?.headline || r.description || "";

const KINDS = {
  accident: (s) => (/\b(?:train|plane|aircraft|helicopter|boat|canoe|ferry|building|mine|quarry)\b/i.test(s) && !/\b(?:bus|car|truck|trailer|tanker|lorry|vehicle|motorcycle|okada|tricycle|keke)\b/i.test(s) ? null : /\btanker\b.{0,60}\b(?:explo\w*|fire|flames|inferno|burst\w*)/i.test(s) ? "tanker" : /\b(?:crash\w*|accidents?|collision|collid\w*|overturn\w*|somersault\w*|ramm?\w*|knock\w* down|crush\w*|brake failure|head-on|auto ?crash)\b/i.test(s) ? "crash" : null),
  kidnapping: (s) => (/\bmissing\b/i.test(s) && !/\b(?:kidnap\w*|abduct\w*|taken|seized)\b/i.test(s) ? null : "kidnap"),
  crime: (s) => (/\b(?:robb\w*|robbers?|hijack\w*|one[- ]chance|waylaid|waylay\w*|snatch\w*)\b/i.test(s) ? "robbery" : null),
  violence: (s) => (/\b(?:gunmen|gunman|bandits?|terrorists?|insurgents?|ambush\w*|attack\w*|shoot\w*|shot|herders?|herdsmen)\b/i.test(s) ? "attack" : null),
  fire: (s) => (/\btankers?\b/i.test(s) ? "tanker" : null),
  hazard: (s) => (/\btanker\b.{0,60}\b(?:explo\w*|fire|flames)/i.test(s) ? "tanker" : null),
  disaster: (s) => (/\bflood\w*/i.test(s) ? "flood" : null),
};
export const dangerKind = (r) => KINDS[r?.typeValue]?.(text(r)) || null;

// From the news, or checked by an admin or by people.
function counts(r) {
  if (r.hidden || r.binnedAt || r.mergedInto || r.status === "false") return false;
  const flags = Number(r.flagCount) || 0;
  const yes = Number(r.confirmCount) || 0;
  if (r.status !== "verified" && flags > 0 && flags >= yes) return false;
  return r.status === "verified" || r.reporterKind === "news" || yes >= 1;
}
// The runner saves the publishing time as incidentAt when a story gives no date, with precision "unknown".
export const dateKnown = (r) => (r.reporterKind === "news" ? ["time", "part", "day"].includes(r.incidentPrecision) : true);
const FOLLOW_UP = /\b(?:arrest\w*|arraign\w*|court|jail\w*|sentenc\w*|suspects?|trial|rescue[sd]?|freed|free|regain\w*|releas\w*|escape[sd]?|victims? recount\w*|recounts?|how (?:i|we|\w+ (?:was|were)|gunmen|bandits)|ransom|demands?|appeals?|begs?|urges?|condemns?|mourns?|bur(?:y|ied|ial)|visits?|months?|years?|anniversary|remember\w*|commissions?|deploys?|blames?|probes?|investigat\w*|lament\w*|calls? for|vows?|orders?|identif\w*)\b/i;
function when(r) {
  if (dateKnown(r)) return ms(r.incidentAt) || ms(r.createdAt);
  if (r.source?.record || FOLLOW_UP.test(text(r))) return 0;
  return ms(r.incidentAt) || ms(r.createdAt);
}
const TRAFFIC = /\b(?:highways?|express(?:way)?|roads?|route|motorists?|travell?ers?|passengers?|commuters?|bus(?:es)?|trucks?|trailers?|tankers?|lorr(?:y|ies)|drivers?|convoy|checkpoint|collision|head-on|auto ?crash|overturn\w*|somersault\w*)\b/i;

// Two spellings of one town.
const ONE = { shagamu: "Sagamu", ogbomosho: "Ogbomoso", kateri: "Katari", "9th mile": "Ninth Mile", "redemption camp": "Redemption City", kotonkarfe: "Koton Karfe" };
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const has = (name, s) => new RegExp(`(?<![\\p{L}\\d])${esc(name)}(?![\\p{L}\\d])`, "iu").test(s);
export function townOf(r, road) {
  const s = `${r.locationName || ""}, ${r.location || ""}, ${r.source?.exactPlace || ""}. ${text(r)}`;
  const ends = (roadNamed(r, road) || "").split("|"); // "Lagos-Badagry Expressway" doesn't say it was in Badagry
  const t = road.towns.find((x) => !ends.includes(x) && has(x, s));
  return t ? ONE[t.toLowerCase()] || t.replace(/-/g, " ") : null;
}

// { total, week (in the past 7 days), kinds: [{ kind, count }], spot: { name, count } | null, reports (newest first), serious }
export function dangerOn(reports, road, now = Date.now()) {
  const area = { kind: "road", road: road.id };
  const nearOnly = (r) => !roadNamed(r, road) && !TRAFFIC.test(text(r));
  const elsewhere = (r) => !roadNamed(r, road) && ROADS.some((x) => x !== road && roadNamed(r, x));
  const found = [];
  for (const r of reports) {
    const kind = dangerKind(r);
    const at = when(r);
    if (!kind || !counts(r) || !at || at < now - DANGER_DAYS * DAY || at > now + HOUR || !onRoad(r, area) || nearOnly(r) || elsewhere(r)) continue;
    found.push({ r, kind, at, town: townOf(r, road) });
  }
  found.sort((a, b) => b.at - a.at);
  const once = [];
  for (const x of found) {
    const same = once.find((y) => y.kind === x.kind && Math.abs(y.at - x.at) <= SAME_HOURS * HOUR && (!x.town || !y.town || x.town === y.town));
    if (!same) once.push(x);
    else if (!same.town) same.town = x.town;
  }
  const tally = (key) => Object.entries(once.reduce((o, x) => (x[key] ? { ...o, [x[key]]: (o[x[key]] || 0) + 1 } : o), {})).sort((a, b) => b[1] - a[1]);
  const kinds = tally("kind").map(([kind, count]) => ({ kind, count }));
  const [spot] = tally("town");
  const people = kinds.filter((k) => ["kidnap", "robbery", "attack"].includes(k.kind)).reduce((n, k) => n + k.count, 0);
  return { total: once.length, week: once.filter((x) => x.at > now - 7 * DAY).length, kinds, spot: spot && spot[1] >= SPOT ? { name: spot[0], count: spot[1] } : null, reports: once.map((x) => x.r), serious: people >= MANY_ATTACKS };
}
export const isDangerous = (d) => d.total >= MANY || d.serious;

// Every road with something on it, the most first.
export const rankRoads = (reports, now = Date.now()) =>
  ROADS.map((road) => ({ road, d: dangerOn(reports, road, now) }))
    .filter((x) => x.d.total)
    .sort((a, b) => isDangerous(b.d) - isDangerous(a.d) || b.d.serious - a.d.serious || b.d.total - a.d.total);
