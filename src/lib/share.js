// Sharing a report: link + short text, via WhatsApp, the phone's share sheet, or copy.
import { getCategory, getSeverity } from "../constants/categories";
import { confirmCount } from "./community";
import { placeLabel } from "./format";

export function reportUrl(id) {
  return `${window.location.origin}${import.meta.env.BASE_URL}report/${id}`;
}

export function shareText(report) {
  const cat = getCategory(report.typeValue).short;
  const desc = (report.description || "").length > 140 ? `${report.description.slice(0, 137)}…` : report.description || "";
  const sev = getSeverity(report.severity);
  const n = confirmCount(report);
  const confirmed = n > 0 ? ` (${n} ${n === 1 ? "person" : "people"} confirmed)` : "";
  return `⚠️ ${cat}${sev.rank >= 3 ? ` (${sev.label})` : ""} at ${placeLabel(report)}: ${desc}${confirmed}`;
}

export function whatsappLink(text, url) {
  return `https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`;
}

// Phone share sheet where available, otherwise copy the link. Returns "shared" | "copied" | "failed".
export async function shareOrCopy(text, url) {
  if (navigator.share) {
    try {
      await navigator.share({ title: "Community Safety Alert", text, url });
      return "shared";
    } catch (err) {
      if (err?.name === "AbortError") return "cancelled";
    }
  }
  try {
    await navigator.clipboard.writeText(`${text}\n${url}`);
    return "copied";
  } catch {
    return "failed";
  }
}
