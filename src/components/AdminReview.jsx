// Admin → Review, by what kind of post it is: reports, missing persons, groups. Each has its own tabs.
// Moderators only see reports.
import { useEffect, useState } from "react";
import { collection, limit, onSnapshot, query, where } from "firebase/firestore";
import { FileText, UserRoundSearch, UsersRound } from "lucide-react";
import { db } from "../firebase";
import { reportsWaiting } from "../lib/reviewRule";
import AdminGroup from "./AdminGroups";
import AdminMissing from "./AdminMissing";
import AdminNotice from "./AdminNotice";
import AdminQueue from "./AdminQueue";
import AdminTabs from "./AdminTabs";
import GroupRow from "./GroupRow";
import MissingRow from "./MissingRow";
import { ListSkeleton } from "./Skeleton";
import { Message } from "./ui";

const KINDS = [
  { id: "reports", label: "Reports", icon: FileText },
  { id: "missing", label: "Missing persons", icon: UserRoundSearch },
  { id: "groups", label: "Groups", icon: UsersRound },
];
const MissingLine = ({ x }) => <MissingRow m={x} />;
const GroupLine = ({ x }) => <GroupRow g={x} />;
const byNewest = (a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0);

function Kinds({ value, counts, onChange }) {
  return (
    <div role="tablist" aria-label="What to review" className="grid grid-cols-3 gap-2 lg:gap-3">
      {KINDS.map((k) => {
        const on = value === k.id;
        const n = counts[k.id];
        return (
          <button key={k.id} type="button" role="tab" aria-selected={on} onClick={() => onChange(k.id)} className={`text-left rounded-2xl border p-3 lg:p-4 flex flex-col items-start lg:flex-row lg:items-center lg:gap-3 ${on ? "bg-blue-50 border-blue-600 ring-1 ring-blue-600" : "bg-white border-slate-200 hover:border-slate-300"}`}>
            <k.icon size={22} className={on ? "text-blue-700" : "text-slate-500"} aria-hidden="true" />
            <span className="block mt-2 lg:mt-0 min-w-0">
              <span className="block text-[13px] sm:text-[15px] font-bold leading-tight">{k.label}</span>
              <span className={`block text-xs mt-0.5 ${n ? "font-semibold text-rose-700" : "text-slate-500"}`}>{n ? `${n} waiting` : "None waiting"}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

// Posts that were already decided: read only when that tab is open.
function Decided({ name, status, Row }) {
  const [list, setList] = useState(null);
  useEffect(
    () =>
      onSnapshot(
        query(collection(db, name), where("status", "==", status), limit(100)),
        (s) => setList(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort(byNewest)),
        () => setList([])
      ),
    [name, status]
  );
  if (!list) return <ListSkeleton rows={3} text="Loading…" />;
  if (!list.length) return <p className="text-sm text-slate-600 text-center py-6">Nothing here.</p>;
  return (
    <div className="bg-white border border-slate-200 rounded-[20px] overflow-hidden divide-y divide-slate-100">
      {list.map((x) => (
        <Row key={x.id} x={x} />
      ))}
    </div>
  );
}

function Posts({ name, label, waiting, tabs, Card, Row }) {
  const [tab, setTab] = useState("waiting");
  const [notice, setNotice] = useState(null);
  return (
    <div className="space-y-3">
      <AdminTabs label={label} value={tab} onChange={setTab} tabs={[{ id: "waiting", label: "Waiting", n: waiting.length, hot: true }, ...tabs]} />
      <AdminNotice notice={notice} onClose={() => setNotice(null)} />
      {tab !== "waiting" ? (
        <Decided key={tab} name={name} status={tab} Row={Row} />
      ) : waiting.length ? (
        <div className="space-y-3 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-4 lg:items-start">
          {[...waiting].sort(byNewest).map((x) => (
            <Card key={x.id} x={x} onNotice={setNotice} />
          ))}
        </div>
      ) : (
        <p className="text-sm text-slate-600 text-center py-6">Nothing waiting. All caught up.</p>
      )}
    </div>
  );
}

export default function AdminReview({ kind, onKind, isAdmin, reports, status, waiting, onEdit }) {
  const counts = { reports: reportsWaiting(reports), missing: waiting.missing.length, groups: waiting.groups.length };
  return (
    <div className="space-y-4">
      {isAdmin && <Kinds value={kind} counts={counts} onChange={onKind} />}
      {kind === "reports" && status === "loading" && <ListSkeleton rows={6} text="Loading reports…" />}
      {kind === "reports" && status === "error" && <Message kind="error">Couldn't load reports. Check your connection and admin access.</Message>}
      {kind === "reports" && status === "ready" && <AdminQueue reports={reports} onEdit={onEdit} />}
      {kind === "missing" && (
        <Posts name="missing" label="Missing persons" waiting={waiting.missing} Card={AdminMissing} Row={MissingLine} tabs={[{ id: "open", label: "Live" }, { id: "found", label: "Found" }, { id: "refused", label: "Not approved" }]} />
      )}
      {kind === "groups" && <Posts name="groups" label="Groups" waiting={waiting.groups} Card={AdminGroup} Row={GroupLine} tabs={[{ id: "open", label: "Live" }, { id: "refused", label: "Not approved" }]} />}
    </div>
  );
}
