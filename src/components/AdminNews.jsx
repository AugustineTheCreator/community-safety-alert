// Admin News tab: the news runner's switch, how its runs went, what it published, what it
// nearly published, and what it skipped and why.
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, CheckCircle2, ExternalLink, Newspaper, RefreshCw, Send, Wrench, XCircle } from "lucide-react";
import { useAuth } from "../auth/authContext";
import { NEWS_MODES, loadRuns, saveNewsSettings, watchNewsReports, watchNewsSettings, watchRunnerState } from "../lib/newsRunner";
import { isBinned } from "../lib/bin";
import { CATEGORIES, getCategory, reportTitle, getSeverity } from "../constants/categories";
import { fixKind, markNotIncident, noteWrongPlace, requestPublish, watchRequests } from "../lib/newsFixes";
import EditReportModal from "./EditReportModal";
import Sheet from "./shell/Sheet";
import { downloadCsv, tsDate } from "../lib/csv";
import { placeLabel, timeAgo } from "../lib/format";
import { readText } from "../lib/newsReview";
import { newsOutlets } from "../lib/news";
import { Bars, DayBars, ExportButton, Section, Tile, card } from "./StatsParts";
import BulkBar, { SelectAllRow, SelectBox } from "./BulkBar";
import { PreviewList } from "./FullList";
import { AiDecisions, AiTuning } from "./AdminAiDecisions";
import { reportActions, useSelection } from "../lib/bulkActions";
import * as bulk from "../lib/bulk";
import { PRECISION_LABEL } from "../lib/happenedAt";
import { happenedText } from "../lib/happened";
import AdminNotice from "./AdminNotice";
import WeeklyCheck from "./AdminWeekly";
import { useHealth } from "../lib/useHealth";

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const msOf = (t) => (t?.toMillis ? t.toMillis() : typeof t === "number" ? t : 0);
const ago = (t) => (t ? timeAgo({ toMillis: () => msOf(t) }) : "never");
const lagosDay = (ms) => new Date(ms + HOUR).toISOString().slice(0, 10);

const REPORT_COLUMNS = [
  { label: "Report ID", value: (r) => r.id },
  { label: "Type", value: (r) => r.type || r.typeValue },
  { label: "Severity", value: (r) => getSeverity(r.severity).label },
  { label: "Place", value: (r) => placeLabel(r) },
  { label: "Precision", value: (r) => r.source?.precision || "" },
  { label: "Confidence", value: (r) => r.source?.confidence ?? "" },
  { label: "First outlet", value: (r) => r.source?.outlet || "" },
  { label: "Outlets", value: (r) => newsOutlets(r).length },
  { label: "Headline", value: (r) => r.source?.headline || "" },
  { label: "Link", value: (r) => r.source?.url || "" },
  { label: "Happened", value: (r) => tsDate(r.incidentAt) || "" },
  { label: "How exact the time is", value: (r) => PRECISION_LABEL[r.incidentPrecision || "unknown"] },
  { label: "Published", value: (r) => tsDate(r.createdAt) },
  { label: "Status", value: (r) => r.status || "" },
  { label: "In Bin", value: (r) => (isBinned(r) ? (r.mergedInto ? "Joined to another" : "Yes") : "") },
];

// Stories being checked and skipped stories come from the saved runs (the last 7 days, about 336 runs).
const STORY_COLUMNS = [
  { label: "Seen at", value: (s) => (s.runAt ? new Date(s.runAt) : null) },
  { label: "Headline", value: (s) => s.title || "" },
  { label: "Outlet", value: (s) => s.outlet || "" },
  { label: "Type", value: (s) => (s.category ? getCategory(s.category).label : "") },
  { label: "Place", value: (s) => s.place || "" },
  { label: "What it read", value: readText },
  { label: "Score", value: (s) => s.confidence ?? "" },
  { label: "Reason", value: (s) => s.reason || "" },
  { label: "AI: incident?", value: (s) => (s.ai ? (s.ai.incident ? "yes" : "no") : "") },
  { label: "AI: stage", value: (s) => s.ai?.phase || "" },
  { label: "AI: how sure", value: (s) => (s.ai ? Math.round(s.ai.sure * 100) + "%" : "") },
  { label: "AI: why", value: (s) => s.ai?.why || "" },
  { label: "Rules alone would have", value: (s) => s.aiChanged || "" },
  { label: "Link", value: (s) => s.url || "" },
];
async function exportStories(kind) {
  const runs = await loadRuns(336);
  const seen = new Set();
  const rows = [];
  for (const r of runs) {
    for (const s of r[kind] || []) {
      if (!s.url || seen.has(s.url)) continue;
      seen.add(s.url);
      rows.push({ ...s, runAt: msOf(r.at) });
    }
  }
  downloadCsv(kind === "near" ? "news-being-checked" : "news-skipped", rows, STORY_COLUMNS);
}

const REQUEST_TEXT = { pending: "Queued: posts on the next run", done: "Posted", failed: "Couldn't post" };

const storyFields = (s) => [s.title, s.outlet, s.place, s.reason, s.category && getCategory(s.category).label];

function StoryList({ title, items, empty, requests, onPublish }) {
  return (
    <PreviewList
      title={title}
      items={items}
      preview={5}
      searchFields={storyFields}
      empty={<p className="text-[13px] text-slate-500">{empty}</p>}
      renderItem={(s, i) => {
        const req = requests?.[s.url];
        return (
          <li key={`${s.url}-${i}`} className="py-2 flex items-start gap-2">
            <div className="flex-1 min-w-0">
              <a href={s.url} target="_blank" rel="noreferrer" className="text-[13px] font-medium text-slate-900 hover:underline break-words">
                {s.title}
                <ExternalLink size={12} className="inline ml-1 text-slate-400" aria-hidden="true" />
              </a>
              <p className="text-xs text-slate-500">
                {[s.outlet, s.category && getCategory(s.category).short, s.place, s.confidence != null && `score ${s.confidence}`, s.reason && !/^score /.test(s.reason) && s.reason, readText(s), s.ai?.why && `AI: ${s.ai.why}`, s.aiChanged && `(rules alone: ${s.aiChanged})`].filter(Boolean).join(" · ")}
              </p>
              {req && (
                <p className={`text-xs font-semibold mt-0.5 ${req.status === "failed" ? "text-rose-700" : req.status === "done" ? "text-green-700" : "text-indigo-700"}`}>
                  {REQUEST_TEXT[req.status] || req.status}
                  {req.status === "failed" && req.reason ? `: ${req.reason}` : ""}
                  {req.status === "done" && req.reportId && (
                    <>
                      {" · "}
                      <Link to={`/report/${req.reportId}`} className="underline">
                        Open
                      </Link>
                    </>
                  )}
                </p>
              )}
            </div>
            {onPublish && !/doesn't say where/.test(s.reason || "") && (!req || req.status === "failed") && (
              <button
                type="button"
                onClick={() => onPublish(s)}
                className="h-8 px-2.5 shrink-0 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-800 text-xs font-semibold inline-flex items-center gap-1"
              >
                <Send size={13} aria-hidden="true" />
                Publish anyway
              </button>
            )}
          </li>
        );
      }}
    />
  );
}

// "Fix" on a news report: what was wrong with it. The runner learns from each answer.
function FixSheet({ report, onClose, onDone, onEditPlace }) {
  const { user } = useAuth();
  const [kind, setKind] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (fn, text) => {
    setBusy(true);
    setError("");
    try {
      await fn();
      onDone(text);
    } catch (err) {
      console.error(err);
      setError(err.code === "permission-denied" ? "Permission denied. Check that the latest rules are published." : "That didn't save. Try again.");
      setBusy(false);
    }
  };
  return (
    <Sheet title="What's wrong with this report?" onClose={() => !busy && onClose()}>
      <div className="space-y-3 pt-1">
        <h2 className="text-lg font-bold pr-10">What's wrong with it?</h2>
        <p className="text-[13px] text-slate-600 line-clamp-2">{report.source?.headline}</p>
        <p className="text-xs text-slate-500">The news runner remembers your answer and handles similar stories better next time.</p>
        <div className="rounded-2xl border border-slate-200 p-3 space-y-2">
          <p className="text-sm font-semibold">Wrong kind of incident</p>
          <div className="flex gap-2">
            <select aria-label="Right kind" value={kind} onChange={(e) => setKind(e.target.value)} className="flex-1 h-11 rounded-xl border border-slate-300 px-2 text-sm bg-white">
              <option value="">Pick the right kind…</option>
              {CATEGORIES.filter((c) => c.value !== report.typeValue).map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!kind || busy}
              onClick={() => run(() => fixKind(user, report, kind), `Changed to ${getCategory(kind).label}. The runner will use this next time.`)}
              className="h-11 px-4 rounded-xl bg-blue-600 text-white text-sm font-semibold disabled:opacity-50"
            >
              Save
            </button>
          </div>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => run(() => noteWrongPlace(user, report).then(onEditPlace), "")}
          className="w-full text-left rounded-2xl border border-slate-200 p-3"
        >
          <span className="block text-sm font-semibold">Wrong place</span>
          <span className="block text-xs text-slate-600">Opens the edit window to set the right place. A place name corrected twice stops being used.</span>
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => run(() => markNotIncident(user, report), "Moved to the Bin as not an incident. Similar stories will score lower.")}
          className="w-full text-left rounded-2xl border border-rose-200 bg-rose-50 p-3"
        >
          <span className="block text-sm font-semibold text-rose-800">Not an incident</span>
          <span className="block text-xs text-rose-800/80">Moves it to the Bin. Similar headlines and the words that triggered it count less next time.</span>
        </button>
        {error && <p className="text-sm text-rose-700">{error}</p>}
      </div>
    </Sheet>
  );
}

export default function AdminNews() {
  const { user } = useAuth();
  const [settings, setSettings] = useState(null);
  const mode = settings?.mode ?? null;
  const [state, setState] = useState(undefined);
  const [runs, setRuns] = useState(null);
  const [reports, setReports] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [now] = useState(() => Date.now());
  const [fixing, setFixing] = useState(null);
  const [editing, setEditing] = useState(null);
  const [requests, setRequests] = useState([]);
  useEffect(() => watchRequests(setRequests), []);
  const requestByUrl = useMemo(() => {
    const m = {};
    for (const q of [...requests].reverse()) m[q.url] = q;
    return m;
  }, [requests]);
  async function publishAnyway(sample) {
    try {
      await requestPublish(user, sample);
      setNotice({ kind: "success", text: "Queued. The news runner will post it on its next run (within 30 minutes)." });
    } catch (err) {
      console.error(err);
      setNotice({ kind: "error", text: "Couldn't queue it. Check that the latest rules are published." });
    }
  }

  useEffect(() => watchNewsSettings(setSettings), []);
  useEffect(() => watchRunnerState(setState, () => setState(null)), []);
  useEffect(() => watchNewsReports(setReports, () => setReports([])), []);
  const refreshRuns = () =>
    loadRuns(48)
      .then(setRuns)
      .catch((err) => {
        console.warn("[news] runs not available yet:", err?.code || err);
        setRuns([]);
      });
  useEffect(() => {
    refreshRuns();
  }, []);

  async function changeMode(next) {
    if (next === mode) return;
    setBusy(true);
    try {
      await saveNewsSettings(user, { ...settings, mode: next }, settings);
      setNotice({ kind: "success", text: `News runner set to ${NEWS_MODES.find((m) => m.value === next).label}. It takes effect on the next run.` });
    } catch (err) {
      console.error(err);
      setNotice({ kind: "error", text: "Couldn't change the switch. Check that the latest rules are published." });
    } finally {
      setBusy(false);
    }
  }

  const lastRun = msOf(state?.lastRunAt);
  const late = lastRun && now - lastRun > 2 * HOUR;
  const days = useMemo(() => {
    const out = [];
    for (let i = 13; i >= 0; i -= 1) {
      const t = now - i * DAY;
      const d = state?.days?.[lagosDay(t)] || {};
      out.push({ t, label: new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" }), count: d.published || 0, d });
    }
    return out;
  }, [state, now]);

  const near = useMemo(() => {
    const seen = new Set();
    // With an AI key, doubtful stories are settled by the runner: only those still open are shown.
    const latest = (runs || [])[0];
    const open = latest?.ai ? latest.checking || [] : (runs || []).flatMap((r) => r.near || []);
    return open.filter((s) => !seen.has(s.url) && seen.add(s.url));
  }, [runs]);
  const dropped = useMemo(() => {
    const seen = new Set();
    return (runs || []).flatMap((r) => (r.dropped || []).filter((s) => s.category)).filter((s) => !seen.has(s.url) && seen.add(s.url));
  }, [runs]);
  const reasons = useMemo(() => {
    const sum = {};
    for (const r of runs || []) for (const [k, v] of Object.entries(r.dropReasons || {})) sum[k] = (sum[k] || 0) + v;
    return Object.entries(sum)
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count);
  }, [runs]);

  const stories = useMemo(() => [...near, ...dropped], [near, dropped]);
  const health = useHealth();
  const list = (reports || []).slice().sort((a, b) => msOf(b.createdAt) - msOf(a.createdAt));
  const live = list.filter((r) => !isBinned(r));
  const binnedCount = list.length - live.length;
  const shownLive = live;
  const selection = useSelection(shownLive);
  const byOutlet = useMemo(() => {
    const m = {};
    for (const r of list) {
      const o = r.source?.outlet || "Unknown";
      m[o] ||= { label: o, count: 0, bad: 0 };
      m[o].count += 1;
      if ((isBinned(r) && !r.mergedInto) || r.status === "false") m[o].bad += 1;
    }
    return Object.values(m)
      .sort((a, b) => b.count - a.count)
      .map((o) => ({ ...o, hint: o.bad ? `${o.bad} binned or false` : "" }));
  }, [list]);

  return (
    // Desktop: two columns, with the chart and the reports across both.
    <div className="space-y-6 xl:space-y-0 xl:grid xl:grid-cols-2 xl:gap-x-5 xl:gap-y-7 xl:items-start">
      <AdminNotice notice={notice} onClose={() => setNotice(null)} />

      <Section title="News runner" subtitle="Reads Nigerian news every 30 minutes and posts incidents as “From the news” reports.">
        <div className={`${card} space-y-3`}>
          <p className="text-sm font-semibold">Switch</p>
          <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-2xl" role="radiogroup" aria-label="News runner mode">
            {NEWS_MODES.map((m) => (
              <button
                key={m.value}
                type="button"
                role="radio"
                aria-checked={mode === m.value}
                disabled={busy || mode == null}
                onClick={() => changeMode(m.value)}
                className={`h-10 rounded-xl text-sm font-semibold transition ${mode === m.value ? "bg-white shadow text-blue-700" : "text-slate-600"}`}
              >
                {m.label}
              </button>
            ))}
          </div>
          <p className="text-[13px] text-slate-600">{NEWS_MODES.find((m) => m.value === mode)?.hint || "Loading…"}</p>
        </div>

        {state === null && (
          <div className="bg-amber-50 border border-amber-200 rounded-[18px] p-3.5 text-sm text-amber-900 flex gap-2">
            <AlertTriangle size={18} className="shrink-0 mt-0.5" aria-hidden="true" />
            <p>
              The runner hasn't run yet. On GitHub, open <b>Actions → News runner → Run workflow</b> once. It needs the same <b>FIREBASE_SERVICE_ACCOUNT</b> secret as Nightly stats.
            </p>
          </div>
        )}
        {late && (
          <div className="bg-amber-50 border border-amber-200 rounded-[18px] p-3.5 text-sm text-amber-900 flex gap-2">
            <AlertTriangle size={18} className="shrink-0 mt-0.5" aria-hidden="true" />
            <p>
              The last run was {ago(state.lastRunAt)}. GitHub sometimes delays scheduled runs, and it pauses them if a repository has no activity for 60 days. If this stays, open
              <b> Actions → News runner</b> and check that it's enabled.
            </p>
          </div>
        )}

        {state && (
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-2 gap-2">
            <Tile label="Last run" value={ago(state.lastRunAt)} hint={`${NEWS_MODES.find((m) => m.value === state.lastMode)?.label || ""} · ${((state.lastMs || 0) / 1000).toFixed(1)} s`} />
            <Tile label="Stories read" value={state.lastCounts?.fetched ?? 0} hint={`${state.lastCounts?.fresh ?? 0} new this run`} />
            <Tile
              label="Published"
              value={state.lastCounts?.published ?? 0}
              hint={`${state.lastCounts?.recorded ? `${state.lastCounts.recorded} past ones on record · ` : ""}${state.lastCounts?.merged ?? 0} added to existing · ${state.lastCounts?.joined ? `${state.lastCounts.joined} duplicates joined · ` : ""}${state.lastCounts?.waiting ? `${state.lastCounts.waiting} waiting for the AI · ` : ""}${state.lastCounts?.updated ?? 0} updated · ${state.lastCounts?.articles ?? 0} articles read${state.lastCounts?.googleTried ? ` (${state.lastCounts.googleResolved ?? 0} of ${state.lastCounts.googleTried} Google News links opened)` : ""}`}
              tone="text-indigo-700"
            />
            <Tile label="Being checked" value={state.lastCounts?.checking || state.lastCounts?.near || 0} hint={`${state.lastCounts?.dropped ?? 0} skipped`} />
          </div>
        )}
        {state?.scout && (
          <p className="text-xs rounded-xl px-3 py-2 bg-blue-50 text-blue-900">
            Started early {state.scout.n} {state.scout.n === 1 ? "time" : "times"} on {state.scout.day} by the Scout (or by hand). Last: {ago(state.scout.at)}.
          </p>
        )}
        {state && (
          <p className={`text-xs rounded-xl px-3 py-2 ${state.lastAi ? (state.lastAi.errors ? "bg-amber-50 text-amber-900" : "bg-teal-50 text-teal-900") : "bg-slate-50 text-slate-600"}`}>
            {state.lastAi
              ? `AI reader (${state.lastAi.provider}) on the last run: read ${state.lastCounts?.aiAnswered ?? 0} ${state.lastCounts?.aiAnswered === 1 ? "story" : "stories"}${state.lastCounts?.aiScanned ? ` and looked through ${state.lastCounts.aiScanned} headlines` : ""}, and changed ${state.lastCounts?.aiChanged ?? 0}. See each one under AI decisions.${state.lastCounts?.aiLeft ? ` ${state.lastCounts.aiLeft} left to the rules, to stay within the free limit.` : state.lastAi.quota ? " The free limit is used up for now, so the rules carry on alone." : state.lastAi.errors ? ` ${state.lastAi.errors} failed (${state.lastAi.lastError}).` : ""}`
              : "AI reader is off: the runner uses its rules only. Save a free key in Admin → Settings → AI reader to turn it on."}
          </p>
        )}
      </Section>

      {state?.lastFeeds && (
        <Section title="Sources" subtitle="Each outlet's feed on the last run.">
          <div className={card}>
            <ul className="grid sm:grid-cols-2 gap-x-6 gap-y-1.5">
              {state.lastFeeds.map((f) => (
                <li key={f.id} className="flex items-center gap-2 text-[13px]">
                  {f.ok ? <CheckCircle2 size={15} className="text-green-600 shrink-0" aria-hidden="true" /> : <XCircle size={15} className="text-rose-600 shrink-0" aria-hidden="true" />}
                  <span className="flex-1 truncate">{f.name}</span>
                  <span className="text-xs text-slate-500 truncate max-w-[50%]">{f.ok ? (f.notChanged ? "no change" : `${f.count} stories`) : f.error}</span>
                </li>
              ))}
            </ul>
          </div>
        </Section>
      )}

      <WeeklyCheck reports={reports} stories={stories} health={health} onNotice={setNotice} />
      <AiDecisions runs={runs} requests={requestByUrl} reports={reports} onEditPlace={setEditing} onPublish={publishAnyway} onNotice={setNotice} />
      <AiTuning on={Boolean(state?.lastAi)} onNotice={setNotice} />

      <Section title="Published per day" subtitle="Last 14 days." className="xl:col-span-2">
        <DayBars data={days} color="#4f46e5" label="News reports published" span="14 days" />
        <div className="grid sm:grid-cols-2 gap-3">
          <Bars title="Reports by outlet (first to report)" rows={byOutlet} color="#4f46e5" />
          <Bars title="Why stories were skipped (recent runs)" rows={reasons} color="#94a3b8" />
        </div>
      </Section>

      <Section
        className="xl:col-span-2"
        title="News reports"
        subtitle={reports ? `${live.length} live · ${binnedCount} in the Bin` : "Loading…"}
        action={reports?.length ? <ExportButton onClick={() => downloadCsv("news-reports", list, REPORT_COLUMNS)} /> : null}
      >
        <div className={card}>
          {reports && !live.length && <p className="text-[13px] text-slate-500">No news reports yet.</p>}
          {live.length > 0 && (
            <div className="flex justify-end pb-1">
              <SelectAllRow shown={shownLive} selection={selection} />
            </div>
          )}
          <PreviewList
            title="News reports"
            items={shownLive}
            preview={8}
            searchFields={(r) => [r.source?.headline, placeLabel(r), getCategory(r.typeValue).label, ...newsOutlets(r).map((o) => o.name), r.status, r.id]}
            pageActions={<SelectAllRow shown={shownLive} selection={selection} />}
            renderItem={(r) => {
              const cat = getCategory(r.typeValue);
              const outlets = newsOutlets(r);
              return (
                <li key={r.id} className={`py-2.5 flex items-start gap-2 ${selection.isSelected(r.id) ? "bg-blue-50 -mx-2 px-2 rounded-xl" : ""}`}>
                  <SelectBox checked={selection.isSelected(r.id)} onChange={() => selection.toggle(r.id)} />
                  <span className="mt-2.5 h-2.5 w-2.5 rounded-full shrink-0" style={{ background: cat.colorHex }} />
                  <div className="flex-1 min-w-0">
                    <Link to={`/report/${r.id}`} className="text-[13px] font-semibold hover:underline">
                      {reportTitle(r)} · {placeLabel(r)}
                    </Link>
                    <p className="text-xs text-slate-600 line-clamp-2">{r.source?.headline}</p>
                    <p className="text-[11px] text-slate-500">
                      {[timeAgo(r.createdAt), happenedText(r) && `happened ${happenedText(r)}`, r.status === "resolved" ? (r.autoClosedAt ? "auto-closed" : "resolved") : r.status === "verified" ? "verified" : null, r.hidden ? "hidden" : null, outlets.map((o) => o.name).join(", "), `score ${r.source?.confidence ?? "?"}`, r.source?.precision && `${r.source.precision} level`].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFixing(r)}
                    className="h-9 px-3 shrink-0 rounded-xl border border-slate-300 bg-white text-[13px] font-semibold inline-flex items-center gap-1.5"
                  >
                    <Wrench size={14} aria-hidden="true" />
                    Fix
                  </button>
                </li>
              );
            }}
          />
        </div>
      </Section>

      <BulkBar
        selection={selection}
        actions={reportActions({ user, isAdmin: true, bulk, only: ["resolve", "verify", "false", "hide", "unhide", "kind", "bin"] })}
        onDone={(text) => setNotice({ kind: "success", text })}
      />

      <Section
        title="Being checked"
        subtitle="Doubtful stories. The runner looks for other outlets and asks a second AI, then posts or drops each one within about 3 hours. You don't have to do anything."
        action={
          <div className="flex gap-2">
          <ExportButton label="Export" onClick={() => exportStories("near")} />
          <button type="button" onClick={refreshRuns} className="h-9 px-3 rounded-xl border border-slate-300 bg-white text-[13px] font-semibold inline-flex items-center gap-1.5">
            <RefreshCw size={15} aria-hidden="true" />
            Refresh
          </button>
          </div>
        }
      >
        <div className={card}>
          <StoryList title="Being checked" items={near} empty={runs ? "Nothing in doubt right now." : "Loading…"} requests={requestByUrl} onPublish={publishAnyway} />
        </div>
      </Section>

      <Section
        title="Skipped incidents"
        subtitle="Matched an incident word but were skipped: too old, no Nigerian place, or already reported."
        action={<ExportButton onClick={() => exportStories("dropped")} />}
      >
        <div className={card}>
          <StoryList title="Skipped incidents" items={dropped} empty={runs ? "None in recent runs." : "Loading…"} requests={requestByUrl} onPublish={publishAnyway} />
        </div>
      </Section>

      <Section title="Recent runs">
        <div className={card}>
          {runs && !runs.length && <p className="text-[13px] text-slate-500">No runs yet.</p>}
          {!!runs?.length && (
            <PreviewList
              title="Recent runs"
              items={runs}
              preview={6}
              renderItem={(r) => {
                const down = (r.feeds || []).filter((f) => !f.ok).length;
                return (
                  <li key={r.id} className="py-2 flex items-center gap-3 text-[13px]">
                    <span className="w-20 shrink-0 text-slate-600 whitespace-nowrap">{ago(r.at)}</span>
                    <span className="flex-1 min-w-0 flex flex-wrap gap-x-3 gap-y-0.5 tabular-nums text-slate-600">
                      {r.woken && <span className="font-semibold text-blue-700">Scout</span>}
                      <span>Read {r.counts?.fetched ?? 0}</span>
                      <span>New {r.counts?.fresh ?? 0}</span>
                      <span className="font-semibold text-indigo-700">Published {r.counts?.published ?? 0}</span>
                      {r.counts?.recorded > 0 && <span>On record {r.counts.recorded}</span>}
                      <span>Merged {r.counts?.merged ?? 0}</span>
                      {r.counts?.joined > 0 && <span>Duplicates joined {r.counts.joined}</span>}
                      {r.counts?.checking > 0 && <span>Being checked {r.counts.checking}</span>}
                      {r.counts?.settled > 0 && <span>Confirmed {r.counts.settled}</span>}
                      {down > 0 && <span className="text-amber-700">{down} source{down === 1 ? "" : "s"} down</span>}
                    </span>
                    {r.mode !== "publish" && <span className="shrink-0 text-xs text-slate-500">{NEWS_MODES.find((m) => m.value === r.mode)?.label || r.mode}</span>}
                  </li>
                );
              }}
            />
          )}
        </div>
      </Section>

      {state?.learned && (
        <Section title="What it has learned" subtitle="From your Fix answers in the last 6 months.">
          <div className={`${card} text-[13px] text-slate-700 space-y-1.5`}>
            <p>
              <b>{state.learned.feedback || 0}</b> corrections · <b>{state.learned.kindFixes || 0}</b> word → kind fixes
            </p>
            {state.learned.penalized?.length > 0 && <p>Words that count less: {state.learned.penalized.map((w) => `“${w}”`).join(", ")}</p>}
            {state.learned.blockedPlaces?.length > 0 && <p>Place names no longer used: {state.learned.blockedPlaces.join(", ")}</p>}
          </div>
        </Section>
      )}

      {fixing && (
        <FixSheet
          report={fixing}
          onClose={() => setFixing(null)}
          onEditPlace={() => {
            setEditing(fixing);
            setFixing(null);
          }}
          onDone={(text) => {
            setFixing(null);
            if (text) setNotice({ kind: "success", text });
          }}
        />
      )}
      {editing && (
        <EditReportModal report={editing} asAdmin onClose={() => setEditing(null)} onSaved={() => setNotice({ kind: "success", text: "Place updated. The runner will remember it was wrong." })} />
      )}

      <p className="xl:col-span-2 text-xs text-slate-500 flex items-center gap-1.5">
        <Newspaper size={14} aria-hidden="true" />
        The app keeps only each story's headline and link, and writes its own short summary.
      </p>
    </div>
  );
}
