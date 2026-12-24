// Shared search: every word of the query must appear somewhere in the item (any order),
// case and accents ignored. "kidnap lekki" finds "Kidnapping reported in Lekki".
import { getCategory, reportTitle, getSeverity, getStatus } from "../constants/categories";

const fold = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export function tokens(q) {
  return fold(q)
    .split(/[\s,]+/)
    .map((t) => t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
    .filter(Boolean);
}

// fields: strings; the first ones count more when ranking.
export function matchScore(fields, toks) {
  if (!toks.length) return 1;
  const parts = fields.map(fold);
  const all = parts.join(" \u0001 ");
  let score = 0;
  for (const t of toks) {
    if (!all.includes(t)) return 0;
    const i = parts.findIndex((p) => p.includes(t));
    score += Math.max(1, 6 - i) + (new RegExp(`(?:^|[^\\p{L}\\p{N}])${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "u").test(all) ? 2 : 0);
  }
  return score;
}

export function reportFields(r) {
  const cat = getCategory(r.typeValue);
  const outlets = (r.source?.outlets || []).flatMap((o) => [o.name, o.headline]);
  const linked = (r.newsLinks || []).flatMap((l) => [l.outlet, l.headline]);
  return [
    r.source?.headline,
    r.description,
    r.location,
    r.locationName,
    r.type,
    cat?.label,
    cat?.short,
    reportTitle(r),
    r.area?.hood,
    r.area?.lga,
    r.area?.state,
    r.source?.outlet,
    ...outlets,
    ...linked,
    getSeverity(r.severity)?.label,
    getStatus(r.status)?.label,
    r.reporterKind === "news" ? "news" : "",
    r.id,
  ];
}

// Reports matching the query, best first (ties keep the incoming order).
export function searchReports(reports, q) {
  const toks = tokens(q);
  if (!toks.length) return reports;
  return reports
    .map((r, i) => ({ r, i, s: matchScore(reportFields(r), toks) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.r);
}
