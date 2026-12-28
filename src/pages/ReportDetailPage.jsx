// One report: map, badges, "Is it still happening?", updates timeline, confirm and share.
import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { BadgeCheck, ChevronLeft, ChevronRight, Clock, Copy, ExternalLink, Flag, HeartHandshake, Loader2, Navigation, Newspaper, SearchX, Send, Share2, UserCheck, Users } from "lucide-react";
import { doc, onSnapshot, updateDoc } from "firebase/firestore";
import { Circle, MapContainer, Marker, TileLayer } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { db } from "../firebase";
import { useAuth } from "../auth/authContext";
import { useAppState } from "../state/appState";
import { getCategory, reportTitle, getStatus, hasValidCoords } from "../constants/categories";
import { confirmCount, flagCount, isOver, offersSafe, overCount, safeCount, setVote, watchMyVote } from "../lib/community";
import { placeLabel, timeAgo, timeAgoIn } from "../lib/format";
import { markerIconFor } from "../lib/mapIcons";
import { markMyReportOver } from "../lib/reports";
import { binOwnReport, isBinned, restoreReport } from "../lib/bin";
import { reporterLabel } from "../lib/submitReport";
import { RECORD_TEXT, approxLabel, approxRadiusKm, approxZoom, circleStyle, isNews, isRecord, kidnapTally, newsOutlets } from "../lib/news";
import { addUpdate, MAX_UPDATE, watchUpdates } from "../lib/updates";
import { copyLink, logShare, reportUrl, shareText } from "../lib/share";
import ShareSheet from "../components/ShareSheet";
import NewsExplainerSheet from "../components/NewsExplainer";
import EditReportModal from "../components/EditReportModal";
import ImSafeSheet from "../components/ImSafeSheet";
import SafeExplainerSheet from "../components/SafeExplainer";
import { SeverityPill } from "../components/ReportRow";
import ReporterBadge from "../components/ReporterBadge";
import { useReporterBadge } from "../lib/useReporterBadge";
import { useSuspension } from "../lib/useSuspension";
import { ConfirmDeleteButton, Message } from "../components/ui";
import { HowLink } from "../components/Explainer";
import { tr, trn } from "../i18n";
import { firstProblem } from "../lib/moderationRules";
import { happenedText } from "../lib/happened";
import AskCard from "../components/report/AskCard";
import { askable, closeBy } from "../lib/askRule";
import { askedIds } from "../lib/asked";
import { getSavedArea } from "../lib/area";
import { lastFix } from "../lib/geo";
import FollowCard from "../components/report/FollowCard";
import StillHeldPill from "../components/StillHeld";
import { stillHeld } from "../lib/heldRule";
import { isAutoVerified, proofText } from "../lib/proof";
import { ReportSkeleton } from "../components/Skeleton";

const STATUS_PILL = {
  verified: "bg-green-100 text-green-800",
  resolved: "bg-blue-100 text-blue-800",
  false: "bg-rose-100 text-rose-800",
};

function useMyVote(type, reportId, uid, enabled) {
  const [state, setState] = useState({ key: null, on: false });
  const key = `${type}-${reportId}-${uid}`;
  useEffect(() => {
    if (!enabled) return;
    return watchMyVote(type, reportId, uid, (on) => setState({ key, on }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);
  return enabled && state.key === key ? state.on : false;
}

function Timeline({ report, updates }) {
  const items = [...updates, { id: "created", text: report.quick ? "Reported (quick report)" : "Reported", kind: "created", createdAt: report.createdAt }];
  const dot = { reporter: "bg-blue-600", moderator: "bg-purple-600", status: "bg-green-600", news: "bg-indigo-600", created: "bg-slate-400" };
  const who = { reporter: "Reporter", moderator: "Moderator", status: "Moderator", news: "From the news", created: "" };
  return (
    <ol className="space-y-2.5">
      {items.map((u) => (
        <li key={u.id} className="flex gap-2.5">
          <span className={`h-2.5 w-2.5 rounded-full mt-1.5 shrink-0 ${dot[u.kind] || dot.created}`} aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-[13px] break-words">{u.uid === "auto-verify" && isAutoVerified(report) && /^Verified/.test(u.text) ? tr("Verified automatically: {0}", proofText(report)) : tr(u.text)}</p>
            <p className="text-xs text-slate-500">{[/^auto-/.test(u.uid || "") ? tr("Automatic") : who[u.kind], timeAgo(u.createdAt)].filter(Boolean).join(" · ")}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export default function ReportDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, isGuest, isStaff, isAdmin } = useAuth();
  const { openSignIn } = useAppState();
  const [report, setReport] = useState(null);
  const [state, setState] = useState("loading");
  const [updates, setUpdates] = useState([]);
  const [busy, setBusy] = useState(null);
  const [notice, setNotice] = useState(null);
  const [newUpdate, setNewUpdate] = useState("");
  const [editing, setEditing] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [newsInfo, setNewsInfo] = useState(false);
  const [safeOpen, setSafeOpen] = useState(false);
  const [safeHow, setSafeHow] = useState(false);
  const [params] = useSearchParams();
  const [answered, setAnswered] = useState(() => askedIds().includes(id));
  const [openedAt] = useState(() => Date.now());

  useEffect(
    () =>
      onSnapshot(
        doc(db, "incidents", id),
        (snap) => {
          if (snap.exists()) {
            setReport({ id: snap.id, ...snap.data({ serverTimestamps: "estimate" }) });
            setState("ready");
          } else setState("missing");
        },
        () => setState("missing"),
      ),
    [id],
  );
  useEffect(() => (state === "ready" ? watchUpdates(id, setUpdates) : undefined), [id, state]);

  const mine = Boolean(user && report && report.userId === user.uid);
  const canVote = Boolean(user && !isGuest && report && !mine);
  const confirmed = useMyVote("confirm", id, user?.uid, canVote);
  const saidOver = useMyVote("over", id, user?.uid, canVote);
  const saidUnseen = useMyVote("unseen", id, user?.uid, canVote);
  const flagged = useMyVote("flag", id, user?.uid, canVote);
  // "I'm safe" is open to guests too, and to the reporter.
  const markedSafe = useMyVote("safe", id, user?.uid, Boolean(user && report));
  const badge = useReporterBadge(report?.userId, report?.reporterKind === "member");
  const suspension = useSuspension(user?.uid);

  // A guest who signed in afterwards: their guest report now counts as a member's.
  useEffect(() => {
    if (mine && !isGuest && report?.reporterKind === "guest") {
      updateDoc(doc(db, "incidents", id), { reporterKind: "member" }).catch(() => {});
    }
  }, [mine, isGuest, report?.reporterKind, id]);

  if (state === "loading") return <ReportSkeleton />;
  // Joined to another report of the same incident (scripts/news/consolidate.js): old links open that one.
  if (state === "ready" && isBinned(report) && report.mergedInto && !isAdmin) return <Navigate to={`/report/${report.mergedInto}`} replace />;
  // Reports in the Bin are only shown to admins.
  if (state === "missing" || (isBinned(report) && !isAdmin))
    return (
      <div className="max-w-lg md:max-w-2xl mx-auto px-4 text-center py-16 space-y-3">
        <SearchX size={48} strokeWidth={1.75} className="mx-auto text-slate-400" aria-hidden="true" />
        <h1 className="text-xl font-bold">{tr("This report isn't available")}</h1>
        <p className="text-sm text-slate-600">{tr("It may have been removed or hidden by moderators.")}</p>
        <Link to="/reports" className="inline-flex h-11 px-5 rounded-xl bg-blue-600 text-white font-semibold items-center">
          {tr("See all reports")}
        </Link>
      </div>
    );

  const cat = getCategory(report.typeValue);
  const status = getStatus(report.status).value;
  const over = isOver(report);
  const tally = report.typeValue === "kidnapping" ? kidnapTally(report) : null;
  const coords = hasValidCoords(report.coords) ? report.coords : null;
  const url = reportUrl(id);
  const text = shareText(report);

  async function vote(type, on) {
    if (!user || isGuest) {
      openSignIn("confirm", `/report/${id}`);
      return;
    }
    if (suspension) {
      setNotice({ kind: "error", text: tr("Your account is suspended, so you can't confirm or flag reports right now.") });
      return;
    }
    setBusy(type);
    setNotice(null);
    try {
      await setVote(type, id, user.uid, on);
    } catch (err) {
      console.error(err);
      setNotice({ kind: "error", text: tr("Couldn't save that. Check your connection and try again.") });
    } finally {
      setBusy(null);
    }
  }

  async function markSafe(on) {
    if (!user) {
      setSafeOpen(true);
      return;
    }
    setBusy("safe");
    try {
      if (on !== markedSafe) await setVote("safe", id, user.uid, on);
    } catch (err) {
      console.warn("[safe]", err?.code || err);
    } finally {
      setBusy(null);
    }
    if (on) setSafeOpen(true);
  }

  async function postUpdate(e) {
    e.preventDefault();
    if (!newUpdate.trim()) return;
    const problem = firstProblem(newUpdate);
    if (problem) return setNotice({ kind: "error", text: tr(problem) });
    setBusy("update");
    try {
      await addUpdate(id, user, newUpdate, mine ? "reporter" : "moderator");
      setNewUpdate("");
    } catch (err) {
      console.error(err);
      setNotice({ kind: "error", text: tr("Couldn't add the update. Try again.") });
    } finally {
      setBusy(null);
    }
  }

  const back = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate("/"));
  const nConfirm = confirmCount(report);
  const nOver = overCount(report);
  const binned = isBinned(report);
  // "Can you see this?": from a notification or Home, or when they're close by.
  const asking = !mine && !answered && !confirmed && !flagged && !saidUnseen && askable(report, openedAt) && !over && (params.get("ask") === "1" || closeBy(report, lastFix()) || closeBy(report, getSavedArea()));

  return (
    // Desktop: the details on the left; the map and the main buttons stay in view on the right.
    <div className="max-w-lg md:max-w-2xl mx-auto pb-[calc(100px+env(safe-area-inset-bottom))] lg:max-w-page lg:px-8 lg:pt-8 lg:pb-12 lg:grid xl:grid-cols-[minmax(0,1fr)_400px] lg:gap-6 xl:gap-8 lg:items-start">
      <aside className="contents lg:block xl:col-start-2 xl:row-start-1 xl:sticky xl:top-6">
      <div className="relative isolate h-[200px] bg-slate-200 overflow-hidden lg:h-[300px] xl:h-[360px] lg:rounded-[22px] lg:border lg:border-slate-200">
        {coords ? (
          <MapContainer center={[coords.lat, coords.lng]} zoom={approxZoom(report)} zoomControl={false} scrollWheelZoom={false} dragging={false} className="h-full w-full">
            <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
            {approxRadiusKm(report) > 0 && <Circle center={[coords.lat, coords.lng]} radius={approxRadiusKm(report) * 1000} pathOptions={circleStyle(report)} interactive={false} />}
            <Marker position={[coords.lat, coords.lng]} icon={markerIconFor(report.typeValue, report.severity, { faded: over, calm: Boolean(stillHeld(report)) })} />
          </MapContainer>
        ) : (
          <div className="h-full flex items-center justify-center text-sm text-slate-500">{tr("No map point for this older report")}</div>
        )}
        <button
          type="button"
          onClick={back}
          aria-label={tr("Back")}
          className="absolute z-[500] left-4 top-[calc(16px+env(safe-area-inset-top))] h-10 w-10 rounded-full bg-white/90 flex items-center justify-center shadow lg:hidden"
        >
          <ChevronLeft size={20} aria-hidden="true" />
        </button>
        {coords && (
          <a
            href={`https://www.google.com/maps/dir/?api=1&destination=${coords.lat},${coords.lng}`}
            target="_blank"
            rel="noreferrer"
            className="absolute z-[500] right-4 bottom-3 h-[34px] px-3 rounded-full bg-white/95 text-[13px] font-semibold text-blue-700 flex items-center gap-1.5 shadow"
          >
            <Navigation size={15} aria-hidden="true" />
            {tr("Directions")}
          </a>
        )}
      </div>
      <div className="fixed-layer fixed inset-x-0 bottom-0 z-[800] mx-auto max-w-lg md:max-w-2xl glass border-x-0 sm:border-x border-b-0 sm:rounded-t-[22px] px-4 pt-3 pb-[calc(18px+env(safe-area-inset-bottom))] lg:static lg:max-w-none lg:mx-0 lg:mt-3 lg:transform-none lg:bg-white lg:border lg:rounded-[20px] lg:p-3">
        <div className={`max-w-lg md:max-w-2xl mx-auto grid gap-2.5 lg:max-w-none ${isRecord(report) ? "grid-cols-1" : "grid-cols-2"}`}>
          {isRecord(report) ? null : mine ? (
            <button
              type="button"
              onClick={async () => {
                if (await copyLink("", url)) {
                  logShare(user, "copy", id);
                  setNotice({ kind: "success", text: tr("Link copied.") });
                }
              }}
              className="h-[50px] rounded-2xl border border-slate-300 bg-white font-bold flex items-center justify-center gap-2"
            >
              <Copy size={18} aria-hidden="true" />
              {tr("Copy link")}
            </button>
          ) : (
            <button
              type="button"
              aria-pressed={confirmed}
              disabled={busy !== null}
              onClick={() => vote("confirm", !confirmed)}
              className={`h-[50px] rounded-2xl font-bold flex items-center justify-center gap-2 ${confirmed ? "bg-green-600 text-white" : "bg-blue-600 text-white"}`}
            >
              <UserCheck size={18} aria-hidden="true" />
              {confirmed ? tr("Confirmed") : tr("I can confirm")}
            </button>
          )}
          <button
            type="button"
            onClick={() => setSharing(true)}
            className={`h-[50px] rounded-2xl font-bold flex items-center justify-center gap-2 ${mine ? "bg-blue-600 text-white" : "bg-slate-900 text-white"}`}
          >
            <Share2 size={18} aria-hidden="true" />
            {tr("Share")}
          </button>
        </div>
      </div>
      </aside>
      <div className="px-4 pt-3.5 space-y-3 lg:px-0 lg:pt-0 xl:col-start-1 xl:row-start-1 min-w-0">
        <button type="button" onClick={back} className="hidden lg:inline-flex items-center gap-1 -ml-1 mb-1 text-sm font-semibold text-slate-600 hover:text-ink">
          <ChevronLeft size={18} aria-hidden="true" />
          {tr("Back")}
        </button>
        <div className="flex flex-wrap gap-1.5">
          <span className="h-[26px] px-2.5 rounded-full text-white text-xs font-semibold inline-flex items-center" style={{ background: cat.colorHex }}>
            {tr(reportTitle(report))}
          </span>
          {!isRecord(report) && <SeverityPill severity={report.severity} showLow size="md" />}
          <StillHeldPill report={report} size="md" />
          {stillHeld(report) && (
            <HowLink id="held" className="text-xs text-slate-500 self-center">
              {tr("What does this mean?")}
            </HowLink>
          )}
          {STATUS_PILL[status] && !(isRecord(report) && status === "resolved") && <span className={`h-[26px] px-2.5 rounded-full text-xs font-semibold inline-flex items-center ${STATUS_PILL[status]}`}>{tr(getStatus(status).label)}</span>}
          {over && !isRecord(report) && status !== "resolved" && status !== "false" && (
            <span className="h-[26px] px-2.5 rounded-full text-xs font-semibold inline-flex items-center bg-slate-200 text-slate-700">{tr("Probably over")}</span>
          )}
          {report.reporterKind === "guest" && status !== "verified" && <span className="h-[26px] px-2.5 rounded-full text-xs font-semibold inline-flex items-center bg-amber-100 text-amber-800">{tr("Unverified guest")}</span>}
          {isNews(report) && <span className="h-[26px] px-2.5 rounded-full text-xs font-semibold inline-flex items-center bg-indigo-100 text-indigo-800">{tr("From the news")}</span>}
          {isRecord(report) && <span className="h-[26px] px-2.5 rounded-full text-xs font-semibold inline-flex items-center bg-slate-800 text-white">{tr("Past incident · on record")}</span>}
          {!isNews(report) && report.newsLinks?.length > 0 && (
            <span className="h-[26px] px-2.5 rounded-full text-xs font-semibold inline-flex items-center bg-indigo-100 text-indigo-800">{tr("Also in the news")}</span>
          )}
          {report.hidden && !binned && <span className="h-[26px] px-2.5 rounded-full text-xs font-semibold inline-flex items-center bg-yellow-100 text-yellow-800">{report.hiddenBy === "auto" ? tr("Hidden automatically") : tr("Hidden by moderators")}</span>}
        </div>
        <div>
          <h1 className="text-[19px] lg:text-[26px] font-bold leading-snug break-words">{report.description}</h1>
          <p className="mt-1.5 text-[13px] text-slate-600">{tr("{0} · {1} · by {2}", placeLabel(report), isRecord(report) ? tr("In the news {0}", timeAgoIn(report.createdAt)) : timeAgo(report.createdAt), mine ? tr("you") : reporterLabel(report))}</p>
          {happenedText(report) && (
            <p className="mt-1 text-[13px] font-semibold text-slate-700 flex items-center gap-1.5">
              <Clock size={14} aria-hidden="true" />
              {tr("Happened {0}", happenedText(report))}
            </p>
          )}
          {report.source?.officials?.length > 0 && <p className="mt-1 text-[13px] text-slate-600">{tr("Officials quoted in the news: {0}", report.source.officials.join(", "))}</p>}
          {isNews(report) && !happenedText(report) && <p className="mt-1 text-[13px] text-slate-500">{tr("The news didn't say what time it happened.")}</p>}
          {report.mergedInto && isBinned(report) && (
            <Link to={`/report/${report.mergedInto}`} className="mt-1 inline-block text-[13px] font-semibold text-blue-700 underline">
              {tr("Joined to another report of the same incident. Open it")}
            </Link>
          )}
          {report.location && report.location !== report.locationName && <p className="text-xs text-slate-500 mt-0.5 break-words">{report.location}</p>}
          {approxLabel(report) && <p className="text-xs text-slate-500 mt-0.5">{tr("Approximate area: {0} · {1}", approxLabel(report), <HowLink id="approx">{tr("Why?")}</HowLink>)}</p>}
          {status === "verified" && (
            <p className="mt-1.5 text-[13px] font-semibold text-green-800 flex items-start gap-1.5">
              <BadgeCheck size={15} className="shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                {isAutoVerified(report) ? tr("Verified: {0}", proofText(report)) : tr("Verified: checked by moderators")}{" "}
                <HowLink id="verified" className="text-xs text-slate-500">
                  {tr("How?")}
                </HowLink>
              </span>
            </p>
          )}
          {badge && (
            <div className="mt-2 flex items-center gap-2">
              <ReporterBadge badge={badge} />
              <HowLink id="badges" className="text-xs text-slate-500">
                {tr("What's this?")}
              </HowLink>
            </div>
          )}
        </div>
        {notice && (
          <Message kind={notice.kind} onClose={() => setNotice(null)}>
            {tr(notice.text)}
          </Message>
        )}
        {tally && (
          <div className="bg-white border border-slate-200 rounded-[18px] p-3.5" aria-label={tr("Kidnapping count")}>
            <p className="text-sm font-semibold mb-2">{tr("Where things stand")}</p>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-rose-50 py-2">
                <p className="text-xl font-bold tabular-nums text-rose-800">{tally.taken || "–"}</p>
                <p className="text-[11px] text-rose-800/80">{tr("abducted")}</p>
              </div>
              <div className="rounded-xl bg-green-50 py-2">
                <p className="text-xl font-bold tabular-nums text-green-800">{tally.back}</p>
                <p className="text-[11px] text-green-800/80">{tally.rescued >= tally.released + tally.escaped ? tr("rescued") : tally.released ? tr("released") : tr("escaped")}</p>
              </div>
              <div className={`rounded-xl py-2 ${tally.held ? "bg-amber-50" : "bg-slate-50"}`}>
                <p className={`text-xl font-bold tabular-nums ${tally.held ? "text-amber-800" : "text-slate-700"}`}>{tally.held ?? "?"}</p>
                <p className={`text-[11px] ${tally.held ? "text-amber-800/80" : "text-slate-500"}`}>{tr("still held")}</p>
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              {tally.held === null
                ? tr("The news hasn't said how many were taken.")
                : tally.held
                  ? tr("Numbers from the news, updated as new stories come in.")
                  : tr("Everyone taken is accounted for, according to the news.")}
              {tally.killed ? tr(" {0} killed.", tally.killed) : ""}
            </p>
          </div>
        )}
        {isNews(report) && (
          <div className="bg-indigo-50 border border-indigo-100 rounded-[18px] p-3.5 space-y-2">
            <p className="text-sm font-semibold text-indigo-900 flex items-center gap-1.5">
              <Newspaper size={16} aria-hidden="true" />
              {tr("From the news")}
            </p>
            <p className="text-[13px] text-indigo-900/80">
              {tr(
                "{0}The place and details come from the story and may not be exact.",
                isRecord(report)
                  ? tr("Kept on record for reference and statistics, not as a live alert. {0} ", tr(RECORD_TEXT[report.source.record.phase] || RECORD_TEXT.live))
                  : tr("The app found this in news reports and posted it automatically. "),
              )}{" "}
              <button type="button" onClick={() => setNewsInfo(true)} className="font-semibold text-indigo-700 underline underline-offset-2">
                {tr("How does this work?")}
              </button>
            </p>
            {report.source?.early && (
              <p className="text-[13px] font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">{tr("Not confirmed yet. Only one source so far, and its full story couldn't be checked.")}</p>
            )}
            <ul className="space-y-1.5">
              {newsOutlets(report).map((o) => (
                <li key={o.url}>
                  <a href={o.url} target="_blank" rel="noreferrer" className="flex items-start gap-2 bg-white rounded-xl border border-indigo-100 px-3 py-2">
                    <span className="flex-1 min-w-0">
                      <span className="block text-xs font-semibold text-indigo-700">{o.name}</span>
                      <span className="block text-[13px] text-slate-800 line-clamp-2">{o.headline}</span>
                    </span>
                    <ExternalLink size={15} className="shrink-0 mt-0.5 text-indigo-500" aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
        {asking && (
          <AskCard
            report={report}
            user={user}
            onSignIn={() => openSignIn("confirm", `/report/${id}?ask=1`)}
            onDone={(text) => {
              setAnswered(true);
              if (text) setNotice({ kind: "success", text });
            }}
          />
        )}
        {!isNews(report) && report.newsLinks?.length > 0 && (
          <div className="bg-indigo-50 border border-indigo-100 rounded-[18px] p-3.5 space-y-2">
            <p className="text-sm font-semibold text-indigo-900 flex items-center gap-1.5">
              <Newspaper size={16} aria-hidden="true" />
              {tr("Also in the news")}
            </p>
            <p className="text-[13px] text-indigo-900/80">{tr("News outlets reported something like this nearby, around the same time. It may be the same incident.")}</p>
            <ul className="space-y-1.5">
              {report.newsLinks.map((l) => (
                <li key={l.id} className="bg-white rounded-xl border border-indigo-100 px-3 py-2 flex items-start gap-2">
                  <span className="flex-1 min-w-0">
                    <span className="block text-xs font-semibold text-indigo-700">{l.outlet}</span>
                    {l.headline && <span className="block text-[13px] text-slate-800 line-clamp-2">{l.headline}</span>}
                    <Link to={`/report/${l.id}`} className="text-xs font-semibold text-indigo-700">
                      {tr("See the news report")}
                    </Link>
                  </span>
                  {l.url && (
                    <a href={l.url} target="_blank" rel="noreferrer" aria-label={tr("Read on {0}", l.outlet)} className="shrink-0 mt-0.5 text-indigo-500">
                      <ExternalLink size={15} aria-hidden="true" />
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
        {isNews(report) && report.peopleLinks?.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-[18px] p-3.5 space-y-2">
            <p className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
              <Users size={16} aria-hidden="true" />
              {tr("People nearby reported this too")}
            </p>
            <ul className="space-y-1.5">
              {report.peopleLinks.map((id, i) => (
                <li key={id}>
                  <Link to={`/report/${id}`} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2 text-[13px] font-semibold text-slate-800">
                    {tr("Report {0} from someone nearby", i + 1)}
                    <ChevronRight size={16} className="text-slate-400" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        {binned && (
          <div className="bg-orange-50 border border-orange-200 rounded-[18px] p-3.5 space-y-2">
            <p className="text-sm text-orange-900">
              {tr(
                "{0} · deleted by {1} {2}. Only admins can see it.{3}",
                <b>{tr("In the Bin")}</b>,
                report.binnedByRole === "reporter" ? tr("the reporter") : tr("an admin"),
                timeAgo(report.binnedAt),
                report.binReason ? tr(" Reason: {0}", report.binReason) : "",
              )}
            </p>
            <button
              type="button"
              disabled={busy === "restore"}
              onClick={async () => {
                setBusy("restore");
                try {
                  await restoreReport(user, report);
                  setNotice({ kind: "success", text: tr("Report restored.") });
                } catch (err) {
                  console.error(err);
                  setNotice({ kind: "error", text: tr("Couldn't restore. Try again.") });
                } finally {
                  setBusy(null);
                }
              }}
              className="h-9 px-3 rounded-xl bg-white border border-orange-300 text-sm font-semibold text-orange-900"
            >
              {tr("Restore")}
            </button>
          </div>
        )}
        {mine && !binned && report.hidden && report.hiddenBy === "auto" && (
          <div role="status" className="bg-amber-50 border border-amber-200 rounded-[18px] p-3.5 text-sm text-amber-900">
            {tr("Your report was hidden automatically because it breaks the reporting rules (for example a phone number, a link, an insult or naming a suspect). Tap Edit to fix it: it will be checked again within about 30 minutes.")}
          </div>
        )}
        {mine && !binned && (
          <div className="bg-blue-50 border border-blue-100 rounded-[18px] p-3.5 space-y-2.5">
            <p className="text-sm font-semibold text-blue-900">{tr("This is your report")}</p>
            <div className="flex flex-wrap gap-2">
              {!report.endedAt && status !== "resolved" && (
                <button
                  type="button"
                  disabled={busy === "end"}
                  onClick={async () => {
                    setBusy("end");
                    try {
                      await markMyReportOver(id);
                      await addUpdate(id, user, "The reporter says it's over", "reporter");
                    } catch (err) {
                      console.error(err);
                      setNotice({ kind: "error", text: tr("Couldn't update. Try again.") });
                    } finally {
                      setBusy(null);
                    }
                  }}
                  className="h-9 px-3 rounded-xl bg-blue-600 text-white text-sm font-semibold"
                >
                  {tr("It's over now")}
                </button>
              )}
              <button type="button" onClick={() => setEditing(true)} className="h-9 px-3 rounded-xl border border-slate-300 bg-white text-sm font-semibold">
                {tr("Edit")}
              </button>
              <ConfirmDeleteButton
                onConfirm={async () => {
                  await binOwnReport(user, report);
                  navigate("/account", { replace: true });
                }}
              />
            </div>
          </div>
        )}
        {!binned && !report.hidden && !["resolved", "false"].includes(status) && <FollowCard report={{ ...report, id }} user={user} mine={mine} confirmed={confirmed} onError={(t) => setNotice({ kind: "error", text: t })} />}
        {offersSafe(report) && (
          <div className="bg-green-50 border border-green-200 rounded-[18px] px-3.5 py-3 flex items-center gap-3">
            <span className="h-10 w-10 shrink-0 rounded-xl bg-green-600 text-white flex items-center justify-center">
              <HeartHandshake size={20} aria-hidden="true" />
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-green-900">{markedSafe ? tr("You're marked safe") : tr("Near this? Tell your people you're okay")}</p>
              <p className="text-xs text-green-800/80">
                {safeCount(report) > 0
                  ? trn(safeCount(report), "{0} person nearby is safe", "{0} people nearby are safe")
                  : tr("Be the first to say you're safe")}
                {" · "}
                <button type="button" onClick={() => setSafeHow(true)} className="font-semibold underline underline-offset-2">
                  {tr("How it works")}
                </button>
              </p>
            </div>
            <button
              type="button"
              disabled={busy === "safe"}
              onClick={() => (markedSafe ? setSafeOpen(true) : markSafe(true))}
              className="h-10 px-4 shrink-0 rounded-xl bg-green-600 text-white text-sm font-semibold disabled:opacity-60"
            >
              {markedSafe ? tr("Tell people") : tr("I'm safe")}
            </button>
          </div>
        )}
        {!mine && !over && (
          <div className="bg-white border border-slate-200 rounded-[18px] px-3.5 py-3 space-y-2.5">
            <p className="text-sm font-semibold">{tr("Is it still happening?")}</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                aria-pressed={confirmed}
                disabled={busy !== null}
                onClick={() => vote("confirm", !confirmed)}
                className={`h-11 rounded-xl border text-sm font-semibold ${confirmed ? "bg-blue-600 border-blue-600 text-white" : "bg-blue-50 border-blue-200 text-blue-700"}`}
              >
                {confirmed ? tr("You said yes") : tr("Yes, still there")}
              </button>
              <button
                type="button"
                aria-pressed={saidOver}
                disabled={busy !== null}
                onClick={() => vote("over", !saidOver)}
                className={`h-11 rounded-xl border text-sm font-semibold ${saidOver ? "bg-slate-700 border-slate-700 text-white" : "bg-white border-slate-200 text-slate-700"}`}
              >
                {saidOver ? tr("You said it's over") : tr("It's over")}
              </button>
            </div>
            <p className="text-xs text-slate-500">
              {nConfirm > 0 ? trn(nConfirm, "{0} person confirmed", "{0} people confirmed") : tr("No one has confirmed yet")}
              {nOver > 0 ? tr(" · {0} said it's over", nOver) : ""} · <HowLink id="buttons">{tr("What do these do?")}</HowLink>
            </p>
          </div>
        )}
        {(mine || over) && (nConfirm > 0 || nOver > 0) && <p className="text-[13px] text-slate-600">{tr("{0} confirmed · {1} said it's over", nConfirm, nOver)}</p>}
        <div className="bg-white border border-slate-200 rounded-[18px] px-3.5 py-3">
          <p className="text-sm font-semibold mb-2.5">{tr("Updates")}</p>
          <Timeline report={report} updates={updates} />
          {(mine && !isGuest && !suspension) || isStaff ? (
            <form onSubmit={postUpdate} className="mt-3 flex gap-2">
              <label htmlFor="new-update" className="sr-only">
                {tr("Add an update")}
              </label>
              <input
                id="new-update"
                value={newUpdate}
                maxLength={MAX_UPDATE}
                onChange={(e) => setNewUpdate(e.target.value)}
                placeholder={mine ? tr("Add an update, e.g. road cleared") : tr("Moderator update")}
                className="flex-1 min-w-0 h-11 rounded-xl border border-slate-300 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="submit"
                disabled={!newUpdate.trim() || busy === "update"}
                aria-label={tr("Post update")}
                className="h-11 w-11 shrink-0 rounded-xl bg-blue-600 text-white flex items-center justify-center disabled:opacity-50"
              >
                {busy === "update" ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Send size={18} aria-hidden="true" />}
              </button>
            </form>
          ) : null}
        </div>
        {!mine && (
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => vote("flag", !flagged)}
            className={`w-full flex items-center justify-center gap-1.5 py-2 text-[13px] font-semibold ${flagged ? "text-rose-700" : "text-slate-500"}`}
          >
            <Flag size={15} aria-hidden="true" />
            {flagged ? tr("You flagged this as false · undo") : tr("This seems false")}
            {flagCount(report) > 0 && !flagged && ` (${flagCount(report)})`}
          </button>
        )}
      </div>
      {newsInfo && <NewsExplainerSheet onClose={() => setNewsInfo(false)} />}
      {safeHow && <SafeExplainerSheet onClose={() => setSafeHow(false)} />}
      {safeOpen && <ImSafeSheet report={{ ...report, id }} counted={user && markedSafe ? true : null} onUndo={() => markSafe(false)} onClose={() => setSafeOpen(false)} />}
      {sharing && <ShareSheet report={report} text={text} url={url} title={mine ? tr("Share your report") : tr("Warn people about this")} onClose={() => setSharing(false)} />}
      {editing && <EditReportModal report={report} onClose={() => setEditing(false)} onSaved={() => setNotice({ kind: "success", text: tr("Report updated.") })} />}
    </div>
  );
}
