// When an incident happened (incidentAt), as opposed to when it was reported (createdAt), and how
// exactly that's known (incidentPrecision):
//   "time" a clock time · "part" a part of the day · "day" only the day · "unknown" not said
// People's reports without a time are sent as it happens, so their createdAt counts.
// No imports: used by the app, its statistics and the news runner.
const HOUR = 3600 * 1000;
const ms = (t) => (t?.toMillis ? t.toMillis() : t instanceof Date ? t.getTime() : typeof t === "number" ? t : 0);

export const whenMs = (r) => ms(r?.incidentAt) || ms(r?.createdAt);
// Is the time of day known well enough to count in "when it happens"?
export function timeKnown(r) {
  if (["time", "part"].includes(r?.incidentPrecision)) return true;
  return !r?.incidentPrecision && r?.reporterKind !== "news";
}
// Nigeria is UTC+1 all year.
export const lagosHour = (t) => new Date(t + HOUR).getUTCHours();
export const lagosWeekday = (t) => (new Date(t + HOUR).getUTCDay() + 6) % 7; // Monday = 0
export const PARTS = [
  { id: "night", label: "Night", from: 0, to: 6 },
  { id: "morning", label: "Morning", from: 6, to: 12 },
  { id: "afternoon", label: "Afternoon", from: 12, to: 18 },
  { id: "evening", label: "Evening", from: 18, to: 24 },
];
export const partOf = (t) => PARTS.find((p) => lagosHour(t) >= p.from && lagosHour(t) < p.to);
export const PRECISION_LABEL = { time: "Exact or about", part: "Part of the day", day: "Day only", unknown: "Not said" };
