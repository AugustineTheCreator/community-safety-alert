// Your account (opened from the avatar pill): profile, stats, my reports and settings.
import { useEffect, useState } from "react";
import { PREFS_EVENT } from "../lib/cloudPrefs";
import { Link, Navigate } from "react-router-dom";
import { BadgeCheck, ChevronRight, Download, FileText, HeartHandshake, LogOut, MapPin, ShieldCheck, Sparkles, UserPlus } from "lucide-react";
import ImSafeSheet from "../components/ImSafeSheet";
import { useMyPeople } from "../lib/myPeople";
import { useAuth } from "../auth/authContext";
import { useAppState } from "../state/appState";
import { useAlerts } from "../lib/alertsContext";
import { confirmCount } from "../lib/community";
import { setTipsEnabled, tipsEnabled } from "../lib/tips";
import PageHeader from "../components/shell/PageHeader";
import { Avatar } from "../components/shell/TopPills";
import { InstallSheet } from "../components/InstallPrompt";
import ShareSheet from "../components/ShareSheet";
import { APP_SHARE_TEXT, INVITE_TEMPLATES, appUrl } from "../lib/share";
import { ReportList } from "../components/ReportRow";
import ReporterBadge from "../components/ReporterBadge";
import { useReporterBadge } from "../lib/useReporterBadge";
import { BADGES, TRUSTED_MIN_REPORTS, TRUSTED_MIN_VERIFIED, isAccurate } from "../lib/reputation";
import { useSuspension } from "../lib/useSuspension";
import { Message } from "../components/ui";
import { HowLink } from "../components/Explainer";

// Your badge, or how close you are to "Trusted reporter".
function ReporterLevel({ uid, reports }) {
  const badge = useReporterBadge(uid);
  const verified = reports.filter(isAccurate).length;
  const falseOnes = reports.filter((r) => r.status === "false").length;
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2.5 space-y-1.5">
      {badge ? (
        <>
          <ReporterBadge badge={badge} size="md" />
          <p className="text-xs text-slate-600">
            Shown on your reports, even when you hide your name. <HowLink id="badges">What badges mean</HowLink>
          </p>
        </>
      ) : (
        <>
          <p className="text-[13px] font-semibold">Become a {BADGES.trusted.label.toLowerCase()}</p>
          <p className="text-xs text-slate-600">
            {Math.min(reports.length, TRUSTED_MIN_REPORTS)} of {TRUSTED_MIN_REPORTS} reports · {Math.min(verified, TRUSTED_MIN_VERIFIED)} of {TRUSTED_MIN_VERIFIED} verified by moderators
            {falseOnes > 0 ? " · reports marked false stop the badge" : " · none marked false"}
          </p>
          <p className="text-[11px] text-slate-500">
            Badges are updated by moderators from time to time. <HowLink id="badges">What badges mean</HowLink>
          </p>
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
        <span className="truncate">{user.displayName || <span className="text-slate-500 font-normal">No name set</span>}</span>
        <button
          type="button"
          onClick={() => {
            setValue(user.displayName || "");
            setError("");
            setEditing(true);
          }}
          className="text-xs font-medium text-blue-700 hover:underline"
        >
          {user.displayName ? "Edit name" : "Add your name"}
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
          setError("Couldn't save your name. Please try again.");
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
        placeholder="Your name"
        aria-label="Your name"
        className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      <button type="submit" disabled={busy} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-60">
        {busy ? "Saving…" : "Save"}
      </button>
      <button type="button" disabled={busy} onClick={() => setEditing(false)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm hover:bg-slate-50">
        Cancel
      </button>
      {error && <span className="text-xs text-red-700 w-full">{error}</span>}
    </form>
  );
}

function Row({ icon: Icon, label, value, onClick, to, children }) {
  const inner = (
    <>
      <Icon size={20} className="text-slate-500 shrink-0" aria-hidden="true" />
      <span className="flex-1 text-[15px] font-medium">{label}</span>
      {value !== undefined && <span className="text-sm text-slate-500 truncate max-w-[45%]">{value}</span>}
      {children || <ChevronRight size={18} className="text-slate-400 shrink-0" aria-hidden="true" />}
    </>
  );
  const cls = "w-full flex items-center gap-3 px-3.5 h-14 text-left hover:bg-slate-50";
  if (to) return <Link to={to} className={cls}>{inner}</Link>;
  return <button type="button" onClick={onClick} className={cls}>{inner}</button>;
}

export default function AccountPage() {
  const { user, ready, isGuest, isAdmin, isModerator, isStaff, logOut } = useAuth();
  const suspension = useSuspension(user?.uid);
  const { area, openAreaPicker } = useAppState();
  const { myReports } = useAlerts();
  const [showReports, setShowReports] = useState(false);
  const [install, setInstall] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [peopleOpen, setPeopleOpen] = useState(false);
  const [myPeople] = useMyPeople();
  const myPeopleCount = myPeople.length;
  const [tips, setTips] = useState(tipsEnabled);
  useEffect(() => {
    const on = (e) => e.detail?.field === "tipsOff" && setTips(tipsEnabled());
    window.addEventListener(PREFS_EVENT, on);
    return () => window.removeEventListener(PREFS_EVENT, on);
  }, []);

  if (!ready) return <p className="text-center text-slate-500 py-16">Loading…</p>;
  if (!user || isGuest) return <Navigate to="/signin?next=%2Faccount" replace />;

  const reports = myReports.list;
  const confirmedByOthers = reports.reduce((n, r) => n + confirmCount(r), 0);
  const since = user.createdAt ? new Date(user.createdAt).toLocaleDateString(undefined, { month: "short", year: "numeric" }) : "—";

  return (
    <div className="max-w-lg mx-auto px-4 pt-[calc(20px+env(safe-area-inset-top))] pb-10 space-y-3.5">
      <PageHeader title="Your account" />

      <section className="bg-white border border-slate-200 rounded-[20px] p-4 space-y-3.5">
        <div className="flex items-center gap-3">
          <Avatar user={user} size={56} />
          <div className="min-w-0 flex-1">
            <NameEditor key={user.uid} user={user} />
            <p className="text-sm text-slate-500 truncate">{user.email}</p>
            <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-green-700">
              <BadgeCheck size={14} aria-hidden="true" />
              Verified member{isAdmin ? " · Admin" : isModerator ? " · Moderator" : ""}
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
              <p className="text-[11px] text-slate-500 leading-tight">{l}</p>
            </div>
          ))}
        </div>
        <ReporterLevel uid={user.uid} reports={reports} />
      </section>

      {suspension && (
        <Message kind="error">
          Your account is suspended: you can still view reports and call for help, but you can't report, confirm or flag right now.
          {suspension.reason ? ` Reason: ${suspension.reason}` : ""}
        </Message>
      )}

      <section className="bg-white border border-slate-200 rounded-[20px] overflow-hidden divide-y divide-slate-100">
        <Row icon={FileText} label="My reports" value={String(reports.length)} onClick={() => setShowReports((s) => !s)} />
        <Row icon={MapPin} label="My area" value={area ? area.label : "Not set"} onClick={openAreaPicker} />
        <Row icon={Download} label="Install the app" onClick={() => setInstall(true)} />
        <Row icon={HeartHandshake} label="My people" value={myPeopleCount ? `${myPeopleCount} saved` : "For “I'm safe”"} onClick={() => setPeopleOpen(true)} />
        <Row icon={UserPlus} label="Invite people" value="Share the app" onClick={() => setInviting(true)} />
        <label className="w-full flex items-center gap-3 px-3.5 h-14 cursor-pointer">
          <Sparkles size={20} className="text-slate-500 shrink-0" aria-hidden="true" />
          <span className="flex-1 text-[15px] font-medium">Safety tip banners</span>
          <input
            type="checkbox"
            className="sr-only peer"
            checked={tips}
            onChange={(e) => {
              setTipsEnabled(e.target.checked);
              setTips(e.target.checked);
            }}
          />
          <span aria-hidden="true" className="h-7 w-12 shrink-0 rounded-full bg-slate-300 peer-checked:bg-blue-600 relative transition after:absolute after:top-0.5 after:left-0.5 after:h-6 after:w-6 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5" />
        </label>
        {isStaff && <Row icon={ShieldCheck} label={isAdmin ? "Admin dashboard" : "Moderator dashboard"} value={isAdmin ? "Admins only" : "Moderators"} to="/admin" />}
      </section>

      {showReports && (
        <section className="space-y-2">
          <h2 className="text-base font-bold">My reports</h2>
          {myReports.status === "loading" && <p className="text-sm text-slate-500">Loading…</p>}
          {myReports.status === "ready" && reports.length === 0 && <p className="text-sm text-slate-600">You haven't reported anything yet.</p>}
          {reports.length > 0 && <ReportList reports={reports} area={null} />}
          <p className="text-xs text-slate-500">Open a report to edit it, add an update, say it's over, or delete it.</p>
        </section>
      )}

      <button type="button" onClick={logOut} className="w-full h-[52px] rounded-2xl border border-slate-300 bg-white font-semibold text-red-700 flex items-center justify-center gap-2">
        <LogOut size={18} aria-hidden="true" />
        Sign out
      </button>
      <details className="bg-white border border-slate-200 rounded-[20px] px-4 py-3 text-[13px] text-slate-600">
        <summary className="font-semibold text-slate-800 cursor-pointer">What the app keeps about you</summary>
        <ul className="mt-2 space-y-1.5 list-disc pl-5 leading-relaxed">
          <li>Your reports, updates and votes, and your name and email from signing in.</li>
          <li>Once a day: that you opened the app, the kind of device (phone or computer, Android or iPhone), whether you use the installed app, and the state of the area you chose.</li>
          <li>Which app you shared a report to, if you share one.</li>
          <li>Never your exact location, contacts or browsing. Only the app's admins can see these, to run the app and plan for growth.</li>
        </ul>
      </details>
      <p className="text-center text-[11px] text-slate-400 break-all">
        User ID (an admin may ask for it): <span className="select-all font-mono">{user.uid}</span>
      </p>
      {install && <InstallSheet onClose={() => setInstall(false)} />}
      {peopleOpen && (
        <ImSafeSheet
          manageOnly
          onClose={() => setPeopleOpen(false)}
        />
      )}
      {inviting && <ShareSheet text={APP_SHARE_TEXT} url={appUrl()} templates={INVITE_TEMPLATES} title="Invite people" onClose={() => setInviting(false)} />}
    </div>
  );
}
