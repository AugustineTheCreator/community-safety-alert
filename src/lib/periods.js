// Time windows for the dashboards. Loading only recent reports keeps the app fast
// as the database grows; "All time" is still one tap away.
import { Timestamp } from "firebase/firestore";

export const PERIODS = [
  { value: "7", label: "Last 7 days", days: 7 },
  { value: "30", label: "Last 30 days", days: 30 },
  { value: "90", label: "Last 90 days", days: 90 },
  { value: "all", label: "All time", days: null },
];

export const DEFAULT_PERIOD = "30";

export function periodCutoff(period) {
  const p = PERIODS.find((x) => x.value === period);
  if (!p || !p.days) return null;
  return Timestamp.fromMillis(Date.now() - p.days * 24 * 60 * 60 * 1000);
}

export function inPeriod(report, cutoff) {
  if (!cutoff) return true;
  const t = report.createdAt?.toMillis ? report.createdAt.toMillis() : Date.now();
  return t >= cutoff.toMillis();
}
