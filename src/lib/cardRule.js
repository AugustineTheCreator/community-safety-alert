// What a shared link says about a report: its name, place, how serious, and where it stands now.
// Used by the link previewer on Cloudflare (scripts/preview/worker.js) for the words and by the news
// runner (scripts/news/card.js) for the picture, so the two always agree. English only: the person who
// gets a link has no language chosen yet.
import { whatOf } from "./whatRule.js";

// The same names and colours as src/constants/categories.js (that file needs the app's icons).
export const KINDS = {
  fire: { name: "Fire", color: "#dc2626" },
  crime: { name: "Crime or theft", color: "#b45309" },
  violence: { name: "Violence", color: "#c2410c" },
  kidnapping: { name: "Kidnapping / missing", color: "#be185d" },
  accident: { name: "Road accident", color: "#2563eb" },
  disaster: { name: "Flood or storm", color: "#7c3aed" },
  medical: { name: "Medical emergency", color: "#15803d" },
  hazard: { name: "Infrastructure hazard", color: "#0f766e" },
  suspicious: { name: "Suspicious activity", color: "#475569" },
  other: { name: "Incident", color: "#4b5563" },
};
export const kindOf = (r) => (Object.hasOwn(KINDS, r?.typeValue) ? r.typeValue : "other");
const SEVERITY = { low: "Low", medium: "Medium", high: "High", critical: "Critical" };

const ms = (t) => (t?.toMillis ? t.toMillis() : t instanceof Date ? t.getTime() : Number(t) || 0);
const clean = (s) => String(s || "").replace(/\s+/g, " ").trim();
export const cut = (s, n) => (clean(s).length > n ? `${clean(s).slice(0, n - 1).replace(/[\s,.;:]+\S*$/, "")}…` : clean(s));

export function cardFacts(r) {
  const at = ms(r.incidentAt) || ms(r.createdAt);
  const outlets = [...new Set([r.source?.name, ...(r.source?.outlets || []).map((o) => o?.name)].filter(Boolean))];
  // On record: a past incident the news only just told about. Saved as resolved, but nobody "resolved" it.
  const state =
    r.status === "false" ? "false" : r.source?.record && r.status === "resolved" ? "record" : r.status === "resolved" ? "resolved" : r.status === "verified" ? "verified" : "unverified";
  return {
    kind: kindOf(r),
    title: whatOf(r) || KINDS[kindOf(r)].name,
    place: cut(r.locationName || r.location || r.area || "Nigeria", 70),
    severity: SEVERITY[r.severity] || "",
    state,
    stateText: { false: "False report", record: "Past incident, on record", resolved: "Resolved", verified: "Verified", unverified: "Not verified yet" }[state],
    from: r.reporterKind === "news" ? `From the news${outlets.length ? `: ${outlets.slice(0, 2).join(", ")}${outlets.length > 2 ? ` and ${outlets.length - 2} more` : ""}` : ""}` : "Reported by a member of the public",
    day: at ? new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", day: "numeric", month: "short", year: "numeric" }).format(new Date(at)) : "",
    text: clean(r.description),
  };
}

// Raise it when the picture or its wording changes: every recent report is then drawn again.
export const CARD_VERSION = 3;

// Changes whenever anything drawn on the picture does, so an old picture is never shown for new facts.
export function cardSig(f) {
  let h = 5381;
  for (const c of [CARD_VERSION, f.kind, f.title, f.place, f.severity, f.state, f.from, f.day, f.text].join("|")) h = ((h * 33) ^ c.codePointAt(0)) >>> 0;
  return h.toString(36);
}
