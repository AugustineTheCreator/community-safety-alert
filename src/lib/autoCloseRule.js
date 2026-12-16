// The auto-close rule: reports that have gone quiet for long enough are marked Resolved,
// so the map doesn't show old incidents as still happening. Plain functions with no imports,
// shared by the app (admin settings card) and the runner on GitHub Actions (scripts/news).
// Settings live in settings/autoClose; admins change them in the dashboard.

export const AUTO_CLOSE_KINDS = [
  { value: "accident", label: "Road accident / traffic" },
  { value: "crime", label: "Crime / theft" },
  { value: "fire", label: "Fire / explosion" },
  { value: "suspicious", label: "Suspicious activity" },
  { value: "violence", label: "Violence / unrest" },
  { value: "hazard", label: "Infrastructure hazard" },
  { value: "medical", label: "Medical emergency" },
  { value: "other", label: "Other" },
  { value: "disaster", label: "Flood / storm / natural disaster" },
  { value: "kidnapping", label: "Kidnapping / missing person" },
];

export const DEFAULT_AUTO_CLOSE = {
  enabled: true,
  includeVerified: true,
  countConfirmations: true,
  hours: { accident: 12, crime: 12, fire: 12, suspicious: 12, violence: 24, hazard: 24, medical: 24, other: 24, disaster: 72, kidnapping: 168 },
};

export const MIN_HOURS = 1;
export const MAX_HOURS = 720; // 30 days

export const clampHours = (h) => Math.min(MAX_HOURS, Math.max(MIN_HOURS, Math.round(Number(h) || 0)));

// Saved settings merged over the defaults (missing or bad values fall back to the default).
export function autoCloseSettings(saved) {
  const s = saved || {};
  const hours = {};
  for (const k of AUTO_CLOSE_KINDS) {
    const v = s.hours?.[k.value];
    hours[k.value] = Number.isFinite(v) && v > 0 ? clampHours(v) : DEFAULT_AUTO_CLOSE.hours[k.value];
  }
  return {
    enabled: typeof s.enabled === "boolean" ? s.enabled : DEFAULT_AUTO_CLOSE.enabled,
    includeVerified: typeof s.includeVerified === "boolean" ? s.includeVerified : DEFAULT_AUTO_CLOSE.includeVerified,
    countConfirmations: typeof s.countConfirmations === "boolean" ? s.countConfirmations : DEFAULT_AUTO_CLOSE.countConfirmations,
    hours,
  };
}

export const limitHours = (settings, typeValue) => settings.hours[typeValue] ?? settings.hours.other;

// Can this report be auto-closed at all (before looking at its activity)?
// Reports closed once by the rule and then reopened by a moderator are never closed again.
export function closable(r, settings) {
  if (!r || r.binnedAt || r.endedAt || r.autoClosedAt) return false;
  const status = typeof r.status === "string" ? r.status : "unverified";
  return status === "unverified" || (settings.includeVerified && status === "verified");
}

// "2 days", "12 hours"
export function hoursText(h) {
  if (h >= 48 && h % 24 === 0) return `${h / 24} days`;
  if (h === 24) return "1 day";
  return `${h} hour${h === 1 ? "" : "s"}`;
}

// lastActivityMs: newest of created, edited, updated, last update note and (if counted) last confirmation.
export function dueForClose(r, settings, lastActivityMs, now = Date.now()) {
  if (!settings.enabled || !closable(r, settings)) return false;
  return now - lastActivityMs >= limitHours(settings, r.typeValue) * 3600 * 1000;
}
