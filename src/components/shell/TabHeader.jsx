// Title for the four tab pages: same size, weight and spacing on each. During a season, its small
// drawing sits at the end of the line.
import { useSeason } from "../../lib/seasonSettings";
import { SeasonMini } from "./SeasonArt";

export default function TabHeader({ title, subtitle }) {
  const { season } = useSeason();
  return (
    <div className="flex items-start gap-3">
      <div className="flex-1 min-w-0">
        <h1 className="text-2xl font-bold leading-tight">{title}</h1>
        {subtitle && <p className="mt-0.5 text-[13px] text-slate-600">{subtitle}</p>}
      </div>
      {season && <SeasonMini look={season.look} size={26} className="mt-0.5" />}
    </div>
  );
}
