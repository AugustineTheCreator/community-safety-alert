import { tr } from "../i18n";
// "Last seen: Ikeja, Lagos · 26 Dec, 4:30 pm"
export function seenAt(m) {
  const t = m.lastSeenAt?.toMillis?.();
  if (!t) return "";
  return new Date(t).toLocaleString("en-GB", { day: "numeric", month: "short", ...(m.timeKnown ? { hour: "numeric", minute: "2-digit", hour12: true } : {}), timeZone: "Africa/Lagos" });
}
export const seenText = (m) => `${tr("Last seen: {0}", m.place)} · ${seenAt(m)}`;
