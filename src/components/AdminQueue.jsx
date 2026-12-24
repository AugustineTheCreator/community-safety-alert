// Admin review queue for the phone: one-tap Verify / Hide / Mark false.
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/authContext";
import { getCategory, reportTitle, getSeverity, getStatus } from "../constants/categories";
import { confirmCount, flagCount, isOver } from "../lib/community";
import { isAutoVerified, proofText } from "../lib/proof";
import { adminModerate, adminSetStatus } from "../lib/reports";
import { placeLabel, timeAgo } from "../lib/format";
import { useShowMore } from "../lib/useShowMore";
import { ShowMoreButton } from "./FullList";
import AdminNotice from "./AdminNotice";

const QUEUES = [
  { id: "review", label: "To review" },
  { id: "flagged", label: "Flagged" },
  { id: "auto", label: "Auto-mod" },
  { id: "verified", label: "Auto-verified" },
  { id: "guests", label: "Guests" },
  { id: "all", label: "All" },
];

// News reports are published without review (they have their own tab); they come here only if flagged.
const needsReview = (r) => getStatus(r.status).value === "unverified" && !r.hidden && r.reporterKind !== "news";
const isFlagged = (r) => flagCount(r) > 0 && !r.hidden && getStatus(r.status).value !== "false";
// Flagged or hidden by the auto-moderation job (scripts/news/moderate.js).
const isAutoFlagged = (r) => r.mod && (r.mod.verdict === "review" || r.mod.verdict === "hide") && getStatus(r.status).value !== "false";
const MOD_REASON = { phone: "phone number", link: "link or email", insult: "insult", hate: "hate", accuse: "names a suspect", spam: "spam", caps: "all capitals", gibberish: "not words", rude: "rude words" };
const modText = (m) => (m.reasons || []).map((x) => MOD_REASON[x] || x).join(", ") || "breaks the reporting rules";

function QueueCard({ report, hiddenBefore, onEdit, onNotice }) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const cat = getCategory(report.typeValue);
  const sev = getSeverity(report.severity);
  const status = getStatus(report.status).value;
  const flags = flagCount(report);
  const auto = isAutoVerified(report);

  const act = async (fn, done) => {
    setBusy(true);
    try {
      await fn();
      onNotice({ kind: "success", text: done });
    } catch (err) {
      console.error(err);
      onNotice({ kind: "error", text: "That didn't save. Check your connection and admin access." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className={`bg-white border rounded-[20px] p-3.5 space-y-2 ${flags > 0 ? "border-rose-200" : "border-slate-200"}`}>
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="h-6 px-2.5 rounded-full text-white text-xs font-semibold inline-flex items-center" style={{ background: cat.colorHex }}>
          {reportTitle(report)} · {sev.label}
        </span>
        {report.reporterKind === "guest" && <span className="h-6 px-2.5 rounded-full bg-amber-100 text-amber-800 text-xs font-semibold inline-flex items-center">Unverified guest</span>}
        {report.reporterKind === "news" && <span className="h-6 px-2.5 rounded-full bg-indigo-100 text-indigo-800 text-xs font-semibold inline-flex items-center">From the news · {report.source?.outlet}</span>}
        {flags > 0 && <span className="h-6 px-2.5 rounded-full bg-rose-100 text-rose-800 text-xs font-semibold inline-flex items-center">{flags} say false</span>}
        {report.mod && report.mod.verdict !== "ok" && (
          <span title={`Checked by ${report.mod.by === "ai" ? "the AI" : "the rules"}`} className={`h-6 px-2.5 rounded-full text-xs font-semibold inline-flex items-center ${report.mod.verdict === "hide" ? "bg-rose-100 text-rose-800" : "bg-orange-100 text-orange-800"}`}>
            Auto-mod {report.mod.verdict === "hide" ? "hid it" : "flagged"}: {modText(report.mod)}
          </span>
        )}
        {status !== "unverified" && <span className="h-6 px-2.5 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center">{getStatus(status).label}</span>}
        {report.hidden && <span className="h-6 px-2.5 rounded-full bg-yellow-100 text-yellow-800 text-xs font-semibold inline-flex items-center">Hidden</span>}
        <span className="ml-auto text-xs text-slate-500">{timeAgo(report.createdAt)}</span>
      </div>
      {auto && <p className="text-xs font-semibold text-green-800 bg-green-50 rounded-xl px-3 py-2">Verified automatically: {proofText(report)}</p>}
      <Link to={`/report/${report.id}`} className="block text-sm font-semibold leading-snug break-words hover:underline">
        {report.description}
      </Link>
      <p className="text-xs text-slate-500">
        {placeLabel(report)} · {confirmCount(report)} confirmed · {flags} flagged
        {isOver(report) ? " · probably over" : ""}
        {hiddenBefore > 0 && <span className="text-rose-700 font-semibold"> · reporter has {hiddenBefore} earlier report{hiddenBefore === 1 ? "" : "s"} hidden</span>}
      </p>
      <div className="grid grid-cols-3 gap-1.5 pt-0.5">
        <button
          type="button"
          disabled={busy || (status === "verified" && !auto)}
          onClick={() => (auto ? act(() => adminSetStatus(user, report, "unverified"), "Back to unverified. It won't be verified automatically again.") : act(() => adminSetStatus(user, report, "verified"), "Marked verified."))}
          className={`h-10 rounded-xl text-[13px] font-semibold disabled:opacity-50 ${flags > 0 || auto ? "border border-slate-200 bg-white" : "bg-green-600 text-white"}`}
        >
          {auto ? "Undo verify" : "Verify"}
        </button>
        {flags > 0 ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => act(() => adminModerate(user, report, { status: "false", hidden: true }), "Marked false and hidden.")}
            className="h-10 rounded-xl bg-rose-700 text-white text-[13px] font-semibold disabled:opacity-50"
          >
            Mark false
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => act(() => adminModerate(user, report, { status, hidden: !report.hidden }), report.hidden ? "Visible again." : "Hidden.")}
            className="h-10 rounded-xl border border-slate-200 bg-white text-[13px] font-semibold disabled:opacity-50"
          >
            {report.hidden ? "Unhide" : "Hide"}
          </button>
        )}
        {onEdit ? (
          <button type="button" disabled={busy} onClick={() => onEdit(report)} className="h-10 rounded-xl border border-slate-200 bg-white text-[13px] font-semibold">
            More
          </button>
        ) : (
          <Link to={`/report/${report.id}`} className="h-10 rounded-xl border border-slate-200 bg-white text-[13px] font-semibold flex items-center justify-center">
            Open
          </Link>
        )}
      </div>
    </article>
  );
}

export default function AdminQueue({ reports, onEdit }) {
  const [queue, setQueue] = useState("review");
  const [notice, setNotice] = useState(null);

  const hiddenByUser = useMemo(() => {
    const m = {};
    reports.forEach((r) => {
      if (r.hidden || getStatus(r.status).value === "false") m[r.userId] = (m[r.userId] || 0) + 1;
    });
    return m;
  }, [reports]);

  const counts = {
    review: reports.filter(needsReview).length,
    flagged: reports.filter(isFlagged).length,
    auto: reports.filter(isAutoFlagged).length,
    urgent: reports.filter((r) => getSeverity(r.severity).rank >= 3 && !isOver(r) && !r.hidden).length,
  };

  const list = reports
    .filter((r) =>
      queue === "review" ? needsReview(r) : queue === "flagged" ? isFlagged(r) : queue === "auto" ? isAutoFlagged(r) : queue === "verified" ? isAutoVerified(r) : queue === "guests" ? r.reporterKind === "guest" : true
    )
    .sort((a, b) => flagCount(b) - flagCount(a) || getSeverity(b.severity).rank - getSeverity(a.severity).rank);
  const page = useShowMore(list, 15, queue);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        {[
          [counts.review, "Need review", "text-amber-700"],
          [counts.flagged, "Flagged false", "text-rose-700"],
          [counts.urgent, "Urgent open", "text-red-600"],
        ].map(([n, l, c]) => (
          <div key={l} className="bg-white border border-slate-200 rounded-2xl p-2.5">
            <p className={`text-[22px] font-bold ${c}`}>{n}</p>
            <p className="text-xs text-slate-600">{l}</p>
          </div>
        ))}
      </div>
      <div role="tablist" aria-label="Queue" className="flex overflow-x-auto bg-slate-200 rounded-full p-[3px] lg:max-w-2xl">
        {QUEUES.map((q) => (
          <button
            key={q.id}
            role="tab"
            type="button"
            aria-selected={queue === q.id}
            onClick={() => setQueue(q.id)}
            className={`flex-1 shrink-0 whitespace-nowrap px-3 h-8 rounded-full text-xs font-semibold ${queue === q.id ? "bg-white text-ink shadow-sm" : "text-slate-600"}`}
          >
            {q.label}
          </button>
        ))}
      </div>
      <AdminNotice notice={notice} onClose={() => setNotice(null)} />
      {list.length === 0 && <p className="text-sm text-slate-600 text-center py-6">Nothing here. All caught up.</p>}
      <div className="space-y-3 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-4 lg:items-start">
        {page.visible.map((r) => (
          <QueueCard key={r.id} report={r} hiddenBefore={(hiddenByUser[r.userId] || 0) - (r.hidden ? 1 : 0)} onEdit={onEdit} onNotice={setNotice} />
        ))}
      </div>
      <ShowMoreButton more={page.more} onClick={page.showMore} />
    </div>
  );
}
