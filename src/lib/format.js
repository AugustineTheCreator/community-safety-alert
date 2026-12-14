export const inputClass =
  "w-full border border-gray-300 rounded-lg p-3 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500";

export function formatTime(ts) {
  return ts?.toDate ? ts.toDate().toLocaleString() : "Just now";
}

// Prefer the short place name, fall back to the full address.
export function placeLabel(report) {
  return report.locationName || report.location || "Location not provided";
}

// "Just now", "5 min ago", "3 h ago", "Yesterday", "4 days ago", then the date.
export function timeAgo(ts) {
  if (!ts?.toMillis) return "Just now";
  const mins = Math.round((Date.now() - ts.toMillis()) / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return ts.toDate().toLocaleDateString();
}
