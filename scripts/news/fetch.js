// Reading the outlets' feeds and the GDELT news index. Each source is fetched at most once
// per run, with a clear user agent, a 20-second time limit, and "only if changed" headers.
import { XMLParser } from "fast-xml-parser";
import { FEEDS, GDELT, USER_AGENT } from "./config.js";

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
        if (!res.ok) return { feed: f, ok: false, items: [], error: `HTTP ${res.status}`, cache: c };
        const items = parseFeed(await res.text()).map((it) => ({ ...it, outlet: f.name }));
        return {
          feed: f,
          ok: true,
          items,
          cache: { etag: res.headers.get("etag") || null, lastModified: res.headers.get("last-modified") || null },
        };
      } catch (err) {
        return { feed: f, ok: false, items: [], error: String(err?.name === "AbortError" ? "timed out" : err?.message || err).slice(0, 120), cache: c };
      }
    })
  );
}

const DOMAIN_NAMES = Object.fromEntries(FEEDS.map((f) => [new URL(f.url).host.replace(/^www\./, ""), f]));

// GDELT dates look like 20261216T083000Z.
const gdeltDate = (s) => (s && /^\d{8}T\d{6}Z$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}T${s.slice(9, 11)}:${s.slice(11, 13)}:${s.slice(13, 15)}Z` : null);

export async function fetchGdelt(fetchImpl) {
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
