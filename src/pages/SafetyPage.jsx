// Safety tab: safety tips, how reporting works, and why to have an account.
import { Link, useSearchParams } from "react-router-dom";
import { BadgeCheck, Phone } from "lucide-react";
import { ACCOUNT_REASONS, EMERGENCY_NUMBERS, REPORTING_GUIDE, SAFETY_TIPS } from "../constants/safety";
import { useAuth } from "../auth/authContext";
import { useAppState } from "../state/appState";
import { tipOfTheDay } from "../lib/tips";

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

  return (
    <div className="max-w-lg mx-auto px-4 pt-[calc(20px+env(safe-area-inset-top))] pb-nav space-y-3.5">
      <div>
        <h1 className="text-2xl font-bold">Safety</h1>
        <p className="text-[13px] text-slate-600">Tips, how reporting works, and your account</p>
      </div>
      <div role="tablist" aria-label="Sections" className="grid grid-cols-3 bg-slate-200 rounded-full p-[3px]">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            onClick={() => setParams(t.id === "tips" ? {} : { tab: t.id }, { replace: true })}
            className={`h-[34px] rounded-full text-[13px] font-semibold ${tab === t.id ? "bg-white text-ink shadow-sm" : "text-slate-600"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <section aria-label="Emergency numbers" className="bg-red-50 border border-red-200 rounded-2xl p-3.5 space-y-2">
        {EMERGENCY_NUMBERS.map((n) => (
          <a key={n.number} href={`tel:${n.number}`} className="flex items-center gap-3">
            <span className="h-10 min-w-[56px] px-2 rounded-xl bg-red-600 text-white font-bold flex items-center justify-center gap-1.5">
              <Phone size={15} aria-hidden="true" />
              {n.number}
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-red-900">{n.label}</span>
              <span className="block text-xs text-red-900/70">{n.note}</span>
            </span>
          </a>
        ))}
      </section>

      {tab === "tips" && (
        <>
          <div className="rounded-[20px] p-4 text-white" style={{ background: today.color }}>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-white/80">Tip of the day · {today.title}</p>
            <p className="mt-1 text-[15px] font-semibold leading-snug">{today.tip}</p>
          </div>
          <ul className="bg-white border border-slate-200 rounded-[20px] overflow-hidden divide-y divide-slate-100">
            {SAFETY_TIPS.map((t) => (
              <li key={t.id} className="flex gap-3 px-3.5 py-3">
                <span className="h-10 w-10 shrink-0 rounded-xl flex items-center justify-center" style={{ background: t.bg, color: t.color }}>
                  <t.icon size={20} aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold">{t.title}</p>
                  <p className="text-[13px] text-slate-600 leading-snug">{t.tip}</p>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {tab === "reporting" && (
        <ol className="bg-white border border-slate-200 rounded-[20px] overflow-hidden divide-y divide-slate-100">
          {REPORTING_GUIDE.map((g, i) => (
            <li key={g.title} className="flex gap-3 px-3.5 py-3">
              <span className="h-7 w-7 shrink-0 rounded-full bg-blue-100 text-blue-700 text-sm font-bold flex items-center justify-center">{i + 1}</span>
              <div>
                <p className="text-sm font-semibold">{g.title}</p>
                <p className="text-[13px] text-slate-600 leading-snug">{g.text}</p>
              </div>
            </li>
          ))}
        </ol>
      )}

      {tab === "account" && (
        <>
          <ul className="bg-white border border-slate-200 rounded-[20px] overflow-hidden divide-y divide-slate-100">
            {ACCOUNT_REASONS.map((r) => (
              <li key={r.title} className="flex gap-3 px-3.5 py-3">
                <BadgeCheck size={22} className="text-blue-600 shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold">{r.title}</p>
                  <p className="text-[13px] text-slate-600 leading-snug">{r.text}</p>
                </div>
              </li>
            ))}
          </ul>
          {isGuest ? (
            <button type="button" onClick={() => openSignIn("account")} className="w-full h-[52px] rounded-2xl bg-blue-600 text-white font-semibold">
              Sign in / Sign up
            </button>
          ) : (
            <Link to="/account" className="w-full h-[52px] rounded-2xl border border-slate-300 bg-white font-semibold flex items-center justify-center">
              Go to your account
            </Link>
          )}
          <p className="text-xs text-slate-500 text-center">Without an account you can still view reports, call for help, and send one emergency quick report a day.</p>
        </>
      )}
    </div>
  );
}
