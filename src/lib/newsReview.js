// The weekly check of the news runner (Admin → News → Weekly check).
//   1. A fair sample to rate: some of the week's posted reports and some it skipped, picked evenly
//      over the week, not just the ones that looked wrong. Each answer is kept in newsReviews.
//   2. A score per week from those answers.
//   3. One file with everything: reports, AI decisions, being checked, skipped stories, runs, sources.
import { collection, doc, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "../firebase";

// What the runner read before deciding, for Admin: "article read (1,240 letters), page dated 13 Aug 2024".
export const readText = (s) =>
  [s?.read, s?.proof && `${s.proof}% sure after a second check${s.backedBy?.length ? `, also in ${s.backedBy.join(", ")}` : ""}`, s?.pageDate && `page dated ${new Date(s.pageDate + 3600e3).toUTCString().slice(5, 16)}`].filter(Boolean).join(", ");
// A time only when the story gave one; otherwise just the day.
export const happenedCell = (at, precision) => {
  const t = iso(at);
  return !t ? "" : precision === "time" || !precision ? t : precision === "unknown" ? "not said" : `${t.slice(0, 10)}${precision === "part" ? " (part of the day)" : ""}`;
};
const DAY = 864e5;
export const SAMPLE = { posted: 15, skipped: 5 };
// posted: what can be wrong with a report. skipped: should it have been posted?
export const VERDICTS = [
  { value: "right", label: "All correct", for: "posted", good: true },
  { value: "not", label: "Not an incident", for: "posted" },
  { value: "past", label: "Already over", for: "posted" },
  { value: "duplicate", label: "Posted twice", for: "posted" },
  { value: "kind", label: "Wrong type", for: "posted" },
  { value: "place", label: "Wrong place", for: "posted" },
  { value: "time", label: "Wrong time", for: "posted" },
  { value: "skip-right", label: "Right to skip it", button: "Yes, right to skip it", for: "skipped", good: true },
  { value: "missed", label: "Should have been posted", button: "No, it should be posted", for: "skipped" },
];
export const verdictOf = (v) => VERDICTS.find((x) => x.value === v);

const hash = (s) => {
  let h = 2166136261;
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};
export const reviewId = (item) => (item.kind === "posted" ? item.report.id : `s-${hash(item.url).toString(36)}`);
// The Monday (Nigeria time) a week starts on, as "2026-12-21".
export function weekOf(ms) {
  const d = new Date(ms + 3600e3);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - ((d.getUTCDay() + 6) % 7) * DAY).toISOString().slice(0, 10);
}

// The Monday the next check opens, in ms.
export const nextCheck = (now = Date.now()) => Date.parse(`${weekOf(now)}T00:00:00+01:00`) + 7 * DAY;

// The runner took it down itself after a second look: nothing left to rate.
const takenDown = (r) => Boolean(r.binnedAt) && r.binnedBy === "news-runner";
// Reports from this week when there are enough of them, so a score shows how the runner did that week and
// not before its latest fixes; early in the week, from the last 7 days.
function pool(reports, now) {
  const at = (r) => r.createdAt?.toMillis?.() || 0;
  const good = reports.filter((r) => at(r) > now - 7 * DAY && !r.mergedInto && r.binnedByRole !== "reporter" && !takenDown(r));
  const fresh = good.filter((r) => at(r) >= nextCheck(now) - 7 * DAY);
  return fresh.length >= SAMPLE.posted ? fresh : good;
}

// reports: news reports; stories: skipped stories and ones being checked; reviews: { id: review }.
// The same items come up each time you open it, until they're rated.
export function pickSample({ reports, stories, reviews, now = Date.now() }) {
  const week = weekOf(now);
  const done = Object.values(reviews).filter((r) => r.week === week);
  const left = (kind) => Math.max(0, SAMPLE[kind] - done.filter((r) => r.kind === kind).length);
  const order = (list) => list.map((x) => [hash(`${week}|${reviewId(x)}`), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
  const posted = order(pool(reports, now).map((report) => ({ kind: "posted", report, title: report.source?.headline || report.description }))).filter((x) => !reviews[reviewId(x)]).slice(0, left("posted"));
  const skipped = order(stories.map((s) => ({ kind: "skipped", ...s }))).filter((x) => x.url && !reviews[reviewId(x)]).slice(0, left("skipped"));
  return [...posted, ...skipped];
}

// What was rated this week, newest answer first, to change an answer: the same items as pickSample's,
// each with its verdict.
export function ratedItems({ reports, stories, reviews, now = Date.now() }) {
  const week = weekOf(now);
  const byId = new Map([...reports.map((report) => ({ kind: "posted", report, title: report.source?.headline || report.description })), ...stories.filter((s) => s.url).map((s) => ({ ...s, kind: "skipped" }))].map((x) => [reviewId(x), x]));
  return Object.entries(reviews)
    .filter(([id, r]) => r.week === week && byId.has(id))
    .sort(([, a], [, b]) => (b.at?.toMillis?.() || 0) - (a.at?.toMillis?.() || 0))
    .map(([id, r]) => ({ ...byId.get(id), verdict: r.verdict }));
}

// [{ week, rated, right, pct, wrong: { place: 2, … } }], newest first. Skipped stories count too.
export function scores(reviews) {
  const weeks = {};
  for (const r of Object.values(reviews)) {
    const v = verdictOf(r.verdict);
    if (!v || !r.week) continue;
    const w = (weeks[r.week] ||= { week: r.week, rated: 0, right: 0, wrong: {} });
    w.rated += 1;
    if (v.good) w.right += 1;
    else w.wrong[r.verdict] = (w.wrong[r.verdict] || 0) + 1;
  }
  return Object.values(weeks).map((w) => ({ ...w, pct: Math.round((w.right / w.rated) * 100) })).sort((a, b) => b.week.localeCompare(a.week));
}

export function watchReviews(cb) {
  return onSnapshot(
    query(collection(db, "newsReviews"), orderBy("at", "desc"), limit(400)),
    (snap) => cb(Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]))),
    () => cb({})
  );
}
export const saveReview = (user, item, verdict) =>
  setDoc(doc(db, "newsReviews", reviewId(item)), {
    kind: item.kind,
    verdict,
    title: String(item.title || "").slice(0, 200),
    week: weekOf(Date.now()),
    by: user.uid,
    at: serverTimestamp(),
  });

// ---- The one file ----
const iso = (t) => {
  const v = t?.toMillis ? t.toMillis() : t instanceof Date ? t.getTime() : t;
  return typeof v === "number" && v ? new Date(v + 3600e3).toISOString().replace("T", " ").slice(0, 16) : "";
};
export const WEEK_COLUMNS = ["What", "When", "Headline", "Outlet", "Type", "Place", "Result", "Why", "What it read", "Happened", "Rules wanted", "AI said", "AI sure", "Your mark", "Report ID", "Link"].map((label) => ({ label, value: (r) => r[label] ?? "" }));

// runs: the week's runs; marks: { url → AI mark }; health: meta/health.
export function weekRows({ runs, reports, reviews, marks = [], feedback = [], health = null, now = Date.now() }) {
  const rows = [];
  const add = (What, o) => rows.push({ What, ...o });
  const markBy = new Map(marks.map((m) => [m.url, m]));
  const from = now - 7 * DAY;
  for (const s of scores(reviews)) add("Weekly score", { When: s.week, Result: `${s.pct}% right (${s.right} of ${s.rated})`, Why: Object.entries(s.wrong).map(([k, n]) => `${verdictOf(k).label}: ${n}`).join("; ") });
  for (const [id, x] of Object.entries(health?.issues || {})) add("Problem now", { When: iso(x.since), Result: id, Why: x.text });
  for (const r of reports) {
    const at = r.createdAt?.toMillis?.() || 0;
    if (at < from && !((r.lastUpdate?.at?.toMillis?.() || 0) >= from)) continue;
    const c = r.source?.casualties || {};
    add("Report", {
      When: iso(at),
      Headline: (r.source?.outlets?.length ? r.source.outlets.map((o) => o.headline) : [r.source?.headline]).filter(Boolean).slice(0, 6).join(" || "),
      Outlet: (r.source?.outlets || []).map((o) => o.name).join(", "),
      Type: r.typeValue,
      Place: r.locationName || r.location,
      Result: r.mergedInto ? `joined to ${r.mergedInto}` : r.binnedAt ? "in the Bin" : r.source?.record ? "on record" : r.status,
      Why: [r.binReason, r.lastUpdate?.text, Object.entries(c).filter(([, n]) => n).map(([k, n]) => `${n} ${k}`).join(", "), r.source?.officials?.length && `confirmed by ${r.source.officials.join(", ")}`].filter(Boolean).join(" | "),
      Happened: r.incidentPrecision && r.incidentPrecision !== "unknown" ? `${happenedCell(r.incidentAt, r.incidentPrecision)}` : "not said",
      "Your mark": reviews[r.id] ? verdictOf(reviews[r.id].verdict)?.label : "",
      "What it read": [r.source?.readArticle ? "article read" : r.reporterKind === "news" ? "headline only" : "", r.source?.pageDate && `page dated ${iso(r.source.pageDate).slice(0, 10)}`, r.source?.early && "no phone alert until confirmed"].filter(Boolean).join(", "),
      "Report ID": r.id,
      Link: r.source?.url,
    });
  }
  const seen = new Set();
  for (const run of runs) {
    const at = run.at?.toMillis?.() || 0;
    if (at < from) continue;
    const once = (kind, s) => s.url && !seen.has(`${kind}${s.url}`) && seen.add(`${kind}${s.url}`);
    for (const d of run.aiDecisions || []) {
      if (!once("ai", d)) continue;
      const m = markBy.get(d.url);
      add("AI decision", { When: iso(at), Headline: d.title, Outlet: d.outlet, Type: d.final?.category, Place: d.final?.place, Result: d.final?.decision, Why: d.ai?.why, "What it read": readText(d), Happened: happenedCell(d.final?.at, d.final?.atPrecision), "Rules wanted": d.rules?.decision, "AI said": d.ai?.country ? `outside Nigeria (${d.ai.country})` : [d.ai?.incident ? "incident" : "not an incident", d.ai?.phase, d.ai?.kind, d.ai?.where].filter(Boolean).join(", "), "AI sure": `${Math.round((d.ai?.sure || 0) * 100)}%`, "Your mark": m ? [m.verdict, m.should, m.note].filter(Boolean).join(": ") : "", "Report ID": d.id, Link: d.url });
    }
    for (const j of run.joined || []) add("Duplicate joined", { When: iso(at), Headline: [j.title, j.into].filter(Boolean).join(" || "), Why: j.why, "Report ID": j.main });
    for (const [kind, label] of [["near", "Being checked"], ["checking", "Being checked"], ["dropped", "Skipped"]])
      for (const s of run[kind] || []) if ((kind !== "dropped" || s.category) && once(kind, s)) add(label, { When: iso(at), "What it read": readText(s), Headline: s.title, Outlet: s.outlet, Type: s.category, Place: s.place, Result: s.confidence != null ? `score ${s.confidence}` : "", Why: s.reason, "Your mark": reviews[reviewId({ kind: "skipped", url: s.url })] ? verdictOf(reviews[reviewId({ kind: "skipped", url: s.url })].verdict)?.label : "", Link: s.url });
  }
  for (const f of feedback) if ((f.at?.toMillis?.() || 0) >= from) add("Your fix", { When: iso(f.at), Headline: f.headline, Outlet: f.outlet, Result: f.kind, Why: [f.fromType && f.toType && `${f.fromType} → ${f.toType}`, f.fromPlace && `was ${f.fromPlace}`].filter(Boolean).join("; "), "Report ID": f.reportId });
  // How often each source failed over the week.
  const src = {};
  const all = { runs: 0, fetched: 0, published: 0, merged: 0, joined: 0, updated: 0, aiAnswered: 0, aiLeft: 0, waiting: 0, checking: 0, settled: 0 };
  for (const run of runs) {
    if ((run.at?.toMillis?.() || 0) < from) continue;
    all.runs += 1;
    for (const k of Object.keys(all)) if (k !== "runs") all[k] += run.counts?.[k] || 0;
    for (const f of run.feeds || []) {
      const x = (src[f.name] ||= { ok: 0, bad: 0, via: 0, stories: 0, error: "" });
      if (f.ok) x.ok += 1;
      else Object.assign(x, { bad: x.bad + 1, error: f.error });
      if (f.via) Object.assign(x, { via: x.via + 1, error: f.directError });
      x.stories += f.count || 0;
    }
  }
  add("Totals", { Result: Object.entries(all).map(([k, n]) => `${k}: ${n}`).join("; ") });
  for (const [name, x] of Object.entries(src)) add("Source", { Outlet: name, Result: `${x.ok} runs OK, ${x.bad} failed${x.via ? `, ${x.via} read through Google News` : ""}`, Why: x.error || "" });
  return rows;
}
