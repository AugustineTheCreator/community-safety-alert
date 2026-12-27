import { useEffect, useMemo, useRef, useState } from "react";
import { BarChart3, Search, EyeOff, Newspaper, Settings, Trash2, Flag, History, ListChecks, Lock, MapPin, ShieldCheck, UserRound, Users } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { DEFAULT_PERIOD, PERIODS, periodCutoff } from "../lib/periods";
import { db } from "../firebase";
import { useAuth } from "../auth/authContext";
import { CATEGORIES, SEVERITIES, STATUSES, getCategory, getSeverity, getStatus } from "../constants/categories";
import { adminSetHidden, adminSetStatus, isLegacy, sortNewestFirst, upgradeLegacyReport } from "../lib/reports";
import { formatTime, placeLabel } from "../lib/format";
import { confirmCount, flagCount } from "../lib/community";
import { CategoryBadge, ConfirmDeleteButton, IconText, Message, SeverityBadge, StatusBadge } from "./ui";
import EditReportModal from "./EditReportModal";
import AdminActivity from "./AdminActivity";
import AdminReview from "./AdminReview";
import AdminStats from "./AdminStats";
import AdminPeople from "./AdminPeople";
import AdminBin from "./AdminBin";
import AdminNews from "./AdminNews";
import AdminSettings from "./AdminSettings";
import AdminSearch from "./AdminSearch";
import PillSelect from "./PillSelect";
import { ShowMoreButton } from "./FullList";
import { useShowMore } from "../lib/useShowMore";
import { useWaiting } from "../lib/useWaiting";
import { reportsWaiting } from "../lib/reviewRule";
import BulkBar, { SelectAllRow, SelectBox } from "./BulkBar";
import { reportActions, useSelection } from "../lib/bulkActions";
import * as bulk from "../lib/bulk";
import { adminBinReport, isBinned } from "../lib/bin";
import PageHeader from "./shell/PageHeader";
import AdminNotice from "./AdminNotice";
import HealthNote from "./AdminHealth";
import { ListSkeleton, PageSkeleton } from "./Skeleton";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function StatCard({ label, value, accent }) {
  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
      <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">{label}</p>
      <p className="text-2xl sm:text-3xl font-bold mt-1" style={accent ? { color: accent } : undefined}>
        {value}
      </p>
    </div>
  );
}

function Stats({ reports }) {
  const now = Date.now();
  const thisWeek = reports.filter((r) => r.createdAt?.toMillis && now - r.createdAt.toMillis() < WEEK_MS).length;
  const hidden = reports.filter((r) => r.hidden === true).length;
  const urgentOpen = reports.filter(
    (r) => getSeverity(r.severity).rank >= 3 && !["resolved", "false"].includes(getStatus(r.status).value)
  ).length;
  const flaggedOpen = reports.filter(
    (r) => flagCount(r) > 0 && !r.hidden && !["resolved", "false"].includes(getStatus(r.status).value)
  ).length;
  const byStatus = STATUSES.map((s) => ({ ...s, count: reports.filter((r) => getStatus(r.status).value === s.value).length }));
  const byCategory = CATEGORIES.map((c) => ({ ...c, count: reports.filter((r) => getCategory(r.typeValue).value === c.value).length }));
  const max = Math.max(1, ...byCategory.map((c) => c.count));

  return (
    <section className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        <StatCard label="Reports in period" value={reports.length} />
        <StatCard label="Last 7 days" value={thisWeek} />
        <StatCard label="Urgent & open" value={urgentOpen} accent="#dc2626" />
        <StatCard label="Awaiting review" value={byStatus.find((s) => s.value === "unverified").count} accent="#b45309" />
        <StatCard label="Flagged as false" value={flaggedOpen} accent="#be123c" />
        <StatCard label="Hidden" value={hidden} accent="#6b7280" />
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
          <p className="text-sm font-semibold text-gray-700 mb-3">By category</p>
          <ul className="space-y-2">
            {byCategory.map((c) => (
              <li key={c.value} className="flex items-center gap-2 text-sm">
                <span className="w-44 shrink-0 truncate flex items-center gap-1.5">
                  <c.icon size={15} style={{ color: c.colorHex }} aria-hidden="true" className="shrink-0" />
                  {c.label}
                </span>
                <div className="flex-1 h-2.5 bg-gray-100 rounded-full overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${(c.count / max) * 100}%`, background: c.colorHex }} />
                </div>
                <span className="w-6 text-right tabular-nums text-gray-700">{c.count}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
          <p className="text-sm font-semibold text-gray-700 mb-3">By status</p>
          <ul className="grid grid-cols-2 gap-2">
            {byStatus.map((s) => (
              <li key={s.value} className={`rounded-xl border px-3 py-2 ${s.className}`}>
                <p className="text-xs inline-flex items-center gap-1">
                  <s.icon size={13} aria-hidden="true" />
                  {s.label}
                </p>
                <p className="text-xl font-bold tabular-nums">{s.count}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

const HOUR = 3600 * 1000;
const AGES = [
  { value: "all", label: "Any age" },
  { value: "6", label: "Older than 6 hours" },
  { value: "24", label: "Older than 1 day" },
  { value: "72", label: "Older than 3 days" },
  { value: "168", label: "Older than 7 days" },
  { value: "720", label: "Older than 30 days" },
];
const REPORTERS = [
  { value: "all", label: "Anyone" },
  { value: "member", label: "Members" },
  { value: "guest", label: "Guests" },
  { value: "news", label: "From the news" },
  { value: "older", label: "Older reports (before accounts)" },
];
const createdMs = (r) => (r.createdAt?.toMillis ? r.createdAt.toMillis() : Date.now());

function AdminReportCard({ report, onEdit, onNotice, selected, onSelect }) {
  const { user, isAdmin } = useAuth();
  const [busy, setBusy] = useState(false);
  const meta = getCategory(report.typeValue);

  const act = async (fn, ok) => {
    setBusy(true);
    try {
      await fn();
      if (ok) onNotice({ kind: "success", text: ok });
    } catch (err) {
      console.error(err);
      onNotice({ kind: "error", text: err.code === "permission-denied" ? "Permission denied. Are you still an admin?" : "Action failed. Please try again." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className={`bg-white rounded-2xl shadow-sm border overflow-hidden flex flex-col ${selected ? "ring-2 ring-blue-500 border-blue-300" : report.hidden ? "border-yellow-300 opacity-80" : "border-gray-100"}`}>
      <div className="h-1.5" style={{ background: meta.colorHex }} />
      <div className="p-4 flex flex-col gap-3 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 -ml-1.5">
            <SelectBox checked={selected} onChange={onSelect} />
            <CategoryBadge typeValue={report.typeValue} />
          </span>
          <time className="text-xs text-gray-500">{formatTime(report.createdAt)}</time>
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <SeverityBadge severity={report.severity} showAll />
          <StatusBadge status={report.status} showUnverified />
          {report.hidden && (
            <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full border bg-yellow-50 text-yellow-800 border-yellow-200"><EyeOff size={13} aria-hidden="true" />Hidden</span>
          )}
          {isLegacy(report) && (
            <span className="text-xs font-medium px-2 py-0.5 rounded-full border bg-orange-50 text-orange-800 border-orange-200">Older report</span>
          )}
          {report.reporterKind === "news" && (
            <span className="text-xs font-medium px-2 py-0.5 rounded-full border bg-indigo-50 text-indigo-800 border-indigo-200">From the news · {report.source?.outlet}</span>
          )}
          {report.autoClosedAt && <span className="text-xs font-medium px-2 py-0.5 rounded-full border bg-slate-50 text-slate-600 border-slate-200">Auto-closed</span>}
          {report.editedAt && <span className="text-xs text-gray-400">edited</span>}
        </div>
        <p className="text-gray-800 font-medium break-words">{report.description}</p>
        {(confirmCount(report) > 0 || flagCount(report) > 0) && (
          <div className="flex flex-wrap gap-2 text-xs font-semibold">
            {confirmCount(report) > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-green-50 text-green-800 border border-green-200">
                <Users size={13} aria-hidden="true" />
                {confirmCount(report)} confirmed
              </span>
            )}
            {flagCount(report) > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-800 border border-rose-200">
                <Flag size={13} aria-hidden="true" />
                {flagCount(report)} said it seems false
              </span>
            )}
          </div>
        )}
        <p className="text-sm text-gray-600 break-words"><IconText icon={MapPin}>{placeLabel(report)}</IconText></p>
        <p className="text-xs text-gray-400 break-all">
          {report.userId ? `Reporter ID: ${report.userId}` : "Reporter unknown (created before accounts)"}
        </p>

        <div className="mt-auto pt-3 border-t border-gray-100 space-y-2">
          <select
            aria-label="Status"
            value={getStatus(report.status).value}
            disabled={busy}
            onChange={(e) => act(() => adminSetStatus(user, report, e.target.value), "Status updated.")}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          <div className="flex flex-wrap gap-2">
            <button
              disabled={busy}
              onClick={() =>
                act(
                  () => adminSetHidden(user, report, !report.hidden),
                  report.hidden ? "Report is visible again." : "Report hidden from the public."
                )
              }
              className="px-3 py-1.5 rounded-lg border border-gray-300 text-sm font-medium hover:bg-gray-50 disabled:opacity-50"
            >
              {report.hidden ? "Unhide" : "Hide"}
            </button>
            {isAdmin && (
              <>
                <button
                  disabled={busy}
                  onClick={() => onEdit(report)}
                  className="px-3 py-1.5 rounded-lg border border-gray-300 text-sm font-medium hover:bg-gray-50 disabled:opacity-50"
                >
                  Edit
                </button>
                <ConfirmDeleteButton
                  disabled={busy}
                  confirmLabel="Yes, move to Bin"
                  busyLabel="Moving…"
                  onConfirm={() => act(() => adminBinReport(user, report), "Moved to the Bin. You can restore it from the Bin tab.")}
                />
              </>
            )}
            {!isAdmin && (
              <Link to={`/report/${report.id}`} className="px-3 py-1.5 rounded-lg border border-gray-300 text-sm font-medium hover:bg-gray-50">
                Open
              </Link>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

export default function AdminDashboard() {
  const { user, ready, isAdmin, isStaff } = useAuth();
  const [reports, setReports] = useState([]);
  const [status, setStatus] = useState("loading");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterCategory, setFilterCategory] = useState("all");
  const [filterSeverity, setFilterSeverity] = useState("all");
  const [filterVisibility, setFilterVisibility] = useState("all");
  const [filterCommunity, setFilterCommunity] = useState("all");
  const [search, setSearch] = useState("");
  const [filterAge, setFilterAge] = useState("all");
  const [filterReporter, setFilterReporter] = useState("all");
  const [filterOutlet, setFilterOutlet] = useState("all");
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState(null);
  const [upgrading, setUpgrading] = useState(false);
  const [period, setPeriod] = useState(DEFAULT_PERIOD);
  // The open tab lives in the address (?tab=news), so refreshing stays on it.
  const [params, setParams] = useSearchParams();
  const ADMIN_TABS = ["search", "people", "stats", "news", "activity", "settings", "bin"];
  const asked = params.get("tab") || "review";
  const view = ["review", "reports"].includes(asked) || (isAdmin && ADMIN_TABS.includes(asked)) ? asked : "review";
  const setView = (v) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        next.delete("kind");
        if (v === "review") next.delete("tab");
        else next.set("tab", v);
        return next;
      },
      { replace: true }
    );
  // Inside Review: which kind of post (?kind=missing).
  const kind = isAdmin && ["missing", "groups"].includes(params.get("kind")) ? params.get("kind") : "reports";
  const setKind = (k) => setParams(k === "reports" ? {} : { kind: k }, { replace: true });
  const waiting = useWaiting(isAdmin);
  const [personUid, setPersonUid] = useState(null); // opened from Search
  const tabsRef = useRef(null);
  // Keep the chosen tab in view in the scrolling tab bar (phones).
  useEffect(() => {
    tabsRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: "nearest", inline: "nearest", behavior: "smooth" });
  }, [view]);

  useEffect(() => {
    if (!isStaff) return;
    const cutoff = periodCutoff(period);
    const base = collection(db, "incidents");
    const q = cutoff ? query(base, where("createdAt", ">=", cutoff)) : query(base);
    setStatus("loading");
    return onSnapshot(
      q,
      (snap) => {
        setReports(sortNewestFirst(snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) })).filter((r) => !isBinned(r))));
        setStatus("ready");
      },
      (err) => {
        console.error("Admin listener error:", err);
        setStatus("error");
      }
    );
  }, [isStaff, period]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return reports.filter((r) => {
      if (filterStatus !== "all" && getStatus(r.status).value !== filterStatus) return false;
      if (filterCategory !== "all" && getCategory(r.typeValue).value !== filterCategory) return false;
      if (filterSeverity !== "all" && getSeverity(r.severity).value !== filterSeverity) return false;
      if (filterVisibility === "visible" && r.hidden === true) return false;
      if (filterVisibility === "hidden" && r.hidden !== true) return false;
      if (filterCommunity === "flagged" && flagCount(r) === 0) return false;
      if (filterCommunity === "confirmed" && confirmCount(r) === 0) return false;
      if (filterAge !== "all" && Date.now() - createdMs(r) < Number(filterAge) * HOUR) return false;
      if (filterReporter !== "all" && (r.reporterKind || "older") !== filterReporter) return false;
      if (filterOutlet !== "all" && r.source?.outlet !== filterOutlet) return false;
      if (
        term &&
        !(
          r.description?.toLowerCase().includes(term) ||
          r.location?.toLowerCase().includes(term) ||
          r.locationName?.toLowerCase().includes(term) ||
          r.userId?.toLowerCase().includes(term)
        )
      )
        return false;
      return true;
    });
  }, [reports, filterStatus, filterCategory, filterSeverity, filterVisibility, filterCommunity, filterAge, filterReporter, filterOutlet, search]);

  const outlets = useMemo(() => [...new Set(reports.map((r) => r.source?.outlet).filter(Boolean))].sort(), [reports]);
  const selection = useSelection(filtered);
  const page = useShowMore(filtered, 24, [filterStatus, filterCategory, filterSeverity, filterVisibility, filterCommunity, filterAge, filterReporter, filterOutlet, search, period].join("|"));
  const legacy = reports.filter(isLegacy);
  const toDecide = reportsWaiting(reports) + waiting.missing.length + waiting.groups.length;

  if (!ready) return <PageSkeleton />;

  if (!isStaff) {
    return (
      <div className="max-w-xl mx-auto px-2 text-center py-12 space-y-3">
        <Lock size={48} strokeWidth={1.75} className="mx-auto text-gray-400" aria-hidden="true" />
        <h2 className="text-xl font-bold text-gray-800">Admins and moderators only</h2>
        <p className="text-gray-600 text-sm">
          {user && !user.isAnonymous
            ? "Your account doesn't have admin or moderator access."
            : "Sign in with an admin account to use this page."}
        </p>
        <Link to="/signin?next=%2Fadmin" className="inline-block px-4 py-2 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700">
          Sign in
        </Link>
      </div>
    );
  }


  return (
    <div className="max-w-page mx-auto px-4 lg:px-8 pt-[calc(20px+env(safe-area-inset-top))] lg:pt-8 space-y-5 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
        <div className="flex-1">
          <PageHeader
            top
            title={isAdmin ? "Admin" : "Moderator"}
            subtitle={isAdmin ? "Review reports, manage people, see how the platform is growing" : "Review reports, keep the map honest"}
          />
        </div>
        {((view === "review" && kind === "reports") || view === "reports") && (
          <div className="self-start sm:self-auto">
            <PillSelect label="Time period" value={period} onChange={setPeriod} options={PERIODS.map((p) => ({ value: p.value, label: p.label }))} />
          </div>
        )}
      </div>

      <div ref={tabsRef} className="flex gap-1 bg-slate-200 p-1 rounded-full self-start w-fit max-w-full xl:w-full overflow-x-auto scroll-smooth [scrollbar-width:none]" role="tablist" aria-label="Admin sections">
        {[
          { value: "search", label: "Search", icon: Search, adminOnly: true },
          { value: "review", label: "Review", icon: ShieldCheck },
          { value: "reports", label: "All", icon: ListChecks },
          { value: "people", label: "People", icon: UserRound, adminOnly: true },
          { value: "stats", label: "Stats", icon: BarChart3, adminOnly: true },
          { value: "news", label: "News", icon: Newspaper, adminOnly: true },
          { value: "activity", label: "Activity", icon: History, adminOnly: true },
          { value: "settings", label: "Settings", icon: Settings, adminOnly: true },
          { value: "bin", label: "Bin", icon: Trash2, adminOnly: true },
        ].filter((t) => isAdmin || !t.adminOnly).map((t) => (
          <button
            key={t.value}
            role="tab"
            aria-selected={view === t.value}
            onClick={() => {
              setPersonUid(null);
              setView(t.value);
            }}
            className={`px-3.5 sm:px-5 xl:px-2 xl:flex-1 xl:justify-center py-2 rounded-full text-sm font-medium transition inline-flex items-center gap-1.5 whitespace-nowrap ${
              view === t.value ? "bg-blue-600 text-white shadow-sm" : "text-slate-700 hover:bg-slate-300/60"
            }`}
          >
            <t.icon size={17} aria-hidden="true" />
            {t.label}
            {t.value === "review" && toDecide > 0 && <span className={`min-w-5 h-5 px-1.5 rounded-full text-[11px] font-bold inline-flex items-center justify-center ${view === "review" ? "bg-white text-blue-700" : "bg-rose-600 text-white"}`}>{toDecide}</span>}
          </button>
        ))}
      </div>

      {isAdmin && <HealthNote />}
      <AdminNotice notice={notice} onClose={() => setNotice(null)} />

      {isAdmin && view === "activity" && <AdminActivity />}
      {isAdmin && view === "stats" && <AdminStats />}
      {isAdmin && view === "people" && <AdminPeople key={personUid || "all"} initialUid={personUid} />}
      {isAdmin && view === "search" && (
        <AdminSearch
          onEditReport={setEditing}
          onOpenPerson={(uid) => {
            setPersonUid(uid);
            setView("people");
          }}
        />
      )}
      {isAdmin && view === "bin" && <AdminBin />}
      {isAdmin && view === "news" && <AdminNews />}
      {isAdmin && view === "settings" && <AdminSettings onNotice={setNotice} />}

      {view === "review" && (
        <AdminReview kind={kind} onKind={setKind} isAdmin={isAdmin} reports={reports} status={status} waiting={waiting} onEdit={isAdmin ? (r) => setEditing(r) : null} />
      )}

      {view === "reports" && status === "error" && <Message kind="error">Couldn't load reports. Check the Firestore rules and your admin entry.</Message>}
      {view === "reports" && status === "loading" && <ListSkeleton rows={6} text="Loading reports…" />}

      {view === "reports" && status === "ready" && (
        <>
          {isAdmin && legacy.length > 0 && (
            <div className="rounded-2xl border border-orange-200 bg-orange-50 p-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
              <p className="text-sm text-orange-900">
                <b>{legacy.length}</b> older report{legacy.length === 1 ? "" : "s"} from before moderation existed {legacy.length === 1 ? "is" : "are"} not
                shown on the public dashboard yet. Upgrade {legacy.length === 1 ? "it" : "them"} to “Unverified, visible”.
              </p>
              <button
                disabled={upgrading}
                onClick={async () => {
                  setUpgrading(true);
                  try {
                    await Promise.all(legacy.map(upgradeLegacyReport));
                    setNotice({ kind: "success", text: "Older reports upgraded and now visible to the public." });
                  } catch (err) {
                    console.error(err);
                    setNotice({ kind: "error", text: "Couldn't upgrade some reports. Please try again." });
                  } finally {
                    setUpgrading(false);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700 disabled:opacity-60 whitespace-nowrap"
              >
                {upgrading ? "Upgrading…" : `Upgrade ${legacy.length}`}
              </button>
            </div>
          )}

          <Stats reports={reports} />

          <section className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-3 sm:p-4">
              <div className="relative">
                <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                  type="search"
                  placeholder="Search text, place or reporter ID…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full h-11 rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500"
                  aria-label="Search reports"
                />
              </div>
              <div className="mt-3 -mx-3 sm:-mx-4 px-3 sm:px-4 flex gap-2 overflow-x-auto pb-1">
                <PillSelect label="Status" value={filterStatus} onChange={setFilterStatus} active={filterStatus !== "all"} options={[{ value: "all", label: "All statuses" }, ...STATUSES.map((x) => ({ value: x.value, label: x.label }))]} />
                <PillSelect label="Category" value={filterCategory} onChange={setFilterCategory} active={filterCategory !== "all"} options={[{ value: "all", label: "All types" }, ...CATEGORIES.map((c) => ({ value: c.value, label: c.short || c.label }))]} />
                <PillSelect label="Severity" value={filterSeverity} onChange={setFilterSeverity} active={filterSeverity !== "all"} options={[{ value: "all", label: "Any severity" }, ...SEVERITIES.map((x) => ({ value: x.value, label: x.label }))]} />
                <PillSelect label="Reported by" value={filterReporter} onChange={setFilterReporter} active={filterReporter !== "all"} options={REPORTERS.map((x) => ({ ...x, label: x.value === "all" ? "Anyone" : x.label }))} />
                <PillSelect label="Visibility" value={filterVisibility} onChange={setFilterVisibility} active={filterVisibility !== "all"} options={[{ value: "all", label: "Visible and hidden" }, { value: "visible", label: "Visible only" }, { value: "hidden", label: "Hidden only" }]} />
                <PillSelect label="Community feedback" value={filterCommunity} onChange={setFilterCommunity} active={filterCommunity !== "all"} options={[{ value: "all", label: "Any feedback" }, { value: "flagged", label: "Flagged as false" }, { value: "confirmed", label: "Confirmed by people" }]} />
                <PillSelect label="Age" value={filterAge} onChange={setFilterAge} active={filterAge !== "all"} options={AGES} />
                {outlets.length > 0 && (
                  <PillSelect label="News source" value={filterOutlet} onChange={setFilterOutlet} active={filterOutlet !== "all"} options={[{ value: "all", label: "Any news source" }, ...outlets.map((o) => ({ value: o, label: o }))]} />
                )}
              </div>
              {[filterStatus, filterCategory, filterSeverity, filterVisibility, filterCommunity, filterAge, filterReporter, filterOutlet].some((x) => x !== "all") && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterStatus("all");
                    setFilterCategory("all");
                    setFilterSeverity("all");
                    setFilterVisibility("all");
                    setFilterCommunity("all");
                    setFilterAge("all");
                    setFilterReporter("all");
                    setFilterOutlet("all");
                  }}
                  className="mt-2 text-[13px] font-semibold text-blue-700"
                >
                  Clear filters
                </button>
              )}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-gray-500">
                  Showing <b>{filtered.length}</b> of {reports.length}
                  {selection.count > 0 && <> · <b className="text-blue-700">{selection.count} selected</b></>}
                </p>
                <SelectAllRow shown={filtered} selection={selection} />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {page.visible.map((r) => (
                <AdminReportCard key={r.id} report={r} onEdit={setEditing} onNotice={setNotice} selected={selection.isSelected(r.id)} onSelect={() => selection.toggle(r.id)} />
              ))}
              {filtered.length === 0 && (
                <div className="col-span-full text-center py-12 text-gray-500 bg-white rounded-2xl border border-dashed border-gray-300">
                  No reports match these filters.
                </div>
              )}
            </div>
            <ShowMoreButton more={page.more} onClick={page.showMore} />
          </section>
          <BulkBar selection={selection} actions={reportActions({ user, isAdmin, bulk })} onDone={(text) => setNotice({ kind: "success", text })} />
        </>
      )}

      {editing && (
        <EditReportModal
          report={editing}
          asAdmin
          onClose={() => setEditing(null)}
          onSaved={() => setNotice({ kind: "success", text: "Report updated." })}
        />
      )}
    </div>
  );
}
