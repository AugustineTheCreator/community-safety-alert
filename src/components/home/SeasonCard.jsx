// Home's seasonal card: a greeting, two safety tips that change daily, and what helps right now
// (I'm travelling, or more tips). One small card, only while a season is on; ✕ hides it for the day.
import { useState } from "react";
import { Link } from "react-router-dom";
import { Car, X } from "lucide-react";
import { TIP_ICONS, seasonTitle } from "../../lib/seasonIcons";
import { hideSeasonCard, previewSeason, useSeason } from "../../lib/seasonSettings";
import { tipsOfDay } from "../../lib/seasonRule";
import { useAlerts } from "../../lib/alertsContext";
import { tripOf } from "../../lib/trip";
import { SeasonMini } from "../shell/SeasonArt";
import TripSheet from "../TripSheet";
import { tr } from "../../i18n";

export default function SeasonCard() {
  const { main, local, season, day, preview, cardHidden } = useSeason();
  const { watched } = useAlerts();
  const [travel, setTravel] = useState(false);
  if (!season || cardHidden) return travel ? <TripSheet onClose={() => setTravel(false)} /> : null;
  const { accent, soft, ink } = season.color;
  const other = local && main && season === main ? local : null;
  const tips = [...tipsOfDay(season, day, other ? 1 : 2), ...(other ? tipsOfDay(other, day, 1) : [])];
  const canGo = season.travel && !tripOf(watched);
  return (
    <section aria-label={season.name} data-season={season.id} className="relative rounded-[20px] border p-4" style={{ background: soft, borderColor: `${accent}33`, color: ink }}>
      <div className="flex items-start gap-2.5 pr-8">
        <SeasonMini look={season.look} size={24} className="mt-px" />
        <h2 className="text-[15px] font-bold leading-snug">{seasonTitle(season)}</h2>
      </div>
      <button type="button" onClick={() => (preview ? previewSeason(null) : hideSeasonCard(season.id))} aria-label={tr("Hide for today")} className="absolute right-2 top-2 h-9 w-9 rounded-full flex items-center justify-center opacity-70 hover:opacity-100">
        <X size={17} aria-hidden="true" />
      </button>
      {other && <p className="mt-2 text-[13px] font-semibold">{seasonTitle(other)}</p>}
      <ul className="mt-2.5 space-y-2 lg:grid lg:grid-cols-2 lg:gap-x-6 lg:gap-y-2 lg:space-y-0">
        {tips.map((t) => {
          const Icon = TIP_ICONS[t.icon];
          return (
            <li key={t.title} className="flex gap-2.5 text-[13px] leading-snug">
              <Icon size={17} className="shrink-0 mt-px" style={{ color: accent }} aria-hidden="true" />
              <span>
                <span className="font-semibold">{tr(t.title)}</span>
                <span className="block">{tr(t.text)}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        {canGo && (
          <button type="button" onClick={() => setTravel(true)} className="h-10 px-4 rounded-xl text-white text-[13px] font-semibold inline-flex items-center gap-1.5" style={{ background: accent }}>
            <Car size={16} aria-hidden="true" />
            {tr("I'm travelling")}
          </button>
        )}
        <Link to="/safety#season" className="text-[13px] font-semibold underline underline-offset-2">
          {tr("More safety tips")}
        </Link>
        {preview && <span className="text-xs font-semibold rounded-full bg-white/70 px-2 py-0.5">Preview</span>}
      </div>
      {travel && <TripSheet onClose={() => setTravel(false)} />}
    </section>
  );
}
