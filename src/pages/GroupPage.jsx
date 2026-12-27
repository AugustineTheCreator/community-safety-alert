// One group: join in one tap, what's happening around it, and the link and QR code to invite others.
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { BellRing, Check, ImageDown, Loader2, MapPin, Share2, UsersRound } from "lucide-react";
import { useAuth } from "../auth/authContext";
import { useAlerts } from "../lib/alertsContext";
import { areaId, groupArea, groupPoster, groupUrl, isMemberOf, joinGroup, joinedIds, kindLabel, leaveGroup, removeGroup, watchGroup, withGroup } from "../lib/groups";
import { groupIcon } from "../lib/groupIcons";
import { inArea } from "../lib/area";
import { isOver } from "../lib/community";
import { pushStatus } from "../lib/push";
import { nativeShare, shareOrCopy } from "../lib/share";
import { useVisibleReports } from "../lib/useVisibleReports";
import { weekNumbers } from "../lib/weekRule";
import { HowLink } from "../components/Explainer";
import QrCode from "../components/QrCode";
import { ReportList } from "../components/ReportRow";
import PageHeader from "../components/shell/PageHeader";
import { PageSkeleton } from "../components/Skeleton";
import { ConfirmDeleteButton, Message } from "../components/ui";
import { tr, trn } from "../i18n";

const btn = "h-12 rounded-2xl text-[15px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60";
const card = "bg-white border border-slate-200 rounded-[20px] p-4";

function Around({ g }) {
  const { reports, status } = useVisibleReports(14);
  const [now] = useState(() => Date.now());
  const near = useMemo(() => reports.filter((r) => inArea(r, groupArea(g))), [reports, g]);
  const n = useMemo(() => weekNumbers(near, now), [near, now]);
  if (status !== "ready") return null;
  const live = near.filter((r) => !isOver(r) && now - (r.createdAt?.toMillis?.() || now) < 7 * 864e5).slice(0, 5);
  return (
    <section aria-labelledby="around-title" className="space-y-2.5">
      <div>
        <h2 id="around-title" className="text-base font-bold">
          {tr("Around here this week")}
        </h2>
        <p className="text-[13px] text-slate-600">
          {n.total ? trn(n.total, "{0} report", "{0} reports") : tr("No reports")}
          {n.urgent ? tr(" · {0} urgent", n.urgent) : ""}
        </p>
      </div>
      {live.length > 0 && <ReportList reports={live} area={groupArea(g)} />}
    </section>
  );
}

export default function GroupPage() {
  const { id } = useParams();
  const { user, ready, isAdmin } = useAuth();
  const { watched, setWatched } = useAlerts();
  const navigate = useNavigate();
  const [g, setG] = useState(undefined);
  const [joined, setJoined] = useState(() => joinedIds().includes(id));
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState(null);
  const uid = user?.uid;
  useEffect(() => {
    if (!ready) return;
    return watchGroup(id, setG, () => setG(null));
  }, [id, ready, uid]);
  // Joined on another phone with the same account.
  useEffect(() => {
    if (!uid || joinedIds().includes(id)) return;
    let off = false;
    isMemberOf(id, uid)
      .then((yes) => !off && yes && setJoined(true))
      .catch(() => {});
    return () => {
      off = true;
    };
  }, [id, uid]);

  if (g === undefined) return <PageSkeleton />;
  const shell = "max-w-lg md:max-w-2xl lg:max-w-4xl mx-auto px-4 lg:px-8 pt-[calc(16px+env(safe-area-inset-top))] lg:pt-8 pb-12 space-y-4";
  if (!g)
    return (
      <div className={shell}>
        <PageHeader title={tr("Groups")} back="/" />
        <div className={`${card} text-center`}>
          <p className="font-semibold">{tr("This group isn't here")}</p>
          <p className="mt-1 text-sm text-slate-600">{tr("It may have been closed, or it's still waiting for approval.")}</p>
          <Link to="/" className="mt-3 inline-block text-sm font-semibold text-blue-700">
            {tr("See what's happening near you")}
          </Link>
        </div>
      </div>
    );

  const own = uid === g.uid;
  const live = g.status === "open";
  const watching = watched.some((w) => w.id === areaId(g));
  const Icon = groupIcon(g.kind);
  const url = groupUrl(g.id);
  const act = async (kind, fn) => {
    setBusy(kind);
    setNote(null);
    try {
      await fn();
    } catch (err) {
      console.error(err);
      setNote({ kind: "error", text: tr("That didn't work. Check your connection and try again.") });
    } finally {
      setBusy("");
    }
  };
  const addArea = () => {
    const next = withGroup(watched, g);
    if (next) setWatched(next);
    else setNote({ kind: "info", text: tr("You already watch 4 areas. Remove one in Alerts, then come back and add this one.") });
  };
  const join = () =>
    act("join", async () => {
      await joinGroup(g, user);
      setJoined(true);
      addArea();
    });
  const leave = () =>
    act("leave", async () => {
      await leaveGroup(g, user);
      setJoined(false);
      setWatched(watched.filter((w) => w.id !== areaId(g)));
    });
  const message = tr("Join {0} on Community Safety Alert. You'll get alerts when something happens around us: fires, robberies, accidents, kidnappings. It's free, and you join in one tap 👇", g.name);
  const share = () =>
    act("share", async () => {
      if ((await shareOrCopy(message, url)) === "copied") setNote({ kind: "success", text: tr("Copied. Paste it anywhere.") });
    });
  const poster = () =>
    act("poster", async () => {
      const blob = await groupPoster(g, { url, what: tr("Get safety alerts for our area"), scan: tr("Scan to join"), how: tr("Open your phone's camera, point it here and tap the link. It's free.") });
      const file = new File([blob], "join-our-group.png", { type: "image/png" });
      if ((await nativeShare({ text: message, url, files: [file] })) !== "unavailable") return;
      const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "join-our-group.png" });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    });

  return (
    <div className={shell}>
      <PageHeader title={tr("Group")} back={joined || own ? "/groups" : "/"} />
      {g.status === "waiting" && <Message kind="info">{tr("Waiting for approval. Only you and our admin can see this. We'll notify you when it's live.")}</Message>}
      {g.status === "refused" && <Message kind="error">{g.why ? tr("This group wasn't approved: {0}", g.why) : tr("This group wasn't approved.")}</Message>}
      {note && (
        <Message kind={note.kind} onClose={() => setNote(null)}>
          {note.text}
        </Message>
      )}
      <div className="space-y-4 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-6 lg:items-start">
        <div className="space-y-4">
          <section className={`${card} space-y-4`}>
            <div className="flex items-center gap-3">
              <span className="h-14 w-14 shrink-0 rounded-2xl bg-blue-600 text-white flex items-center justify-center">
                <Icon size={27} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="text-xl font-bold leading-tight break-words">{g.name}</h2>
                <p className="text-[13px] text-slate-600">{tr(kindLabel(g.kind))}</p>
              </div>
            </div>
            <p className="flex gap-2 text-sm">
              <MapPin size={18} className="shrink-0 text-blue-600" aria-hidden="true" />
              {tr("{0}, and {1} km around it", g.place, g.radiusKm)}
            </p>
            <p className="flex gap-2 text-sm">
              <UsersRound size={18} className="shrink-0 text-blue-600" aria-hidden="true" />
              {trn(g.members || 0, "{0} person joined", "{0} people joined")}
            </p>
            {live && !joined && (
              <>
                <button type="button" onClick={join} disabled={!!busy || !user} className={`${btn} w-full bg-blue-600 text-white`}>
                  {busy === "join" && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}
                  {tr("Join")}
                </button>
                <p className="text-[13px] text-slate-600">{tr("You'll see what happens in this area in Alerts. The group never sees your name or number.")} <HowLink id="groups">{tr("How this works")}</HowLink></p>
              </>
            )}
            {live && joined && (
              <div className="space-y-2.5">
                <p className="flex items-center gap-2 text-sm font-semibold text-green-700">
                  <Check size={18} aria-hidden="true" />
                  {watching ? tr("You've joined. This area is in your alerts.") : tr("You've joined.")}
                </p>
                {!watching && (
                  <button type="button" onClick={addArea} className={`${btn} w-full border border-slate-300`}>
                    {tr("Add this area to my alerts")}
                  </button>
                )}
                {watching && pushStatus() !== "on" && (
                  <Link to="/alerts?settings" className={`${btn} w-full bg-blue-600 text-white`}>
                    <BellRing size={18} aria-hidden="true" />
                    {tr("Turn on notifications")}
                  </Link>
                )}
                <button type="button" onClick={leave} disabled={!!busy} className="text-[13px] font-semibold text-slate-600 underline underline-offset-2">
                  {tr("Leave the group")}
                </button>
              </div>
            )}
          </section>
          {live && <Around g={g} />}
        </div>
        {live && (joined || own || isAdmin) && (
          <section aria-labelledby="invite-title" className={`${card} space-y-3 text-center`}>
            <h2 id="invite-title" className="text-base font-bold">
              {tr("Invite others")}
            </h2>
            <QrCode text={url} label={tr("QR code to join {0}", g.name)} className="mx-auto w-56 h-56 border border-slate-200 rounded-2xl" />
            <p className="text-[13px] text-slate-600">{tr("Let people scan this from your phone, or print the poster for the gate, notice board or bulletin.")}</p>
            <div className="grid grid-cols-2 gap-2.5">
              <button type="button" onClick={share} disabled={!!busy} className={`${btn} bg-blue-600 text-white`}>
                <Share2 size={17} aria-hidden="true" />
                {tr("Share link")}
              </button>
              <button type="button" onClick={poster} disabled={!!busy} className={`${btn} border border-slate-300 bg-white`}>
                {busy === "poster" ? <Loader2 size={17} className="animate-spin" aria-hidden="true" /> : <ImageDown size={17} aria-hidden="true" />}
                {tr("Poster")}
              </button>
            </div>
          </section>
        )}
      </div>
      {(own || isAdmin) && (
        <div className="text-center">
          <ConfirmDeleteButton label={tr("Close this group")} confirmLabel={tr("Yes, close it")} busyLabel={tr("Deleting…")} onConfirm={() => act("delete", async () => { await removeGroup(g); navigate("/groups", { replace: true }); })} />
        </div>
      )}
    </div>
  );
}
