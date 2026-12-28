// Admin → News → Weekly check: rate a fair sample, see the score, and download the week in one file.
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { collection, getDocs, limit, orderBy, query } from "firebase/firestore";
import { ClipboardCheck, Download, ExternalLink } from "lucide-react";
import { db } from "../firebase";
import { useAuth } from "../auth/authContext";
import { SAMPLE, VERDICTS, WEEK_COLUMNS, nextCheck, pickSample, ratedItems, readText, saveReview, scores, verdictOf, watchReviews, weekOf, weekRows } from "../lib/newsReview";
import { loadRuns } from "../lib/newsRunner";
import { applyCorrection, undoCorrection } from "../lib/newsFixes";
import { isBinned } from "../lib/bin";
import { downloadCsv } from "../lib/csv";
import { happenedText } from "../lib/happened";
import { placeLabel } from "../lib/format";
import { newsOutlets } from "../lib/news";
import { getCategory } from "../constants/categories";
import Sheet from "./shell/Sheet";
import { Section, card } from "./StatsParts";

const nextDay = () => new Date(nextCheck()).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Africa/Lagos" });
const FIXES = { not: "It moves to the Bin.", duplicate: "It moves to the Bin.", past: "It's marked Resolved." };
// What the app did with it, and the question to answer.
const asks = (x) =>
  x.kind !== "posted"
    ? { did: "The app did NOT post this", ask: "Was it right to leave it out?", tone: "bg-slate-100 text-slate-800" }
    : x.report.source?.record
      ? { did: "The app kept this as a past record", ask: "Did it really happen, and are the details right? No alert was sent. Rescues, arrests and old incidents belong here.", tone: "bg-amber-50 text-amber-900" }
      : { did: "The app posted this", ask: "Is it a real incident, and are the details right?", tone: "bg-indigo-50 text-indigo-900" };

function RateSheet({ first, single, user, onClose, onNotice }) {
  // The list is fixed when it opens, so rating one doesn't reshuffle the rest.
  const [items] = useState(first);
  const [i, setI] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const x = items[i];
  async function rate(v) {
    setBusy(true);
    setError("");
    try {
      const binned = x.report && isBinned(x.report);
      if (x.report && ["not", "duplicate"].includes(x.verdict) && !["not", "duplicate"].includes(v.value)) await undoCorrection(user, x.report);
      await saveReview(user, x, v.value);
      if (x.report && FIXES[v.value] && !binned) await applyCorrection(user, x.report, v.value);
      if (single) {
        onClose();
        onNotice({ kind: "success", text: "Your answer is changed." });
        return;
      }
      setI((n) => n + 1);
    } catch (err) {
      console.error(err);
      setError("That didn't save. Check that the latest rules are published.");
    } finally {
      setBusy(false);
    }
  }
  if (!x)
    return (
      <Sheet title="Weekly check" onClose={onClose}>
        <div className="py-6 text-center space-y-2">
          <ClipboardCheck size={36} className="mx-auto text-green-600" aria-hidden="true" />
          <h2 className="text-lg font-bold">Done for this week</h2>
          <p className="text-sm text-slate-600">The score is updated. New ones to rate come on {nextDay()}.</p>
          <button type="button" onClick={() => { onClose(); onNotice({ kind: "success", text: "Thanks. This week's check is saved." }); }} className="mt-2 h-11 px-6 rounded-xl bg-blue-600 text-white text-sm font-semibold">
            Close
          </button>
        </div>
      </Sheet>
    );
  const r = x.report;
  const ask = asks(x);
  return (
    <Sheet title="Weekly check" onClose={() => !busy && onClose()}>
      <div className="space-y-3 pt-1">
        <p className="text-xs font-semibold text-slate-500 pr-10">{single ? `Your answer was: ${verdictOf(x.verdict)?.label}` : `${i + 1} of ${items.length}`}</p>
        <div className={`rounded-xl px-3 py-2.5 ${ask.tone}`}>
          <p className="text-[15px] font-bold">{ask.did}</p>
          <p className="text-[13px] leading-snug mt-0.5">{ask.ask}</p>
        </div>
        <a href={r ? r.source?.url : x.url} target="_blank" rel="noreferrer" className="block text-base font-bold leading-snug hover:underline">
          {x.title}
          <ExternalLink size={14} className="inline ml-1.5 text-slate-400" aria-hidden="true" />
        </a>
        <dl className="text-[13px] grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 bg-slate-50 rounded-xl p-3">
          {(r
            ? [["Type", getCategory(r.typeValue).label], ["Place", placeLabel(r)], ["Happened", happenedText(r) || "the news didn't say"], ["Outlets", newsOutlets(r).map((o) => o.name).join(", ")], ["Now", isBinned(r) ? "in the Bin" : r.source?.record ? "on record" : r.status]]
            : [["Type", x.category ? getCategory(x.category).label : ""], ["Place", x.place || (/no Nigerian place|doesn.t say where/.test(x.reason || "") ? "none in the story" : "not looked for")], ["What it read", readText(x)], ["Outlet", x.outlet], ["Skipped because", x.reason]]
          ).map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-slate-500">{k}</dt>
              <dd className="font-medium break-words">{v}</dd>
            </div>
          ))}
        </dl>
        {r && (
          <Link to={`/report/${r.id}`} target="_blank" className="inline-block text-[13px] font-semibold text-blue-700">
            Open the report
          </Link>
        )}
        <div className="grid grid-cols-2 gap-2">
          {VERDICTS.filter((v) => v.for === x.kind).map((v) => (
            <button key={v.value} type="button" disabled={busy} onClick={() => rate(v)} className={`min-h-11 px-3 py-2 rounded-xl border text-sm font-semibold disabled:opacity-60 ${v.good ? `bg-green-600 border-green-600 text-white ${x.kind === "posted" ? "col-span-2" : ""}` : "bg-white border-slate-200 hover:bg-slate-50"}`}>
              {v.button || v.label}
              {r && FIXES[v.value] && !isBinned(r) && <span className="block text-[11px] font-normal text-slate-500">{FIXES[v.value]}</span>}
            </button>
          ))}
        </div>
        {!single && (
          <button type="button" disabled={busy} onClick={() => setI((n) => n + 1)} className="w-full py-1.5 text-[13px] font-semibold text-slate-500">
            Not sure, next one
          </button>
        )}
        {error && <p className="text-sm text-rose-700">{error}</p>}
      </div>
    </Sheet>
  );
}

export default function WeeklyCheck({ reports, stories, health, onNotice }) {
  const { user } = useAuth();
  const [reviews, setReviews] = useState(null);
  const [open, setOpen] = useState(false);
  const [showRated, setShowRated] = useState(false);
  const [change, setChange] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => watchReviews(setReviews), []);
  const sample = useMemo(() => (reviews && reports ? pickSample({ reports, stories, reviews }) : null), [reviews, reports, stories]);
  const rated = useMemo(() => (reviews && reports ? ratedItems({ reports, stories, reviews }) : []), [reviews, reports, stories]);
  const list = useMemo(() => scores(reviews || {}), [reviews]);
  const [thisWeek] = useState(() => weekOf(Date.now()));
  const now = list.find((s) => s.week === thisWeek);
  const before = list.filter((s) => s.week !== thisWeek).slice(0, 5);

  async function download() {
    setBusy(true);
    try {
      const [runs, marks, feedback] = await Promise.all([loadRuns(340), ...["aiFeedback", "newsFeedback"].map((c) => getDocs(query(collection(db, c), orderBy("at", "desc"), limit(300))).then((s) => s.docs.map((d) => d.data())))]);
      downloadCsv("news-week", weekRows({ runs, reports: reports || [], reviews: reviews || {}, marks, feedback, health }), WEEK_COLUMNS);
    } catch (err) {
      console.error(err);
      onNotice({ kind: "error", text: "Couldn't make the file. Check your connection and try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title="Weekly check" subtitle={`Rate about ${SAMPLE.posted + SAMPLE.skipped} stories a week. It takes a few minutes and gives an honest score.`}>
      <div className={`${card} space-y-3`}>
        <div className="flex items-end gap-3">
          <p className="text-3xl font-bold tabular-nums leading-none">{now ? `${now.pct}%` : "–"}</p>
          <p className="text-[13px] text-slate-600 leading-snug">
            {now ? `right this week, from ${now.rated} rated` : "Nothing rated this week yet"}
            {now && before[0] ? ` · last time ${before[0].pct}%` : ""}
          </p>
        </div>
        {now && Object.keys(now.wrong).length > 0 && <p className="text-[13px] text-slate-600">Mistakes: {Object.entries(now.wrong).map(([k, n]) => `${verdictOf(k).label.toLowerCase()} ${n}`).join(", ")}.</p>}
        {before.length > 0 && (
          <ul className="space-y-1.5">
            {before.map((s) => (
              <li key={s.week} className="flex items-center gap-2 text-xs text-slate-600">
                <span className="w-24 shrink-0">Week of {new Date(`${s.week}T12:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</span>
                <span className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                  <span className="block h-full rounded-full bg-teal-600" style={{ width: `${s.pct}%` }} />
                </span>
                <span className="w-9 text-right tabular-nums font-semibold">{s.pct}%</span>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!sample?.length} onClick={() => setOpen(true)} className="h-11 px-5 rounded-xl bg-blue-600 text-white text-sm font-semibold disabled:opacity-50">
            {!sample ? "Loading…" : sample.length ? `Rate ${sample.length} ${sample.length === 1 ? "story" : "stories"}` : "All rated for this week"}
          </button>
          <button type="button" disabled={busy || !reports} onClick={download} className="h-11 px-4 rounded-xl border border-slate-300 bg-white text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-60">
            <Download size={16} aria-hidden="true" />
            {busy ? "Making the file…" : "Download the week"}
          </button>
        </div>
        {rated.length > 0 && (
          <div>
            <button type="button" aria-expanded={showRated} onClick={() => setShowRated((v) => !v)} className="min-h-11 text-sm font-semibold text-blue-700">
              {showRated ? "Hide your answers" : "See or change your answers"}
            </button>
            {showRated && (
              <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {rated.map((x) => (
                  <li key={x.report?.id || x.url}>
                    <button type="button" onClick={() => setChange(x)} className="w-full text-left px-3 py-2.5 hover:bg-slate-50">
                      <span className="block text-sm font-medium leading-snug line-clamp-2">{x.title}</span>
                      <span className={`block text-xs font-semibold mt-0.5 ${verdictOf(x.verdict)?.good ? "text-green-700" : "text-rose-700"}`}>{verdictOf(x.verdict)?.label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {sample && <p className="text-[13px] text-slate-600">{sample.length ? "Best done at the weekend, when the week's stories are in." : `Next check opens on ${nextDay()}.`}</p>}
        <p className="text-xs text-slate-500">The file has everything from the last 7 days in one place: reports, AI decisions, stories being checked, skipped stories, joined duplicates, your marks and the sources.</p>
      </div>
      {change && <RateSheet first={[change]} single user={user} onClose={() => setChange(null)} onNotice={onNotice} />}
      {open && sample && <RateSheet first={sample} user={user} onClose={() => setOpen(false)} onNotice={onNotice} />}
    </Section>
  );
}
