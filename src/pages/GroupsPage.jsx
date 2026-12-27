// Your groups, and a way to make one. There's no public list: people join with the link or QR code.
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronRight, Plus, QrCode as QrIcon } from "lucide-react";
import { useAuth } from "../auth/authContext";
import { useAppState } from "../state/appState";
import { kindLabel, myGroups } from "../lib/groups";
import { groupIcon } from "../lib/groupIcons";
import PageHeader from "../components/shell/PageHeader";
import { ListSkeleton } from "../components/Skeleton";
import { tr, trn } from "../i18n";

const STATE = { waiting: ["Waiting for approval", "text-amber-700"], refused: ["Not approved", "text-rose-700"] };

function Row({ g }) {
  const Icon = groupIcon(g.kind);
  const [text, tone] = STATE[g.status] || [];
  return (
    <Link to={`/group/${g.id}`} className="flex items-center gap-3 px-3.5 py-3 hover:bg-slate-50">
      <span className="h-11 w-11 shrink-0 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
        <Icon size={21} aria-hidden="true" />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-[15px] font-semibold truncate">{g.name}</span>
        <span className={`block text-[13px] truncate ${tone || "text-slate-600"}`}>{text ? tr(text) : `${tr(kindLabel(g.kind))} · ${trn(g.members || 0, "{0} person joined", "{0} people joined")}`}</span>
      </span>
      <ChevronRight size={18} className="text-slate-400" aria-hidden="true" />
    </Link>
  );
}

export default function GroupsPage() {
  const { user, ready, isGuest } = useAuth();
  const { openSignIn } = useAppState();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const uid = isGuest ? null : user?.uid || null;
  useEffect(() => {
    if (!ready) return;
    let off = false;
    myGroups(uid)
      .then((d) => !off && setData(d))
      .catch(() => !off && setData({ made: [], joined: [] }));
    return () => {
      off = true;
    };
  }, [ready, uid]);
  const add = () => (isGuest ? openSignIn("group", "/groups/new") : navigate("/groups/new"));
  const box = "bg-white border border-slate-200 rounded-[20px] overflow-hidden divide-y divide-slate-100";
  return (
    <div className="max-w-lg lg:max-w-3xl mx-auto px-4 lg:px-8 pt-[calc(16px+env(safe-area-inset-top))] lg:pt-8 pb-10 space-y-4">
      <PageHeader title="Groups" subtitle="For estates, schools, churches and markets" />
      <section className="bg-blue-600 text-white rounded-[20px] p-4 space-y-3">
        <div className="flex gap-3">
          <QrIcon size={26} className="shrink-0" aria-hidden="true" />
          <p className="text-[15px] leading-snug">{tr("Get everyone in your place on the app at once. You get a link and a QR code to share or print. People join in one tap and get alerts for that area.")}</p>
        </div>
        <button type="button" onClick={add} className="w-full sm:w-auto h-12 px-5 rounded-2xl bg-white text-blue-700 text-[15px] font-semibold inline-flex items-center justify-center gap-2">
          <Plus size={18} aria-hidden="true" />
          {tr("Start a group")}
        </button>
      </section>
      {!data && <ListSkeleton rows={2} text={tr("Loading…")} />}
      {[["made", "Groups you started"], ["joined", "Groups you joined"]].map(([k, title]) =>
        data?.[k]?.length ? (
          <section key={k} aria-label={tr(title)} className="space-y-2">
            <h2 className="text-[15px] font-bold">{tr(title)}</h2>
            <div className={box}>
              {data[k].map((g) => (
                <Row key={g.id} g={g} />
              ))}
            </div>
          </section>
        ) : null
      )}
    </div>
  );
}
