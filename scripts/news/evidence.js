// The last check before a news story becomes a report: is there enough proof? The rules and the AI
// say what a story is about; this asks what that rests on. Better a story waits for an admin in Near
// misses than a false alarm goes out.
//   read      was the article itself opened, or only the headline?
//   date      when the page says it was first published (Google News often shows old stories as new)
//   Nigeria   a foreign outlet's story has to say so
//   the AI    a "no", or "not sure", is never posted as if it were a "yes"
import { FEEDS } from "./config.js";

const HOUR = 3600e3;
const KNOWN = new Set(FEEDS.map((f) => f.id));
export const isKnownOutlet = (id) => KNOWN.has(id);

const STATES = "Abia|Adamawa|Akwa Ibom|Anambra|Bauchi|Bayelsa|Benue|Borno|Cross River|C[’'‘]River|Delta State|Ebonyi|Edo|Ekiti|Enugu|Gombe|Imo|Jigawa|Kaduna|Kano|Katsina|Kebbi|Kogi|Kwara|Lagos|Nasarawa|Niger State|Ogun|Ondo|Osun|Oyo|Plateau State|Rivers State|Sokoto|Taraba|Yobe|Zamfara|Abuja|FCT";
const NIGERIA = new RegExp(`\\b(?:Nigerian?s?|${STATES}|Ibadan|Benin City|Port Harcourt|Maiduguri|Onitsha|Warri|Lokoja|Makurdi|Abeokuta|Ilorin|Akure|Calabar|NEMA|FRSC|LASTMA|LASEMA|NSCDC)\\b`);
export const saysNigeria = (text) => NIGERIA.test(String(text || ""));
export const nigerianOutlet = (it, outlet) => isKnownOutlet(outlet?.id) || /\.ng$/i.test(it?.host || outlet?.id || "") || /nigeria|naija|lagos|abuja/i.test(`${it?.host || ""} ${outlet?.name || ""}`);

// The headline by itself says people were hurt or taken, or something is burning or has collapsed.
export const fromGoogle = (it) => /news\.google\.com/.test(it?.url || "");

const HARM = /\b(?:kill(?:s|ed|ing)?|die[sd]?|dead|death|injure[sd]?|wounded|abduct\w*|kidnap\w*|shot|stabbed|burnt|drown\w*|collapse[sd]?|explosion|explodes?|crash(?:es|ed)?|inferno|razed?s?|guts?|ambush\w*|massacre\w*|missing|trapped|capsize[sd]?)\b/i;
export const clearHarm = (title) => HARM.test(String(title || ""));

// ---- When the page itself says it was published ----

const MONTHS = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const monthNo = (m) => "janfebmaraprmayjunjulaugsepoctnovdec".indexOf(m.slice(0, 3).toLowerCase()) / 3;
const lagos = (y, m, d) => Date.UTC(y, m, d, 12) - HOUR;
const toMs = (s) => {
  const v = String(s || "").trim();
  // No time zone given: Nigerian time.
  const t = Date.parse(/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2})?$/.test(v) ? `${v.replace(" ", "T")}+01:00` : v);
  return Number.isFinite(t) ? t : 0;
};
export function pageDate(html, url = "", now = Date.now()) {
  const h = String(html || "");
  const ok = (t) => t > Date.UTC(2005, 0, 1) && t < now + 24 * HOUR;
  const attr = (re) => {
    for (const tag of h.match(/<(?:meta|time)\b[^>]*>/gi) || []) {
      if (!re.test(tag)) continue;
      const t = toMs(/\b(?:content|datetime)\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1]);
      if (ok(t)) return t;
    }
    return 0;
  };
  const head = attr(/["'](?:article:published_time|og:article:published_time|datePublished|date|dc\.date|dc\.date\.issued|pubdate|publish-date|parsely-pub-date|sailthru\.date)["']/i);
  if (head) return head;
  const ld = toMs(/"datePublished"\s*:\s*"([^"]+)"/i.exec(h)?.[1]);
  if (ok(ld)) return ld;
  // The address: /2024/08/13/ gives the day; /2024/08/ only the month (its last day is used).
  const u = /\/(20\d\d)\/(\d{1,2})(?:\/(\d{1,2}))?\//.exec(String(url));
  if (u && Number(u[2]) >= 1 && Number(u[2]) <= 12) {
    const t = u[3] ? lagos(+u[1], u[2] - 1, +u[3]) : Math.min(now, lagos(+u[1], +u[2], 0));
    if (ok(t)) return t;
  }
  // The date printed near the headline: "August 13, 2024", "13 Aug 2024".
  const at = h.search(/<h1\b/i);
  if (at >= 0) {
    const near = h.slice(Math.max(0, at - 1500), at + 5000).replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ");
    const a = new RegExp(`\\b(${MONTHS})\\.? (\\d{1,2})(?:st|nd|rd|th)?,? (20\\d\\d)\\b`, "i").exec(near);
    const b = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)? (${MONTHS})\\.?,? (20\\d\\d)\\b`, "i").exec(near);
    const t = a && (!b || a.index <= b.index) ? lagos(+a[3], monthNo(a[1]), +a[2]) : b ? lagos(+b[3], monthNo(b[2]), +b[1]) : 0;
    if (ok(t)) return t;
  }
  const time = attr(/^<time\b/i);
  return time || null;
}

// What was read, in a few words, for Admin.
export function readNote(it) {
  if (it?.article && it.fromFeed) return `read in the outlet's feed (${it.article.length.toLocaleString("en")} letters)`;
  if (it?.article) return `article read (${it.article.length.toLocaleString("en")} letters)`;
  return it?.readWhy ? `headline only: ${it.readWhy}` : "headline only";
}

// ---- Enough proof? ----

// r: the pipeline's answer. Returns it unchanged, or as "near" / "drop" with the reason; a report
// that may go out but isn't confirmed enough for a phone alert gets early: true.
export function gate(r, { it, outlet, hint = null, provider = false }) {
  const shows = r.decision === "publish" || r.decision === "record";
  const text = `${r.title} ${it.summary || ""} ${it.article || ""}`;
  const no = hint && hint.raw?.incident === false;
  const back = (decision, reason) => ({ ...r, decision, reason, held: true });
  if (r.decision === "merge") return no && r.matchScore < 6 && !clearHarm(r.title) ? back("drop", `AI: not an incident (${hint.why || "not a report of one"})`) : r;
  if (!shows) return r;
  if (!nigerianOutlet(it, outlet) && !saysNigeria(text)) return back("drop", "a foreign story: it never mentions Nigeria");
  if (no) return clearHarm(r.title) ? back("near", `the AI doubts it's an incident (${hint.why || "no reason given"}); check before publishing`) : back("drop", `AI: not an incident (${hint.why || "not a report of one"})`);
  const known = isKnownOutlet(outlet.id);
  const read = Boolean(it.article);
  if (!known && !it.pageDate) return back("near", read ? "couldn't tell when it was first published; it may be an old story" : "only the headline could be read, from an outlet we don't follow");
  if (r.decision === "record") return r;
  // Google News can show an outlet's old story as new, and this page couldn't be opened to check its
  // date (a crash of 1 December came back on the 23rd that way). An outlet's own feed can be trusted.
  if (fromGoogle(it) && !it.pageDate) return back("near", "couldn't check when it was first published; it may be an old story");
  const hurt = r.casualties?.killed || r.casualties?.abducted || r.casualties?.injured;
  const plain = known && clearHarm(r.title) && hurt; // an outlet we follow, saying it in the headline
  if (hint?.unsure && !plain) return back("near", `the AI isn't sure enough (${Math.round(hint.sure * 100)}%); check before publishing`);
  if (provider && !hint && !plain) return back("near", "no AI was free to read it; check before publishing");
  if (!read && !known) return back("near", "only the headline could be read, from an outlet we don't follow");
  return !read || hint?.unsure || (provider && !hint) ? { ...r, early: true } : r;
}
