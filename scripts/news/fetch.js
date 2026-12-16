// Reading the outlets' feeds and the GDELT news index. Each source is fetched at most once
// per run, with a clear user agent, a 20-second time limit, and "only if changed" headers.
import { XMLParser } from "fast-xml-parser";
import { FEEDS, GDELT, GOOGLE_NEWS, USER_AGENT } from "./config.js";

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
    const items = (await googleNews(GOOGLE_NEWS.query, fetchImpl)).map((it) => {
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
