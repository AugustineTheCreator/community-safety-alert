// Safety tab: safety tips, how reporting works, and why to have an account.
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { House, Route as RoadIcon, BadgeCheck, ChevronRight, HeartHandshake, Languages, Newspaper, UserRound, UserRoundSearch, UserRoundX, UsersRound } from "lucide-react";
import { ACCOUNT_REASONS, REPORTING_GUIDE, REPORT_SOURCES, SAFETY_TIPS } from "../constants/safety";
import { NewsExplainerList } from "../components/NewsExplainer";
import { SafeExplainerList, SafeFlowPicture } from "../components/SafeExplainer";
import EmergencyNumbers from "../components/EmergencyNumbers";
import TabHeader from "../components/shell/TabHeader";
import { useAuth } from "../auth/authContext";
import { useAppState } from "../state/appState";
import { tipOfTheDay } from "../lib/tips";
import { useEffect, useState } from "react";
import { useSeason } from "../lib/seasonSettings";
import { TIPS } from "../lib/seasonRule";
import { TIP_ICONS, seasonTitle } from "../lib/seasonIcons";
import { SeasonBanner } from "../components/shell/SeasonArt";
import { useMyPeople } from "../lib/myPeople";
import ImSafeSheet from "../components/ImSafeSheet";
import { ExplainerSection } from "../components/Explainer";
import { availableLanguages, languageInfo, tr } from "../i18n";
import LanguageSheet from "../components/LanguageSheet";
import { useLangSheetState } from "../lib/useLangSheet";

const SOURCE_ICON = {
  member: { icon: UserRound, tone: "bg-blue-100 text-blue-700" },
  guest: { icon: UserRoundX, tone: "bg-amber-100 text-amber-800" },
  news: { icon: Newspaper, tone: "bg-indigo-100 text-indigo-700" },
};

// Every tip of the season that's on, and of the local festival.
function SeasonTips() {
  const { main, local, season } = useSeason();
  const { hash } = useLocation();
  useEffect(() => {
    if (hash === "#season") document.getElementById("season")?.scrollIntoView({ block: "start" });
  }, [hash, season?.id]);
  const list = [main, local].filter(Boolean);
  if (!list.length) return null;
  return (
    <div id="season" className="space-y-3.5 scroll-mt-5">
      {list.map((s) => (
        <section key={s.id} aria-label={s.name} className="rounded-[20px] border overflow-hidden" style={{ background: s.color.soft, borderColor: `${s.color.accent}33`, color: s.color.ink }}>
          <SeasonBanner look={s.id} title={seasonTitle(s)} />
          <ul className="p-4 space-y-3 lg:grid lg:grid-cols-2 lg:gap-x-8 lg:gap-y-3 lg:space-y-0">
            {s.tips.map((id) => {
              const t = TIPS[id];
              const Icon = TIP_ICONS[t.icon];
              return (
                <li key={id} className="flex gap-2.5 text-[13px] leading-snug">
                  <Icon size={18} className="shrink-0 mt-px" style={{ color: s.color.accent }} aria-hidden="true" />
                  <span>
                    <span className="block text-sm font-semibold">{tr(t.title)}</span>
                    {tr(t.text)}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

const TABS = [
  { id: "tips", label: "Safety tips" },
  { id: "reporting", label: "Reporting" },
  { id: "account", label: "Account" },
];

export default function SafetyPage() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((t) => t.id === params.get("tab")) ? params.get("tab") : "tips";
  const { isGuest } = useAuth();
  const { openSignIn } = useAppState();
  const today = tipOfTheDay(SAFETY_TIPS);
  const [myPeople] = useMyPeople();
  const [peopleOpen, setPeopleOpen] = useState(false);
  const [langOpen, setLangOpen] = useLangSheetState();

  return (
    <div className="max-w-lg md:max-w-2xl lg:max-w-page mx-auto px-4 lg:px-8 pt-[calc(20px+env(safe-area-inset-top))] lg:pt-8 pb-nav space-y-3.5">
      <TabHeader title={tr("Safety")} subtitle={tr("Tips, how reporting works, and your account")} />
      <div role="tablist" aria-label={tr("Sections")} className="grid grid-cols-3 bg-slate-200 rounded-full p-[3px] lg:max-w-md">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            onClick={() => setParams(t.id === "tips" ? {} : { tab: t.id }, { replace: true })}
            className={`h-[34px] rounded-full text-[13px] font-semibold ${tab === t.id ? "bg-white text-ink shadow-sm" : "text-slate-600"}`}
          >
            {tr(t.label)}
          </button>
        ))}
      </div>
      <EmergencyNumbers />
      <div className="space-y-3.5 md:space-y-0 md:grid md:grid-cols-2 xl:grid-cols-4 md:gap-3">
        <Link to="/roads" className="bg-white border border-slate-200 rounded-[20px] px-3.5 py-3 flex items-center gap-3 hover:bg-slate-50">
          <span className="h-10 w-10 shrink-0 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
            <RoadIcon size={20} aria-hidden="true" />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-semibold">{tr("Roads")}</span>
            <span className="block text-xs text-slate-500">{tr("Check a road before you travel")}</span>
          </span>
          <ChevronRight size={18} className="text-slate-400" aria-hidden="true" />
        </Link>
        <Link to="/place" className="bg-white border border-slate-200 rounded-[20px] px-3.5 py-3 flex items-center gap-3 hover:bg-slate-50">
          <span className="h-10 w-10 shrink-0 rounded-xl bg-green-50 text-green-700 flex items-center justify-center">
            <House size={20} aria-hidden="true" />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-semibold">{tr("Check a place")}</span>
            <span className="block text-xs text-slate-500">{tr("Before you move, rent or send someone there")}</span>
          </span>
          <ChevronRight size={18} className="text-slate-400" aria-hidden="true" />
        </Link>
        <Link to="/missing" className="bg-white border border-slate-200 rounded-[20px] px-3.5 py-3 flex items-center gap-3 hover:bg-slate-50">
          <span className="h-10 w-10 shrink-0 rounded-xl bg-red-50 text-red-700 flex items-center justify-center">
            <UserRoundSearch size={20} aria-hidden="true" />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-semibold">{tr("Missing persons")}</span>
            <span className="block text-xs text-slate-500">{tr("See who is missing, or post someone")}</span>
          </span>
          <ChevronRight size={18} className="text-slate-400" aria-hidden="true" />
        </Link>
        <Link to="/groups" className="bg-white border border-slate-200 rounded-[20px] px-3.5 py-3 flex items-center gap-3 hover:bg-slate-50">
          <span className="h-10 w-10 shrink-0 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
            <UsersRound size={20} aria-hidden="true" />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-semibold">{tr("Groups")}</span>
            <span className="block text-xs text-slate-500">{tr("For your estate, school, church or market")}</span>
          </span>
          <ChevronRight size={18} className="text-slate-400" aria-hidden="true" />
        </Link>
      </div>
      {tab === "tips" && (
        <>
          <div className="rounded-[20px] p-4 text-white" style={{ background: today.color }}>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-white/80">{tr("Tip of the day · {0}", tr(today.title))}</p>
            <p className="mt-1 text-[15px] font-semibold leading-snug">{tr(today.tip)}</p>
          </div>
          <SeasonTips />
          <ul className="bg-white border border-slate-200 rounded-[20px] overflow-hidden divide-y divide-slate-100 lg:grid lg:grid-cols-2 lg:gap-3 lg:divide-y-0 lg:bg-transparent lg:border-0 lg:rounded-none lg:overflow-visible">
            {SAFETY_TIPS.map((t) => (
              <li key={t.id} className="flex gap-3 px-3.5 py-3 lg:bg-white lg:border lg:border-slate-200 lg:rounded-[18px] lg:p-4">
                <span className="h-10 w-10 shrink-0 rounded-xl flex items-center justify-center" style={{ background: t.bg, color: t.color }}>
                  <t.icon size={20} aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold">{tr(t.title)}</p>
                  <p className="text-[13px] text-slate-600 leading-snug">{tr(t.tip)}</p>
                </div>
              </li>
            ))}
          </ul>
          <section id="safe" aria-labelledby="safe-title" className="bg-white border border-slate-200 rounded-[20px] p-3.5 space-y-3">
            <h2 id="safe-title" className="text-[15px] font-bold flex items-center gap-2">
              <HeartHandshake size={18} className="text-green-600" aria-hidden="true" />
              {tr("How “I'm safe” works")}
            </h2>
            <SafeFlowPicture />
            <SafeExplainerList />
            <button type="button" onClick={() => setPeopleOpen(true)} className="w-full h-11 rounded-xl bg-green-600 text-white text-sm font-semibold">
              {myPeople.length ? tr("My people ({0})", myPeople.length) : tr("Set up My people")}
            </button>
          </section>
          <h2 className="pt-1 px-1 text-[13px] font-semibold uppercase tracking-wide text-slate-500">{tr("Alerts and your area")}</h2>
          <ExplainerSection id="push" />
          <ExplainerSection id="level" />
          <ExplainerSection id="watch" />
          <h2 className="pt-1 px-1 text-[13px] font-semibold uppercase tracking-wide text-slate-500">{tr("Roads, missing persons and groups")}</h2>
          <ExplainerSection id="roads" />
          <ExplainerSection id="place" />
          <ExplainerSection id="trip" />
          <ExplainerSection id="missing" />
          <ExplainerSection id="groups" />
        </>
      )}
      {tab === "reporting" && (
        <>
          <ol className="bg-white border border-slate-200 rounded-[20px] overflow-hidden divide-y divide-slate-100">
            {REPORTING_GUIDE.map((g, i) => (
              <li key={g.title} className="flex gap-3 px-3.5 py-3">
                <span className="h-7 w-7 shrink-0 rounded-full bg-blue-100 text-blue-700 text-sm font-bold flex items-center justify-center">{i + 1}</span>
                <div>
                  <p className="text-sm font-semibold">{tr(g.title)}</p>
                  <p className="text-[13px] text-slate-600 leading-snug">{tr(g.text)}</p>
                </div>
              </li>
            ))}
          </ol>
          <section aria-labelledby="sources-title" className="space-y-2 pt-1">
            <h2 id="sources-title" className="text-[15px] font-bold px-1">
              {tr("Where reports come from")}
            </h2>
            <ul className="bg-white border border-slate-200 rounded-[20px] overflow-hidden divide-y divide-slate-100">
              {REPORT_SOURCES.map((r) => {
                const S = SOURCE_ICON[r.kind];
                return (
                  <li key={r.kind} className="flex gap-3 px-3.5 py-3">
                    <span className={`h-9 w-9 shrink-0 rounded-xl flex items-center justify-center ${S.tone}`}>
                      <S.icon size={18} aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold">{tr(r.title)}</p>
                      <p className="text-[13px] text-slate-600 leading-snug">{tr(r.text)}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
          <section id="news" aria-labelledby="news-title" className="bg-white border border-slate-200 rounded-[20px] p-3.5 space-y-3">
            <h2 id="news-title" className="text-[15px] font-bold flex items-center gap-2">
              <Newspaper size={18} className="text-indigo-600" aria-hidden="true" />
              {tr("How news reports work")}
            </h2>
            <NewsExplainerList />
          </section>
          <h2 className="pt-1 px-1 text-[13px] font-semibold uppercase tracking-wide text-slate-500">{tr("More about reports")}</h2>
          <ExplainerSection id="buttons" />
          <ExplainerSection id="approx" />
          <ExplainerSection id="hideName" />
          <ExplainerSection id="verified" />
          <ExplainerSection id="badges" />
          <ExplainerSection id="held" />
        </>
      )}
      {tab === "account" && (
        <>
          {availableLanguages().length > 1 && (
            <button type="button" onClick={() => setLangOpen(true)} className="w-full bg-white border border-slate-200 rounded-[20px] px-3.5 h-14 flex items-center gap-3 text-left">
              <Languages size={20} className="text-blue-600 shrink-0" aria-hidden="true" />
              <span className="flex-1 text-[15px] font-medium">{tr("Language")}</span>
              <span className="text-sm text-slate-500">
                {languageInfo().native}
                {languageInfo().beta ? " · Beta" : ""}
              </span>
            </button>
          )}
          <ul className="bg-white border border-slate-200 rounded-[20px] overflow-hidden divide-y divide-slate-100">
            {ACCOUNT_REASONS.map((r) => (
              <li key={r.title} className="flex gap-3 px-3.5 py-3">
                <BadgeCheck size={22} className="text-blue-600 shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold">{tr(r.title)}</p>
                  <p className="text-[13px] text-slate-600 leading-snug">{tr(r.text)}</p>
                </div>
              </li>
            ))}
          </ul>
          {isGuest ? (
            <button type="button" onClick={() => openSignIn("account")} className="w-full h-[52px] rounded-2xl bg-blue-600 text-white font-semibold">
              {tr("Sign in / Sign up")}
            </button>
          ) : (
            <Link to="/account" className="w-full h-[52px] rounded-2xl border border-slate-300 bg-white font-semibold flex items-center justify-center">
              {tr("Go to your account")}
            </Link>
          )}
          <p className="text-xs text-slate-500 text-center">{tr("Without an account you can still view reports, call for help, and send one emergency quick report a day.")}</p>
          <Link to="/privacy" className="block text-center text-sm font-semibold text-blue-700">
            {tr("Privacy: what we keep about you")}
          </Link>
        </>
      )}
      {peopleOpen && <ImSafeSheet manageOnly onClose={() => setPeopleOpen(false)} />}
      {langOpen && <LanguageSheet onClose={() => setLangOpen(false)} />}
    </div>
  );
}
