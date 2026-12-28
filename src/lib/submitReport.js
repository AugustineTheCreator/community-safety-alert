// Creating a report = one atomic batch of two writes:
//   1. the new incidents/{id} document
//   2. users/{uid}.lastReportAt = server time
// firestore.rules only accept the report if (2) happens in the same batch, and only
// accept (2) if this user's previous report was long enough ago:
//   members: 1 report per minute
//   guests:  1 (quick, emergency) report per day — marked "Unverified guest"
import { Timestamp, collection, doc, getDoc, serverTimestamp, writeBatch } from "firebase/firestore";
import { db } from "../firebase";
import { getCategory, getSeverity, hasValidCoords } from "../constants/categories";
import { firstName } from "../state/appState";
import { cleanArea } from "./areaTag";
import { areaOfPoint } from "./places";
import { tr, trn } from "../i18n";

export const MEMBER_COOLDOWN_SECONDS = 60; // matches firestore.rules
export const GUEST_COOLDOWN_SECONDS = 24 * 60 * 60; // matches firestore.rules

export class RateLimitError extends Error {
  constructor(secondsLeft, guest) {
    super(tr("Please wait before posting another report"));
    this.name = "RateLimitError";
    this.secondsLeft = secondsLeft;
    this.guest = guest;
  }
}

export class MissingLocationError extends Error {
  constructor() {
    super("A report needs a location on the map");
    this.name = "MissingLocationError";
  }
}

// "in 3 hours", "in 45 seconds"…
export function waitText(seconds) {
  if (seconds >= 3600) {
    const h = Math.ceil(seconds / 3600);
    return trn(h, "in {0} hour", "in {0} hours");
  }
  if (seconds >= 90) return tr("in {0} minutes", Math.ceil(seconds / 60));
  return tr("in {0} seconds", seconds);
}

// Seconds until this user may post again (0 = now). Best-effort: the rules are the real check.
export async function secondsUntilNextReport(user) {
  const cooldown = user.isAnonymous ? GUEST_COOLDOWN_SECONDS : MEMBER_COOLDOWN_SECONDS;
  try {
    const snap = await getDoc(doc(db, "users", user.uid));
    const last = snap.exists() ? snap.data().lastReportAt : null;
    if (!last?.toMillis) return 0;
    const elapsed = (Date.now() - last.toMillis()) / 1000;
    return Math.max(0, Math.ceil(cooldown - elapsed));
  } catch {
    return 0;
  }
}

// data: { typeValue, severity, description, location, locationName, area, coords, happenedAt }
// happenedAt: ms, only when it happened earlier than now.
// options: { hideName, quick }
export async function submitReport(user, data, { hideName = false, quick = false } = {}) {
  if (!hasValidCoords(data.coords)) throw new MissingLocationError();
  const guest = Boolean(user.isAnonymous);
  const wait = await secondsUntilNextReport(user);
  if (wait > 0) throw new RateLimitError(wait, guest);

  const category = getCategory(data.typeValue);
  const loc = data.location.trim().slice(0, 300);
  const report = {
    typeValue: category.value,
    type: category.label,
    severity: getSeverity(data.severity || category.defaultSeverity).value,
    description: (data.description || "").trim().slice(0, 1000) || `${category.short} reported`,
    location: loc,
    locationName: (data.locationName || loc).trim().slice(0, 300),
    coords: { lat: data.coords.lat, lng: data.coords.lng },
    reporterKind: guest ? "guest" : "member",
    hideName: guest ? true : Boolean(hideName),
    quick: Boolean(quick),
    status: "unverified",
    hidden: false,
    userId: user.uid,
    createdAt: serverTimestamp(),
  };
  if (data.happenedAt) Object.assign(report, { incidentAt: Timestamp.fromMillis(data.happenedAt), incidentPrecision: "time" });
  // By the real boundaries when they can be read in time: search results can name the wrong local government.
  const area = cleanArea({ ...data.area, ...(await areaOfPoint(data.coords.lat, data.coords.lng)) });
  if (area) report.area = area; // state / LGA / neighbourhood, for the stats pages
  const name = firstName(user);
  if (!guest && !hideName && name) report.reporterName = name.slice(0, 60);

  const reportRef = doc(collection(db, "incidents"));
  const batch = writeBatch(db);
  batch.set(reportRef, report);
  batch.set(doc(db, "users", user.uid), { lastReportAt: serverTimestamp() });
  try {
    await batch.commit();
  } catch (err) {
    if (err.code === "permission-denied") {
      // A denial right after a recent report is almost always the rate limit
      // (e.g. a report from another tab or device).
      const again = await secondsUntilNextReport(user);
      if (again > 0) throw new RateLimitError(again, guest);
    }
    throw err;
  }
  return reportRef.id;
}

// Who posted it, as shown on the report.
export function reporterLabel(r) {
  if (r.reporterKind === "news") {
    const n = r.source?.outlets?.length || 1;
    return tr("the news ({0})", (r.source?.outlet || tr("news report")) + (n > 1 ? tr(" +{0} more", n - 1) : ""));
  }
  if (r.reporterKind === "guest") return tr("an unverified guest");
  if (r.reporterKind === "member") return r.reporterName && !r.hideName ? r.reporterName : tr("a verified member");
  return tr("a community member"); // reports from before accounts were required
}
