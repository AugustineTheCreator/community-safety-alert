// Reading the outlets' feeds and the Google News searches. Each source is fetched at most once
// per run, with a clear user agent, a 20-second time limit, and "only if changed" headers.
import { XMLParser } from "fast-xml-parser";
import { nigerianOutlet, pageDate, saysNigeria } from "./evidence.js";
import { AGENCY_QUERY, ARTICLE, FEEDS, GOOGLE_NEWS, MORE_QUERIES, OFFICIAL_QUERIES, USER_AGENT } from "./config.js";

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@", textNodeName: "#text", cdataPropName: false });
const asArray = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]);
const text = (x) => (x == null ? "" : typeof x === "object" ? x["#text"] ?? "" : String(x));

// Many outlets put the story itself in their feed, for programs to read, though their website turns
// programs away (HTTP 403). Used when the page can't be opened.
const feedText = (html) => (html.length > 200 ? extractParagraphs(html) : "");
export function parseFeed(xml) {
  const doc = parser.parse(xml);
  if (doc.rss?.channel) {
    return asArray(doc.rss.channel.item).map((it) => ({
      title: text(it.title),
      url: text(it.link) || text(it.guid),
      summary: text(it.description) || text(it["content:encoded"]).slice(0, 2000),
      full: feedText(text(it["content:encoded"])),
      publishedAt: text(it.pubDate) || text(it["dc:date"]) || null,
      tags: asArray(it.category).map(text),
    }));
  }
  if (doc.feed) {
    return asArray(doc.feed.entry).map((it) => {
      const links = asArray(it.link);
      const link = links.find((l) => !l["@rel"] || l["@rel"] === "alternate") || links[0];
      return {
        title: text(it.title),
        url: link?.["@href"] || text(link),
        summary: text(it.summary) || text(it.content).slice(0, 2000),
        full: feedText(text(it.content)),
        publishedAt: text(it.published) || text(it.updated) || null,
        tags: asArray(it.category).map((c) => c?.["@term"] || text(c)),
      };
    });
  }
  return [];
}

async function get(url, fetchImpl, headers = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 20000);
  try {
    return await fetchImpl(url, { headers: { "User-Agent": USER_AGENT, Accept: "application/rss+xml, application/xml, application/json;q=0.9, */*;q=0.5", ...headers }, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

// cache: { [feedId]: { etag, lastModified } } from the last run. Returns per-feed results.
export async function fetchFeeds(fetchImpl, cache = {}) {
  return Promise.all(
    FEEDS.map(async (f) => {
      const c = cache[f.id] || {};
      const headers = {};
      if (c.etag) headers["If-None-Match"] = c.etag;
      if (c.lastModified) headers["If-Modified-Since"] = c.lastModified;
      try {
        const res = await get(f.url, fetchImpl, headers);
        if (res.status === 304) return { feed: f, ok: true, items: [], notChanged: true, cache: c };
        if (!res.ok) return viaGoogle(f, fetchImpl, `HTTP ${res.status}`, c);
        const items = parseFeed(await res.text()).map((it) => ({ ...it, outlet: f.name }));
        return {
          feed: f,
          ok: true,
          items,
          cache: { etag: res.headers.get("etag") || null, lastModified: res.headers.get("last-modified") || null },
        };
      } catch (err) {
        return viaGoogle(f, fetchImpl, String(err?.name === "AbortError" ? "timed out" : err?.message || err).slice(0, 120), c);
      }
    })
  );
}

// Google News items: title "Headline - Outlet", link through news.google.com, <source url=...>.
export function parseGoogleNews(xml) {
  const doc = parser.parse(xml);
  return asArray(doc.rss?.channel?.item).map((it) => {
    const src = it.source;
    const outlet = text(src) || "";
    const host = (() => {
      try {
        return new URL(src?.["@url"] || "").host.replace(/^www\./, "");
      } catch {
        return "";
      }
    })();
    let title = text(it.title);
    if (outlet && title.endsWith(` - ${outlet}`)) title = title.slice(0, -(outlet.length + 3));
    return { title, url: text(it.link), summary: "", publishedAt: text(it.pubDate) || null, tags: [], outlet, host };
  });
}

export async function searchNews(q, fetchImpl) {
  return (await googleNews(q, fetchImpl)).map((it) => {
    const known = DOMAIN_NAMES[it.host];
    return { ...it, outlet: known?.name || it.outlet || it.host, outletId: known?.id || it.host };
  });
}
async function googleNews(q, fetchImpl) {
  const params = new URLSearchParams({ q, ...GOOGLE_NEWS.params });
  const res = await get(`${GOOGLE_NEWS.url}?${params}`, fetchImpl);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return parseGoogleNews(await res.text());
}

// An outlet that refused us: read its last day of stories through Google News instead.
async function viaGoogle(f, fetchImpl, error, cache) {
  const host = new URL(f.url).host.replace(/^www\./, "");
  try {
    const items = (await googleNews(`site:${host} when:1d`, fetchImpl)).map((it) => ({ ...it, outlet: f.name }));
    return { feed: f, ok: true, items, via: "Google News", directError: error, cache };
  } catch (err) {
    return { feed: f, ok: false, items: [], error: `${error}; Google News: ${String(err?.message || err).slice(0, 60)}`, cache };
  }
}

// The broad keyword search on Google News (any Nigerian outlet).
export async function fetchGoogleSearch(fetchImpl) {
  const feed = { id: "gnews", name: "Google News search" };
  try {
    const lists = await Promise.all([googleNews(GOOGLE_NEWS.query, fetchImpl), googleNews(AGENCY_QUERY, fetchImpl).catch(() => []), ...MORE_QUERIES.map((q) => googleNews(q, fetchImpl).catch(() => []))]);
    const seenUrl = new Set();
    const merged = lists.flat().filter((it) => it.url && !seenUrl.has(it.url) && seenUrl.add(it.url));
    const items = merged.map((it) => {
      const known = DOMAIN_NAMES[it.host];
      return { ...it, outlet: known?.name || it.outlet || it.host, outletId: known?.id || it.host || "gnews" };
    });
    const near = items.filter(aboutNigeria);
    return { feed, ok: true, items: near, foreign: items.length - near.length };
  } catch (err) {
    return { feed, ok: false, items: [], error: String(err?.message || err).slice(0, 120) };
  }
}
// Google's search also returns stories from all over the world. A foreign outlet's headline has to
// name Nigeria or a Nigerian place, or it isn't even looked at.
const aboutNigeria = (it) => nigerianOutlet(it, { id: it.outletId, name: it.outlet }) || saysNigeria(it.title);

// Stories where an agency speaks (config.js). Shown as its own source in Admin → News.
export async function fetchOfficial(fetchImpl) {
  const feed = { id: "official", name: "Official statements" };
  const lists = await Promise.all(OFFICIAL_QUERIES.map((q) => googleNews(q, fetchImpl).catch((err) => err)));
  const good = lists.filter(Array.isArray);
  if (!good.length) return { feed, ok: false, items: [], error: String(lists[0]?.message || lists[0]).slice(0, 120) };
  const seenUrl = new Set();
  const items = good.flat().filter((it) => it.url && !seenUrl.has(it.url) && seenUrl.add(it.url)).map((it) => {
    const known = DOMAIN_NAMES[it.host];
    return { ...it, outlet: known?.name || it.outlet || it.host, outletId: known?.id || it.host || "official" };
  }).filter(aboutNigeria);
  return { feed, ok: true, items };
}

const DOMAIN_NAMES = Object.fromEntries(FEEDS.map((f) => [new URL(f.url).host.replace(/^www\./, ""), f]));

// ---- The article itself ----

const NOISE = /\b(?:subscribe|newsletter|copyright|all rights reserved|click here|read also|also read|read more|advertisement|follow us|whatsapp channel|join our|sign up|cookie|disclaimer)\b/i;

// The first real paragraphs of a news page: text inside <p> tags, in the article body when
// there is one, skipping menus, captions and "read also" links.
export function extractParagraphs(html, { paragraphs = ARTICLE.paragraphs, maxChars = ARTICLE.maxChars } = {}) {
  let h = String(html || "")
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<(nav|footer|aside|header|form|figure|figcaption)[\s\S]*?<\/\1>/gi, " ");
  const art = h.match(/<article[\s\S]*?<\/article>/i) || h.match(/<div[^>]+class="[^"]*(?:entry-content|post-content|article-body|article-content|story-body)[^"]*"[\s\S]*/i);
  if (art) h = art[0];
  const out = [];
  let size = 0;
  for (const m of h.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
    const t = m[1]
      .replace(/<[^>]+>/g, " ")
      .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&quot;/g, '"')
      .replace(/&#?\w+;/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (t.length < 60 || t.length > 900 || NOISE.test(t)) continue;
    out.push(t);
    size += t.length;
    if (out.length >= paragraphs || size >= maxChars) break;
  }
  return out.join(" ").slice(0, maxChars);
}

// Google News links don't lead straight to the story, so those are skipped.
// ---- Google News links ----
// Stories found through Google News come as news.google.com/rss/articles/<id> links, which
// don't open the article for a program. Older ids carry the real address inside them; newer
// ones are swapped for it the way Google's own page does (a signature and time from the page,
// then one request). Results are remembered between runs (cache: id → address).
export function googleArticleId(url) {
  const m = String(url || "").match(/news\.google\.com\/(?:rss\/)?articles\/([A-Za-z0-9_-]+)/);
  return m ? m[1] : null;
}
export function decodeGoogleIdOffline(id) {
  try {
    const raw = Buffer.from(id.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("latin1");
    const m = raw.match(/https?:\/\/[\x21-\x7e]+/);
  // eslint-disable-next-line no-control-regex -- strips control characters from feeds
    if (m && !/news\.google\./.test(m[0])) return m[0].replace(/[\x00-\x1f\x7f-\xff].*$/, "");
  } catch {
    /* not base64 */
  }
  return null;
}
async function withTimeout(fetchImpl, url, opts = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ARTICLE.timeoutMs);
  try {
    return await fetchImpl(url, { ...opts, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}
export async function resolveGoogleNews(url, fetchImpl, cache = {}) {
  const id = googleArticleId(url);
  if (!id) return url;
  if (cache[id]) return cache[id];
  let real = decodeGoogleIdOffline(id);
  try {
    if (!real) {
      const page = await withTimeout(fetchImpl, `https://news.google.com/articles/${id}?hl=en-NG&gl=NG&ceid=NG:en`, { headers: { "User-Agent": USER_AGENT, Accept: "text/html" } });
      const html = page.ok ? await page.text() : "";
      real = html.match(/data-n-au="(https?:[^"]+)"/)?.[1] || null;
      const sg = html.match(/data-n-a-sg="([^"]+)"/)?.[1];
      const ts = html.match(/data-n-a-ts="([^"]+)"/)?.[1];
      if (!real && sg && ts) {
        const inner = JSON.stringify(["garturlreq", [["X", "X", ["X", "X"], null, null, 1, 1, "US:en", null, 1, null, null, null, null, null, 0, 1], "X", "X", 1, [1, 1, 1], 1, 1, null, 0, 0, null, 0], id, Number(ts), sg]);
        const body = `f.req=${encodeURIComponent(JSON.stringify([[["Fbv4je", inner, null, "generic"]]]))}`;
        const res = await withTimeout(fetchImpl, "https://news.google.com/_/DotsSplashUi/data/batchexecute", {
          method: "POST",
          headers: { "User-Agent": USER_AGENT, "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
          body,
        });
        const txt = res.ok ? await res.text() : "";
        const m = txt.match(/garturlres\\",\\"(https?:[^"]+?)\\"/);
        if (m) real = JSON.parse(`"${m[1].replace(/\\\\/g, "\\")}"`);
      }
    }
  } catch {
    real = null;
  }
  if (real && /^https?:\/\//.test(real) && !/news\.google\./.test(real)) {
    cache[id] = real;
    return real;
  }
  return null;
}

// Reads a story's article: the real address first for Google News links. Sets it.realUrl,
// it.pageDate (when the page says it was first published) and, when it can't be read, it.readWhy.
export async function readArticle(it, fetchImpl, cache = {}) {
  let url = it.url;
  if (googleArticleId(url)) {
    url = await resolveGoogleNews(url, fetchImpl, cache);
    if (!url) {
      it.readWhy = "Google didn't give the story's address";
      return "";
    }
    it.realUrl = url;
  }
  // A site that refused eight times in a row isn't asked again for six hours: we respect the no, and it saves
  // time. (Some only refuse now and then: one that answers starts from nothing.)
  const host = (() => {
    try {
      return new URL(url).host.replace(/^www\./, "");
    } catch {
      return "";
    }
  })();
  const no = cache[`no:${host}`];
  const resting = no && Date.now() - no.at < 6 * 3600e3 && no.n >= 8;
  const { text: found, extra, date, why } = resting ? { text: "", why: "the site refused (HTTP 403)" } : await openArticle(url, fetchImpl);
  if (host && !resting) {
    if (/HTTP 403/.test(why || "")) {
      delete cache[`no:${host}`]; // so it's kept among the newest
      cache[`no:${host}`] = { n: Math.min(8, (no?.n || 0) + 1), at: Date.now() };
    }
    else if (found && no) delete cache[`no:${host}`];
  }
  if (date) it.pageDate = date;
  // Some sites give programs the same few lines on every page (Punch). Text already seen on another
  // page of the site isn't this story. Remembered between runs.
  let body = found;
  if (found) {
    const page = url.split(/[?#]/)[0].replace(/\/$/, "");
    const key = `text:${new URL(url).host}:${hash(found)}`;
    const other = cache[key] && cache[key] !== page;
    if (other) body = "";
    delete cache[key];
    cache[key] = other ? "*" : page;
  }
  // What the page tells search engines and link previews about the story.
  if (body.length < 200 && extra && !body.includes(extra)) body = [extra, body].filter(Boolean).join(" ");
  // What the outlet's own feed says about it, when the page says nothing (or less).
  const feed = it.full || "";
  if (feed.length > 120 && feed.length > body.length * 1.5) {
    it.fromFeed = true;
    return feed;
  }
  if (!body) it.readWhy = why || "the page shows the same text for every story";
  return body;
}

export async function fetchArticle(url, fetchImpl) {
  return (await openArticle(url, fetchImpl)).text;
}
const hash = (t) => {
  let h = 5381;
  for (let i = 0; i < t.length; i += 1) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0;
  return h.toString(36);
};
// The article as the page describes it for search engines, else its one-line description.
function pageSummary(html) {
  const clean = (t) => String(t || "").replace(/\\u([0-9a-f]{4})/gi, (_, x) => String.fromCharCode(parseInt(x, 16))).replace(/\\[nrt]/g, " ").replace(/\\(.)/g, "$1").replace(/<[^>]+>|&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#0?39;|&rsquo;|&lsquo;/g, "'").replace(/&quot;/g, '"').replace(/&#?\w+;/g, " ").replace(/\s+/g, " ").trim();
  const full = clean(/"articleBody"\s*:\s*"((?:[^"\\]|\\.){80,})"/.exec(html)?.[1]).slice(0, ARTICLE.maxChars);
  if (full.length > 80) return full;
  for (const tag of html.match(/<meta\b[^>]*>/gi) || []) {
    if (!/["'](?:og:description|description|twitter:description)["']/i.test(tag)) continue;
    const t = clean(/\bcontent\s*=\s*"([^"]*)"/i.exec(tag)?.[1] || /\bcontent\s*=\s*'([^']*)'/i.exec(tag)?.[1]);
    if (t.length > 50 && !NOISE.test(t)) return t.slice(0, 500);
  }
  return "";
}
async function openArticle(url, fetchImpl) {
  if (!url || /news\.google\.com/.test(url)) return { text: "", why: "no address" };
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ARTICLE.timeoutMs);
  try {
    const res = await fetchImpl(url, { headers: { "User-Agent": USER_AGENT, Accept: "text/html" }, signal: ctrl.signal, redirect: "follow" });
    if (!res.ok) return { text: "", why: `the site refused (HTTP ${res.status})` };
    if (!/html/i.test(res.headers.get("content-type") || "html")) return { text: "", why: "not a normal page" };
    const html = (await res.text()).slice(0, ARTICLE.maxBytes);
    const body = extractParagraphs(html);
    return { text: body, extra: pageSummary(html), date: pageDate(html, res.url || url), ...(body ? {} : { why: "no text found on the page" }) };
  } catch (err) {
    return { text: "", why: err?.name === "AbortError" ? "the site was too slow" : "couldn't connect" };
  } finally {
    clearTimeout(t);
  }
}

// Runs `fn` over items, a few at a time.
export async function pool(items, size, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (i < items.length) {
        const k = i++;
        out[k] = await fn(items[k], k);
      }
    })
  );
  return out;
}
