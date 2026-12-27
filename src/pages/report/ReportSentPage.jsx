import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { Check, Share2 } from "lucide-react";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../../firebase";
import { useAuth } from "../../auth/authContext";
import { useAppState } from "../../state/appState";
import { reportUrl, shareText } from "../../lib/share";
import ShareSheet from "../../components/ShareSheet";
import { tr } from "../../i18n";

const NEXT = ["People nearby can confirm it or say it's over.", "Moderators review it and mark it verified or resolved.", "You'll see updates in Alerts. Add one yourself if things change."];

export default function ReportSentPage() {
  const { id } = useParams();
  const { state } = useLocation();
  const { isGuest } = useAuth();
  const { openSignIn } = useAppState();
  const [report, setReport] = useState(null);
  const [sharing, setSharing] = useState(false);
  const guest = state?.guest ?? isGuest;

  useEffect(() => {
    getDoc(doc(db, "incidents", id))
      .then((snap) => snap.exists() && setReport({ id: snap.id, ...snap.data() }))
      .catch(() => {});
  }, [id]);

  const place = state?.place || report?.locationName;
  const text = report ? shareText(report) : "Safety alert near you:";

  return (
    <div className="max-w-lg md:max-w-2xl mx-auto px-4 pt-[calc(48px+env(safe-area-inset-top))] pb-[calc(190px+env(safe-area-inset-bottom))]">
      <div className="text-center flex flex-col items-center gap-2.5">
        <span className="h-[76px] w-[76px] rounded-full bg-green-100 text-green-700 flex items-center justify-center">
          <Check size={38} strokeWidth={2.5} aria-hidden="true" />
        </span>
        <h1 className="mt-1.5 text-2xl font-bold">{tr("Report sent")}</h1>
        <p className="text-[15px] text-slate-600 leading-relaxed">{tr("People {0} can see it now. Thank you for keeping your community safe.", place ? tr("near {0}", place) : tr("nearby"))}</p>
      </div>
      <div className="mt-5 space-y-3">
        {guest && (
          <div className="bg-white border-2 border-blue-600 rounded-[20px] p-4 space-y-2.5">
            <p className="text-[15px] font-bold">{tr("Back up your report")}</p>
            <p className="text-[13px] text-slate-600 leading-relaxed">
              {tr("It was sent as an {0}. Sign in so people trust it more, and so you can update it. Your report stays yours.", <b>{tr("unverified guest")}</b>)}
            </p>
            <button type="button" onClick={() => openSignIn("account", `/report/${id}`)} className="w-full h-12 rounded-[14px] bg-blue-600 text-white font-semibold">
              {tr("Sign in / Sign up")}
            </button>
          </div>
        )}
        <div className="bg-white border border-slate-200 rounded-[20px] p-4">
          <p className="text-sm font-bold mb-2.5">{tr("What happens next")}</p>
          <ol className="space-y-2.5">
            {NEXT.map((t, i) => (
              <li key={t} className="flex gap-2.5 text-[13px] text-slate-700 leading-snug">
                <span className="h-[22px] w-[22px] shrink-0 rounded-full bg-blue-100 text-blue-700 text-xs font-bold flex items-center justify-center">{i + 1}</span>
                {t}
              </li>
            ))}
          </ol>
        </div>
      </div>
      <div className="fixed-layer fixed inset-x-0 lg:left-[264px] bottom-0 z-[800] px-4 pb-[calc(22px+env(safe-area-inset-bottom))] pt-3 bg-canvas">
        <div className="max-w-lg md:max-w-2xl mx-auto space-y-2.5">
          <button type="button" onClick={() => setSharing(true)} className="w-full h-[54px] rounded-2xl bg-blue-600 text-white text-base font-bold flex items-center justify-center gap-2">
            <Share2 size={20} aria-hidden="true" />
            {tr("Share to warn people")}
          </button>
          <div className="grid grid-cols-2 gap-2.5">
            <Link to={`/report/${id}`} replace className="h-[50px] rounded-2xl border border-slate-300 bg-white font-semibold flex items-center justify-center">
              {tr("View report")}
            </Link>
            <Link to="/" replace className="h-[50px] rounded-2xl border border-slate-300 bg-white font-semibold flex items-center justify-center">
              {tr("Done")}
            </Link>
          </div>
        </div>
      </div>
      {sharing && <ShareSheet report={report ? { ...report, id } : null} text={text} url={reportUrl(id)} title={tr("Warn people nearby")} onClose={() => setSharing(false)} />}
    </div>
  );
}
