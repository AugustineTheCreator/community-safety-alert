// "Mon 21 Dec, about 6:30 am": when an incident happened, in words, or null when it isn't known
// (people's reports are sent as it happens, unless they pick a time).
import { tr } from "../i18n";
import { lagosHour, whenMs } from "./happenedAt";

export const MAX_DAYS_AGO = 7; // how far back a new report may go (firestore.rules)
const TZ = "Africa/Lagos";
export function happenedText(r) {
  const p = r?.incidentPrecision;
  if (!r?.incidentAt || !p || p === "unknown") return null;
  const t = new Date(whenMs(r));
  const day = t.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: TZ });
  if (p === "day") return day;
  if (p === "time") return tr("{0}, about {1}", day, t.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: TZ }).toLowerCase());
  const h = lagosHour(t.getTime());
  return h < 6 ? tr("{0}, in the early hours", day) : h < 12 ? tr("{0}, in the morning", day) : h < 17 ? tr("{0}, in the afternoon", day) : h < 20 ? tr("{0}, in the evening", day) : tr("{0}, at night", day);
}

// For <input type="datetime-local">, in the device's own time.
export function toInput(t) {
  const d = new Date(t);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 16);
}
export const fromInput = (v) => (v ? new Date(v).getTime() || null : null);
// What's wrong with a picked time, or null.
export function timeProblem(t, maxDays = MAX_DAYS_AGO) {
  if (!t) return "Pick the date and time it happened.";
  if (t > Date.now() + 60e3) return "That time hasn't come yet. Check it.";
  if (t < Date.now() - maxDays * 24 * 3600e3) return maxDays === MAX_DAYS_AGO ? "Reports can be at most 7 days old." : "That's too long ago. Check the date.";
  return null;
}
