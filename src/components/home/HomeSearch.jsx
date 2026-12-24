// Search right on the Home screen: tapping the search button turns the top bar into a search
// box, and matching reports drop down under it as you type. "See all results" opens the
// All reports page with the same search, for filters and the map.
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Search, SearchX, X } from "lucide-react";
import { getCategory, reportTitle } from "../../constants/categories";
import { useVisibleReports } from "../../lib/useVisibleReports";
import { searchReports, tokens } from "../../lib/search";
import { useBackToClose } from "../../lib/useBackToClose";
import { placeLabel, timeAgo } from "../../lib/format";
import { isOver } from "../../lib/community";
import { CategoryIcon } from "../ui";
import { SeverityPill } from "../ReportRow";
import { tr } from "../../i18n";

const SHOW = 6;
const DAYS = 90;
const SUGGESTIONS = ["Fire", "Kidnapping", "Accident", "Flood", "Robbery"];

// Bold the parts of the text that match what was typed.
function Highlight({ text, toks }) {
  const parts = useMemo(() => {
    if (!toks.length || !text) return [text];
    const re = new RegExp(`(${toks.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "ig");
    return String(text).split(re);
  }, [text, toks]);
  return parts.map((p, i) =>
    i % 2 ? (
      <mark key={i} className="bg-transparent font-bold text-ink">
        {p}
      </mark>
    ) : (
      <Fragment key={i}>{p}</Fragment>
    ),
  );
}

export default function HomeSearch({ onClose }) {
  const navigate = useNavigate();
  const input = useRef(null);
  const [q, setQ] = useState("");
  const [typed, setTyped] = useState("");
  const { reports, status } = useVisibleReports(DAYS);
  useBackToClose(onClose);

  useEffect(() => {
    input.current?.focus();
  }, []);
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  // Results follow typing after a short pause.
  useEffect(() => {
    const t = setTimeout(() => setQ(typed), 120);
    return () => clearTimeout(t);
  }, [typed]);

  const toks = useMemo(() => tokens(q), [q]);
  const results = useMemo(() => {
    if (!toks.length) return [];
    const found = searchReports(reports, q);
    // Ongoing first, keeping the best matches on top within each.
    return [...found.filter((r) => !isOver(r)), ...found.filter(isOver)];
  }, [reports, q, toks]);
  const allLink = `/reports?search=1&q=${encodeURIComponent(q.trim())}`;

  return (
    <>
      <div aria-hidden="true" onClick={onClose} className="fixed inset-0 z-[55] bg-slate-900/25 anim-fade" />
      <div className="relative z-[60]">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            if (results[0] && results.length === 1) navigate(`/report/${results[0].id}`);
            else if (q.trim()) navigate(allLink);
          }}
          className="flex items-center gap-2"
        >
          <div className="relative flex-1 anim-fade">
            <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              ref={input}
              type="search"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={tr("Search reports, places, news…")}
              aria-label={tr("Search reports")}
              aria-controls="home-search-results"
              enterKeyHint="search"
              autoComplete="off"
              className="w-full h-11 rounded-full border border-blue-500 ring-4 ring-blue-500/15 bg-white pl-10 pr-10 text-[15px] focus:outline-none"
            />
            {typed && (
              <button
                type="button"
                onClick={() => {
                  setTyped("");
                  setQ("");
                  input.current?.focus();
                }}
                aria-label={tr("Clear search")}
                className="absolute right-2 top-1/2 -translate-y-1/2 h-7 w-7 rounded-full bg-slate-100 flex items-center justify-center"
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>
          <button type="button" onClick={onClose} className="h-11 px-2 text-sm font-semibold text-blue-700">
            {tr("Cancel")}
          </button>
        </form>
        <div
          id="home-search-results"
          role="region"
          aria-live="polite"
          aria-label={tr("Search results")}
          className="absolute left-0 right-0 top-[calc(100%+8px)] bg-white border border-slate-200 rounded-[20px] shadow-xl shadow-slate-900/10 overflow-hidden anim-fade max-h-[min(70vh,560px)] overflow-y-auto"
        >
          {!toks.length && (
            <div className="p-3.5">
              <p className="text-xs font-semibold text-slate-500 mb-2">{tr("Try")}</p>
              <div className="flex flex-wrap gap-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setTyped(s);
                      setQ(s);
                    }}
                    className="h-8 px-3 rounded-full bg-slate-100 text-[13px] font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    {tr(s)}
                  </button>
                ))}
              </div>
              <p className="mt-3 text-xs text-slate-500">{tr("Search by what happened, a place, a street, or a news outlet.")}</p>
            </div>
          )}
          {toks.length > 0 && status === "loading" && <p className="p-4 text-sm text-slate-500">{tr("Searching…")}</p>}
          {toks.length > 0 && status !== "loading" && results.length === 0 && (
            <div className="p-5 text-center">
              <SearchX size={28} className="mx-auto mb-1.5 text-slate-300" aria-hidden="true" />
              <p className="text-sm text-slate-600">{tr("No reports match “{0}” in the last {1} days.", q.trim(), DAYS)}</p>
              <Link to={allLink} className="mt-1 inline-block text-sm font-semibold text-blue-700">
                {tr("Search all time")}
              </Link>
            </div>
          )}
          {results.length > 0 && (
            <>
              <ul className="divide-y divide-slate-100">
                {results.slice(0, SHOW).map((r) => {
                  const cat = getCategory(r.typeValue);
                  return (
                    <li key={r.id}>
                      <Link to={`/report/${r.id}`} className="flex items-start gap-3 px-3.5 py-2.5 hover:bg-slate-50">
                        <span className="h-9 w-9 shrink-0 rounded-xl flex items-center justify-center text-white" style={{ background: cat.colorHex }}>
                          <CategoryIcon typeValue={cat.value} size={18} />
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="flex items-center gap-1.5">
                            <span className="text-[13px] font-semibold truncate">{tr(reportTitle(r))}</span>
                            <SeverityPill severity={r.severity} />
                            {r.reporterKind === "news" && <span className="shrink-0 text-[10px] font-semibold rounded-full px-1.5 py-0.5 bg-indigo-100 text-indigo-800">{tr("News")}</span>}
                            {isOver(r) && <span className="shrink-0 text-[10px] font-semibold rounded-full px-1.5 py-0.5 bg-slate-100 text-slate-600">{tr("Over")}</span>}
                          </span>
                          <span className="block text-[13px] text-slate-600 line-clamp-1">
                            <Highlight text={r.source?.headline || r.description} toks={toks} />
                          </span>
                          <span className="block text-[11px] text-slate-500 truncate">
                            <Highlight text={placeLabel(r)} toks={toks} /> · {timeAgo(r.createdAt)}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
              <Link to={allLink} className="flex items-center justify-between px-3.5 py-3 border-t border-slate-100 text-sm font-semibold text-blue-700 hover:bg-slate-50">
                {results.length > SHOW ? tr("See all {0} results", results.length) : tr("Open in All reports")}
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </>
          )}
        </div>
      </div>
    </>
  );
}
