import { lazy, Suspense, useCallback, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BarChart3, ChevronRight, Eye, HeartHandshake, Mail, Map as MapIcon, Megaphone, Newspaper, Search, Shield, ShieldCheck, TriangleAlert, UserCheck } from "lucide-react";
import { getSeverity, getStatus } from "../constants/categories";
import { getSavedArea, hasBeenWelcomed, inArea, markWelcomed } from "../lib/area";
import { isOver } from "../lib/community";
import { useVisibleReports } from "../lib/useVisibleReports";
import { useAuth, authErrorMessage } from "../auth/authContext";
import { useAppState } from "../state/appState";
import AreaPicker from "../components/AreaPicker";
import TopPills from "../components/shell/TopPills";
import HomeSearch from "../components/home/HomeSearch";
import ImSafeSheet from "../components/ImSafeSheet";
import TipBanner from "../components/shell/TipBanner";
import GoogleButton from "../components/shell/GoogleButton";
import InstallStrip from "../components/InstallPrompt";
import EmergencyCard from "../components/home/EmergencyCard";
import WeatherCard from "../components/home/WeatherCard";
import SeasonCard from "../components/home/SeasonCard";
import TripCard from "../components/home/TripCard";
import MissingCard from "../components/home/MissingCard";
import AskNearCard from "../components/home/AskNearCard";
import MovedNote from "../components/home/MovedNote";
import WeekCard from "../components/home/WeekCard";
import { weekCardDay } from "../lib/weekRule";
import { SeasonStrip } from "../components/shell/SeasonArt";
import { useSeason } from "../lib/seasonSettings";
import { ReportList } from "../components/ReportRow";
import { Message } from "../components/ui";
import { tr, trn } from "../i18n";
import { LanguagePills } from "../components/LanguageSheet";
import { useIsDesktop } from "../lib/useIsDesktop";
import { isNews } from "../lib/news";
import { whenMs } from "../lib/happenedAt";
import { ListSkeleton, StatsSkeleton } from "../components/Skeleton";

// The map loads only on desktop (it's big), so phones keep a light Home screen.
const ReportsMap = lazy(() => import("../components/ReportsMap"));

const DAY_MS = 24 * 60 * 60 * 1000;
const ms = (ts) => (ts?.toMillis ? ts.toMillis() : Date.now());

function Progress({ step }) {
  return (
    <div className="grid grid-cols-3 gap-1.5" aria-label={tr("Setup step {0} of 3", step)}>
      {[1, 2, 3].map((n) => (
        <span key={n} className={`h-1 rounded ${n <= step ? "bg-blue-600" : "bg-slate-200"}`} />
      ))}
    </div>
  );
}

// First visit: 1. what the app is → 2. choose your area → 3. create your account.
function Onboarding({ onDone }) {
  const { isGuest, signInWithGoogle } = useAuth();
  const { setArea } = useAppState();
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const finish = () => {
    markWelcomed();
    onDone();
  };
  // Already a member (e.g. a new phone): sign in, and their area comes with the account.
  const signInFirst = async () => {
    setBusy(true);
    setError("");
    try {
      await signInWithGoogle();
      for (let i = 0; i < 15 && !getSavedArea(); i++) await new Promise((r) => setTimeout(r, 300));
      if (getSavedArea()) finish();
      else setStep(2);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const afterArea = (a) => {
    if (a) setArea(a);
    if (isGuest) setStep(3);
    else finish();
  };

  const points = [
    { icon: Eye, title: "See what's happening near you", text: "Live reports from people in your community." },
    { icon: Megaphone, title: "Report in under a minute", text: "Pick what happened, confirm the place, send." },
    { icon: UserCheck, title: "Confirm what others report", text: "Help everyone know which reports are real." },
  ];

  // Covers the whole screen (and the tab bar) until setup is done.
  return (
    <div className="fixed inset-0 z-[960] bg-canvas overflow-y-auto">
      <div aria-hidden="true" className="sticky top-0 z-10 h-[env(safe-area-inset-top)] mb-[calc(-1*env(safe-area-inset-top))] bg-canvas" />
      <div className="max-w-md mx-auto px-5 pt-[calc(20px+env(safe-area-inset-top))] pb-10 space-y-5">
        <Progress step={step} />
        {step === 1 && (
          <>
            <LanguagePills />
            <div className="text-center space-y-2.5 pt-4">
              <span className="mx-auto h-16 w-16 rounded-[18px] bg-blue-600 text-white flex items-center justify-center">
                <Shield size={34} fill="currentColor" aria-hidden="true" />
              </span>
              <h1 className="text-2xl font-bold">{tr("Stay informed. Stay safe.")}</h1>
              <p className="text-[15px] text-slate-600 leading-relaxed">{tr("Community Safety Alert shows safety incidents around you, reported by people nearby.")}</p>
            </div>
            <ul className="space-y-2.5">
              {points.map((p) => (
                <li key={p.title} className="flex gap-3 bg-white border border-slate-200 rounded-2xl p-3">
                  <span className="h-10 w-10 shrink-0 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
                    <p.icon size={20} aria-hidden="true" />
                  </span>
                  <div>
                    <p className="font-semibold text-[15px]">{tr(p.title)}</p>
                    <p className="text-sm text-slate-600">{tr(p.text)}</p>
                  </div>
                </li>
              ))}
            </ul>
            <button type="button" onClick={() => setStep(2)} className="w-full h-[54px] rounded-2xl bg-blue-600 text-white text-base font-semibold hover:bg-blue-700">
              {tr("Get started")}
            </button>
            {error && (
              <Message kind="error" onClose={() => setError("")}>
                {error}
              </Message>
            )}
            {isGuest && (
              <button type="button" disabled={busy} onClick={signInFirst} className="w-full text-center text-sm text-slate-600 disabled:opacity-60">
                {busy ? (
                  tr("Signing in…")
                ) : (
                  <>
                    {tr(
                      "Already have an account? {0} and your area, alerts and people come with you.",
                      <span className="font-semibold text-blue-700 underline underline-offset-2">{tr("Sign in")}</span>,
                    )}
                  </>
                )}
              </button>
            )}
            <p className="text-center text-sm text-slate-600">
              {tr(
                "In danger right now? {0}",
                <a href="tel:112" className="font-semibold text-red-700">
                  {tr("Call 112")}
                </a>,
              )}
            </p>
          </>
        )}
        {step === 2 && (
          <>
            <div className="pt-4">
              <h1 className="text-2xl font-bold">{tr("Choose your area")}</h1>
              <p className="mt-1 text-[15px] text-slate-600">{tr("We'll show what's happening there first. You can change it any time.")}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-[20px] p-4">
              <AreaPicker onChoose={afterArea} submitLabel="Continue" />
            </div>
            <button type="button" onClick={() => afterArea(null)} className="block mx-auto text-sm text-slate-500 underline">
              {tr("Skip for now")}
            </button>
          </>
        )}
        {step === 3 && (
          <>
            <div className="text-center space-y-2.5 pt-6">
              <span className="mx-auto h-16 w-16 rounded-[18px] bg-blue-600 text-white flex items-center justify-center">
                <Shield size={34} fill="currentColor" aria-hidden="true" />
              </span>
              <h1 className="text-2xl font-bold">{tr("Create your account")}</h1>
              <p className="text-[15px] text-slate-600 leading-relaxed">{tr("A real account keeps reports trustworthy. It takes about 10 seconds.")}</p>
            </div>
            <ul className="bg-white border border-slate-200 rounded-[20px] p-4 space-y-3">
              {[
                "Report incidents and confirm what others report",
                'Your reports show as "Verified member", and you can hide your name',
                'Your reports, area, alert areas and people for "I\'m safe" on every phone you use',
              ].map((t) => (
                <li key={t} className="flex gap-2.5 text-sm text-slate-700">
                  <ShieldCheck size={18} className="text-green-600 shrink-0 mt-px" aria-hidden="true" />
                  {tr(t)}
                </li>
              ))}
            </ul>
            {error && (
              <Message kind="error" onClose={() => setError("")}>
                {error}
              </Message>
            )}
            <div className="space-y-2.5">
              <GoogleButton
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError("");
                  try {
                    await signInWithGoogle();
                    finish();
                  } catch (err) {
                    setError(authErrorMessage(err));
                  } finally {
                    setBusy(false);
                  }
                }}
              />
              <Link
                to="/signin?mode=signup&next=%2F"
                onClick={() => markWelcomed()}
                className="w-full h-[54px] rounded-2xl bg-ink text-white text-base font-semibold flex items-center justify-center gap-2.5"
              >
                <Mail size={20} aria-hidden="true" />
                {tr("Continue with email")}
              </Link>
            </div>
            <div className="text-center space-y-1.5 pt-2">
              <button type="button" onClick={finish} className="text-sm font-semibold text-slate-600">
                {tr("Just looking? Continue as a guest")}
              </button>
              <p className="text-xs text-slate-500">
                <Link to="/privacy" onClick={() => markWelcomed()} className="font-semibold underline underline-offset-2">
                  {tr("What we keep about you, and why")}
                </Link>
              </p>
              <p className="text-xs text-slate-500">{tr("Guests can view reports and call for help. Emergency quick reports are marked unverified.")}</p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Home() {
  const { area, setArea } = useAppState();
  const { reports, status } = useVisibleReports(7, { held: true });

  const everything = useMemo(() => reports.filter((r) => inArea(r, area)), [reports, area]);
  const [heldFrom] = useState(() => Date.now() - 7 * DAY_MS);
  const local = useMemo(() => everything.filter((r) => ms(r.createdAt) >= heldFrom), [everything, heldFrom]);
  // Older kidnappings with people still held come after this week's reports.
  const active = useMemo(() => [...local.filter((r) => !isOver(r)), ...everything.filter((r) => !local.includes(r)), ...local.filter(isOver)], [local, everything]);
  const urgent = useMemo(() => local.filter((r) => getSeverity(r.severity).rank >= 3 && !isOver(r) && getStatus(r.status).value !== "false" && ms(r.createdAt) >= Date.now() - DAY_MS && whenMs(r) >= Date.now() - 2 * DAY_MS), [local]);
  const latest = active.slice(0, 5);
  const urgentWeek = local.filter((r) => getSeverity(r.severity).rank >= 3).length;
  const [searching, setSearching] = useState(false);
  const [safeOpen, setSafeOpen] = useState(false);
  const closeSearch = useCallback(() => setSearching(false), []);
  const desktop = useIsDesktop();
  const { season } = useSeason();

  const urgentBanner = urgent.length > 0 && (
    <div className="bg-orange-50 border border-orange-200 rounded-2xl pl-3.5 pr-2 py-2 flex items-center gap-2.5" role="status">
      <TriangleAlert size={20} className="nudge text-orange-700 shrink-0" aria-hidden="true" />
      <Link to="/nearby" className="flex-1 min-w-0 py-1 text-sm font-semibold text-orange-800">
        {trn(
          urgent.length,
          "{0} urgent report {1} today {2}",
          "{0} urgent reports {1} today {2}",
          area ? tr("near you") : "",
          <span className="text-orange-700 font-semibold whitespace-nowrap">{tr("· View")}</span>,
        )}
      </Link>
      <button type="button" onClick={() => setSafeOpen(true)} className="h-9 px-3 shrink-0 rounded-xl bg-green-600 text-white text-[13px] font-semibold inline-flex items-center gap-1.5">
        <HeartHandshake size={15} aria-hidden="true" />
        {tr("I'm safe")}
      </button>
    </div>
  );
  const areaCard = area && status === "ready" && weekCardDay(heldFrom + 7 * DAY_MS) ? (
    <WeekCard area={area} />
  ) : area && status === "ready" && (
    <Link to="/area" className="bg-white border border-slate-200 rounded-[20px] px-3.5 py-3 flex items-center gap-3 hover:bg-slate-50">
      <span className="h-10 w-10 shrink-0 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
        <BarChart3 size={20} aria-hidden="true" />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-semibold">{tr("This week in {0}", area.label.replace(/, Lagos$/, ""))}</span>
        <span className="block text-xs text-slate-500">
          {local.length
            ? trn(local.length, "{0} report{1} · see hotspots and busy times", "{0} reports{1} · see hotspots and busy times", urgentWeek ? tr(" · {0} urgent", urgentWeek) : "")
            : tr("No reports this week · see your area's summary")}
        </span>
      </span>
      <ChevronRight size={18} className="text-slate-400 shrink-0" aria-hidden="true" />
    </Link>
  );
  const quiet = status === "ready" && latest.length === 0 && (
    <section className="bg-white border border-slate-200 rounded-[20px] p-5 text-center space-y-2.5">
      <span className="breathe mx-auto h-14 w-14 rounded-full bg-green-50 text-green-600 flex items-center justify-center">
        <ShieldCheck size={28} aria-hidden="true" />
      </span>
      <h1 className="text-lg font-bold">{tr("All quiet {0}", area ? tr("near you") : tr("right now"))}</h1>
      <p className="text-sm text-slate-600">{area ? tr("No reports within {0} km of {1} in the past 7 days.", area.radiusKm, tr(area.label)) : tr("No reports in the past 7 days.")}</p>
      <Link to="/reports" className="w-full h-12 rounded-2xl bg-blue-600 text-white font-semibold flex items-center justify-center">
        {tr("View all reports on the platform")}
      </Link>
      {area && area.radiusKm < 25 && (
        <button type="button" onClick={() => setArea({ ...area, radiusKm: 25 })} className="text-sm font-semibold text-blue-700">
          {tr("Look further: within 25 km")}
        </button>
      )}
    </section>
  );

  if (desktop)
    return (
      <DesktopHome
        season={season}
        area={area}
        local={local}
        active={active}
        urgent={urgent}
        status={status}
        searching={searching}
        setSearching={setSearching}
        closeSearch={closeSearch}
        urgentBanner={urgentBanner}
        areaCard={areaCard}
        quiet={quiet}
        safeSheet={safeOpen && <ImSafeSheet report={urgent.length === 1 ? urgent[0] : null} areaLabel={area?.label} onClose={() => setSafeOpen(false)} />}
      />
    );

  return (
    <div className={`max-w-lg md:max-w-2xl mx-auto px-4 pb-nav space-y-3.5 ${season ? "pt-[env(safe-area-inset-top)]" : "pt-[calc(20px+env(safe-area-inset-top))]"}`}>
      {season && <SeasonStrip look={season.id} className="-mx-4" />}
      {!searching && <TipBanner />}
      {searching ? <HomeSearch onClose={closeSearch} /> : <TopPills onSearch={() => setSearching(true)} />}
      <MovedNote />
      <InstallStrip />
      <EmergencyCard area={area} />
      <TripCard />
      <AskNearCard area={area} reports={local} />
      <MissingCard area={area} />
      <WeatherCard area={area} />
      {urgentBanner}
      <SeasonCard />
      {safeOpen && <ImSafeSheet report={urgent.length === 1 ? urgent[0] : null} areaLabel={area?.label} onClose={() => setSafeOpen(false)} />}
      {areaCard}
      {status === "loading" && <ListSkeleton rows={4} text={tr("Loading reports…")} />}
      {status === "error" && <Message kind="error">{tr("Reports can't be loaded right now. Check your connection.")}</Message>}
      {status === "ready" && latest.length > 0 && (
        <>
          <div className="flex items-baseline justify-between pt-0.5">
            <h2 className="text-base font-bold inline-flex items-center gap-2"><LiveDot />{area ? tr("Latest near you") : tr("Latest reports")}</h2>
            <Link to="/reports" className="text-[13px] font-semibold text-blue-700">
              {tr("See all")}
            </Link>
          </div>
          <ReportList reports={latest} area={area} />
        </>
      )}
      {quiet}
    </div>
  );
}

// "This list is live": new reports appear by themselves.
const LiveDot = () => <span className="live-dot text-green-600" aria-hidden="true" />;

function Stat({ icon: Icon, value, label, tone }) {
  return (
    <div className="bg-white border border-slate-200 rounded-[18px] p-4">
      <span className={`h-9 w-9 rounded-xl flex items-center justify-center ${tone}`}>
        <Icon size={18} aria-hidden="true" />
      </span>
      <span className="block mt-3 text-[26px] font-bold tabular-nums leading-none">{value}</span>
      <span className="block mt-1.5 text-[13px] text-slate-600">{label}</span>
    </div>
  );
}

// Desktop Home: a wide main column (summary tiles and the latest reports) and a side column
// (emergency, weather, a live map and your area's week).
function DesktopHome({ season, area, local, active, urgent, status, searching, setSearching, closeSearch, urgentBanner, areaCard, quiet, safeSheet }) {
  const navigate = useNavigate();
  const [shown, setShown] = useState(10);
  const ongoing = active.filter((r) => !isOver(r)).length;
  const news = local.filter(isNews).length;
  const place = area ? tr(area.label).replace(/, Lagos$/, "") : "";
  return (
    <div className="relative max-w-page mx-auto px-8 pt-8 pb-nav">
      {season && <SeasonStrip look={season.id} className="absolute inset-x-0 top-0" />}
      <TipBanner />
      <MovedNote />
      <header className={`flex items-center gap-4 mb-6 ${season ? "pt-11" : ""}`}>
        <div className="flex-1 min-w-0">
          <h1 className="text-[28px] font-bold leading-tight truncate">{area ? tr("What's happening in {0}", place) : tr("What's happening right now")}</h1>
          <p className="mt-1 text-sm text-slate-600">{tr("Live reports from people and the news, updated as they come in.")}</p>
        </div>
        {!searching && (
          <button
            type="button"
            onClick={() => setSearching(true)}
            className="h-11 w-[320px] shrink-0 rounded-xl border border-slate-200 bg-white px-3.5 flex items-center gap-2.5 text-sm text-slate-500 hover:border-slate-300"
          >
            <Search size={18} aria-hidden="true" />
            {tr("Search reports, places, news…")}
          </button>
        )}
      </header>
      {searching && (
        <div className="mb-6 max-w-2xl">
          <HomeSearch onClose={closeSearch} />
        </div>
      )}
      <div className="grid xl:grid-cols-[minmax(0,1fr)_380px] gap-6 xl:gap-7 items-start">
        <main className="space-y-5 min-w-0">
          {status === "loading" && <StatsSkeleton />}
          {status === "ready" && (
            <div className="grid grid-cols-4 gap-3">
              <Stat icon={BarChart3} value={local.length} label={tr("Reports this week")} tone="bg-blue-50 text-blue-700" />
              <Stat icon={TriangleAlert} value={urgent.length} label={tr("Urgent today")} tone="bg-orange-50 text-orange-700" />
              <Stat icon={Eye} value={ongoing} label={tr("Still going on")} tone="bg-rose-50 text-rose-700" />
              <Stat icon={Newspaper} value={news} label={tr("From the news")} tone="bg-indigo-50 text-indigo-700" />
            </div>
          )}
          {urgentBanner}
          {safeSheet}
          <AskNearCard area={area} reports={local} />
          <TripCard />
          <MissingCard area={area} />
          <SeasonCard />
          {status === "loading" && <ListSkeleton rows={6} text={tr("Loading reports…")} />}
          {status === "error" && <Message kind="error">{tr("Reports can't be loaded right now. Check your connection.")}</Message>}
          {status === "ready" && active.length > 0 && (
            <section>
              <div className="flex items-baseline justify-between mb-2.5">
                <h2 className="text-lg font-bold inline-flex items-center gap-2"><LiveDot />{area ? tr("Latest near you") : tr("Latest reports")}</h2>
                <Link to="/reports" className="text-sm font-semibold text-blue-700">
                  {tr("See all")}
                </Link>
              </div>
              <ReportList reports={active.slice(0, shown)} area={area} />
              {active.length > shown && (
                <button type="button" onClick={() => setShown((n) => n + 10)} className="mt-3 w-full h-11 rounded-xl border border-slate-300 bg-white text-sm font-semibold hover:bg-slate-50">
                  {tr("Show more ({0} left)", active.length - shown)}
                </button>
              )}
            </section>
          )}
          {quiet}
        </main>
        <aside className="order-first xl:order-none grid grid-cols-2 gap-4 items-start xl:block xl:space-y-4 xl:sticky xl:top-6">
          <WeatherCard area={area} />
          <section className="bg-white border border-slate-200 rounded-[20px] overflow-hidden">
            <div className="flex items-center justify-between px-4 pt-3 pb-2.5">
              <h2 className="text-sm font-bold">{tr("On the map")}</h2>
              <Link to="/nearby" className="text-[13px] font-semibold text-blue-700 inline-flex items-center gap-1">
                <MapIcon size={14} aria-hidden="true" />
                {tr("Open the map")}
              </Link>
            </div>
            <div className="h-[220px] xl:h-[260px] bg-slate-100">
              <Suspense fallback={<div className="skeleton h-full bg-slate-200" />}>
                <ReportsMap reports={local} center={area} radiusKm={area?.radiusKm} onSelect={(r) => navigate(`/report/${r.id}`)} zoomControl={false} />
              </Suspense>
            </div>
          </section>
          {areaCard && <div className="col-span-2">{areaCard}</div>}
          <div className="col-span-2 empty:hidden">
            <InstallStrip />
          </div>
        </aside>
      </div>
    </div>
  );
}

export default function HomePage() {
  const [welcomed, setWelcomed] = useState(hasBeenWelcomed);
  if (!welcomed) return <Onboarding onDone={() => setWelcomed(true)} />;
  return <Home />;
}
