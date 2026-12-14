// Single source of truth for incident categories.
// Used by IncidentForm (classification) and ReportsDashboard (filters, cards, map markers).
// The `value` is what gets stored in Firestore as `typeValue` — never change existing values.

export const CATEGORIES = [
  { value: "fire", label: "Fire/Explosion", emoji: "🔥", colorHex: "#dc2626" }, // Red
  { value: "crime", label: "Crime/Theft", emoji: "🚔", colorHex: "#f59e0b" }, // Amber
  { value: "violence", label: "Violence/Unrest", emoji: "⚠️", colorHex: "#ea580c" }, // Orange
  { value: "accident", label: "Road Accident", emoji: "🚗", colorHex: "#2563eb" }, // Blue
  { value: "disaster", label: "Natural Disaster", emoji: "🌊", colorHex: "#7c3aed" }, // Purple
  { value: "medical", label: "Medical Emergency", emoji: "🏥", colorHex: "#16a34a" }, // Green
  { value: "other", label: "Other", emoji: "❓", colorHex: "#6b7280" }, // Grey
];

export const CATEGORY_BY_VALUE = Object.fromEntries(
  CATEGORIES.map((c) => [c.value, c])
);

// Always returns a category — unknown or missing values fall back to "Other",
// so one malformed document can never crash the dashboard.
export function getCategory(typeValue) {
  return CATEGORY_BY_VALUE[typeValue] || CATEGORY_BY_VALUE.other;
}

// Moderation statuses (stored as `status`). Older reports without one count as "unverified".
export const STATUSES = [
  { value: "unverified", label: "Unverified", emoji: "⏳", className: "bg-gray-100 text-gray-700 border-gray-200" },
  { value: "verified", label: "Verified", emoji: "✅", className: "bg-green-50 text-green-800 border-green-200" },
  { value: "resolved", label: "Resolved", emoji: "🏁", className: "bg-blue-50 text-blue-800 border-blue-200" },
  { value: "false", label: "False report", emoji: "🚫", className: "bg-red-50 text-red-800 border-red-200" },
];

export const STATUS_BY_VALUE = Object.fromEntries(STATUSES.map((s) => [s.value, s]));

export function getStatus(status) {
  return STATUS_BY_VALUE[status] || STATUS_BY_VALUE.unverified;
}

// True only for real, finite coordinates within valid ranges (0 is allowed).
export function hasValidCoords(coords) {
  if (!coords) return false;
  const { lat, lng } = coords;
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}
