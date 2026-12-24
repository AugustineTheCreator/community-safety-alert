// Admin Bin tab: reports deleted by an admin or by their reporter. They're hidden from
// everyone else but kept, so stats and the People list stay complete. Admins can restore a
// report or delete it forever.
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Download, RotateCcw, Search } from "lucide-react";
import { useAuth } from "../auth/authContext";
import { deleteForever, isBinned, restoreReport, watchBin } from "../lib/bin";
import { downloadCsv, tsDate } from "../lib/csv";
import { formatTime, placeLabel } from "../lib/format";
import { getStatus } from "../constants/categories";
import { CategoryBadge, ConfirmDeleteButton, Message } from "./ui";
import BulkBar, { SelectAllRow, SelectBox } from "./BulkBar";
import { useSelection } from "../lib/bulkActions";
import { bulkDeleteForever, bulkRestore } from "../lib/bulk";
import { useShowMore } from "../lib/useShowMore";
import { ShowMoreButton } from "./FullList";
import PillSelect from "./PillSelect";
import AdminNotice from "./AdminNotice";
import { ListSkeleton } from "./Skeleton";

const card = "bg-white border border-slate-200 rounded-[20px]";
const ms = (ts) => (ts?.toMillis ? ts.toMillis() : Date.now());

const WHO = [
  { value: "all", label: "Everything in the Bin" },
  { value: "admin", label: "Deleted by an admin" },
  { value: "reporter", label: "Deleted by the reporter" },
];

const COLUMNS = [
  { label: "Report ID", value: (r) => r.id },
  { label: "Type", value: (r) => r.type || r.typeValue },
  { label: "Description", value: (r) => r.description },
  { label: "Place", value: (r) => placeLabel(r) },
  { label: "State", value: (r) => r.area?.state || "" },
  { label: "LGA", value: (r) => r.area?.lga || "" },
  { label: "Reported", value: (r) => tsDate(r.createdAt) },
  { label: "Reporter (user ID)", value: (r) => r.userId || "" },
  { label: "Reporter kind", value: (r) => r.reporterKind || "" },
  { label: "Status", value: (r) => getStatus(r.status).label },
  { label: "Moved to Bin", value: (r) => tsDate(r.binnedAt) },
  { label: "Deleted by", value: (r) => (r.binnedByRole === "reporter" ? "Reporter" : "Admin") },
  { label: "Deleted by (user ID)", value: (r) => r.binnedBy || "" },
  { label: "Reason", value: (r) => r.binReason || "" },
];

function BinCard({ report, onNotice, selected, onSelect }) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const act = async (fn, ok) => {
    setBusy(true);
    try {
      await fn();
      onNotice({ kind: "success", text: ok });
    } catch (err) {
      console.error(err);
      onNotice({
        kind: "error",
        text: err.code === "permission-denied" ? "Permission denied. The new Firestore rules may not be published yet." : "Action failed. Please try again.",
      });
      setBusy(false);
    }
  };
  const byReporter = report.binnedByRole === "reporter";

  return (
    <article className={`${card} p-4 flex flex-col gap-2.5 ${selected ? "ring-2 ring-blue-500" : ""}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 -ml-1.5">
          <SelectBox checked={selected} onChange={onSelect} />
          <CategoryBadge typeValue={report.typeValue} />
        </span>
        <time className="text-xs text-slate-500">Reported {formatTime(report.createdAt)}</time>
      </div>
      <p className="text-sm text-slate-800 line-clamp-3">{report.description}</p>
      <p className="text-xs text-slate-500">{placeLabel(report)}</p>
      <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-600 space-y-0.5">
        <p>
          <b className="text-slate-800">{byReporter ? "Deleted by the reporter" : "Deleted by an admin"}</b> · {formatTime(report.binnedAt)}
        </p>
        {report.binReason && <p>Reason: {report.binReason}</p>}
        <p className="break-all">Reporter ID: {report.userId || "unknown"}</p>
      </div>
      <div className="flex flex-wrap gap-2 pt-1">
        <button
          type="button"
          disabled={busy}
          onClick={() => act(() => restoreReport(user, report), "Report restored.")}
          className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm font-medium hover:bg-slate-50 disabled:opacity-50 inline-flex items-center gap-1.5"
        >
          <RotateCcw size={15} aria-hidden="true" />
          Restore
        </button>
        <Link to={`/report/${report.id}`} className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm font-medium hover:bg-slate-50">
          Open
        </Link>
        <ConfirmDeleteButton
          disabled={busy}
          label="Delete forever"
          confirmLabel="Yes, delete forever"
          onConfirm={() => act(() => deleteForever(user, report), "Report deleted forever.")}
        />
      </div>
    </article>
  );
}

export default function AdminBin() {
  const { user } = useAuth();
  const [list, setList] = useState(null);
  const [error, setError] = useState(false);
  const [who, setWho] = useState("all");
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState(null);

  useEffect(
    () =>
      watchBin(
        (all) => {
          setList(all.filter(isBinned).sort((a, b) => ms(b.binnedAt) - ms(a.binnedAt)));
          setError(false);
        },
        (err) => {
          console.error("Bin failed to load:", err);
          setError(true);
        }
      ),
    []
  );

  const shown = useMemo(() => {
    if (!list) return [];
    const term = search.trim().toLowerCase();
    return list.filter((r) => {
      if (who !== "all" && (r.binnedByRole === "reporter" ? "reporter" : "admin") !== who) return false;
      if (!term) return true;
      return [r.description, r.location, r.locationName, r.userId, r.binReason].some((x) => x?.toLowerCase().includes(term));
    });
  }, [list, who, search]);

  const selection = useSelection(shown);
  const page = useShowMore(shown, 24, `${who}|${search}`);
  const s = (n) => `${n} report${n === 1 ? "" : "s"}`;
  const actions = [
    { id: "restore", label: "Restore", tone: "primary", title: "Restore from the Bin?", text: (n) => `${s(n)} go back as they were before they were binned.`, confirmLabel: (n) => `Restore ${n}`, run: (sel) => bulkRestore(user, sel) },
    { id: "delete", label: "Delete forever", tone: "danger", title: "Delete forever?", text: (n) => `${s(n)} will be deleted for good. This can't be undone, and they'll no longer count in People or Stats.`, confirmLabel: (n) => `Delete ${n} forever`, run: (sel) => bulkDeleteForever(user, sel) },
  ];

  if (error) return <Message kind="error">Couldn't load the Bin. The new Firestore rules may not be published yet.</Message>;
  if (!list) return <ListSkeleton rows={5} text="Loading the Bin…" />;

  return (
    <section className="space-y-4">
      <div className={`${card} p-4 space-y-3`}>
        <p className="text-sm text-slate-600">
          Deleted reports wait here, hidden from everyone but admins. They still count in People, and in Stats if you choose.
          Restore puts a report back as it was. Delete forever can't be undone.
        </p>
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <label className="relative flex-1">
            <span className="sr-only">Search the Bin</span>
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search description, place, user ID, reason"
              className="w-full h-11 pl-9 pr-3 rounded-xl border border-slate-200 text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
          <PillSelect label="Who deleted it" value={who} onChange={setWho} active={who !== "all"} options={WHO} />
          <SelectAllRow shown={shown} selection={selection} />
          <button
            type="button"
            disabled={!shown.length}
            onClick={() => downloadCsv("bin", shown, COLUMNS)}
            className="h-9 px-3.5 rounded-full border border-slate-200 bg-white text-[13px] font-semibold hover:bg-slate-50 disabled:opacity-50 inline-flex items-center gap-1.5 justify-center"
          >
            <Download size={16} aria-hidden="true" />
            Export {shown.length}
          </button>
          </div>
        </div>
      </div>

      <AdminNotice notice={notice} onClose={() => setNotice(null)} />

      {list.length === 0 ? (
        <p className={`${card} p-6 text-center text-sm text-slate-500`}>The Bin is empty.</p>
      ) : shown.length === 0 ? (
        <p className={`${card} p-6 text-center text-sm text-slate-500`}>Nothing in the Bin matches.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {page.visible.map((r) => (
            <BinCard key={r.id} report={r} onNotice={setNotice} selected={selection.isSelected(r.id)} onSelect={() => selection.toggle(r.id)} />
          ))}
        </div>
      )}
      <ShowMoreButton more={page.more} onClick={page.showMore} />
      <BulkBar selection={selection} actions={actions} onDone={(text) => setNotice({ kind: "success", text })} />
    </section>
  );
}
