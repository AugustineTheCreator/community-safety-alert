// Your groups, and a way to make one. There's no public list: people join with the link or QR code.
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, QrCode as QrIcon } from "lucide-react";
import { useAuth } from "../auth/authContext";
import { useAlerts } from "../lib/alertsContext";
import { useAppState } from "../state/appState";
import { myGroups } from "../lib/groups";
import { HowLink } from "../components/Explainer";
import GroupRow from "../components/GroupRow";
import PageHeader from "../components/shell/PageHeader";
import { ListSkeleton } from "../components/Skeleton";
import { tr } from "../i18n";

export default function GroupsPage() {
  const { user, ready, isGuest } = useAuth();
  const { openSignIn } = useAppState();
  const { watched } = useAlerts();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const uid = isGuest ? null : user?.uid || null;
  const areas = watched.map((w) => w.id).join();
  useEffect(() => {
    if (!ready) return;
    let off = false;
    myGroups(uid, watched)
      .then((d) => !off && setData(d))
      .catch(() => !off && setData({ made: [], joined: [] }));
    return () => {
      off = true;
    };
    // watched is a new list on every change; its ids say when it really changed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, uid, areas]);
  const add = () => (isGuest ? openSignIn("group", "/groups/new") : navigate("/groups/new"));
  const box = "bg-white border border-slate-200 rounded-[20px] overflow-hidden divide-y divide-slate-100";
  return (
    <div className="max-w-lg md:max-w-2xl lg:max-w-3xl mx-auto px-4 lg:px-8 pt-[calc(16px+env(safe-area-inset-top))] lg:pt-8 pb-10 space-y-4">
      <PageHeader title={tr("Groups")} subtitle={tr("For estates, schools, churches and markets")} />
      <section className="bg-blue-600 text-white rounded-[20px] p-4 space-y-3">
        <div className="flex gap-3">
          <QrIcon size={26} className="shrink-0" aria-hidden="true" />
          <p className="text-[15px] leading-snug">{tr("Get everyone in your place on the app at once. You get a link and a QR code to share or print. People join in one tap and get alerts for that area.")} <HowLink id="groups">{tr("How this works")}</HowLink></p>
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
                <GroupRow key={g.id} g={g} />
              ))}
            </div>
          </section>
        ) : null
      )}
    </div>
  );
}
