// Reading the outlets' feeds and the GDELT news index. Each source is fetched at most once
// per run, with a clear user agent, a 20-second time limit, and "only if changed" headers.
import { XMLParser } from "fast-xml-parser";
import { AGENCY_QUERY, ARTICLE, FEEDS, GDELT, GOOGLE_NEWS, USER_AGENT } from "./config.js";

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@", textNodeName: "#text", cdataPropName: false });
const asArray = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]);
const text = (x) => (x == null ? "" : typeof x === "object" ? x["#text"] ?? "" : String(x));

export function parseFeed(xml) {
  const doc = parser.parse(xml);
  if (doc.rss?.channel) {
    return asArray(doc.rss.channel.item).map((it) => ({
      title: text(it.title),
      url: text(it.link) || text(it.guid),
      summary: text(it.description) || text(it["content:encoded"]).slice(0, 2000),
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

// The broad keyword search on Google News (any Nigerian outlet), like GDELT.
export async function fetchGoogleSearch(fetchImpl) {
  const feed = { id: "gnews", name: "Google News search" };
  try {
    const lists = await Promise.all([googleNews(GOOGLE_NEWS.query, fetchImpl), googleNews(AGENCY_QUERY, fetchImpl).catch(() => [])]);
    const seenUrl = new Set();
    const merged = lists.flat().filter((it) => it.url && !seenUrl.has(it.url) && seenUrl.add(it.url));
    const items = merged.map((it) => {
      const known = DOMAIN_NAMES[it.host];
      return { ...it, outlet: known?.name || it.outlet || it.host, outletId: known?.id || it.host || "gnews" };
    });
    return { feed, ok: true, items };
  } catch (err) {
    return { feed, ok: false, items: [], error: String(err?.message || err).slice(0, 120) };
  }
}

const DOMAIN_NAMES = Object.fromEntries(FEEDS.map((f) => [new URL(f.url).host.replace(/^www\./, ""), f]));

// GDELT dates look like 20261216T083000Z.
const gdeltDate = (s) => (s && /^\d{8}T\d{6}Z$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}T${s.slice(9, 11)}:${s.slice(11, 13)}:${s.slice(13, 15)}Z` : null);

async function fetchGdeltOnce(fetchImpl) {
  const q = new URLSearchParams({ query: GDELT.query, mode: "artlist", format: "json", maxrecords: String(GDELT.maxrecords), timespan: GDELT.timespan, sort: "datedesc" });
  const feed = { id: "gdelt", name: "GDELT news index" };
  try {
    const res = await get(`${GDELT.url}?${q}`, fetchImpl);
    if (!res.ok) return { feed, ok: false, items: [], error: `HTTP ${res.status}` };
    const body = await res.text();
    let data;
    try {
      data = JSON.parse(body);
    } catch {
      return { feed, ok: false, items: [], error: body.slice(0, 120) };
    }
    const items = (data.articles || [])
      .filter((a) => !a.language || /english/i.test(a.language))
      .map((a) => {
        const host = String(a.domain || "").replace(/^www\./, "");
        const known = DOMAIN_NAMES[host];
        return { title: a.title, url: a.url, summary: "", publishedAt: gdeltDate(a.seendate), tags: [], outlet: known?.name || host, outletId: known?.id || host };
      });
    return { feed, ok: true, items };
  } catch (err) {
    return { feed, ok: false, items: [], error: String(err?.message || err).slice(0, 120) };
  }
}

// GDELT is sometimes slow or drops connections: one retry after a short wait.
export async function fetchGdelt(fetchImpl) {
  const first = await fetchGdeltOnce(fetchImpl);
  if (first.ok) return first;
  await new Promise((r) => setTimeout(r, 4000));
  const second = await fetchGdeltOnce(fetchImpl);
  return second.ok ? second : { ...second, error: second.error === "fetch failed" ? "couldn't connect (tried twice)" : second.error };
}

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

// Reads a story's article: the real address first for Google News links. Sets it.realUrl.
export async function readArticle(it, fetchImpl, cache = {}) {
  let url = it.url;
  if (googleArticleId(url)) {
    url = await resolveGoogleNews(url, fetchImpl, cache);
    if (!url) return "";
    it.realUrl = url;
  }
  return fetchArticle(url, fetchImpl);
}

export async function fetchArticle(url, fetchImpl) {
  if (!url || /news\.google\.com/.test(url)) return "";
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ARTICLE.timeoutMs);
  try {
    const res = await fetchImpl(url, { headers: { "User-Agent": USER_AGENT, Accept: "text/html" }, signal: ctrl.signal, redirect: "follow" });
    if (!res.ok || !/html/i.test(res.headers.get("content-type") || "html")) return "";
    const html = (await res.text()).slice(0, ARTICLE.maxBytes);
    return extractParagraphs(html);
  } catch {
    return "";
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
