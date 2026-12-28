// News runner logic: reads Nigerian news, finds reports of incidents, and publishes them to the
// app as "From the news" reports. Started by run.mjs (GitHub Actions, every 30 minutes).
//
// The mode switch in the admin News tab (settings/news.mode) decides what a real run does:
//   publish  stories that pass go straight into the app
//   log      everything is checked and logged, nothing is published
//   off      the runner only notes that it ran
import { assess, classify, compareReports, describeFrom, findPlace, followUp, learnFrom, linkKey, normalize, roadPlace, skipReason } from "./pipeline.js";
import { fetchFeeds, fetchGoogleSearch, fetchOfficial, googleArticleId, pool, readArticle, searchNews } from "./fetch.js";
import { mightBeIncident } from "./understand.js";
import { loadGazetteer } from "./gazetteer.js";
import { aiProviders, cleanTuning, correctionLines, readWithAi } from "./ai.js";
import { createAi } from "./aiClient.js";
import { firestoreVerifyStore } from "./verify.js";
import { savedAiKeys } from "./moderate.js";
import { badTime, better, fromAi } from "./eventTime.js";
import { wrongNumbers } from "./numbers.js";
import { consolidate } from "./consolidate.js";
import { SAME } from "./match.js";
import { officialsIn } from "./official.js";
import { clearHarm, fromGoogle, gate, isKnownOutlet, readNote } from "./evidence.js";
import { whatFrom, whatFromAi, whatLabel } from "../../src/lib/whatRule.js";
import { saysNo, settle, voteOf } from "./settle.js";
import { heldCase } from "../../src/lib/heldRule.js";
import { distanceKm } from "../../src/lib/distance.js";
import { AI, ARTICLE, MAX_AGE_HOURS, MERGE_HOURS, PUBLISH_SCORE, RUNNER_UID, SEEN_DAYS, SETTLE } from "./config.js";

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;

// The app's own names for each kind (src/constants/categories.js).
export const TYPE_LABELS = {
  fire: "Fire/Explosion",
  crime: "Crime/Theft",
  violence: "Violence/Unrest",
  kidnapping: "Kidnapping/Missing person",
  accident: "Road Accident/Traffic",
  disaster: "Natural Disaster",
  medical: "Medical Emergency",
  hazard: "Infrastructure hazard",
};

const lagosDay = (ms) => new Date(ms + HOUR).toISOString().slice(0, 10);
const cut = (s, n) => String(s || "").slice(0, n);

export function reportDoc(r, runId, nowMs) {
  return {
    typeValue: r.category,
    type: TYPE_LABELS[r.category] || "Other",
    severity: r.severity,
    description: cut(r.description, 1000),
    location: cut(r.place.label, 300),
    locationName: cut(r.place.label, 300),
    coords: { lat: r.place.lat, lng: r.place.lng },
    area: r.place.area,
    userId: RUNNER_UID,
    reporterKind: "news",
    // Past incidents (rescues, arrests, old stories…) are kept on record as Resolved: no alerts.
    status: r.decision === "record" ? "resolved" : "unverified",
    hidden: false,
    // When it happened, and how exactly the story says so (src/lib/happenedAt.js).
    incidentAt: new Date(r.at),
    incidentPrecision: r.whenPrecision || "unknown",
    newsKey: r.placeKey,
    source: {
      kind: "news",
      outlet: r.outlet,
      headline: cut(r.title, 300),
      url: r.realUrl || r.url,
      publishedAt: r.story.publishedAt ? new Date(r.story.publishedAt) : null,
      outlets: [{ name: r.outlet, url: r.realUrl || r.url, headline: cut(r.title, 300), publishedAt: r.story.publishedAt || null }],
      ...(r.decision === "record" ? { record: { why: cut(r.record?.why || r.reason, 120), phase: r.record?.phase || null } } : {}),
      precision: r.place.precision,
      placeName: r.place.name,
      ...(r.exactPlace ? { exactPlace: cut(r.exactPlace, 80) } : {}),
      ...(r.officials?.length ? { officials: r.officials } : {}),
      casualties: r.casualties || {},
      ...(r.what ? { what: r.what, whatKind: r.category } : {}),
      readArticle: Boolean(r.readArticle),
      // Only the headline could be read, or no AI was free: no phone alert until it's confirmed.
      ...(r.early ? { early: true } : {}),
      ...(r.proof ? { proof: r.proof, backedBy: r.backedBy || [] } : {}),
      ...(r.pageDate ? { pageDate: new Date(r.pageDate) } : {}),
      confidence: r.confidence,
      matched: r.matched,
      runId,
      createdMs: nowMs,
    },
  };
}

// What the run log keeps about one story (no article text, just the headline and why).
const sample = (r) => ({
  title: cut(r.title, 200),
  url: r.url,
  outlet: r.outlet,
  reason: cut(r.reason, 120),
  ...(r.category ? { category: r.category } : {}),
  ...(r.confidence != null ? { confidence: r.confidence } : {}),
  ...(r.place || r.titlePlace ? { place: r.place?.label || r.titlePlace } : {}),
  ...(r.read ? { read: r.read } : {}),
  ...(r.proof ? { proof: r.proof } : {}),
  ...(r.pageDate ? { pageDate: r.pageDate } : {}),
  ...(r.ai ? { ai: { sure: r.ai.sure, why: cut(r.ai.why, 100), ...r.ai.raw } } : {}),
  ...(r.aiChanged ? { aiChanged: r.aiChanged } : {}),
});

// ---- What the AI said and what came of it, for Admin → News → AI decisions ----

const aiSaid = (h) => ({ ...h.raw, sure: h.sure, why: cut(h.why, 120), ...(h.unsure ? { unsure: true } : {}), ...(h.held ? { held: h.held } : {}), ...(h.same || h.sameStory ? { same: true } : {}) });
const sideOf = (r) => ({ ...(r.proof ? { proof: r.proof } : {}), ...(r.whenPrecision && r.whenPrecision !== "unknown" ? { at: r.at, atPrecision: r.whenPrecision } : {}), decision: r.decision, reason: cut(r.reason, 120), ...(r.category ? { category: r.category } : {}), ...(r.place || r.titlePlace ? { place: r.place?.label || r.titlePlace } : {}) });

function aiChanges(before, after) {
  const out = [];
  if (before.decision !== after.decision) out.push("decision");
  const shown = (d) => ["publish", "record", "near"].includes(d);
  if (shown(after.decision) && before.category && before.category !== after.category) out.push("kind");
  if (shown(after.decision) && before.place && before.place.label !== after.place?.label) out.push("place");
  return out;
}
const aiDecision = (before, after, changed, extra = {}) => ({
  title: cut(after.title, 200),
  url: after.url,
  outlet: after.outlet || "",
  rules: sideOf(before),
  ai: aiSaid(after.ai),
  final: sideOf(after),
  changed,
  ...(after.read ? { read: after.read } : {}),
  ...(after.proof ? { proof: after.proof, backedBy: after.backedBy || [] } : {}),
  ...(after.pageDate ? { pageDate: after.pageDate } : {}),
  ...(extra.missed ? { missed: true } : {}),
});

const maybe = async (fn) => (fn ? await fn().catch(() => null) : null);

// Reports not checked under today's rules yet (CHECK_VERSION), live ones first, then the last week's
// records, with their article read again. Raise the number when the checks get stricter.
export const CHECK_VERSION = 4;
async function recheckList(recent, fetchImpl, cache, now) {
  const live = (r) => r.status === "unverified" && !r.autoClosedAt;
  const open = recent
    .filter((r) => (live(r) || (r.source?.record && r.status === "resolved" && (r.createdMs || r.source.createdMs || 0) > now - 7 * DAY)) && !r.binnedAt && !r.hidden && !r.editedAt && !r.source?.requestedBy && (r.source?.checked || 0) < CHECK_VERSION && r.source?.headline)
    .sort((a, b) => live(b) - live(a) || (b.pubAt || 0) - (a.pubAt || 0))
    .slice(0, AI.maxRecheck);
  return pool(open, ARTICLE.concurrency, async (report) => {
    const it = { url: report.source.url };
    it.article = await readArticle(it, fetchImpl, cache);
    return { key: `report:${report.id}`, title: report.source.headline, outlet: report.source.outlet || "", publishedAt: report.pubAt || null, summary: "", article: it.article, pageDate: it.pageDate || null, read: readNote(it), report };
  });
}

// The admin can tweak these two in the News tab (settings/news); out-of-range values are ignored.
export function newsLimits(settings) {
  const score = Number(settings?.publishScore);
  const age = Number(settings?.maxAgeHours);
  return {
    publishScore: score >= 30 && score <= 95 ? Math.round(score) : PUBLISH_SCORE,
    maxAgeHours: age >= 6 && age <= 168 ? Math.round(age) : MAX_AGE_HOURS,
  };
}

export async function runOnce({ store, fetchImpl, now = Date.now(), dry = false, log = console.log, env = process.env, aiFetch = null, aiWait, woken = false }) {
  const started = Date.now();
  // The regular timer starts runs the same way, on the hour and the half hour: those aren't the Scout's.
  const byScout = woken && new Date(now).getUTCMinutes() % 30 >= 3;
  const runId = new Date(now).toISOString().replace(/[:.]/g, "-");
  const settings = (await store.getSettings()) || {};
  const mode = dry ? "log" : ["publish", "log", "off"].includes(settings.mode) ? settings.mode : "publish";
  const state = (await store.getState()) || {};

  if (mode === "off") {
    const run = { at: new Date(now), mode, ms: Date.now() - started, counts: {}, feeds: [], note: "Switched off in the admin News tab" };
    if (!dry) {
      await store.saveRun(runId, run);
      await store.saveState({ ...state, lastRunAt: new Date(now), lastMode: mode });
    }
    log("Runner is switched off; nothing to do.");
    return run;
  }

  // 1. Fetch
  const [feeds, gsearch, official] = await Promise.all([fetchFeeds(fetchImpl, state.feedCache || {}), fetchGoogleSearch(fetchImpl), fetchOfficial(fetchImpl)]);
  // The keyword search only adds outlets we don't already read directly this run.
  const direct = new Set(feeds.filter((f) => f.ok && !f.via).map((f) => f.feed.id));
  gsearch.items = gsearch.items.filter((it) => !direct.has(it.outletId));
  const inSearch = new Set(gsearch.items.map((it) => it.url));
  official.items = official.items.filter((it) => !direct.has(it.outletId) && !inSearch.has(it.url));
  const sources = [...feeds, gsearch, official];
  const feedCache = {};
  for (const f of feeds) feedCache[f.feed.id] = f.cache || {};

  // Seen links: drop those older than SEEN_DAYS.
  const seenMap = (await store.getSeen()) || {};
  const nowSec = Math.floor(now / 1000);
  for (const [k, t] of Object.entries(seenMap)) if (nowSec - t > SEEN_DAYS * 86400) delete seenMap[k];
  const seen = new Set(Object.keys(seenMap));

  // Recent news reports (for merging) and each outlet's track record (share of its reports binned
  // or marked false by admins in the last 30 days).
  const recent = await store.recentNewsReports(now - 30 * DAY);
  const record = {};
  for (const r of recent) {
    const id = r.source?.outletId || r.source?.outlet;
    if (!id) continue;
    record[id] ||= { total: 0, bad: 0 };
    record[id].total += 1;
    if ((r.binnedAt && !r.mergedInto) || r.status === "false") record[id].bad += 1;
  }
  const trackRecord = {};
  for (const [id, x] of Object.entries(record)) if (x.total >= 3) trackRecord[id] = 1 - x.bad / x.total;
  // Times that can't be right (eventTime.js) are taken off before they're compared.
  const fixTimes = recent.filter(badTime);
  for (const r of fixTimes) Object.assign(r, { at: r.pubAt, incidentPrecision: "unknown" });
  // Numbers saved wrongly before (numbers.js): "Three die, 64 escape" as 64 killed.
  const fixNumbers = [];
  for (const r of recent) {
    if (r.reporterKind !== "news" || r.binnedAt || r.editedAt || r.at < now - 14 * DAY) continue;
    const right = wrongNumbers([r.source?.headline, ...(r.source?.outlets || []).map((o) => o.headline)], r.source?.casualties);
    if (!right) continue;
    log(`NUMBERS ${r.id}: ${JSON.stringify(r.source.casualties)} → ${JSON.stringify(right)}`);
    r.source.casualties = right;
    fixNumbers.push(r);
  }
  // People still held: news about them can come weeks later (src/lib/heldRule.js).
  const isHeld = (r) => Boolean(heldCase(r)) && r.status !== "false" && !r.binnedAt && !r.endedAt && (r.status !== "resolved" || Boolean(r.autoClosedAt) || Boolean(r.source?.record));
  const older = ((await maybe(store.heldReports)) || []).filter((r) => !recent.some((x) => x.id === r.id));
  const existing = [...recent, ...older]
    .filter((r) => !(r.binnedAt && (r.mergedInto || r.binnedBy === RUNNER_UID))) // joined into another report, which is in the list; or its own mistake
    .filter((r) => r.at > now - MERGE_HOURS * 2 * HOUR || (r.source?.record && r.at > now - 45 * DAY) || isHeld(r))
    .map((r) => (r.entry = {
      id: r.id,
      precision: r.source?.precision || null,
      coords: r.coords || null,
      exactPlace: r.source?.exactPlace || "",
      binned: Boolean(r.binnedAt),
      typeValue: r.typeValue,
      placeKey: r.newsKey,
      at: r.at,
      pubAt: r.pubAt,
      what: r.source?.what || null,
      outlets: r.source?.outlets?.length || 1,
      outletNames: (r.source?.outlets || []).map((o) => o.name),
      headlines: (r.source?.outlets || []).map((o) => o.headline).concat(r.source?.headline || []),
      casualties: r.source?.casualties || {},
      severity: r.severity,
      status: r.status,
      label: r.location,
      whenPrecision: r.incidentPrecision || "unknown",
      placeName: r.source?.placeName || String(r.newsKey || "").split("|")[1] || "",
      firstOutlet: r.source?.outlet,
      record: Boolean(r.source?.record),
      held: isHeld(r),
      quietClosed: Boolean(r.autoClosedAt),
      early: Boolean(r.source?.early),
    }));

  const gazetteer = loadGazetteer();
  const feedback = (await store.getFeedback(now - 180 * DAY)) || [];
  const learn = learnFrom(feedback);
  const ctx = { gazetteer, now, existing, seen, trackRecord, learn, ...newsLimits(settings) };

  // Oldest first, so the first outlet to report an incident is the one shown.
  const items = [];
  // Stories that were waiting for the AI (its allowance was used up last time): first in line.
  const waited = new Map();
  const checking = new Map(); // stories in their second check (settle.js)
  for (const w of state.waiting || []) {
    items.push({ it: { ...w.it }, outlet: w.outlet });
    const key = linkKey(normalize(w.it, w.outlet).url);
    if (w.check) checking.set(key, w.check);
    else waited.set(key, w.tries || 1);
  }
  const waiting = [];
  // The same story from the same outlet, first through Google News and then from its own feed: once is
  // enough, unless only the headline could be read the first time.
  const titleKey = (st) => `t${linkKey(`${st.outlet}|${st.title}`.toLowerCase().replace(/[^a-z0-9|]+/g, " ").trim())}`;
  for (const s of sources) for (const it of s.items) items.push({ it, outlet: ["gnews", "official"].includes(s.feed.id) ? { id: it.outletId, name: it.outlet } : s.feed });
  // The same story also came through Google News, or waited since an earlier run: neither has the feed's text.
  const inFeeds = new Map();
  for (const { it, outlet } of items) if (it.full) inFeeds.set(titleKey(normalize(it, outlet)), it.full);
  for (const { it, outlet } of items) if (!it.full) it.full = inFeeds.get(titleKey(normalize(it, outlet))) || "";
  items.sort((a, b) => (Date.parse(a.it.publishedAt) || 0) - (Date.parse(b.it.publishedAt) || 0));

  // Read the article itself for new stories that might be incidents: anything with even a faint
  // sign (one incident word), so the article can settle it. Google News links are swapped for
  // the real article address first (remembered between runs).
  const googleCache = { ...(state.googleUrls || {}) };
  // Google also returns stories from weeks ago: not opened, unless they're about someone still held.
  const anyHeld = existing.some((e) => e.held);
  const tooOldToOpen = (st) => Boolean(st.publishedAt) && now - st.publishedAt > (ctx.maxAgeHours + 24) * HOUR && !(anyHeld && /kidnap|abduct|captiv|freed|rescue/i.test(st.title));
  const candidates = items
    .filter(({ it, outlet }) => {
      const st = normalize(it, outlet);
      return st.url && !seen.has(linkKey(st.url)) && !seen.has(titleKey(st)) && !tooOldToOpen(st) && !skipReason(st) && (classify(`${st.title}. ${st.summary}`).score >= 1 || mightBeIncident(st.title));
    })
    .slice(-ARTICLE.maxPerRun);
  let googleTried = 0;
  const fetched = await pool(candidates, ARTICLE.concurrency, async ({ it }) => {
    if (googleArticleId(it.url)) {
      if (googleTried >= ARTICLE.maxGooglePerRun) return "";
      googleTried += 1;
    }
    it.article = await readArticle(it, fetchImpl, googleCache);
    return it.article;
  });
  const articlesRead = fetched.filter(Boolean).length;
  const googleResolved = candidates.filter(({ it }) => it.realUrl).length;

  // The AI reader (ai.js, only with a key): the rules read every new story first; the ones that
  // look like they might matter are sent to the AI, most important first, and its verdict is a hint
  // the rules use on the second, real pass below. Headlines the rules threw out are scanned in the
  // same request; one that looks like a missed incident is read in full.
  const tuning = cleanTuning(await maybe(store.getAiTuning));
  const providers = aiProviders(env, (await maybe(store.getAiKeys)) || []);
  const provider = providers.length > 0;
  const ai = createAi({ providers, usage: provider ? await maybe(store.getAiUsage) : null, fetchImpl: aiFetch || fetchImpl, log, ...(aiWait ? { wait: aiWait } : {}) });
  const firstLook = [];
  const headlines = [];
  const byKey = new Map();
  const likely = new Map(); // recent reports the new stories might belong to: the AI is shown these first
  if (provider) {
    const story = (it, st, key) => ({ key, title: st.title, summary: st.summary, article: it.article, publishedAt: st.publishedAt, outlet: st.outlet });
    for (const { it, outlet } of items) {
      const st = normalize(it, outlet);
      const key = linkKey(st.url);
      if (byKey.has(key) || seen.has(titleKey(st))) continue;
      const r = assess(it, outlet, ctx);
      const weakMerge = r.decision === "merge" && r.matchScore < SAME;
      if (r.decision === "skip" || (r.decision === "merge" && !weakMerge)) continue;
      byKey.set(key, { it, outlet, st });
      if (checking.get(key)?.votes?.length) continue; // already read; the second check takes it from here
      if (r.category && r.place) {
        const mine = { typeValue: r.category, headlines: [r.title], placeKey: r.placeKey, precision: r.place.precision, coords: r.place, casualties: r.casualties, at: r.at, whenPrecision: r.whenPrecision, pubAt: st.publishedAt || now };
        for (const e of existing) {
          if (e.binned || (Math.abs((e.pubAt || 0) - mine.pubAt) > 72 * HOUR && !(e.held && r.category === "kidnapping"))) continue;
          const { score } = compareReports(mine, e);
          if (score >= (e.held ? -2 : 1)) likely.set(e.id, Math.max(score, likely.get(e.id) || 0));
        }
      }
      // Too old whatever it says: no need to spend the AI on it.
      if (r.decision === "drop" && /^old:/.test(r.reason || "")) continue;
      const rank = r.decision === "publish" ? 0 : r.decision === "record" ? 2 : r.decision === "near" ? 1 : weakMerge ? 3 : r.category ? 4 : mightBeIncident(r.title) ? 5 : 9;
      if (rank < 9) firstLook.push({ rank, ...story(it, st, key) });
      else if (/not about an incident|no Nigerian place/.test(r.reason || "")) headlines.push({ key, title: st.title });
    }
    firstLook.sort((a, b) => a.rank - b.rank);
    // Live reports posted without the AI (its free allowance had run out, or before it was added):
    // checked once each.
    if (mode === "publish") for (const r of await recheckList(recent, fetchImpl, googleCache, now)) firstLook.push({ rank: 6, ...r });
  }
  const known = existing.filter((e) => !e.binned).sort((a, b) => (likely.get(b.id) || 0) - (likely.get(a.id) || 0) || (b.pubAt || 0) - (a.pubAt || 0)).slice(0, 20).map((e) => ({ id: e.id, text: `${e.typeValue}, ${e.label || e.placeName}, ${lagosDay(e.at)}: ${e.headlines[0] || ""}` }));
  const aiOpts = { ai, now, known, tuning, corrections: provider ? correctionLines((await maybe(store.getAiFeedback)) || [], feedback) : [] };
  const first = await readWithAi(firstLook, { ...aiOpts, headlines });
  const hints = first.hints;
  const aiStats = first.stats;
  // Missed incidents: read the article, then ask again about the full story.
  if (first.missed.length && aiStats.calls < ai.maxCalls) {
    const found = first.missed.map((k) => ({ k, ...byKey.get(k) })).filter((x) => x.it);
    await pool(found, ARTICLE.concurrency, async ({ it }) => (it.article ||= await readArticle(it, fetchImpl, googleCache)));
    const second = await readWithAi(found.map(({ k, it, st }) => ({ key: k, title: st.title, summary: st.summary, article: it.article, publishedAt: st.publishedAt, outlet: st.outlet })), { ...aiOpts, maxCalls: 1 });
    for (const [k, h] of second.hints) hints.set(k, h);
    for (const k of ["asked", "answered", "calls", "errors"]) aiStats[k] += second.stats[k];
    Object.assign(aiStats, { lastError: second.stats.lastError, quota: second.stats.quota });
  }
  const missedKeys = new Set(first.missed);

  // Live reports whose page couldn't be opened: has the same thing been in the news days ago?
  const oldPosts = new Map();
  if (provider && mode === "publish") {
    const list = firstLook.filter((f) => f.report && !f.pageDate && !f.article && f.report.status === "unverified" && (f.report.source?.outlets?.length || 1) < 3);
    const s = await settle(list.map((f) => ({ key: f.key, title: f.title, summary: "", article: "", publishedAt: f.publishedAt, outlet: f.outlet, outletId: f.report.source?.outletId || "", dated: false, votes: [], hint: null })), { ai, tuning, corrections: aiOpts.corrections, known: [], now, pool: [], search: (q) => searchNews(q, fetchImpl), open: (x) => readArticle(x, fetchImpl, googleCache) });
    for (const [k, x] of s) {
      const day = x.hint?.when ? Date.parse(`${x.hint.when.date}T12:00:00+01:00`) : 0;
      const past = x.hint?.incident && ((day && now - day > 6 * DAY) || ["aftermath", "ongoing"].includes(x.hint.phase));
      if (x.older.length && !x.backing.length && past) oldPosts.set(k, day ? `an old story, from ${new Date(day).toUTCString().slice(5, 16)}` : "an old story that came back in the news");
    }
  }

  // The second check: doubtful stories are looked up at other outlets and read by another AI, instead
  // of waiting for an admin.
  for (const [k, c] of checking) if (c.hint && !hints.has(k)) hints.set(k, c.hint);
  const doubtful = (r, hint) => r.decision === "near" && !(hint?.incident === true && !r.held && (hint.phase === "reaction" || /^about the cause/.test(r.reason || "")));
  // Once in the second check, only enough proof gets it out.
  const stillDoubtful = (r, key) => (checking.has(key) && ["publish", "record"].includes(r.decision) ? { ...r, decision: "near", held: true, reason: "being checked" } : r);
  let settled = new Map();
  if (provider && !dry) {
    const list = new Map();
    for (const { it, outlet } of items) {
      const st = normalize(it, outlet);
      const key = linkKey(st.url);
      if (list.has(key) || seen.has(titleKey(st))) continue;
      const hint = hints.get(key);
      const was = checking.get(key);
      // Not read yet and there's time: the first look comes first, on the next run.
      if (!hint && !was && (waited.get(key) || 0) < 1) continue;
      const r = stillDoubtful(gate(assess(it, outlet, hint ? { ...ctx, hint } : ctx), { it, outlet, hint, provider }), key);
      if (!doubtful(r, hint)) continue;
      list.set(key, { key, title: st.title, summary: st.summary, article: it.article || "", publishedAt: st.publishedAt, outlet: st.outlet, outletId: outlet.id, dated: Boolean(it.pageDate) || (isKnownOutlet(outlet.id) && !fromGoogle(it)), votes: was?.votes || (hint ? [voteOf(hint)] : []), hint, had: was?.had || 0, tries: was?.tries || 0, serious: clearHarm(st.title) });
    }
    const queue = [...list.values()].sort((a, b) => b.serious - a.serious || a.tries - b.tries);
    const sameRun = items.map(({ it, outlet }) => ({ ...it, outlet: it.outlet || outlet.name, outletId: outlet.id }));
    settled = await settle(queue, { ai, tuning, corrections: aiOpts.corrections, known, now, pool: sameRun, search: (q) => searchNews(q, fetchImpl), open: (x) => readArticle(x, fetchImpl, googleCache) });
    if (settled.size) log(`Second check: ${settled.size} doubtful stories (${queue.length - settled.size} left for the next run)`);
  }
  if (aiStats.provider) log(`AI reader (${aiStats.provider}): ${aiStats.answered}/${aiStats.asked} answered, ${aiStats.scanned} headlines scanned (${missedKeys.size} worth a look) in ${aiStats.calls} calls${aiStats.errors ? `, ${aiStats.errors} errors (${aiStats.lastError})` : ""}`);
  const decisions = []; // every story the AI read: what the rules wanted, what it said, what happened
  const postedAs = new Map(); // story key → report id, for stories the AI says are the same incident

  const counts = { fetched: items.length, fresh: 0, published: 0, recorded: 0, merged: 0, updated: 0, near: 0, dropped: 0, articles: articlesRead, googleTried, googleResolved, requests: 0, aiAsked: aiStats.asked, aiAnswered: aiStats.answered, aiScanned: aiStats.scanned, aiLeft: aiStats.left, aiChanged: 0, aiErrors: aiStats.errors, aiClosed: 0, checking: 0, settled: 0 };
  const checkingNow = [];
  const published = [];
  const recorded = [];
  const merged = [];
  const near = [];
  const dropped = [];
  const dropReasons = {};
  const writes = [];

  for (const { it, outlet } of items) {
    const storyKey = linkKey(normalize(it, outlet).url);
    let hint = hints.get(storyKey);
    if (hint?.sameStory && postedAs.has(hint.sameStory)) hint = { ...hint, same: postedAs.get(hint.sameStory) };
    let r = assess(it, outlet, hint ? { ...ctx, hint } : ctx);
    if (r.decision === "skip") continue;
    const sameTitle = titleKey(normalize(it, outlet));
    if (seen.has(sameTitle)) {
      seenMap[storyKey] = nowSec;
      continue;
    }
    // The AI is on but couldn't read this one yet: it waits for the next run (once: after that the second
    // check takes it),
    // unless an outlet we follow says in the headline that people were hurt, and the rules are sure.
    const tries = waited.get(storyKey) || 0;
    const urgent = r.severity === "critical" && r.confidence >= 65 && r.decision === "publish" && isKnownOutlet(outlet.id) && clearHarm(r.title);
    if (provider && !hint && !dry && ["publish", "record"].includes(r.decision) && tries < 1 && !checking.has(storyKey) && waiting.length < 40 && !urgent) {
      if (!waiting.some((w) => w.key === storyKey)) waiting.push({ key: storyKey, it: { title: it.title, url: it.url, summary: cut(it.summary || "", 600), publishedAt: it.publishedAt || null, tags: [] }, outlet: { id: outlet.id, name: outlet.name }, tries: tries + 1 });
      continue;
    }
    // Enough proof to show it to people? (evidence.js)
    r = { ...stillDoubtful(gate(r, { it, outlet, hint, provider }), storyKey), read: it.article || it.readWhy ? readNote(it) : null, pageDate: it.pageDate || null };
    // Doubtful: the second check settles it, now or on one of the next runs.
    if (provider && !dry && r.decision === "near") {
      const s = settled.get(storyKey);
      const was = checking.get(storyKey);
      // A run in which no AI could read it hardly counts: it isn't dropped unread because one was down.
      const tries = (was?.tries || 0) + (s ? (s.votes.length ? 1 : 0.25) : 0);
      const back = (decision, reason) => ({ ...r, decision, reason, ...(s ? { proof: s.proof } : {}) });
      if (!doubtful(r, hint)) r = back("drop", `${r.reason.replace(/; check before publishing$/, "")} (the AI agrees)`);
      else if (s && saysNo(s.votes)) r = back("drop", `checked twice: not an incident (${s.why || "the AI says no"})`);
      else if (s?.abroad) r = back("drop", `outside Nigeria (${s.abroad})`);
      else {
        if (s?.hint?.incident && s.proof >= SETTLE.post) {
          hint = s.hint;
          // Read with what the other outlets say, so the place and the time can come from them.
          const more = s.backing.map((x) => `${x.title}. ${x.article || ""}`).join(" ");
          const again = assess({ ...it, article: [it.article, more].filter(Boolean).join(" ") }, outlet, { ...ctx, hint });
          if (again.decision !== "near") r = { ...again, read: r.read, pageDate: r.pageDate, proof: s.proof, backedBy: s.backing.map((x) => x.outlet), ...(!it.article && !s.backing.length ? { early: true } : {}) };
        }
        if (r.decision === "near") {
          const last = tries >= SETTLE.tries;
          if (!last && waiting.length < 60) {
            if (!waiting.some((w) => w.key === storyKey)) {
              const keep = JSON.parse(JSON.stringify({ tries, votes: s?.votes || was?.votes || (hint ? [voteOf(hint)] : []), hint: s?.hint || hint || null, had: s?.had || was?.had || 0 }));
              if (keep.hint) for (const k of ["notSame", "sameStory"]) delete keep.hint[k];
              waiting.push({ key: storyKey, it: { title: it.title, url: it.url, summary: cut(it.summary || "", 600), publishedAt: it.publishedAt || null, tags: [], ...(it.outlet ? { outlet: it.outlet } : {}), ...(it.host ? { host: it.host } : {}) }, outlet: { id: outlet.id, name: outlet.name }, check: keep });
              counts.checking += 1;
              checkingNow.push(sample({ ...back("near", `being checked: ${s ? `${s.proof}% sure so far, needs ${SETTLE.post}%` : "next in line"}`), ai: hint }));
            }
            continue;
          }
          r = back("drop", `not confirmed after ${Math.ceil(tries)} checks (${s?.proof ?? 0}% sure)`);
        }
      }
      if (["publish", "record", "merge"].includes(r.decision)) counts.settled += 1;
    }
    if (!r.place && (r.category || hint)) r.titlePlace = findPlace(r.title, gazetteer)?.label || null;
    let decision = null;
    if (hint) {
      const before = assess(it, outlet, ctx);
      const changed = aiChanges(before, r);
      if (changed.length) counts.aiChanged += 1;
      if (before.decision !== r.decision) r = { ...r, aiChanged: before.decision };
      decision = aiDecision(before, { ...r, ai: hint }, changed, { missed: missedKeys.has(storyKey) });
      decisions.push(decision);
    }
    counts.fresh += 1;
    const key = linkKey(r.url);
    seen.add(key);
    seenMap[key] = nowSec;
    if (it.article) {
      seen.add(sameTitle);
      seenMap[sameTitle] = nowSec;
    }
    if (it.realUrl) {
      r.realUrl = it.realUrl;
      seen.add(linkKey(it.realUrl));
      seenMap[linkKey(it.realUrl)] = nowSec;
    }

    if (r.decision === "publish" || r.decision === "record") {
      const docData = reportDoc({ ...r, outletId: outlet.id, officials: officialsIn(`${it.summary || ""} ${it.article || ""}`) }, runId, now);
      docData.source.outletId = outlet.id;
      const id = mode === "publish" ? await store.newReportId() : `would-${counts.published}`;
      if (hint) Object.assign(docData.source, { aiChecked: true, checked: CHECK_VERSION });
      if (mode === "publish") {
        writes.push(() => store.addReport(id, docData));
        if (decision) decision.id = id;
      }
      postedAs.set(storyKey, id);
      existing.push({
        id,
        typeValue: r.category,
        placeKey: r.placeKey,
        precision: r.place.precision,
        coords: { lat: r.place.lat, lng: r.place.lng },
        exactPlace: r.exactPlace || "",
        whenPrecision: r.whenPrecision,
        at: r.at,
        pubAt: r.story.publishedAt || now,
        outlets: 1,
        outletNames: [r.outlet],
        headlines: [r.title],
        what: r.what || null,
        casualties: r.casualties || {},
        severity: r.severity,
        status: r.decision === "record" ? "resolved" : "unverified",
        label: r.place.label,
        placeName: r.place.name,
        firstOutlet: r.outlet,
        record: r.decision === "record",
        early: Boolean(r.early),
      });
      if (r.decision === "record") {
        counts.recorded += 1;
        recorded.push({ id, ...sample(r), severity: r.severity });
        log(`RECORD  ${r.confidence} ${r.category} @ ${r.place.label} (${r.reason}): ${r.title}`);
      } else {
        counts.published += 1;
        published.push({ id, ...sample(r), severity: r.severity });
        log(`PUBLISH ${r.confidence} ${r.category} @ ${r.place.label}: ${r.title}`);
      }
    } else if (r.decision === "merge" && existing.find((e) => e.id === r.into)?.binned) {
      // Admins already binned this incident: more stories about it don't bring it back.
      counts.dropped += 1;
      dropReasons["incident was binned by admins"] = (dropReasons["incident was binned by admins"] || 0) + 1;
      dropped.push(sample({ ...r, reason: "incident was binned by admins" }));
    } else if (r.decision === "merge") {
      const target = existing.find((e) => e.id === r.into);
      postedAs.set(storyKey, r.into);
      if (decision && !String(r.into).startsWith("would-")) decision.id = r.into;
      const live = mode === "publish" && !String(r.into).startsWith("would-");
      // Posted from a headline alone: a second outlet, or the article itself, confirms it.
      if (target?.early && ((target.outletNames.length && !target.outletNames.includes(r.outlet)) || (it.article && hint?.incident))) {
        target.early = false;
        if (live && store.confirmReport) writes.push(() => store.confirmReport(r.into));
      }
      if (target && !target.outletNames.includes(r.outlet)) {
        target.outletNames.push(r.outlet);
        target.outlets += 1;
        const entry = { name: r.outlet, url: r.realUrl || r.url, headline: cut(r.title, 300), publishedAt: r.story.publishedAt || null };
        const officials = officialsIn(`${it.summary || ""} ${it.article || ""}`);
        if (live) writes.push(() => store.mergeReport(r.into, entry, r.confidence, officials));
      }
      // Follow-up: higher death toll, more injured, rescued, fire put out...
      // Past incidents on record still take updates (a kidnapping's rescued / still held numbers).
      if (target && target.status !== "false" && (target.status !== "resolved" || target.record || (target.held && target.quietClosed))) {
        const fu = followUp(target, r);
        if (fu.any) {
          const note = `Update from ${r.outlet}: ${[...fu.changed.map((c) => `now ${c}`), fu.outcome].filter(Boolean).join(", ")}`.slice(0, 280);
          const fields = {
            severity: fu.severity,
            casualties: fu.casualties,
            description: describeFrom({ typeValue: target.typeValue, what: target.what, label: target.label, placeName: target.placeName, casualties: fu.casualties, outlet: target.firstOutlet || r.outlet }),
            ...(fu.outcome && !target.record ? { status: "resolved" } : {}),
            told: cut([...fu.changed.map((c) => (/^\d/.test(c) ? `now ${c}` : c)), fu.outcome].filter(Boolean).join(", ") || "more serious than first reported", 160),
          };
          if (target.record) fields.description = fields.description.replace(" reported ", " recorded ");
          Object.assign(target, { casualties: fu.casualties, severity: fu.severity, ...(fu.outcome ? { status: "resolved" } : {}) });
          if (live) writes.push(() => store.updateReport(r.into, fields, note));
          counts.updated += 1;
          log(`UPDATE  ${r.into}: ${note}`);
        }
      }
      // This story says when it happened and the first one didn't.
      // It can't have happened after the first story about it came out.
      if (target && better({ precision: r.whenPrecision }, { precision: target.whenPrecision }) && r.at <= (target.pubAt || now) && r.at > (target.pubAt || now) - 5 * DAY) {
        Object.assign(target, { at: r.at, whenPrecision: r.whenPrecision });
        if (live && store.setWhen) writes.push(() => store.setWhen(r.into, r.at, r.whenPrecision));
      }
      // A later story says what it was ("food poisoning"), the first one didn't.
      if (target && !target.what && r.what && whatLabel(r.what, target.typeValue)) {
        target.what = r.what;
        if (live && store.setWhat) writes.push(() => store.setWhat(r.into, { what: r.what, whatKind: target.typeValue }));
      }
      target?.headlines.push(r.title);
      counts.merged += 1;
      merged.push({ into: r.into, ...sample(r) });
      log(`MERGE   into ${r.into} (${r.reason}): ${r.title}`);
    } else if (r.decision === "near") {
      counts.near += 1;
      near.push(sample(r));
      log(`NEAR    ${r.confidence} ${r.category} @ ${r.place?.label}: ${r.title}`);
    } else {
      counts.dropped += 1;
      const why = r.reason.replace(/\s*\(.*\)$/, "").replace(/^low score.*/, "low score");
      dropReasons[why] = (dropReasons[why] || 0) + 1;
      // Keep the interesting drops: those that looked like incidents first.
      if (r.category || dropped.length < 15) dropped.push(sample(r));
    }
  }

  const movePlace = (r, p) => {
    log(`MOVE    ${r.id}: ${r.location} → ${p.label}`);
    const description = describeFrom({ typeValue: r.typeValue, what: r.source.what || null, label: p.label, placeName: p.name, casualties: r.source.casualties || {}, outlet: r.source.outlet, record: Boolean(r.source.record) });
    writes.push(() => store.setPlace(r.id, p, description));
  };
  // A road in the headline that was put in the wrong state ("Sagamu-Ijebu-Ode Expressway" in Ondo).
  if (mode === "publish" && store.setPlace)
    for (const r of recent.filter((x) => x.reporterKind === "news" && !x.binnedAt && !x.editedAt && x.area?.state && x.source?.placeName)) {
      const p = roadPlace(r.source.headline || "", gazetteer);
      if (p && p.name === r.source.placeName && p.state !== r.area.state) movePlace(r, p);
      // Put at a spot the list has since corrected (Surulere in Oyo was pinned in Lagos): once, to the right one.
      else if (r.coords && r.source.precision === "town") {
        const e = gazetteer.entries.find((x) => x.was && x.name === r.source.placeName && x.state === r.area.state);
        if (e && distanceKm(e.was, r.coords) < 1 && distanceKm(e, r.coords) > 10) movePlace(r, { name: e.name, state: e.state, lat: e.lat, lng: e.lng, precision: "town", label: r.locationName, area: r.area });
      }
    }

  // Live reports the AI has now read (recheckList): close the clear mistakes, once each.
  for (const f of firstLook) {
    const hint = f.report && hints.get(f.key);
    if (!hint) continue;
    // "Not an incident" counts as soon as the AI is as sure as admins ask for; "already over" needs more.
    const pub = f.pageDate && f.pageDate < (f.publishedAt || now) - 36 * HOUR ? f.pageDate : null;
    const old = pub && (f.report.createdMs || f.report.source?.createdMs || now) - pub > MAX_AGE_HOURS * HOUR ? `an old story, first published ${new Date(pub + HOUR).toUTCString().slice(5, 16)}` : oldPosts.get(f.key) || null;
    const isRecord = Boolean(f.report.source?.record);
    const verdict = old ? old : hint.abroad ? `outside Nigeria (${hint.abroad})` : hint.notIncident ? "not an incident" : !isRecord && hint.sure >= 0.85 && ["outcome", "aftermath"].includes(hint.phase) ? "already over" : null;
    // Wrong, not just over: it goes to the Bin, where an admin can bring it back.
    const wrong = verdict && verdict !== "already over";
    if (wrong && isRecord && !old && !hint.abroad && hint.sure < 0.9) continue;
    const when = hint.incident && hint.when ? fromAi(hint.when, f.publishedAt || now, `${f.title} ${f.article || ""}`) : null;
    decisions.push({
      read: f.read,
      ...(f.pageDate ? { pageDate: f.pageDate } : {}),
      title: cut(f.title, 200),
      url: f.report.source?.url || "",
      outlet: f.report.source?.outlet || "",
      recheck: true,
      id: f.report.id,
      rules: { decision: "publish", category: f.report.typeValue, place: f.report.locationName || "" },
      ai: aiSaid(hint),
      final: { decision: verdict ? "closed" : "publish", category: f.report.typeValue, place: f.report.locationName || "" },
      changed: verdict ? ["decision"] : [],
    });
    if (verdict) {
      counts.aiChanged += 1;
      counts.aiClosed += 1;
      log(`AI CLOSE ${f.report.id} (${verdict}: ${hint.why}): ${f.title}`);
    }
    if (wrong && mode === "publish" && store.binMistake) {
      writes.push(() => store.binMistake(f.report, `Removed by the news runner: ${verdict}${old || !hint.why ? "" : ` (${hint.why})`}`));
      continue;
    }
    // Put in the wrong state ("Abacha Bridge" in Abuja, pinned to Abacha in Anambra): moved when the AI is
    // sure and the headline itself names the right state.
    if (mode === "publish" && store.setPlace && !verdict && hint.incident && hint.sure >= 0.9 && f.report.area?.state) {
      const p = assess({ title: f.title, summary: "", article: f.article || "", url: f.report.source.url, publishedAt: f.publishedAt }, { id: f.report.source.outletId || "", name: f.outlet }, { ...ctx, existing: [], seen: new Set(), hint }).place;
      if (p && p.state !== f.report.area.state && findPlace(f.title, gazetteer)?.state === p.state) movePlace(f.report, p);
    }
    if (mode === "publish" && store.finishAiCheck) writes.push(() => store.finishAiCheck(f.report.id, verdict ? `Closed by the news runner after the AI read the story: ${verdict} (${hint.why || "no reason given"}). Reopen it if this is wrong.` : null, when && better(when, { precision: f.report.incidentPrecision }) ? when : null));
  }

  // Reports from before the app said what exactly happened: worked out from their headlines (or the AI,
  // when it has just read them again), with the description to match.
  if (mode === "publish" && store.setWhat) {
    const list = recent.filter((r) => r.reporterKind === "news" && r.source?.headline && !r.source.what && !r.binnedAt && !r.editedAt && r.status !== "false");
    for (const r of list) {
      if (writes.length > 300) break;
      const heads = [r.source.headline, ...(r.source.outlets || []).map((o) => o.headline)];
      const h = hints.get(`report:${r.id}`);
      const what = (h?.incident && whatFromAi(h.what, r.typeValue, heads.join(" "))) || whatFrom(r.typeValue, heads);
      if (!what) continue;
      const description = describeFrom({ typeValue: r.typeValue, what, label: r.location, placeName: r.source.placeName || "", casualties: r.source.casualties || {}, outlet: r.source.outlet, record: Boolean(r.source.record) });
      writes.push(() => store.setWhat(r.id, { what, whatKind: r.typeValue }, r.location ? description : null));
    }
  }

  // Mistakes closed under the old rules stayed on view as "Resolved": they belong in the Bin.
  if (mode === "publish" && store.binMistake)
    for (const r of recent.filter((x) => x.closedAs === "mistake" && x.status === "resolved" && !x.binnedAt && !x.editedAt).slice(0, 20)) writes.push(() => store.binMistake(r, "Removed by the news runner: it was a mistake, not an incident", true));

  // Reports of the same incident that were posted separately become one (consolidate.js).
  let joinedNow = [];
  const askedPairs = { ...(state.askedPairs || {}) };
  if (mode === "publish" && store.joinReports) {
    for (const r of fixTimes) writes.push(() => store.setWhen(r.id, r.at, "unknown"));
    if (store.setNumbers)
      for (const r of fixNumbers) {
        const description = describeFrom({ typeValue: r.typeValue, what: r.source.what || null, label: r.location, placeName: r.source.placeName || "", casualties: r.source.casualties, outlet: r.source.outlet, record: Boolean(r.source.record) });
        writes.push(() => store.setNumbers(r.id, r.source.casualties, r.location ? description : null));
      }
    for (const w of writes.splice(0)) await w();
    try {
      const res = await consolidate({ reports: recent, ai, asked: askedPairs, now, join: (x) => store.joinReports(x), log });
      joinedNow = res.joined;
    } catch (err) {
      console.error("Joining duplicates failed:", err);
    }
  }
  counts.joined = joinedNow.length;
  counts.waiting = waiting.length;

  // "Publish anyway" requests from admins (near misses they want posted).
  const requests = mode === "publish" ? (await store.pendingRequests()) || [] : [];
  for (const q of requests) {
    counts.requests += 1;
    const raw = { title: q.title, url: q.url, summary: "", publishedAt: q.publishedAt || null, outlet: q.outlet };
    raw.article = await readArticle(raw, fetchImpl, googleCache);
    const r = assess(raw, { id: q.outletId || q.outlet || "request", name: q.outlet }, { ...ctx, force: true, forceCategory: q.category || null });
    if (r.decision === "publish") {
      const docData = reportDoc({ ...r }, runId, now);
      docData.source.outletId = q.outletId || q.outlet || "request";
      docData.source.requestedBy = q.by || null;
      const id = await store.newReportId();
      await store.addReport(id, docData);
      seenMap[linkKey(r.url)] = nowSec;
      await store.finishRequest(q.id, { status: "done", reportId: id });
      published.push({ id, ...sample(r), severity: r.severity });
      counts.published += 1;
      log(`REQUEST published ${id}: ${r.title}`);
    } else {
      await store.finishRequest(q.id, { status: "failed", reason: cut(r.reason, 120) });
      log(`REQUEST failed (${r.reason}): ${q.title}`);
    }
  }

  const feedStatus = sources.map((s) => ({
    id: s.feed.id,
    name: s.feed.name,
    ok: s.ok,
    count: s.items.length,
    ...(s.notChanged ? { notChanged: true } : {}),
    ...(s.foreign ? { foreign: s.foreign } : {}),
    ...(s.via ? { via: s.via, directError: s.directError } : {}),
    ...(s.error ? { error: s.error } : {}),
  }));

  const run = {
    at: new Date(now),
    mode,
    ...(byScout ? { woken: true } : {}),
    ms: Date.now() - started,
    counts,
    ...(aiStats.provider ? { ai: { provider: aiStats.provider, calls: aiStats.calls, by: ai.stats.by, errors: aiStats.errors, lastError: aiStats.lastError, quota: aiStats.quota, corrections: aiOpts.corrections.length } } : {}),
    ...(decisions.length ? { aiDecisions: decisions.slice(0, 60) } : {}),
    feeds: feedStatus,
    published: published.slice(0, 40),
    recorded: recorded.slice(0, 40),
    merged: merged.slice(0, 40),
    ...(joinedNow.length ? { joined: joinedNow.slice(0, 20) } : {}),
    near: near.slice(0, 30),
    ...(checkingNow.length ? { checking: checkingNow.slice(0, 40) } : {}),
    dropped: dropped.slice(0, 40),
    dropReasons,
  };

  if (!dry) {
    for (const w of writes) await w();
    await store.saveSeen(seenMap);
    const days = { ...(state.days || {}) };
    const d = lagosDay(now);
    const day = { runs: 0, fetched: 0, published: 0, merged: 0, near: 0, dropped: 0, ...(days[d] || {}) };
    day.runs += 1;
    for (const k of ["fetched", "published", "merged", "near", "dropped"]) day[k] += counts[k];
    day.recorded = (day.recorded || 0) + counts.recorded;
    day.updated = (day.updated || 0) + counts.updated;
    days[d] = day;
    for (const k of Object.keys(days)) if (k < lagosDay(now - 30 * DAY)) delete days[k];
    if (provider && store.saveAiUsage) await store.saveAiUsage(ai.usage());
    await store.saveRun(runId, run);
    await store.saveState({
      lastRunAt: new Date(now),
      lastMode: mode,
      lastMs: run.ms,
      // Runs the Scout (scripts/scout) asked for, today.
      scout: byScout ? { day: lagosDay(now), n: (state.scout?.day === lagosDay(now) ? state.scout.n : 0) + 1, at: new Date(now) } : state.scout || null,
      lastCounts: counts,
      lastAi: run.ai || null,
      lastFeeds: feedStatus,
      feedCache,
      waiting: waiting.map((w) => ({ it: w.it, outlet: w.outlet, ...(w.check ? { check: w.check } : { tries: w.tries }) })),
      askedPairs: Object.fromEntries(Object.entries(askedPairs).slice(-300)),
      days,
      trackRecord,
      // Google News link → real article address, newest 3,000.
      googleUrls: Object.fromEntries(Object.entries(googleCache).slice(-3000)),
      learned: { feedback: learn.size, penalized: [...learn.penalized].slice(0, 30), kindFixes: learn.kindFix.size, blockedPlaces: [...learn.blockedPlaces].slice(0, 30) },
    });
  }
  log(`Done in ${run.ms} ms: ${JSON.stringify(counts)}`);
  return run;
}

// ---- Firestore store ----

// A copy the run can change freely without changing the saved one (dates stay as they are).
const copyOf = (v) => (Array.isArray(v) ? v.map(copyOf) : v && Object.getPrototypeOf(v) === Object.prototype ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, copyOf(x)])) : v);

// The Firestore store, given a Firestore handle (run.mjs starts the app).
// cache: its own copy of recent reports (reportCache.js), to save database reads.
export function firestoreStoreFrom({ db, FieldValue, Timestamp, cache = null }) {
  const ms = (v) => (v instanceof Timestamp ? v.toMillis() : v?.toMillis ? v.toMillis() : typeof v === "number" ? v : 0);
  return {
    ...firestoreVerifyStore({ db, FieldValue }),
    async getSettings() {
      return (await db.doc("settings/news").get()).data();
    },
    // The AI key admins saved in Admin → Settings (nobody else can read secrets/ai).
    getAiKeys: () => savedAiKeys(db),
    // How admins steer the AI, and the decisions they marked right or wrong (Admin → News).
    async getAiTuning() {
      return (await db.doc("aiTuning/settings").get()).data() || null;
    },
    async getAiFeedback() {
      const q = db.collection("aiFeedback").orderBy("at", "desc").limit(60);
      if (cache) return cache.marks("ai", q);
      return (await q.get()).docs.map((d) => d.data());
    },
    async getAiUsage() {
      return (await db.doc("meta/aiUsage").get()).data() || null;
    },
    async saveAiUsage(u) {
      await db.doc("meta/aiUsage").set(u);
    },
    // The AI has read a live report's story: noted, and closed with a note if it was a mistake.
    async confirmReport(id) {
      await db.doc(`incidents/${id}`).update({ "source.early": false, "source.confirmedAt": FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
    },
    async binMistake(r, reason, quiet = false) {
      const b = db.batch();
      b.update(db.doc(`incidents/${r.id}`), { hidden: true, binnedAt: FieldValue.serverTimestamp(), binnedBy: RUNNER_UID, binnedByRole: "admin", binReason: reason.slice(0, 200), ...(quiet ? { quietBin: true } : {}), binHiddenBefore: Boolean(r.hidden), closedAs: null, "source.checked": CHECK_VERSION, updatedAt: FieldValue.serverTimestamp() });
      b.set(db.collection("adminLog").doc(), { action: "bin", reportId: r.id, summary: String(r.source?.headline || r.description || "").slice(0, 160), details: reason.slice(0, 300), adminUid: RUNNER_UID, adminName: "News runner", at: FieldValue.serverTimestamp() });
      await b.commit();
    },
    async finishAiCheck(id, closeText, when = null) {
      const b = db.batch();
      b.update(db.doc(`incidents/${id}`), { "source.aiChecked": true, "source.checked": CHECK_VERSION, ...(when ? { incidentAt: new Date(when.at), incidentPrecision: when.precision } : {}), ...(closeText ? { status: "resolved", closedAs: "mistake", autoClosedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() } : {}) });
      if (closeText) b.set(db.collection(`incidents/${id}/updates`).doc(), { text: closeText.slice(0, 280), kind: "status", uid: "auto-close", createdAt: FieldValue.serverTimestamp() });
      await b.commit();
    },
    async getState() {
      return (await db.doc("meta/newsRunner").get()).data();
    },
    async saveState(s) {
      await db.doc("meta/newsRunner").set(s);
    },
    async getSeen() {
      return (await db.doc("meta/newsSeen").get()).data()?.links || {};
    },
    async saveSeen(links) {
      await db.doc("meta/newsSeen").set({ links, updatedAt: FieldValue.serverTimestamp() });
    },
    async recentNewsReports(sinceMs) {
      // One range filter only, so no extra index is needed; news reports are picked out here.
      const list = cache ? await cache.since(sinceMs) : (await db.collection("incidents").where("createdAt", ">=", Timestamp.fromMillis(sinceMs)).get()).docs.map((d) => ({ id: d.id, data: d.data() }));
      return list
        .map((d) => ({ id: d.id, ...copyOf(d.data) }))
        .filter((r) => r.reporterKind === "news")
        .map((r) => ({ ...r, at: ms(r.incidentAt) || ms(r.createdAt), createdMs: ms(r.createdAt), pubAt: ms(r.source?.publishedAt) || ms(r.createdAt) }));
    },
    async newReportId() {
      return db.collection("incidents").doc().id;
    },
    async addReport(id, data) {
      await db.doc(`incidents/${id}`).set({ ...data, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
    },
    // Open kidnappings of any age.
    async heldReports() {
      const snap = await db.collection("incidents").where("typeValue", "==", "kidnapping").where("status", "in", ["unverified", "verified"]).get();
      return snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((r) => r.reporterKind === "news")
        .map((r) => ({ ...r, at: ms(r.incidentAt) || ms(r.createdAt), createdMs: ms(r.createdAt), pubAt: ms(r.source?.publishedAt) || ms(r.createdAt) }));
    },
    async mergeReport(id, outlet, confidence, officials = []) {
      await db.doc(`incidents/${id}`).update({
        "source.outlets": FieldValue.arrayUnion(outlet),
        "source.confidence": confidence,
        ...(officials.length ? { "source.officials": FieldValue.arrayUnion(...officials) } : {}),
        updatedAt: FieldValue.serverTimestamp(),
      });
    },
    async joinReports({ main, other, fields, why }) {
      const b = db.batch();
      const { outlets, ...rest } = fields;
      b.update(db.doc(`incidents/${main.id}`), { ...rest, ...(outlets.length ? { "source.outlets": FieldValue.arrayUnion(...outlets) } : {}), updatedAt: FieldValue.serverTimestamp() });
      b.update(db.doc(`incidents/${other.id}`), {
        hidden: true,
        binnedAt: FieldValue.serverTimestamp(),
        binnedBy: RUNNER_UID,
        binnedByRole: "admin",
        binReason: `Same incident as another report, joined to it: ${main.source?.headline || main.id}`.slice(0, 200),
        binHiddenBefore: Boolean(other.hidden),
        mergedInto: main.id,
        updatedAt: FieldValue.serverTimestamp(),
      });
      const names = (other.source?.outlets || []).map((o) => o.name).slice(0, 4).join(", ");
      b.set(db.collection(`incidents/${main.id}/updates`).doc(), { text: `Joined with another report of the same incident${names ? ` (${names})` : ""}`.slice(0, 280), kind: "news", uid: RUNNER_UID, createdAt: FieldValue.serverTimestamp() });
      b.set(db.collection("adminLog").doc(), { action: "merge", reportId: main.id, summary: String(main.source?.headline || main.description || "").slice(0, 160), details: `Joined with "${String(other.source?.headline || "").slice(0, 120)}": ${why}`.slice(0, 300), adminUid: RUNNER_UID, adminName: "News runner", at: FieldValue.serverTimestamp() });
      await b.commit();
    },
    async setWhat(id, { what, whatKind }, description = null) {
      await db.doc(`incidents/${id}`).update({ "source.what": what, "source.whatKind": whatKind, ...(description ? { description } : {}) });
    },
    async setNumbers(id, casualties, description = null) {
      await db.doc(`incidents/${id}`).update({ "source.casualties": casualties, ...(description ? { description } : {}), lastUpdate: FieldValue.delete(), updatedAt: FieldValue.serverTimestamp() });
    },
    async setPlace(id, p, description) {
      await db.doc(`incidents/${id}`).update({ coords: { lat: p.lat, lng: p.lng }, location: p.label, locationName: p.label, area: p.area, newsKey: `${p.state}|${p.name}`.toLowerCase(), "source.precision": p.precision, "source.placeName": p.name, description, updatedAt: FieldValue.serverTimestamp() });
    },
    async setWhen(id, at, precision) {
      await db.doc(`incidents/${id}`).update({ incidentAt: new Date(at), incidentPrecision: precision });
    },
    async updateReport(id, fields, note) {
      const b = db.batch();
      const u = { severity: fields.severity, description: fields.description, "source.casualties": fields.casualties, lastUpdate: { text: fields.told || note, at: FieldValue.serverTimestamp() }, updatedAt: FieldValue.serverTimestamp() };
      if (fields.status) u.status = fields.status;
      b.update(db.doc(`incidents/${id}`), u);
      b.set(db.collection(`incidents/${id}/updates`).doc(), { text: note, kind: "news", uid: RUNNER_UID, createdAt: FieldValue.serverTimestamp() });
      await b.commit();
    },
    // Everyone's reports, not only the news.
    async allReports(sinceMs) {
      return cache ? (await cache.since(sinceMs)).map((d) => ({ ...d.data, id: d.id })) : [];
    },
    async getFeedback(sinceMs) {
      const q = db.collection("newsFeedback").where("at", ">=", Timestamp.fromMillis(sinceMs));
      if (cache) return cache.marks("news", q);
      return (await q.get()).docs.map((d) => d.data());
    },
    async pendingRequests() {
      const snap = await db.collection("newsRequests").where("status", "==", "pending").limit(20).get();
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    },
    async finishRequest(id, data) {
      await db.doc(`newsRequests/${id}`).update({ ...data, doneAt: FieldValue.serverTimestamp() });
    },
    // ---- auto-close ----
    async getAutoClose() {
      return (await db.doc("settings/autoClose").get()).data();
    },
    async openReports() {
      const snap = await db.collection("incidents").where("status", "in", ["unverified", "verified"]).get();
      cache?.saw(snap.docs);
      return snap.docs.map((d) => {
        const r = { id: d.id, ...d.data() };
        return { ...r, createdMs: ms(r.createdAt), updatedMs: ms(r.updatedAt), editedMs: ms(r.editedAt) };
      });
    },
    async syncHeld(ids) {
      const now = new Set(ids);
      const had = (await db.collection("incidents").where("stillHeld", "==", true).get()).docs.map((d) => d.id);
      const change = [...ids.filter((id) => !had.includes(id)).map((id) => [id, true]), ...had.filter((id) => !now.has(id)).map((id) => [id, false])];
      if (!change.length) return;
      const b = db.batch();
      for (const [id, on] of change.slice(0, 400)) b.update(db.doc(`incidents/${id}`), { stillHeld: on });
      await b.commit();
    },
    async lastNoteMs(id) {
      const s = await db.collection(`incidents/${id}/updates`).orderBy("createdAt", "desc").limit(1).get();
      return s.empty ? 0 : ms(s.docs[0].data().createdAt);
    },
    async lastConfirmMs(id) {
      const s = await db.collection(`incidents/${id}/confirmations`).orderBy("createdAt", "desc").limit(1).get();
      return s.empty ? 0 : ms(s.docs[0].data().createdAt);
    },
    async closeReports(items) {
      for (let i = 0; i < items.length; i += 200) {
        const b = db.batch();
        for (const { r, text } of items.slice(i, i + 200)) {
          b.update(db.doc(`incidents/${r.id}`), { status: "resolved", ...(r.status === "verified" ? { wasVerified: true } : {}), autoClosedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
          b.set(db.collection(`incidents/${r.id}/updates`).doc(), { text, kind: "status", uid: "auto-close", createdAt: FieldValue.serverTimestamp() });
        }
        b.set(db.collection("adminLog").doc(), {
          action: "status",
          reportId: null,
          summary: "Auto-close",
          details: `Closed ${Math.min(200, items.length - i)} quiet report${items.length - i === 1 ? "" : "s"} (no activity past the time limit)`,
          adminUid: "auto-close",
          adminName: "Auto-close rule",
          at: FieldValue.serverTimestamp(),
        });
        await b.commit();
      }
    },
    async saveAutoCloseState(s) {
      await db.doc("meta/autoClose").set(s);
    },
    async saveRun(id, run) {
      await db.doc(`runnerRuns/${id}`).set(run);
      // Keep the last 14 days of runs.
      const old = await db.collection("runnerRuns").where("at", "<", new Date(Date.now() - 14 * DAY)).limit(200).get();
      if (!old.empty) {
        const b = db.batch();
        old.docs.forEach((d) => b.delete(d.ref));
        await b.commit();
      }
    },
  };
}

// A store that keeps everything in memory, for --dry runs and tests.
export function memoryStore(seed = {}) {
  const s = { settings: seed.settings || null, state: seed.state || null, seen: seed.seen || {}, reports: seed.reports || [], runs: {}, nextId: 1 };
  return {
    data: s,
    getSettings: async () => s.settings,
    getAiKeys: async () => s.aiKeys || [],
    getAiTuning: async () => s.aiTuning || null,
    getAiFeedback: async () => s.aiFeedback || [],
    getAiUsage: async () => s.aiUsage || null,
    saveAiUsage: async (u) => void (s.aiUsage = u),
    confirmReport: async (id) => void Object.assign(s.reports.find((x) => x.id === id).source, { early: false, confirmedAt: Date.now() }),
    binMistake: async (r, reason) => void Object.assign(s.reports.find((x) => x.id === r.id), { hidden: true, binnedAt: 1, binnedBy: RUNNER_UID, binReason: reason, closedAs: null }),
    finishAiCheck: async (id, text, when) => {
      const r = s.reports.find((x) => x.id === id);
      Object.assign(r.source, { aiChecked: true, checked: CHECK_VERSION });
      if (when) Object.assign(r, { incidentAt: new Date(when.at), incidentPrecision: when.precision });
      if (text) Object.assign(r, { status: "resolved", autoClosedAt: true, closeText: text });
    },
    getState: async () => s.state,
    saveState: async (x) => void (s.state = x),
    getSeen: async () => ({ ...s.seen }),
    saveSeen: async (x) => void (s.seen = x),
    recentNewsReports: async () => s.reports.map((r) => ({ ...r, at: r.at ?? r.source?.createdMs, pubAt: r.source?.publishedAt?.getTime?.() || r.source?.createdMs })),
    newReportId: async () => `r${s.nextId++}`,
    addReport: async (id, d) => void s.reports.push({ id, ...d, at: d.incidentAt.getTime() }),
    heldReports: async () => (s.held || []).map((r) => ({ ...r, at: r.at ?? r.source?.createdMs })),
    mergeReport: async (id, outlet, confidence, officials = []) => {
      const r = [...s.reports, ...(s.held || [])].find((x) => x.id === id);
      if (officials.length) r.source.officials = [...new Set([...(r.source.officials || []), ...officials])];
      r.source.outlets.push(outlet);
      r.source.confidence = confidence;
    },
    saveRun: async (id, run) => void (s.runs[id] = run),
    joinReports: async ({ main, other, fields }) => {
      const m = s.reports.find((x) => x.id === main.id);
      for (const [k, v] of Object.entries(fields)) {
        if (k === "outlets") m.source.outlets.push(...v);
        else if (k.startsWith("source.casualties.")) (m.source.casualties ||= {})[k.slice(18)] = v;
        else if (k.startsWith("source.")) m.source[k.slice(7)] = v;
        else m[k] = v;
      }
      Object.assign(s.reports.find((x) => x.id === other.id), { hidden: true, binnedAt: 1, mergedInto: main.id });
    },
    setWhat: async (id, x, description) => {
      const r = [...s.reports, ...(s.held || [])].find((y) => y.id === id);
      Object.assign(r.source, x);
      if (description) r.description = description;
    },
    setPlace: async (id, p, description) => {
      const r = s.reports.find((x) => x.id === id);
      Object.assign(r, { coords: { lat: p.lat, lng: p.lng }, location: p.label, locationName: p.label, area: p.area, newsKey: `${p.state}|${p.name}`.toLowerCase(), description });
      Object.assign(r.source, { precision: p.precision, placeName: p.name });
    },
    setWhen: async (id, at, precision) => void Object.assign(s.reports.find((x) => x.id === id), { incidentAt: new Date(at), incidentPrecision: precision }),
    updateReport: async (id, fields, note) => {
      const r = [...s.reports, ...(s.held || [])].find((x) => x.id === id);
      Object.assign(r, { severity: fields.severity, description: fields.description, ...(fields.status ? { status: fields.status } : {}) });
      r.source.casualties = fields.casualties;
      (s.newsNotes ||= {})[id] = note;
    },
    getFeedback: async () => s.feedback || [],
    pendingRequests: async () => (s.requests || []).filter((q) => q.status === "pending"),
    finishRequest: async (id, data) => Object.assign(s.requests.find((q) => q.id === id), data),
    getAutoClose: async () => s.autoClose || null,
    openReports: async () => (s.open || []).filter((r) => ["unverified", "verified"].includes(r.status)),
    lastNoteMs: async (id) => s.notes?.[id] || 0,
    lastConfirmMs: async (id) => s.confirms?.[id] || 0,
    closeReports: async (items) => {
      for (const { r, text } of items) Object.assign(r, { status: "resolved", autoClosedAt: true, closeText: text });
    },
    saveAutoCloseState: async (x) => void (s.autoCloseState = x),
  };
}
