// Admin News tab: the news runner's switch, how its runs went, what it published, what it
// nearly published, and what it skipped and why.
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, CheckCircle2, ExternalLink, Newspaper, RefreshCw, XCircle } from "lucide-react";
import { useAuth } from "../auth/authContext";
import { NEWS_MODES, loadRuns, saveNewsSettings, watchNewsReports, watchNewsSettings, watchRunnerState } from "../lib/newsRunner";
import { adminBinReport, isBinned } from "../lib/bin";
import { getCategory, getSeverity } from "../constants/categories";
import { downloadCsv, tsDate } from "../lib/csv";
import { placeLabel, timeAgo } from "../lib/format";
import { newsOutlets } from "../lib/news";
import { ConfirmDeleteButton, Message } from "./ui";
import { Bars, DayBars, ExportButton, Section, Tile, card } from "./StatsParts";
import BulkBar, { SelectAllRow, SelectBox } from "./BulkBar";
import { reportActions, useSelection } from "../lib/bulkActions";
import * as bulk from "../lib/bulk";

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
  { label: "Published", value: (r) => tsDate(r.createdAt) },
  { label: "Status", value: (r) => r.status || "" },
  { label: "In Bin", value: (r) => (isBinned(r) ? "Yes" : "") },
];

function StoryList({ items, empty }) {
  if (!items.length) return <p className="text-[13px] text-slate-500">{empty}</p>;
  return (
    <ul className="divide-y divide-slate-100">
      {items.map((s, i) => (
        <li key={`${s.url}-${i}`} className="py-2">
          <a href={s.url} target="_blank" rel="noreferrer" className="text-[13px] font-medium text-slate-900 hover:underline break-words">
            {s.title}
            <ExternalLink size={12} className="inline ml-1 text-slate-400" aria-hidden="true" />
          </a>
          <p className="text-xs text-slate-500">
            {[s.outlet, s.category && getCategory(s.category).short, s.place, s.confidence != null && `score ${s.confidence}`, s.reason].filter(Boolean).join(" · ")}
          </p>
        </li>
      ))}
    </ul>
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

  useEffect(() => watchNewsSettings(setSettings), []);
  useEffect(() => watchRunnerState(setState, () => setState(null)), []);
  useEffect(() => watchNewsReports(setReports, () => setReports([])), []);
  const refreshRuns = () =>
    loadRuns()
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
    return (runs || []).flatMap((r) => r.near || []).filter((s) => !seen.has(s.url) && seen.add(s.url)).slice(0, 25);
  }, [runs]);
  const dropped = useMemo(() => (runs || []).flatMap((r) => (r.dropped || []).filter((s) => s.category)).slice(0, 25), [runs]);
  const reasons = useMemo(() => {
    const sum = {};
    for (const r of runs || []) for (const [k, v] of Object.entries(r.dropReasons || {})) sum[k] = (sum[k] || 0) + v;
    return Object.entries(sum)
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count);
  }, [runs]);

  const list = (reports || []).slice().sort((a, b) => msOf(b.createdAt) - msOf(a.createdAt));
  const live = list.filter((r) => !isBinned(r));
  const binnedCount = list.length - live.length;
  const shownLive = live.slice(0, 200);
  const selection = useSelection(shownLive);
  const byOutlet = useMemo(() => {
    const m = {};
    for (const r of list) {
      const o = r.source?.outlet || "Unknown";
      m[o] ||= { label: o, count: 0, bad: 0 };
      m[o].count += 1;
      if (isBinned(r) || r.status === "false") m[o].bad += 1;
    }
    return Object.values(m)
      .sort((a, b) => b.count - a.count)
      .map((o) => ({ ...o, hint: o.bad ? `${o.bad} binned or false` : "" }));
  }, [list]);

  return (
    <div className="space-y-6 max-w-3xl">
      {notice && <Message kind={notice.kind} onClose={() => setNotice(null)}>{notice.text}</Message>}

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
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <Tile label="Last run" value={ago(state.lastRunAt)} hint={`${NEWS_MODES.find((m) => m.value === state.lastMode)?.label || ""} · ${((state.lastMs || 0) / 1000).toFixed(1)} s`} />
            <Tile label="Stories read" value={state.lastCounts?.fetched ?? 0} hint={`${state.lastCounts?.fresh ?? 0} new this run`} />
            <Tile label="Published" value={state.lastCounts?.published ?? 0} hint={`${state.lastCounts?.merged ?? 0} added to existing reports`} tone="text-indigo-700" />
            <Tile label="Near misses" value={state.lastCounts?.near ?? 0} hint={`${state.lastCounts?.dropped ?? 0} skipped`} />
          </div>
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

      <Section title="Published per day" subtitle="Last 14 days.">
        <DayBars data={days} color="#4f46e5" label="News reports published" span="14 days" />
        <div className="grid sm:grid-cols-2 gap-3">
          <Bars title="Reports by outlet (first to report)" rows={byOutlet} color="#4f46e5" />
          <Bars title="Why stories were skipped (recent runs)" rows={reasons} color="#94a3b8" />
        </div>
      </Section>

      <Section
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
          <ul className="divide-y divide-slate-100">
            {shownLive.map((r) => {
              const cat = getCategory(r.typeValue);
              const outlets = newsOutlets(r);
              return (
                <li key={r.id} className={`py-2.5 flex items-start gap-2 ${selection.isSelected(r.id) ? "bg-blue-50 -mx-2 px-2 rounded-xl" : ""}`}>
                  <SelectBox checked={selection.isSelected(r.id)} onChange={() => selection.toggle(r.id)} />
                  <span className="mt-2.5 h-2.5 w-2.5 rounded-full shrink-0" style={{ background: cat.colorHex }} />
                  <div className="flex-1 min-w-0">
                    <Link to={`/report/${r.id}`} className="text-[13px] font-semibold hover:underline">
                      {cat.short} · {placeLabel(r)}
                    </Link>
                    <p className="text-xs text-slate-600 line-clamp-2">{r.source?.headline}</p>
                    <p className="text-[11px] text-slate-500">
                      {[timeAgo(r.createdAt), r.status === "resolved" ? (r.autoClosedAt ? "auto-closed" : "resolved") : r.status === "verified" ? "verified" : null, r.hidden ? "hidden" : null, outlets.map((o) => o.name).join(", "), `score ${r.source?.confidence ?? "?"}`, r.source?.precision && `${r.source.precision} level`].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <ConfirmDeleteButton
                    label="Bin"
                    confirmLabel="Yes, bin it"
                    busyLabel="Moving…"
                    onConfirm={async () => {
                      try {
                        await adminBinReport(user, r, "Wrong or not useful (news)");
                        setNotice({ kind: "success", text: "Moved to the Bin. Binned reports lower that outlet's score next time." });
                      } catch (err) {
                        console.error(err);
                        setNotice({ kind: "error", text: "Couldn't move it to the Bin." });
                      }
                    }}
                  />
                </li>
              );
            })}
          </ul>
        </div>
      </Section>

      <BulkBar
        selection={selection}
        actions={reportActions({ user, isAdmin: true, bulk, only: ["resolve", "verify", "false", "hide", "unhide", "kind", "bin"] })}
        onDone={(text) => setNotice({ kind: "success", text })}
      />

      <Section
        title="Near misses"
        subtitle="Looked like incidents but scored below 50, so they weren't published."
        action={
          <button type="button" onClick={refreshRuns} className="h-9 px-3 rounded-xl border border-slate-300 bg-white text-[13px] font-semibold inline-flex items-center gap-1.5">
            <RefreshCw size={15} aria-hidden="true" />
            Refresh
          </button>
        }
      >
        <div className={card}>
          <StoryList items={near} empty={runs ? "None in recent runs." : "Loading…"} />
        </div>
      </Section>

      <Section title="Skipped incidents" subtitle="Matched an incident word but were skipped: too old, no Nigerian place, or already reported.">
        <div className={card}>
          <StoryList items={dropped} empty={runs ? "None in recent runs." : "Loading…"} />
        </div>
      </Section>

      <Section title="Recent runs">
        <div className={`${card} overflow-x-auto`}>
          {runs && !runs.length && <p className="text-[13px] text-slate-500">No runs yet.</p>}
          {!!runs?.length && (
            <table className="w-full text-[13px]">
              <thead>
                <tr className="text-left text-xs text-slate-500">
                  <th className="py-1 pr-3 font-medium">When</th>
                  <th className="py-1 pr-3 font-medium">Mode</th>
                  <th className="py-1 pr-3 font-medium text-right">Read</th>
                  <th className="py-1 pr-3 font-medium text-right">New</th>
                  <th className="py-1 pr-3 font-medium text-right">Published</th>
                  <th className="py-1 pr-3 font-medium text-right">Merged</th>
                  <th className="py-1 pr-3 font-medium text-right">Near</th>
                  <th className="py-1 font-medium text-right">Sources down</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {runs.map((r) => (
                  <tr key={r.id} className="border-t border-slate-100">
                    <td className="py-1.5 pr-3 whitespace-nowrap">{ago(r.at)}</td>
                    <td className="py-1.5 pr-3">{NEWS_MODES.find((m) => m.value === r.mode)?.label || r.mode}</td>
                    <td className="py-1.5 pr-3 text-right">{r.counts?.fetched ?? 0}</td>
                    <td className="py-1.5 pr-3 text-right">{r.counts?.fresh ?? 0}</td>
                    <td className="py-1.5 pr-3 text-right font-semibold text-indigo-700">{r.counts?.published ?? 0}</td>
                    <td className="py-1.5 pr-3 text-right">{r.counts?.merged ?? 0}</td>
                    <td className="py-1.5 pr-3 text-right">{r.counts?.near ?? 0}</td>
                    <td className="py-1.5 text-right">{(r.feeds || []).filter((f) => !f.ok).length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Section>

      <p className="text-xs text-slate-500 flex items-center gap-1.5">
        <Newspaper size={14} aria-hidden="true" />
        The app keeps only each story's headline and link, and writes its own short summary.
      </p>
    </div>
  );
}
