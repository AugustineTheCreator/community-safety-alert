// News runner logic: reads Nigerian news, finds reports of incidents, and publishes them to the
// app as "From the news" reports. Started by run.mjs (GitHub Actions, every 30 minutes).
//
// The mode switch in the admin News tab (settings/news.mode) decides what a real run does:
//   publish  stories that pass go straight into the app
//   log      everything is checked and logged, nothing is published
//   off      the runner only notes that it ran
import { assess, classify, describeFrom, followUp, learnFrom, linkKey, normalize, skipReason } from "./pipeline.js";
import { fetchFeeds, fetchGdelt, fetchGoogleSearch, googleArticleId, pool, readArticle } from "./fetch.js";
import { mightBeIncident } from "./understand.js";
import { loadGazetteer } from "./gazetteer.js";
import { aiProvider, readWithAi } from "./ai.js";
import { ARTICLE, MAX_AGE_HOURS, MERGE_HOURS, PUBLISH_SCORE, RUNNER_UID, SEEN_DAYS } from "./config.js";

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
    incidentAt: new Date(r.at),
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
      casualties: r.casualties || {},
      readArticle: Boolean(r.readArticle),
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
  ...(r.place ? { place: r.place.label } : {}),
  ...(r.ai ? { ai: { sure: r.ai.sure, why: cut(r.ai.why, 100), ...r.ai.raw } } : {}),
  ...(r.aiChanged ? { aiChanged: r.aiChanged } : {}),
});

// The admin can tweak these two in the News tab (settings/news); out-of-range values are ignored.
export function newsLimits(settings) {
  const score = Number(settings?.publishScore);
  const age = Number(settings?.maxAgeHours);
  return {
    publishScore: score >= 30 && score <= 95 ? Math.round(score) : PUBLISH_SCORE,
    maxAgeHours: age >= 6 && age <= 168 ? Math.round(age) : MAX_AGE_HOURS,
  };
}

export async function runOnce({ store, fetchImpl, now = Date.now(), dry = false, log = console.log, env = process.env, aiFetch = null }) {
  const started = Date.now();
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
  const [feeds, gdelt, gsearch] = await Promise.all([fetchFeeds(fetchImpl, state.feedCache || {}), fetchGdelt(fetchImpl), fetchGoogleSearch(fetchImpl)]);
  // The keyword search only adds outlets we don't already read directly this run.
  const direct = new Set(feeds.filter((f) => f.ok && !f.via).map((f) => f.feed.id));
  gsearch.items = gsearch.items.filter((it) => !direct.has(it.outletId));
  const sources = [...feeds, gdelt, gsearch];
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
    if (r.binnedAt || r.status === "false") record[id].bad += 1;
  }
  const trackRecord = {};
  for (const [id, x] of Object.entries(record)) if (x.total >= 3) trackRecord[id] = 1 - x.bad / x.total;
  const existing = recent
    .filter((r) => r.at > now - MERGE_HOURS * 2 * HOUR || (r.source?.record && r.at > now - 45 * DAY))
    .map((r) => ({
      id: r.id,
      binned: Boolean(r.binnedAt),
      typeValue: r.typeValue,
      placeKey: r.newsKey,
      at: r.at,
      pubAt: r.pubAt,
      outlets: r.source?.outlets?.length || 1,
      outletNames: (r.source?.outlets || []).map((o) => o.name),
      headlines: (r.source?.outlets || []).map((o) => o.headline).concat(r.source?.headline || []),
      casualties: r.source?.casualties || {},
      severity: r.severity,
      status: r.status,
      label: r.location,
      placeName: r.source?.placeName || String(r.newsKey || "").split("|")[1] || "",
      firstOutlet: r.source?.outlet,
      record: Boolean(r.source?.record),
    }));

  const gazetteer = loadGazetteer();
  const feedback = (await store.getFeedback(now - 180 * DAY)) || [];
  const learn = learnFrom(feedback);
  const ctx = { gazetteer, now, existing, seen, trackRecord, learn, ...newsLimits(settings) };

  // Oldest first, so the first outlet to report an incident is the one shown.
  const items = [];
  for (const s of sources) for (const it of s.items) items.push({ it, outlet: s.feed.id === "gdelt" || s.feed.id === "gnews" ? { id: it.outletId, name: it.outlet } : s.feed });
  items.sort((a, b) => (Date.parse(a.it.publishedAt) || 0) - (Date.parse(b.it.publishedAt) || 0));

  // Read the article itself for new stories that might be incidents: anything with even a faint
  // sign (one incident word), so the article can settle it. Google News links are swapped for
  // the real article address first (remembered between runs).
  const googleCache = { ...(state.googleUrls || {}) };
  const candidates = items
    .filter(({ it, outlet }) => {
      const st = normalize(it, outlet);
      return st.url && !seen.has(linkKey(st.url)) && !skipReason(st) && (classify(`${st.title}. ${st.summary}`).score >= 1 || mightBeIncident(st.title));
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
  // the rules use on the second, real pass below.
  const firstLook = [];
  for (const { it, outlet } of items) {
    const r = assess(it, outlet, ctx);
    if (r.decision === "skip" || r.decision === "merge") continue;
    const rank = r.decision === "publish" ? 0 : r.decision === "record" ? 1 : r.decision === "near" ? 2 : r.category ? 3 : mightBeIncident(r.title) ? 4 : 9;
    if (rank < 9) {
      const st = normalize(it, outlet);
      firstLook.push({ rank, key: linkKey(r.url), title: st.title, summary: st.summary, article: it.article });
    }
  }
  firstLook.sort((a, b) => a.rank - b.rank);
  const provider = aiProvider(env, store.getAiKey ? await store.getAiKey().catch(() => null) : null);
  const { hints, stats: ai } = await readWithAi(firstLook, { fetchImpl: aiFetch || fetchImpl, env, provider });
  if (ai.provider) log(`AI reader (${ai.provider}): ${ai.answered}/${ai.asked} answered in ${ai.calls} calls${ai.errors ? `, ${ai.errors} errors (${ai.lastError})` : ""}`);

  const counts = { fetched: items.length, fresh: 0, published: 0, recorded: 0, merged: 0, updated: 0, near: 0, dropped: 0, articles: articlesRead, googleTried, googleResolved, requests: 0, aiAsked: ai.asked, aiAnswered: ai.answered, aiChanged: 0, aiErrors: ai.errors };
  const published = [];
  const recorded = [];
  const merged = [];
  const near = [];
  const dropped = [];
  const dropReasons = {};
  const writes = [];

  for (const { it, outlet } of items) {
    const hint = hints.get(linkKey(normalize(it, outlet).url));
    let r = assess(it, outlet, hint ? { ...ctx, hint } : ctx);
    if (r.decision === "skip") continue;
    if (hint) {
      const before = assess(it, outlet, ctx).decision;
      if (before !== r.decision) {
        counts.aiChanged += 1;
        r = { ...r, aiChanged: before };
      }
    }
    counts.fresh += 1;
    const key = linkKey(r.url);
    seen.add(key);
    seenMap[key] = nowSec;
    if (it.realUrl) {
      r.realUrl = it.realUrl;
      seen.add(linkKey(it.realUrl));
      seenMap[linkKey(it.realUrl)] = nowSec;
    }

    if (r.decision === "publish" || r.decision === "record") {
      const docData = reportDoc({ ...r, outletId: outlet.id }, runId, now);
      docData.source.outletId = outlet.id;
      const id = mode === "publish" ? await store.newReportId() : `would-${counts.published}`;
      if (mode === "publish") writes.push(() => store.addReport(id, docData));
      existing.push({
        id,
        typeValue: r.category,
        placeKey: r.placeKey,
        at: r.at,
        pubAt: r.story.publishedAt || now,
        outlets: 1,
        outletNames: [r.outlet],
        headlines: [r.title],
        casualties: r.casualties || {},
        severity: r.severity,
        status: r.decision === "record" ? "resolved" : "unverified",
        label: r.place.label,
        placeName: r.place.name,
        firstOutlet: r.outlet,
        record: r.decision === "record",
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
      const live = mode === "publish" && !String(r.into).startsWith("would-");
      if (target && !target.outletNames.includes(r.outlet)) {
        target.outletNames.push(r.outlet);
        target.outlets += 1;
        const entry = { name: r.outlet, url: r.realUrl || r.url, headline: cut(r.title, 300), publishedAt: r.story.publishedAt || null };
        if (live) writes.push(() => store.mergeReport(r.into, entry, r.confidence));
      }
      // Follow-up: higher death toll, more injured, rescued, fire put out...
      // Past incidents on record still take updates (a kidnapping's rescued / still held numbers).
      if (target && target.status !== "false" && (target.status !== "resolved" || target.record)) {
        const fu = followUp(target, r);
        if (fu.any) {
          const note = `Update from ${r.outlet}: ${[...fu.changed.map((c) => `now ${c}`), fu.outcome].filter(Boolean).join(", ")}`.slice(0, 280);
          const fields = {
            severity: fu.severity,
            casualties: fu.casualties,
            description: describeFrom({ typeValue: target.typeValue, label: target.label, placeName: target.placeName, casualties: fu.casualties, outlet: target.firstOutlet || r.outlet }),
            ...(fu.outcome && !target.record ? { status: "resolved" } : {}),
          };
          if (target.record) fields.description = fields.description.replace(" reported ", " recorded ");
          Object.assign(target, { casualties: fu.casualties, severity: fu.severity, ...(fu.outcome ? { status: "resolved" } : {}) });
          if (live) writes.push(() => store.updateReport(r.into, fields, note));
          counts.updated += 1;
          log(`UPDATE  ${r.into}: ${note}`);
        }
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
    ...(s.via ? { via: s.via, directError: s.directError } : {}),
    ...(s.error ? { error: s.error } : {}),
  }));

  const run = {
    at: new Date(now),
    mode,
    ms: Date.now() - started,
    counts,
    ...(ai.provider ? { ai: { provider: ai.provider, calls: ai.calls, errors: ai.errors, lastError: ai.lastError, quota: ai.quota } } : {}),
    feeds: feedStatus,
    published: published.slice(0, 40),
    recorded: recorded.slice(0, 40),
    merged: merged.slice(0, 40),
    near: near.slice(0, 30),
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
    await store.saveRun(runId, run);
    await store.saveState({
      lastRunAt: new Date(now),
      lastMode: mode,
      lastMs: run.ms,
      lastCounts: counts,
      lastAi: run.ai || null,
      lastFeeds: feedStatus,
      feedCache,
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

// The Firestore store, given a Firestore handle (run.mjs starts the app).
export function firestoreStoreFrom({ db, FieldValue, Timestamp }) {
  const ms = (v) => (v instanceof Timestamp ? v.toMillis() : v?.toMillis ? v.toMillis() : typeof v === "number" ? v : 0);
  return {
    async getSettings() {
      return (await db.doc("settings/news").get()).data();
    },
    // The AI key admins saved in Admin → Settings (nobody else can read secrets/ai).
    async getAiKey() {
      return (await db.doc("secrets/ai").get()).data() || null;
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
      const snap = await db.collection("incidents").where("createdAt", ">=", Timestamp.fromMillis(sinceMs)).get();
      return snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((r) => r.reporterKind === "news")
        .map((r) => ({ ...r, at: ms(r.incidentAt) || ms(r.createdAt), pubAt: ms(r.source?.publishedAt) || ms(r.createdAt) }));
    },
    async newReportId() {
      return db.collection("incidents").doc().id;
    },
    async addReport(id, data) {
      await db.doc(`incidents/${id}`).set({ ...data, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
    },
    async mergeReport(id, outlet, confidence) {
      await db.doc(`incidents/${id}`).update({
        "source.outlets": FieldValue.arrayUnion(outlet),
        "source.confidence": confidence,
        updatedAt: FieldValue.serverTimestamp(),
      });
    },
    async updateReport(id, fields, note) {
      const b = db.batch();
      const u = { severity: fields.severity, description: fields.description, "source.casualties": fields.casualties, updatedAt: FieldValue.serverTimestamp() };
      if (fields.status) u.status = fields.status;
      b.update(db.doc(`incidents/${id}`), u);
      b.set(db.collection(`incidents/${id}/updates`).doc(), { text: note, kind: "news", uid: RUNNER_UID, createdAt: FieldValue.serverTimestamp() });
      await b.commit();
    },
    async getFeedback(sinceMs) {
      const snap = await db.collection("newsFeedback").where("at", ">=", Timestamp.fromMillis(sinceMs)).get();
      return snap.docs.map((d) => d.data());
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
      return snap.docs.map((d) => {
        const r = { id: d.id, ...d.data() };
        return { ...r, createdMs: ms(r.createdAt), updatedMs: ms(r.updatedAt), editedMs: ms(r.editedAt) };
      });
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
          b.update(db.doc(`incidents/${r.id}`), { status: "resolved", autoClosedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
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
    getAiKey: async () => s.aiKey || null,
    getState: async () => s.state,
    saveState: async (x) => void (s.state = x),
    getSeen: async () => ({ ...s.seen }),
    saveSeen: async (x) => void (s.seen = x),
    recentNewsReports: async () => s.reports.map((r) => ({ ...r, at: r.at ?? r.source?.createdMs, pubAt: r.source?.publishedAt?.getTime?.() || r.source?.createdMs })),
    newReportId: async () => `r${s.nextId++}`,
    addReport: async (id, d) => void s.reports.push({ id, ...d, at: d.incidentAt.getTime() }),
    mergeReport: async (id, outlet, confidence) => {
      const r = s.reports.find((x) => x.id === id);
      r.source.outlets.push(outlet);
      r.source.confidence = confidence;
    },
    saveRun: async (id, run) => void (s.runs[id] = run),
    updateReport: async (id, fields, note) => {
      const r = s.reports.find((x) => x.id === id);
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
