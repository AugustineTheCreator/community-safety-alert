import { useEffect, useState } from "react";
import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudRainWind, CloudSun, Sun } from "lucide-react";
import { getWeather } from "../../lib/weather";
import { tr } from "../../i18n";

const ICONS = { sun: Sun, "cloud-sun": CloudSun, cloud: Cloud, fog: CloudFog, drizzle: CloudDrizzle, rain: CloudRain, heavy: CloudRainWind, storm: CloudLightning };

// Weather heads-up for the chosen area. Hidden quietly if it can't load.
export default function WeatherCard({ area }) {
  const [state, setState] = useState({ key: null, data: null });
  const key = area ? `${area.lat.toFixed(2)},${area.lng.toFixed(2)}` : null;

  useEffect(() => {
    if (!area) return;
    let cancelled = false;
    getWeather(area.lat, area.lng)
      .then((data) => !cancelled && setState({ key, data }))
      .catch(() => !cancelled && setState({ key, data: null }));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const w = state.key === key ? state.data : null;
  if (!area || !w) return null;
  const Icon = ICONS[w.icon] || Cloud;
  const tone = w.level === "warning" ? { box: "border-orange-200", tile: "bg-orange-50 text-orange-700" } : { box: "border-slate-200", tile: "bg-blue-50 text-blue-600" };
  return (
    <section aria-label={tr("Weather")} className={`bg-white border ${tone.box} rounded-[20px] p-3.5 flex items-center gap-3`}>
      <span className={`h-12 w-12 shrink-0 rounded-[14px] flex items-center justify-center ${tone.tile}`}>
        <Icon size={26} className={w.icon === "sun" ? "turn-slow" : "float-slow"} aria-hidden="true" />
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-[15px] font-semibold">{w.headline}</p>
        {w.advice && <p className="mt-0.5 text-[13px] text-slate-600 leading-snug">{w.advice}</p>}
        <p className="mt-1 text-[11px] text-slate-400">
          {tr(
            "Weather data by {0}",
            <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="underline">
              {tr("Open-Meteo")}
            </a>,
          )}
        </p>
      </div>
    </section>
  );
}
