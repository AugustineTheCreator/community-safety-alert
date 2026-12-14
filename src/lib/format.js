export const inputClass =
  "w-full border border-gray-300 rounded-lg p-3 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500";

export function formatTime(ts) {
  return ts?.toDate ? ts.toDate().toLocaleString() : "Just now";
}

// Prefer the short place name, fall back to the full address.
export function placeLabel(report) {
  return report.locationName || report.location || "Location not provided";
}
