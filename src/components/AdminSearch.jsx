// Admin Search: one box that searches everything an admin can see — every report (hidden and
// binned too), people, the activity log, news stories the runner nearly published or skipped,
// and "Publish anyway" requests.
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, FileText, History, Newspaper, Search, Send, UserRound } from "lucide-react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../firebase";
import { loadAdminData, buildPeople } from "../lib/adminData";
import { loadRuns } from "../lib/newsRunner";
import { matchScore, reportFields, tokens } from "../lib/search";
import { getCategory } from "../constants/categories";
import { formatTime, placeLabel, timeAgo } from "../lib/format";
import { isBinned } from "../lib/bin";
import { useAuth } from "../auth/authContext";
import { CategoryBadge, Message, SeverityBadge, StatusBadge } from "./ui";
import { ListSkeleton } from "./Skeleton";

const msOf = (t) => (t?.toMillis ? t.toMillis() : typeof t === "number" ? t : t instanceof Date ? t.getTime() : 0);
const SHOW = 8;

function rank(list, toks, fields) {
  return list
    .map((x, i) => ({ x, i, s: matchScore(fields(x), toks) }))
    .filter((r) => r.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((r) => r.x);
}

function Group({ icon: Icon, title, items, render, empty }) {
  const [all, setAll] = useState(false);
  if (!items.length && !empty) return null;
  return (
    <section className="bg-white rounded-2xl border border-slate-200 p-4">
      <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5 mb-2">
        <Icon size={16} className="text-slate-500" aria-hidden="true" />
        {title} <span className="text-slate-400 font-medium">{items.length}</span>
      </h3>
      {items.length === 0 ? (
        <p className="text-[13px] text-slate-500">{empty}</p>
      ) : (
        <ul className="divide-y divide-slate-100">{(all ? items : items.slice(0, SHOW)).map(render)}</ul>
      )}
      {items.length > SHOW && (
        <button type="button" onClick={() => setAll((v) => !v)} className="mt-2 text-[13px] font-semibold text-blue-700">
          {all ? "Show fewer" : `Show all ${items.length}`}
        </button>
      )}
    </section>
  );
}

export default function AdminSearch({ onOpenPerson, onEditReport }) {
  const { user } = useAuth();
  const [q, setQ] = useState("");
  const [data, setData] = useState(null);
  const [stories, setStories] = useState([]);
  const [requests, setRequests] = useState([]);
  const [error, setError] = useState(false);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const d = await loadAdminData();
        if (live) setData(d);
      } catch (err) {
        console.error("Admin search load failed:", err);
        if (live) setError(true);
      }
      try {
        const runs = await loadRuns(336);
        const seen = new Set();
        const out = [];
        for (const r of runs)
          for (const [kind, label] of [
            ["near", "Being checked"],
            ["dropped", "Skipped"],
            ["published", "Published"],
          ])
            for (const s of r[kind] || []) {
              if (!s.url || seen.has(`${kind}|${s.url}`)) continue;
              seen.add(`${kind}|${s.url}`);
              out.push({ ...s, kind: label, runAt: msOf(r.at) });
            }
        if (live) setStories(out);
      } catch (err) {
        console.warn("Runs not available:", err?.code || err);
      }
      try {
        const snap = await getDocs(collection(db, "newsRequests"));
        if (live) setRequests(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      } catch (err) {
        console.warn("Requests not available:", err?.code || err);
      }
    })();
    return () => {
      live = false;
    };
  }, []);

  const people = useMemo(() => (data ? buildPeople(data, user?.uid) : []), [data, user]);
  const toks = useMemo(() => tokens(q), [q]);

  const results = useMemo(() => {
    if (!toks.length || !data) return null;
    const reports = [...data.reports].sort((a, b) => msOf(b.createdAt) - msOf(a.createdAt));
    return {
      reports: rank(reports, toks, (r) => [...reportFields(r), r.userId, r.reporterName, isBinned(r) ? "bin binned" : "", r.hidden ? "hidden" : ""]),
      people: rank(people, toks, (p) => [p.name, p.email, p.label, p.uid, p.moderator ? "moderator" : "", p.suspended ? "suspended" : "", p.member ? "member" : "guest"]),
      log: rank(
        [...data.log].sort((a, b) => msOf(b.at) - msOf(a.at)),
        toks,
        (e) => [e.summary, e.details, e.adminName, e.action, e.reportId, e.targetUid]
      ),
      stories: rank(stories, toks, (s) => [s.title, s.outlet, s.place, s.reason, s.category && getCategory(s.category).label, s.kind, s.url]),
      requests: rank(requests, toks, (x) => [x.title, x.outlet, x.status, x.reason, x.url, x.reportId]),
    };
  }, [toks, data, people, stories, requests]);

  const total = results ? Object.values(results).reduce((n, l) => n + l.length, 0) : 0;

  return (
    <section className="space-y-3">
      <div className="relative">
        <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input
          type="search"
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search reports, people, emails, IDs, news stories, activity…"
          aria-label="Search everything"
          className="w-full h-12 rounded-2xl border border-slate-300 bg-white pl-10 pr-3 text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>
      {error && <Message kind="error">Couldn't load everything to search. Check your connection and admin access.</Message>}
      {!data && !error && <ListSkeleton rows={5} text="Loading everything to search…" />}
      {data && !results && (
        <p className="text-sm text-slate-500">
          Searches {data.reports.length} reports (hidden and in the Bin too), {people.length} people, {data.log.length} activity entries and{" "}
          {stories.length} news stories from the last 7 days of runs. Every word must match, in any order.
        </p>
      )}
      {results && <p className="text-sm font-semibold text-slate-700">{total ? `${total} result${total === 1 ? "" : "s"}` : "Nothing matches."}</p>}

      {results && (
        <>
          <Group
            icon={FileText}
            title="Reports"
            items={results.reports}
            render={(r) => (
              <li key={r.id} className="py-2.5 flex items-start gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap gap-1.5 mb-1">
                    <CategoryBadge typeValue={r.typeValue} />
                    <SeverityBadge severity={r.severity} showAll />
                    <StatusBadge status={r.status} />
                    {r.hidden && <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-yellow-100 text-yellow-800">Hidden</span>}
                    {isBinned(r) && <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">In Bin</span>}
                    {r.reporterKind === "news" && <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">News</span>}
                  </div>
                  <p className="text-[13px] text-slate-900 break-words">{r.source?.headline || r.description}</p>
                  <p className="text-xs text-slate-500">
                    {placeLabel(r)} · {formatTime(r.createdAt)} · <span className="font-mono">{r.id}</span>
                  </p>
                </div>
                <div className="flex flex-col gap-1 shrink-0">
                  {!isBinned(r) && (
                    <Link to={`/report/${r.id}`} className="text-[13px] font-semibold text-blue-700">
                      Open
                    </Link>
                  )}
                  <button type="button" onClick={() => onEditReport(r)} className="text-[13px] font-semibold text-slate-700 text-left">
                    Edit
                  </button>
                </div>
              </li>
            )}
          />
          <Group
            icon={UserRound}
            title="People"
            items={results.people}
            render={(p) => (
              <li key={p.uid} className="py-2.5">
                <button type="button" onClick={() => onOpenPerson(p.uid)} className="text-left w-full">
                  <p className="text-[13px] font-semibold text-slate-900">
                    {p.label}
                    {p.moderator && <span className="ml-1.5 text-[11px] font-semibold text-blue-700">Moderator</span>}
                    {p.suspended && <span className="ml-1.5 text-[11px] font-semibold text-rose-700">Suspended</span>}
                  </p>
                  <p className="text-xs text-slate-500">
                    {[p.email, p.member ? "Member" : "Guest", `${p.reports} report${p.reports === 1 ? "" : "s"}`, p.lastSeen && `seen ${timeAgo({ toMillis: () => p.lastSeen })}`].filter(Boolean).join(" · ")}
                    {" · "}
                    <span className="font-mono">{p.uid}</span>
                  </p>
                </button>
              </li>
            )}
          />
          <Group
            icon={Newspaper}
            title="News stories (last 7 days of runs)"
            items={results.stories}
            render={(s, i) => (
              <li key={`${s.kind}-${s.url}-${i}`} className="py-2.5">
                <a href={s.url} target="_blank" rel="noreferrer" className="text-[13px] font-medium text-slate-900 hover:underline break-words">
                  {s.title}
                  <ExternalLink size={12} className="inline ml-1 text-slate-400" aria-hidden="true" />
                </a>
                <p className="text-xs text-slate-500">
                  {[s.kind, s.outlet, s.category && getCategory(s.category).short, s.place, s.confidence != null && `score ${s.confidence}`, s.reason && !/^score /.test(s.reason) && s.reason, s.runAt && timeAgo({ toMillis: () => s.runAt })]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </li>
            )}
          />
          <Group
            icon={Send}
            title="Publish anyway requests"
            items={results.requests}
            render={(x) => (
              <li key={x.id} className="py-2.5">
                <p className="text-[13px] text-slate-900 break-words">{x.title}</p>
                <p className="text-xs text-slate-500">{[x.outlet, x.status, x.reason, x.at && formatTime(x.at)].filter(Boolean).join(" · ")}</p>
              </li>
            )}
          />
          <Group
            icon={History}
            title="Activity"
            items={results.log}
            render={(e) => (
              <li key={e.id} className="py-2.5">
                <p className="text-[13px] text-slate-900">
                  <b>{e.adminName || "Admin"}</b> · {e.action}
                  {e.summary ? ` · ${e.summary}` : ""}
                </p>
                {e.details && <p className="text-xs text-slate-600 break-words">{e.details}</p>}
                <p className="text-xs text-slate-400">{formatTime(e.at)}</p>
              </li>
            )}
          />
        </>
      )}
    </section>
  );
}
