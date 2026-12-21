// Weather heads-up from Open-Meteo (free, no key, non-commercial use, CC BY 4.0:
// the card shows "Weather data by Open-Meteo"). Cached per area for 30 minutes,
// so one phone makes at most ~2 requests an hour.
import { readJson, writeJson } from "./storage";
import { tr } from "../i18n";

const CACHE_KEY = "csa.weather.v1";
const TTL_MS = 30 * 60 * 1000;

// WMO weather codes → words and an icon name.
export function describeCode(code) {
  if (code === 0) return { text: "Clear", icon: "sun" };
  if (code <= 2) return { text: "Partly cloudy", icon: "cloud-sun" };
  if (code === 3) return { text: "Cloudy", icon: "cloud" };
  if (code === 45 || code === 48) return { text: "Fog", icon: "fog" };
  if (code >= 51 && code <= 57) return { text: "Drizzle", icon: "drizzle" };
  if (code === 61 || code === 80) return { text: "Light rain", icon: "rain" };
  if (code === 63 || code === 81) return { text: "Rain", icon: "rain" };
  if (code === 65 || code === 82) return { text: "Heavy rain", icon: "heavy" };
  if (code >= 95) return { text: "Thunderstorm", icon: "storm" };
  return { text: "Cloudy", icon: "cloud" };
}

const isRain = (c) => (c >= 61 && c <= 67) || (c >= 80 && c <= 82) || c >= 95;
const isHeavy = (c) => c === 65 || c === 82 || c >= 95;

function hourLabel(iso) {
  const h = Number(iso.slice(11, 13));
  if (h === 0) return tr("midnight");
  if (h === 12) return tr("noon");
  return h < 12 ? tr("{0} am", h) : tr("{0} pm", h - 12);
}

// Turns the forecast into one headline and an optional advice line.
export function summarise(data) {
  const temp = Math.round(data.current.temperature_2m);
  const now = data.current.weather_code;
  const times = data.hourly.time;
  const codes = data.hourly.weather_code;
  const probs = data.hourly.precipitation_probability || [];
  const nowIso = data.current.time.slice(0, 13);
  let start = Math.max(0, times.findIndex((t) => t.slice(0, 13) >= nowIso));
  const window = [];
  for (let i = start; i < Math.min(times.length, start + 12); i++) window.push(i);

  const rainAt = window.find((i) => isRain(codes[i]) && (probs[i] ?? 100) >= 50);
  const heavyAt = window.find((i) => isHeavy(codes[i]) && (probs[i] ?? 100) >= 50);
  const storm = window.some((i) => codes[i] >= 95 && (probs[i] ?? 100) >= 50);

  let headline;
  let advice = "";
  let level = "normal"; // normal | watch | warning
  if (isRain(now)) {
    headline = `${temp}° · ${tr("{0} now", tr(describeCode(now).text))}`;
    advice = isHeavy(now) ? tr("Flood-prone roads may be blocked. Avoid driving through water.") : tr("Roads may be slippery. Drive carefully.");
    level = isHeavy(now) ? "warning" : "watch";
  } else if (heavyAt !== undefined) {
    headline = `${temp}° · ${tr(storm ? "Storms from {0}" : "Heavy rain from {0}", hourLabel(times[heavyAt]))}`;
    advice = tr("Flood-prone roads may be blocked later. Plan your trip early.");
    level = "warning";
  } else if (rainAt !== undefined) {
    headline = `${temp}° · ${tr("Rain likely from {0}", hourLabel(times[rainAt]))}`;
    advice = tr("Carry an umbrella and allow extra travel time.");
    level = "watch";
  } else {
    headline = `${temp}° · ${tr(describeCode(now).text)}`;
    advice = data.current.temperature_2m >= 34 ? tr("Very hot. Drink water and avoid the midday sun.") : tr("No rain expected in the next 12 hours.");
    level = data.current.temperature_2m >= 34 ? "watch" : "normal";
  }
  return { temp, code: now, icon: describeCode(isRain(now) ? now : heavyAt !== undefined ? codes[heavyAt] : rainAt !== undefined ? codes[rainAt] : now).icon, headline, advice, level };
}

export async function getWeather(lat, lng) {
  const key = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  const cache = readJson(CACHE_KEY, {});
  const hit = cache[key];
  if (hit && Date.now() - hit.t < TTL_MS) return summarise(hit.v);

  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lng.toFixed(3)}` +
    "&current=temperature_2m,weather_code&hourly=weather_code,precipitation_probability" +
    "&forecast_hours=24&timezone=auto";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`Weather unavailable (HTTP ${res.status})`);
    const v = await res.json();
    if (!v?.current || !v?.hourly) throw new Error("Weather unavailable");
    // Keep only the latest few areas.
    const entries = Object.entries({ ...cache, [key]: { t: Date.now(), v } }).sort((a, b) => b[1].t - a[1].t).slice(0, 5);
    writeJson(CACHE_KEY, Object.fromEntries(entries));
    return summarise(v);
  } catch (err) {
    if (hit) return summarise(hit.v); // stale is better than nothing
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
