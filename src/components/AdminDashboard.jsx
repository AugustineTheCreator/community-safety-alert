import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { DEFAULT_PERIOD, PERIODS, periodCutoff } from "../lib/periods";
import { db } from "../firebase";
import { useAuth } from "../auth/authContext";
import { CATEGORIES, SEVERITIES, STATUSES, getCategory, getSeverity, getStatus } from "../constants/categories";
import { setGeocodingProvider, watchGeocodingProvider } from "../lib/geocodeSettings";
import { deleteReport, isLegacy, moderateReport, sortNewestFirst, upgradeLegacyReport } from "../lib/reports";
import { formatTime, placeLabel } from "../lib/format";
import { CategoryBadge, ConfirmDeleteButton, Message, SeverityBadge, StatusBadge } from "./ui";
import EditReportModal from "./EditReportModal";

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
  const byStatus = STATUSES.map((s) => ({ ...s, count: reports.filter((r) => getStatus(r.status).value === s.value).length }));
  const byCategory = CATEGORIES.map((c) => ({ ...c, count: reports.filter((r) => getCategory(r.typeValue).value === c.value).length }));
  const max = Math.max(1, ...byCategory.map((c) => c.count));

  return (
    <section className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <StatCard label="Reports in period" value={reports.length} />
        <StatCard label="Last 7 days" value={thisWeek} />
        <StatCard label="Urgent & open" value={urgentOpen} accent="#dc2626" />
        <StatCard label="Awaiting review" value={byStatus.find((s) => s.value === "unverified").count} accent="#b45309" />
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
                <p className="text-xs">
                  {s.emoji} {s.label}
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

function AdminReportCard({ report, onEdit, onNotice }) {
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
    <article className={`bg-white rounded-2xl shadow-sm border overflow-hidden flex flex-col ${report.hidden ? "border-yellow-300 opacity-80" : "border-gray-100"}`}>
      <div className="h-1.5" style={{ background: meta.colorHex }} />
      <div className="p-4 flex flex-col gap-3 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CategoryBadge typeValue={report.typeValue} />
          <time className="text-xs text-gray-500">{formatTime(report.createdAt)}</time>
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <SeverityBadge severity={report.severity} showAll />
          <StatusBadge status={report.status} showUnverified />
          {report.hidden && (
            <span className="text-xs font-medium px-2 py-0.5 rounded-full border bg-yellow-50 text-yellow-800 border-yellow-200">🙈 Hidden</span>
          )}
          {isLegacy(report) && (
            <span className="text-xs font-medium px-2 py-0.5 rounded-full border bg-orange-50 text-orange-800 border-orange-200">Older report</span>
          )}
          {report.editedAt && <span className="text-xs text-gray-400">edited</span>}
        </div>
        <p className="text-gray-800 font-medium break-words">{report.description}</p>
        <p className="text-sm text-gray-600 break-words">📍 {placeLabel(report)}</p>
        <p className="text-xs text-gray-400 break-all">
          {report.userId ? `Reporter ID: ${report.userId}` : "Reporter unknown (created before accounts)"}
        </p>

        <div className="mt-auto pt-3 border-t border-gray-100 space-y-2">
          <select
            aria-label="Status"
            value={getStatus(report.status).value}
            disabled={busy}
            onChange={(e) => act(() => moderateReport(report.id, { status: e.target.value, hidden: Boolean(report.hidden) }), "Status updated.")}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.emoji} {s.label}
              </option>
            ))}
          </select>
          <div className="flex flex-wrap gap-2">
            <button
              disabled={busy}
              onClick={() =>
                act(
                  () => moderateReport(report.id, { status: getStatus(report.status).value, hidden: !report.hidden }),
                  report.hidden ? "Report is visible again." : "Report hidden from the public."
                )
              }
              className="px-3 py-1.5 rounded-lg border border-gray-300 text-sm font-medium hover:bg-gray-50 disabled:opacity-50"
            >
              {report.hidden ? "Unhide" : "Hide"}
            </button>
            <button
              disabled={busy}
              onClick={() => onEdit(report)}
              className="px-3 py-1.5 rounded-lg border border-gray-300 text-sm font-medium hover:bg-gray-50 disabled:opacity-50"
            >
              Edit
            </button>
            <ConfirmDeleteButton disabled={busy} onConfirm={() => act(() => deleteReport(report.id), "Report deleted.")} />
          </div>
        </div>
      </div>
    </article>
  );
}

const PROVIDER_OPTIONS = [
  {
    value: "osm",
    label: "OpenStreetMap",
    tag: "Free",
    hint: "No key or billing. Max 1 lookup per second for the whole app; addresses can be less precise.",
  },
  {
    value: "google",
    label: "Google",
    tag: "Needs billing",
    hint: "Most precise addresses. Only works once billing is enabled on the Google Cloud project.",
  },
  {
    value: "off",
    label: "Off",
    tag: "No lookup",
    hint: "GPS point is still saved; people type the address themselves.",
  },
];

// The address-lookup switch: changes what "Use My Location" uses, instantly, for everyone.
function AddressLookupSettings({ onNotice }) {
  const [provider, setProvider] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => watchGeocodingProvider(setProvider), []);

  const choose = async (value) => {
    if (value === provider) return;
    setSaving(true);
    try {
      await setGeocodingProvider(value);
      onNotice({ kind: "success", text: `Address lookup set to ${PROVIDER_OPTIONS.find((o) => o.value === value).label}.` });
    } catch (err) {
      console.error(err);
      onNotice({ kind: "error", text: "Couldn't change the address lookup setting." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
        <h3 className="text-sm font-semibold text-gray-700">Address lookup for “Use My Location”</h3>
        <a
          href="https://operations.osmfoundation.org/policies/nominatim/"
          target="_blank"
          rel="noreferrer"
          className="text-xs text-blue-700 hover:underline"
        >
          OpenStreetMap usage policy
        </a>
      </div>
      <div role="radiogroup" aria-label="Address lookup provider" className="grid gap-2 sm:grid-cols-3">
        {PROVIDER_OPTIONS.map((o) => {
          const selected = provider === o.value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={saving || provider === null}
              onClick={() => choose(o.value)}
              className={`text-left rounded-xl border-2 p-3 transition disabled:opacity-60 ${
                selected ? "border-blue-600 bg-blue-50" : "border-gray-200 hover:border-gray-300"
              }`}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-gray-800">{o.label}</span>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">{o.tag}</span>
              </span>
              <span className="block text-xs text-gray-600 mt-1 leading-snug">{o.hint}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export default function AdminDashboard() {
  const { user, ready, isAdmin } = useAuth();
  const [reports, setReports] = useState([]);
  const [status, setStatus] = useState("loading");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterCategory, setFilterCategory] = useState("all");
  const [filterSeverity, setFilterSeverity] = useState("all");
  const [filterVisibility, setFilterVisibility] = useState("all");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState(null);
  const [upgrading, setUpgrading] = useState(false);
  const [period, setPeriod] = useState(DEFAULT_PERIOD);

  useEffect(() => {
    if (!isAdmin) return;
    const cutoff = periodCutoff(period);
    const base = collection(db, "incidents");
    const q = cutoff ? query(base, where("createdAt", ">=", cutoff)) : query(base);
    setStatus("loading");
    return onSnapshot(
      q,
      (snap) => {
        setReports(sortNewestFirst(snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) }))));
        setStatus("ready");
      },
      (err) => {
        console.error("Admin listener error:", err);
        setStatus("error");
      }
    );
  }, [isAdmin, period]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return reports.filter((r) => {
      if (filterStatus !== "all" && getStatus(r.status).value !== filterStatus) return false;
      if (filterCategory !== "all" && getCategory(r.typeValue).value !== filterCategory) return false;
      if (filterSeverity !== "all" && getSeverity(r.severity).value !== filterSeverity) return false;
      if (filterVisibility === "visible" && r.hidden === true) return false;
      if (filterVisibility === "hidden" && r.hidden !== true) return false;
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
  }, [reports, filterStatus, filterCategory, filterSeverity, filterVisibility, search]);

  const legacy = reports.filter(isLegacy);

  if (!ready) return <p className="text-center text-gray-500 py-12">Loading…</p>;

  if (!isAdmin) {
    return (
      <div className="max-w-xl mx-auto px-2 text-center py-12 space-y-3">
        <div className="text-5xl">🔒</div>
        <h2 className="text-xl font-bold text-gray-800">Admins only</h2>
        <p className="text-gray-600 text-sm">
          {user && !user.isAnonymous
            ? "Your account doesn't have admin access."
            : "Sign in with an admin account to use this page."}
        </p>
        <Link to="/account" className="inline-block px-4 py-2 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700">
          Go to My Account
        </Link>
      </div>
    );
  }

  const selectClass =
    "w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500";

  return (
    <div className="max-w-6xl mx-auto px-2 sm:px-0 space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold text-gray-800">🛡️ Admin Dashboard</h2>
          <p className="text-sm text-gray-600 mt-1">Review, verify, hide, edit or delete community reports.</p>
        </div>
        <select
          aria-label="Time period"
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
          className="px-3 py-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 self-start sm:self-auto"
        >
          {PERIODS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
      </div>

      {notice && <Message kind={notice.kind} onClose={() => setNotice(null)}>{notice.text}</Message>}

      {status === "error" && <Message kind="error">Couldn't load reports. Check the Firestore rules and your admin entry.</Message>}
      {status === "loading" && <p className="text-gray-500">Loading reports…</p>}

      {status === "ready" && (
        <>
          {legacy.length > 0 && (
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

          <AddressLookupSettings onNotice={setNotice} />

          <section className="space-y-4">
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-3 sm:p-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <select aria-label="Filter by status" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className={selectClass}>
                  <option value="all">All statuses</option>
                  {STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.emoji} {s.label}
                    </option>
                  ))}
                </select>
                <select aria-label="Filter by category" value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)} className={selectClass}>
                  <option value="all">All categories</option>
                  {CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <select aria-label="Filter by severity" value={filterSeverity} onChange={(e) => setFilterSeverity(e.target.value)} className={selectClass}>
                  <option value="all">All severities</option>
                  {SEVERITIES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
                <select aria-label="Filter by visibility" value={filterVisibility} onChange={(e) => setFilterVisibility(e.target.value)} className={selectClass}>
                  <option value="all">Visible and hidden</option>
                  <option value="visible">Visible only</option>
                  <option value="hidden">Hidden only</option>
                </select>
                <input
                  type="search"
                  placeholder="Search text, place or reporter ID…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className={selectClass}
                  aria-label="Search reports"
                />
              </div>
              <p className="mt-3 text-sm text-gray-500">
                Showing <b>{filtered.length}</b> of {reports.length}
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((r) => (
                <AdminReportCard key={r.id} report={r} onEdit={setEditing} onNotice={setNotice} />
              ))}
              {filtered.length === 0 && (
                <div className="col-span-full text-center py-12 text-gray-500 bg-white rounded-2xl border border-dashed border-gray-300">
                  No reports match these filters.
                </div>
              )}
            </div>
          </section>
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
