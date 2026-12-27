import { tr } from "../i18n";
export const inputClass =
  "w-full border border-gray-300 rounded-lg p-3 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500";

export function formatTime(ts) {
  return ts?.toDate ? ts.toDate().toLocaleString() : tr("Just now");
}

// Prefer the short place name, fall back to the full address.
export function placeLabel(report) {
  return report.locationName || report.location || tr("Location not provided");
}

// The same in the middle of a sentence: "Reported yesterday".
export const timeAgoIn = (ts) => {
  const s = timeAgo(ts);
  return s.charAt(0).toLowerCase() + s.slice(1);
};

// "Just now", "5 min ago", "3 h ago", "Yesterday", "4 days ago", then the date.
export function timeAgo(ts) {
  if (!ts?.toMillis) return tr("Just now");
  const mins = Math.round((Date.now() - ts.toMillis()) / 60000);
  if (mins < 1) return tr("Just now");
  if (mins < 60) return tr("{0} min ago", mins);
  const hours = Math.round(mins / 60);
  if (hours < 24) return tr("{0} h ago", hours);
  const days = Math.round(hours / 24);
  if (days === 1) return tr("Yesterday");
  if (days < 7) return tr("{0} days ago", days);
  return new Date(ts.toMillis()).toLocaleDateString(); // some callers only have the time in ms
}
