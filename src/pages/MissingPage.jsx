// Everyone missing now, the nearest first, and your own posts.
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, UserRoundSearch } from "lucide-react";
import { useAuth } from "../auth/authContext";
import { useAppState } from "../state/appState";
import { listMissing, myMissing } from "../lib/missing";
import { kmApart } from "../lib/missingRule";
import { HowLink } from "../components/Explainer";
import MissingRow from "../components/MissingRow";
import PageHeader from "../components/shell/PageHeader";
import { ListSkeleton } from "../components/Skeleton";
import { Message } from "../components/ui";
import { tr } from "../i18n";

const STATE = { waiting: "Waiting for approval", refused: "Not approved", open: "Live", found: "Found" };

export default function MissingPage() {
  const { user, isGuest } = useAuth();
  const { area, openSignIn } = useAppState();
  const navigate = useNavigate();
  const [list, setList] = useState(null);
  const [mine, setMine] = useState([]);
  const [error, setError] = useState(false);
  useEffect(() => {
    let off = false;
    listMissing()
      .then((l) => !off && setList(l))
      .catch(() => !off && (setError(true), setList([])));
    return () => {
      off = true;
    };
  }, []);
  const uid = isGuest ? null : user?.uid;
  useEffect(() => {
    if (!uid) return;
    let off = false;
    myMissing(uid)
      .then((l) => !off && setMine(l))
      .catch(() => {});
    return () => {
      off = true;
    };
  }, [uid]);
  const sorted = useMemo(() => {
    const far = (m) => (area && m.coords ? kmApart(area, m.coords) : 0);
    return [...(list || [])].sort((a, b) => (a.status === "found") - (b.status === "found") || far(a) - far(b));
  }, [list, area]);
  const add = () => (isGuest ? openSignIn("missing", "/missing/new") : navigate("/missing/new"));
  const box = "bg-white border border-slate-200 rounded-[20px] overflow-hidden divide-y divide-slate-100";
  return (
    <div className="max-w-lg md:max-w-2xl lg:max-w-page mx-auto px-4 lg:px-8 pt-[calc(16px+env(safe-area-inset-top))] lg:pt-8 pb-10 space-y-4">
      <PageHeader title={tr("Missing persons")} subtitle={tr("Look at the faces. You may have seen someone.")} />
      <button type="button" onClick={add} className="w-full sm:w-auto h-12 px-5 rounded-2xl bg-red-600 text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2 hover:bg-red-700">
        <Plus size={18} aria-hidden="true" />
        {tr("Post a missing person")}
      </button>
      <p className="text-[13px] text-slate-600">
        {tr("Every post is checked before it shows here.")} <HowLink id="missing">{tr("How this works")}</HowLink>
      </p>
      {error && <Message kind="error">{tr("This can't be loaded right now. Check your connection.")}</Message>}
      {mine.length > 0 && (
        <section aria-labelledby="mine-title" className="space-y-2">
          <h2 id="mine-title" className="text-[15px] font-bold">
            {tr("Your posts")}
          </h2>
          <div className={box}>
            {mine.map((m) => (
              <MissingRow key={m.id} m={m} badge={<span className={`mt-0.5 block text-xs font-semibold ${m.status === "waiting" ? "text-amber-700" : m.status === "refused" ? "text-rose-700" : "text-green-700"}`}>{tr(STATE[m.status] || "")}</span>} />
            ))}
          </div>
        </section>
      )}
      {list === null && <ListSkeleton rows={3} text={tr("Loading…")} />}
      {list !== null && !error && !sorted.length && (
        <div className="bg-white border border-slate-200 rounded-[20px] p-6 text-center">
          <UserRoundSearch size={32} className="mx-auto mb-2 text-slate-400" aria-hidden="true" />
          <p className="font-semibold">{tr("Nobody is posted as missing")}</p>
          <p className="mt-1 text-sm text-slate-600">{tr("If someone you know is missing, tell the police straight away, then post them here.")}</p>
        </div>
      )}
      {sorted.length > 0 && (
        <div className={`${box} lg:grid lg:grid-cols-2 lg:divide-y-0`}>
          {sorted.map((m) => (
            <MissingRow key={m.id} m={m} />
          ))}
        </div>
      )}
    </div>
  );
}
