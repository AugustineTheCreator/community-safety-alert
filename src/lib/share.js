// Sharing a report (or the app): link + short text, to any app on the phone, to a few
// popular apps directly, as a picture of the report, or by copying the link.
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase";
import { getCategory, reportTitle, getSeverity, getStatus } from "../constants/categories";
import { confirmCount } from "./community";
import { isRecord } from "./news";
import { placeLabel, timeAgo } from "./format";
import { tr, trn } from "../i18n";

const APP_URL = () => `${window.location.origin}${import.meta.env.BASE_URL}`;

// Shared links point at the app's front page with ?r=<id>. That page always loads (a direct
// /report/<id> link is served by GitHub Pages as a "not found" page, which WhatsApp and
// others won't preview), so the link shows the app's preview card, then opens the report.
// With the link previewer set up (scripts/preview/worker.js), the link shows the report itself: what,
// where, how serious and a picture. It then opens the same page in the app.
const PREVIEWER = "https://csa.communitysafetyalert.workers.dev";
export function reportUrl(id) {
  if (PREVIEWER) return `${PREVIEWER}/r/${encodeURIComponent(id)}`;
  return `${APP_URL()}?r=${encodeURIComponent(id)}`;
}
export const appUrl = () => (PREVIEWER ? `${PREVIEWER}/app` : `${APP_URL()}?s=invite`);

// The message sent with a report: what, where, when, and how many people confirmed it.
export function shareText(report) {
  const cat = tr(reportTitle(report));
  const desc = (report.description || "").length > 180 ? `${report.description.slice(0, 177)}…` : report.description || "";
  const sev = getSeverity(report.severity);
  const n = confirmCount(report);
  const when = timeAgo(report.createdAt);
  const past = isRecord(report); // happened before; the news only just told about it
  const lines = [
    `${past ? "🗂️" : "⚠️"} ${cat}${sev.rank >= 3 && !past ? ` (${tr(sev.label)})` : ""}: ${placeLabel(report)}`,
    desc,
    past ? tr("Past incident · on record") : tr("Reported {0}", when === tr("Just now") ? tr("just now") : when) + (n > 0 ? ` · ${trn(n, "{0} person confirmed", "{0} people confirmed")}` : ""),
    past ? "" : tr("Stay safe, and pass it on to people nearby."),
  ];
  return lines.filter(Boolean).join("\n");
}

// Ready messages for inviting people to the app.
export const INVITE_TEMPLATES = [
  {
    id: "friends",
    label: "Friends",
    text: "I use Community Safety Alert to see fires, accidents, kidnappings and other emergencies near me as they happen, and to report them in seconds. It's free. Join me so we can keep each other safe 👇",
  },
  {
    id: "family",
    label: "Family group",
    text: "Family, please install Community Safety Alert. It warns you about emergencies around you, and you can tap “I'm safe” to let us know you're okay when something happens nearby. It's free 👇",
  },
  {
    id: "estate",
    label: "Estate / street",
    text: "Neighbours, let's use Community Safety Alert for our area: report fires, robberies, accidents and suspicious activity in seconds, and see what others report nearby in real time. It's free 👇",
  },
];
// Read when used, so it's in the chosen language.
export const appShareText = () => tr(INVITE_TEMPLATES[0].text);

// One block of text with the link at the end. Sent as text alone, because many apps
// (WhatsApp on Android among them) keep only the link when given text and a link separately.
export const fullMessage = (text, url) => [String(text || "").trim(), url].filter(Boolean).join("\n\n");

export function whatsappLink(text, url) {
  return `https://wa.me/?text=${encodeURIComponent(fullMessage(text, url))}`;
}

// Apps we can open directly with the message filled in.
export function shareTargets(text, url, subject = "Community Safety Alert") {
  const both = encodeURIComponent(fullMessage(text, url));
  return [
    { id: "whatsapp", label: "WhatsApp", href: `https://wa.me/?text=${both}`, bg: "#25D366", glyph: "W" },
    { id: "telegram", label: "Telegram", href: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`, bg: "#229ED9", glyph: "T" },
    { id: "x", label: "X", href: `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`, bg: "#0f172a", glyph: "X" },
    { id: "facebook", label: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`, bg: "#1877F2", glyph: "f" },
    { id: "sms", label: "Text", href: `sms:?&body=${both}`, bg: "#16a34a", icon: "sms" },
    { id: "email", label: "Email", href: `mailto:?subject=${encodeURIComponent(subject)}&body=${both}`, bg: "#64748b", icon: "mail" },
  ];
}

export const canNativeShare = () => typeof navigator !== "undefined" && typeof navigator.share === "function";

// The phone's own share sheet (every app on the phone). Returns "shared" | "cancelled" | "unavailable".
export async function nativeShare({ title = "Community Safety Alert", text, url, files }) {
  if (!canNativeShare()) return "unavailable";
  if (files && !(navigator.canShare && navigator.canShare({ files }))) return "unavailable";
  try {
    await navigator.share(files ? { title, text: fullMessage(text, url), files } : { title, text: fullMessage(text, url) });
    return "shared";
  } catch (err) {
    return err?.name === "AbortError" ? "cancelled" : "unavailable";
  }
}

export async function copyLink(text, url) {
  try {
    await navigator.clipboard.writeText(text ? fullMessage(text, url) : url);
    return true;
  } catch {
    return false;
  }
}

// Phone share sheet where available, otherwise copy the link. Returns "shared" | "cancelled" | "copied" | "failed".
export async function shareOrCopy(text, url) {
  const r = await nativeShare({ text, url });
  if (r === "shared" || r === "cancelled") return r;
  return (await copyLink(text, url)) ? "copied" : "failed";
}

export const SHARE_CHANNELS = ["phone", "whatsapp", "telegram", "x", "facebook", "sms", "email", "copy", "image"];

// Counts shares for the admin stats: which channel, and which report (if any). Nothing else.
export function logShare(user, channel, reportId = null) {
  if (!user?.uid || !SHARE_CHANNELS.includes(channel)) return;
  addDoc(collection(db, "shares"), {
    uid: user.uid,
    channel,
    reportId: reportId || null,
    at: serverTimestamp(),
  }).catch(() => {});
}

// ---- A picture of the report (1080 wide), for WhatsApp Status, Instagram and the like ----

function wrap(ctx, text, maxWidth, maxLines) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  let used = 0;
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = w;
      if (lines.length === maxLines) break;
    } else line = next;
    used += 1;
  }
  if (lines.length < maxLines && line) lines.push(line);
  if (used < words.length || (lines.length === maxLines && line && !lines.includes(line))) {
    let last = lines[lines.length - 1];
    while (ctx.measureText(`${last}…`).width > maxWidth && last.length) last = last.slice(0, -1);
    lines[lines.length - 1] = `${last.trimEnd()}…`;
  }
  return lines;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function pill(ctx, x, y, text, bg, fg, size = 32) {
  ctx.font = `700 ${size}px Inter, system-ui, sans-serif`;
  const w = ctx.measureText(text).width + size * 1.2;
  const h = size * 1.8;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + size * 0.6, y + h / 2 + 1);
  ctx.textBaseline = "alphabetic";
  return w;
}

const SEV_COLORS = { critical: ["#dc2626", "#fff"], high: ["#ea580c", "#fff"], medium: ["#fef3c7", "#92400e"], low: ["#e2e8f0", "#334155"] };
const STATUS_COLORS = { verified: ["#dcfce7", "#166534"], resolved: ["#dbeafe", "#1e40af"], false: ["#ffe4e6", "#9f1239"] };

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function whenText(ts) {
  const t = ts?.toMillis ? ts.toMillis() : null;
  if (!t) return tr("Just now");
  return new Date(t).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Africa/Lagos" });
}

export async function reportImage(report) {
  try {
    await Promise.all([document.fonts?.load("800 80px Inter"), document.fonts?.load("700 56px Inter"), document.fonts?.load("500 32px Inter")]);
  } catch {
    /* the system font is fine */
  }
  const W = 1080;
  const cat = getCategory(report.typeValue);
  const sev = getSeverity(report.severity);
  const status = getStatus(report.status).value;
  const n = confirmCount(report);

  // Measure first, so the card fits its text.
  const probe = document.createElement("canvas").getContext("2d");
  probe.font = "700 56px Inter, system-ui, sans-serif";
  const desc = wrap(probe, report.description, W - 200, 6);
  probe.font = "600 40px Inter, system-ui, sans-serif";
  const place = wrap(probe, placeLabel(report), W - 200, 2);
  const cardTop = 270;
  const descTop = cardTop + 200;
  const placeTop = descTop + desc.length * 74 + 50;
  const cardBottom = placeTop + place.length * 54 + 80;
  const H = Math.max(1080, cardBottom + 190);

  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#F4F6FA";
  ctx.fillRect(0, 0, W, H);

  // Header band in the category colour.
  ctx.fillStyle = cat.colorHex;
  ctx.fillRect(0, 0, W, 330);
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.font = "700 34px Inter, system-ui, sans-serif";
  ctx.fillText("SAFETY ALERT", 90, 115);
  ctx.fillStyle = "#fff";
  ctx.font = "800 84px Inter, system-ui, sans-serif";
  ctx.fillText(reportTitle(report), 90, 215);

  // White card.
  roundRect(ctx, 50, cardTop, W - 100, cardBottom - cardTop, 44);
  ctx.fillStyle = "#fff";
  ctx.shadowColor = "rgba(15,23,42,0.10)";
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 12;
  ctx.fill();
  ctx.shadowColor = "transparent";

  let x = 100;
  const [sb, sf] = SEV_COLORS[sev.value] || SEV_COLORS.medium;
  x += pill(ctx, x, cardTop + 50, sev.label, sb, sf) + 14;
  if (STATUS_COLORS[status]) pill(ctx, x, cardTop + 50, getStatus(status).label, ...STATUS_COLORS[status]);
  else pill(ctx, x, cardTop + 50, tr("Unverified"), "#f1f5f9", "#475569");

  ctx.fillStyle = "#0f172a";
  ctx.font = "700 56px Inter, system-ui, sans-serif";
  desc.forEach((l, i) => ctx.fillText(l, 100, descTop + i * 74));

  ctx.fillStyle = "#e2e8f0";
  ctx.fillRect(100, placeTop - 62, W - 200, 2);
  ctx.fillStyle = "#1e293b";
  ctx.font = "600 40px Inter, system-ui, sans-serif";
  place.forEach((l, i) => ctx.fillText(l, 100, placeTop + i * 54));
  ctx.fillStyle = "#64748b";
  ctx.font = "500 32px Inter, system-ui, sans-serif";
  ctx.fillText(`${whenText(report.createdAt)}${n ? ` · ${n} ${n === 1 ? "person" : "people"} confirmed` : ""}`, 100, placeTop + place.length * 54 + 6);

  // Footer: the app.
  const fy = cardBottom + 50;
  const icon = await loadImage(`${import.meta.env.BASE_URL}icons/icon.svg`);
  if (icon) ctx.drawImage(icon, 90, fy, 92, 92);
  ctx.fillStyle = "#0f172a";
  ctx.font = "700 40px Inter, system-ui, sans-serif";
  ctx.fillText("Community Safety Alert", 206, fy + 40);
  ctx.fillStyle = "#475569";
  ctx.font = "500 29px Inter, system-ui, sans-serif";
  ctx.fillText(tr("Open the app for live updates · Stay safe"), 206, fy + 82);

  return new Promise((resolve) => c.toBlob((b) => resolve(b), "image/png"));
}

// ---- A picture inviting people to the app (1080 × 1350), for WhatsApp Status and the like ----

export async function inviteImage(link) {
  try {
    await Promise.all([document.fonts?.load("800 80px Inter"), document.fonts?.load("700 44px Inter"), document.fonts?.load("500 32px Inter")]);
  } catch {
    /* the system font is fine */
  }
  const W = 1080;
  const H = 1350;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 0, 620);
  g.addColorStop(0, "#1d4ed8");
  g.addColorStop(1, "#2563eb");
  ctx.fillStyle = "#F4F6FA";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, 620);

  const icon = await loadImage(`${import.meta.env.BASE_URL}icons/icon.svg`);
  if (icon) ctx.drawImage(icon, 90, 100, 130, 130);
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.font = "700 34px Inter, system-ui, sans-serif";
  ctx.fillText("COMMUNITY SAFETY ALERT", 90, 310);
  ctx.fillStyle = "#fff";
  ctx.font = "800 76px Inter, system-ui, sans-serif";
  wrap(ctx, tr("Know what's happening around you"), W - 180, 2).forEach((l, i) => ctx.fillText(l, 90, 405 + i * 92));

  roundRect(ctx, 50, 560, W - 100, 560, 44);
  ctx.fillStyle = "#fff";
  ctx.shadowColor = "rgba(15,23,42,0.10)";
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 12;
  ctx.fill();
  ctx.shadowColor = "transparent";

  const points = [
    ["#dc2626", "See emergencies near you", "Fires, accidents, kidnappings, floods, in real time"],
    ["#ea580c", "Report in seconds", "One tap, your location attached"],
    ["#16a34a", "Tell your people you're safe", "With one tap on WhatsApp or SMS"],
  ];
  points.forEach(([color, title, sub], i) => {
    const y = 650 + i * 160;
    ctx.beginPath();
    ctx.arc(128, y + 22, 30, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = "800 34px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(String(i + 1), 128, y + 34);
    ctx.textAlign = "left";
    ctx.fillStyle = "#0f172a";
    ctx.font = "700 44px Inter, system-ui, sans-serif";
    ctx.fillText(title, 190, y + 22);
    ctx.fillStyle = "#475569";
    ctx.font = "500 32px Inter, system-ui, sans-serif";
    ctx.fillText(sub, 190, y + 72);
  });

  ctx.fillStyle = "#0f172a";
  ctx.font = "700 40px Inter, system-ui, sans-serif";
  ctx.fillText(tr("Free · Works on any phone"), 90, 1200);
  ctx.fillStyle = "#2563eb";
  ctx.font = "600 32px Inter, system-ui, sans-serif";
  let shown = String(link || "").replace(/^https?:\/\//, "").replace(/\?.*$/, "");
  while (ctx.measureText(shown).width > W - 180 && shown.length > 10) shown = shown.slice(0, -1);
  ctx.fillText(shown, 90, 1260);

  return new Promise((resolve) => c.toBlob((b) => resolve(b), "image/png"));
}
