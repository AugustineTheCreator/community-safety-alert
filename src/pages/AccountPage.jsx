// Your account (opened from the avatar pill): profile, stats, my reports and settings.
import { useEffect, useState } from "react";
import { PREFS_EVENT } from "../lib/cloudPrefs";
import { Link, Navigate } from "react-router-dom";
import { Languages, BadgeCheck, ChevronRight, Download, FileText, HeartHandshake, LogOut, MapPin, ShieldCheck, PartyPopper, Sparkles, UserPlus, UsersRound } from "lucide-react";
import ImSafeSheet from "../components/ImSafeSheet";
import { useMyPeople } from "../lib/myPeople";
import { useAuth } from "../auth/authContext";
import { useAppState } from "../state/appState";
import { useAlerts } from "../lib/alertsContext";
import { myGroups } from "../lib/groups";
import { confirmCount } from "../lib/community";
import { setTipsEnabled, tipsEnabled } from "../lib/tips";
import { seasonsOffForMe, setSeasonsForMe } from "../lib/seasonSettings";
import PageHeader from "../components/shell/PageHeader";
import { Avatar } from "../components/shell/TopPills";
import { InstallSheet } from "../components/InstallPrompt";
import ShareSheet from "../components/ShareSheet";
import { INVITE_TEMPLATES, appShareText, appUrl } from "../lib/share";
import { ReportList } from "../components/ReportRow";
import ReporterBadge from "../components/ReporterBadge";
import { useReporterBadge } from "../lib/useReporterBadge";
import { BADGES, TRUSTED_MIN_REPORTS, TRUSTED_MIN_VERIFIED, earnsBadge } from "../lib/reputation";
import { useSuspension } from "../lib/useSuspension";
import { Message } from "../components/ui";
import { HowLink } from "../components/Explainer";
import { availableLanguages, languageInfo, tr } from "../i18n";
import LanguageSheet from "../components/LanguageSheet";
import DeleteAccount, { LeavingNote } from "../components/DeleteAccount";
import { useLangSheetState } from "../lib/useLangSheet";
import { ListSkeleton, PageSkeleton } from "../components/Skeleton";

// Your badge, or how close you are to "Trusted reporter".
function ReporterLevel({ uid, reports }) {
  const badge = useReporterBadge(uid);
  const verified = reports.filter(earnsBadge).length;
  const falseOnes = reports.filter((r) => r.status === "false").length;
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2.5 space-y-1.5">
      {badge ? (
        <>
          <ReporterBadge badge={badge} size="md" />
          <p className="text-xs text-slate-600">{tr("Shown on your reports, even when you hide your name. {0}", <HowLink id="badges">{tr("What badges mean")}</HowLink>)}</p>
        </>
      ) : (
        <>
          <p className="text-[13px] font-semibold">{tr("Become a {0}", BADGES.trusted.label.toLowerCase())}</p>
          <p className="text-xs text-slate-600">
            {tr(
              "{0} of {1} reports · {2} of {3} verified{4}",
              Math.min(reports.length, TRUSTED_MIN_REPORTS),
              TRUSTED_MIN_REPORTS,
              Math.min(verified, TRUSTED_MIN_VERIFIED),
              TRUSTED_MIN_VERIFIED,
              falseOnes > 0 ? tr(" · reports marked false stop the badge") : tr(" · none marked false"),
            )}
          </p>
          <p className="text-[11px] text-slate-500">{tr("Badges are updated by moderators from time to time. {0}", <HowLink id="badges">{tr("What badges mean")}</HowLink>)}</p>
        </>
      )}
    </div>
  );
}

// Shows the display name with an inline "Edit name" form.
function NameEditor({ user }) {
  const { updateDisplayName } = useAuth();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(user.displayName || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!editing) {
    return (
      <p className="font-semibold text-ink flex flex-wrap items-center gap-x-2">
        <span className="truncate">{user.displayName || <span className="text-slate-500 font-normal">{tr("No name set")}</span>}</span>
        <button
          type="button"
          onClick={() => {
            setValue(user.displayName || "");
            setError("");
            setEditing(true);
          }}
          className="text-xs font-medium text-blue-700 hover:underline"
        >
          {user.displayName ? tr("Edit name") : tr("Add your name")}
        </button>
      </p>
    );
  }

  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
          await updateDisplayName(value.slice(0, 60));
          setEditing(false);
        } catch (err) {
          console.error(err);
          setError(tr("Couldn't save your name. Please try again."));
        } finally {
          setBusy(false);
        }
      }}
    >
      <input
        autoFocus
        value={value}
        maxLength={60}
        onChange={(e) => setValue(e.target.value)}
        placeholder={tr("Your name")}
        aria-label={tr("Your name")}
        className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      <button type="submit" disabled={busy} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-60">
        {busy ? tr("Saving…") : tr("Save")}
      </button>
      <button type="button" disabled={busy} onClick={() => setEditing(false)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm hover:bg-slate-50">
        {tr("Cancel")}
      </button>
      {error && <span className="text-xs text-red-700 w-full">{error}</span>}
    </form>
  );
}

function Row({ icon: Icon, label, value, onClick, to, children }) {
  const inner = (
    <>
      <Icon size={20} className="text-slate-500 shrink-0" aria-hidden="true" />
      <span className="flex-1 text-[15px] font-medium">{tr(label)}</span>
      {value !== undefined && <span className="text-sm text-slate-500 truncate max-w-[45%]">{value}</span>}
      {children || <ChevronRight size={18} className="text-slate-400 shrink-0" aria-hidden="true" />}
    </>
  );
  const cls = "w-full flex items-center gap-3 px-3.5 h-14 text-left hover:bg-slate-50";
  if (to)
    return (
      <Link to={to} className={cls}>
        {inner}
      </Link>
    );
  return (
    <button type="button" onClick={onClick} className={cls}>
      {inner}
    </button>
  );
}

export default function AccountPage() {
  const { user, ready, isGuest, isAdmin, isModerator, isStaff, logOut } = useAuth();
  const suspension = useSuspension(user?.uid);
  const { area, openAreaPicker } = useAppState();
  const { myReports, watched } = useAlerts();
  const [left, setLeft] = useState(false); // just asked to delete the account
  const [groups, setGroups] = useState(null); // started or joined
  const [showReports, setShowReports] = useState(false);
  const [install, setInstall] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [peopleOpen, setPeopleOpen] = useState(false);
  const [langOpen, setLangOpen] = useLangSheetState();
  const [myPeople] = useMyPeople();
  const myPeopleCount = myPeople.length;
  const [tips, setTips] = useState(tipsEnabled);
  const [seasons, setSeasons] = useState(() => !seasonsOffForMe());
  useEffect(() => {
    const on = (e) => e.detail?.field === "tipsOff" && setTips(tipsEnabled());
    window.addEventListener(PREFS_EVENT, on);
    return () => window.removeEventListener(PREFS_EVENT, on);
  }, []);

  const uid = isGuest ? null : user?.uid;
  const areas = watched.map((w) => w.id).join();
  useEffect(() => {
    if (!uid) return;
    let off = false;
    myGroups(uid, watched)
      .then((g) => !off && setGroups([...g.made, ...g.joined]))
      .catch(() => {});
    return () => {
      off = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, areas]);

  if (!ready) return <PageSkeleton />;
  if (left)
    return (
      <div className="max-w-lg mx-auto px-4 pt-[calc(20px+env(safe-area-inset-top))] lg:pt-8 pb-10 space-y-3.5">
        <PageHeader title={tr("Your account")} back="/" />
        <Message kind="success">{tr("Your account is being deleted. It's usually finished within an hour. You can still use the app as a guest.")}</Message>
      </div>
    );
  if (!user || isGuest) return <Navigate to="/signin?next=%2Faccount" replace />;

  const reports = myReports.list;
  const confirmedByOthers = reports.reduce((n, r) => n + confirmCount(r), 0);
  const since = user.createdAt ? new Date(user.createdAt).toLocaleDateString(undefined, { month: "short", year: "numeric" }) : "—";

  return (
    <div className="max-w-lg md:max-w-2xl lg:max-w-page mx-auto px-4 lg:px-8 pt-[calc(20px+env(safe-area-inset-top))] lg:pt-8 pb-10 space-y-3.5">
      <PageHeader title={tr("Your account")} top />
      <LeavingNote uid={user.uid} />
      <div className="space-y-3.5 xl:space-y-0 xl:grid xl:grid-cols-2 xl:gap-6 xl:items-start">
      <div className="space-y-3.5">
      <section className="bg-white border border-slate-200 rounded-[20px] p-4 space-y-3.5">
        <div className="flex items-center gap-3">
          <Avatar user={user} size={56} />
          <div className="min-w-0 flex-1">
            <NameEditor key={user.uid} user={user} />
            <p className="text-sm text-slate-500 truncate">{user.email}</p>
            <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-green-700">
              <BadgeCheck size={14} aria-hidden="true" />
              {tr("Verified member{0}", isAdmin ? tr(" · Admin") : isModerator ? tr(" · Moderator") : "")}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center">
          {[
            [reports.length, "Reports"],
            [confirmedByOthers, "Confirmed by others"],
            [since, "Member since"],
          ].map(([v, l]) => (
            <div key={l} className="rounded-xl bg-slate-50 py-2.5 px-1">
              <p className="text-lg font-bold">{v}</p>
              <p className="text-[11px] text-slate-500 leading-tight">{tr(l)}</p>
            </div>
          ))}
        </div>
        <ReporterLevel uid={user.uid} reports={reports} />
      </section>
      {suspension && (
        <Message kind="error">
          {tr(
            "Your account is suspended: you can still view reports and call for help, but you can't report, confirm or flag right now.{0}",
            suspension.reason ? tr(" Reason: {0}", suspension.reason) : "",
          )}
        </Message>
      )}
      </div>
      <div className="space-y-3.5">
      <section className="bg-white border border-slate-200 rounded-[20px] overflow-hidden divide-y divide-slate-100">
        <Row icon={FileText} label={tr("My reports")} value={String(reports.length)} onClick={() => setShowReports((s) => !s)} />
        <Row icon={MapPin} label={tr("My area")} value={area ? tr(area.label) : tr("Not set")} onClick={openAreaPicker} />
        {availableLanguages().length > 1 && <Row icon={Languages} label={tr("Language")} value={`${languageInfo().native}${languageInfo().beta ? " · Beta" : ""}`} onClick={() => setLangOpen(true)} />}
        <Row icon={Download} label={tr("Install the app")} onClick={() => setInstall(true)} />
        <Row icon={HeartHandshake} label={tr("My people")} value={myPeopleCount ? tr("{0} saved", myPeopleCount) : tr("For “I'm safe”")} onClick={() => setPeopleOpen(true)} />
        <Row icon={UsersRound} label={tr("My groups")} value={!groups ? "" : !groups.length ? tr("Start or join one") : groups.length === 1 ? groups[0].name : String(groups.length)} to="/groups" />
        <Row icon={UserPlus} label={tr("Invite people")} value={tr("Share the app")} onClick={() => setInviting(true)} />
        <label className="w-full flex items-center gap-3 px-3.5 h-14 cursor-pointer">
          <Sparkles size={20} className="text-slate-500 shrink-0" aria-hidden="true" />
          <span className="flex-1 text-[15px] font-medium">{tr("Safety tip banners")}</span>
          <input
            type="checkbox"
            className="sr-only peer"
            checked={tips}
            onChange={(e) => {
              setTipsEnabled(e.target.checked);
              setTips(e.target.checked);
            }}
          />
          <span
            aria-hidden="true"
            className="h-7 w-12 shrink-0 rounded-full bg-slate-300 peer-checked:bg-blue-600 relative transition after:absolute after:top-0.5 after:left-0.5 after:h-6 after:w-6 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5"
          />
        </label>
        <label className="w-full flex items-center gap-3 px-3.5 h-14 cursor-pointer">
          <PartyPopper size={20} className="text-slate-500 shrink-0" aria-hidden="true" />
          <span className="flex-1 text-[15px] font-medium">{tr("Festive look and tips")}</span>
          <input
            type="checkbox"
            className="sr-only peer"
            checked={seasons}
            onChange={(e) => {
              setSeasonsForMe(e.target.checked);
              setSeasons(e.target.checked);
            }}
          />
          <span
            aria-hidden="true"
            className="h-7 w-12 shrink-0 rounded-full bg-slate-300 peer-checked:bg-blue-600 relative transition after:absolute after:top-0.5 after:left-0.5 after:h-6 after:w-6 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5"
          />
        </label>
        {isStaff && <Row icon={ShieldCheck} label={isAdmin ? tr("Admin dashboard") : tr("Moderator dashboard")} value={isAdmin ? tr("Admins only") : tr("Moderators")} to="/admin" />}
      </section>
      {showReports && (
        <section className="space-y-2">
          <h2 className="text-base font-bold">{tr("My reports")}</h2>
          {myReports.status === "loading" && <ListSkeleton rows={2} />}
          {myReports.status === "ready" && reports.length === 0 && <p className="text-sm text-slate-600">{tr("You haven't reported anything yet.")}</p>}
          {reports.length > 0 && <ReportList reports={reports} area={null} />}
          <p className="text-xs text-slate-500">{tr("Open a report to edit it, add an update, say it's over, or delete it.")}</p>
        </section>
      )}
      <button type="button" onClick={logOut} className="w-full h-[52px] rounded-2xl border border-slate-300 bg-white font-semibold text-red-700 flex items-center justify-center gap-2">
        <LogOut size={18} aria-hidden="true" />
        {tr("Sign out")}
      </button>
      <Link to="/privacy" className="bg-white border border-slate-200 rounded-[20px] px-4 h-12 flex items-center text-sm font-semibold text-slate-800">
        <span className="flex-1">{tr("What the app keeps about you")}</span>
        <ChevronRight size={18} className="text-slate-400 shrink-0" aria-hidden="true" />
      </Link>
      <DeleteAccount onDone={() => setLeft(true)} />
      </div>
      </div>
      <p className="text-center text-[11px] text-slate-400 break-all">{tr("User ID (an admin may ask for it): {0}", <span className="select-all font-mono">{user.uid}</span>)}</p>
      {install && <InstallSheet onClose={() => setInstall(false)} />}
      {langOpen && <LanguageSheet onClose={() => setLangOpen(false)} />}
      {peopleOpen && <ImSafeSheet manageOnly onClose={() => setPeopleOpen(false)} />}
      {inviting && <ShareSheet text={appShareText()} url={appUrl()} templates={INVITE_TEMPLATES} title={tr("Invite people")} onClose={() => setInviting(false)} />}
    </div>
  );
}
