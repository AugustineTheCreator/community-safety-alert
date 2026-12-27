// What the admin review queue counts as needing a look.
import { getSeverity, getStatus } from "../constants/categories";
import { flagCount, isOver } from "./community";
import { isAutoVerified } from "./proof";

const notFalse = (r) => getStatus(r.status).value !== "false";
export const QUEUES = {
  // News reports are published without review (they have their own tab); they come here only if flagged.
  review: (r) => getStatus(r.status).value === "unverified" && !r.hidden && r.reporterKind !== "news",
  flagged: (r) => flagCount(r) > 0 && !r.hidden && notFalse(r),
  // Flagged or hidden by the auto-moderation job (scripts/news/moderate.js).
  auto: (r) => Boolean(r.mod) && ["review", "hide"].includes(r.mod.verdict) && notFalse(r),
  urgent: (r) => getSeverity(r.severity).rank >= 3 && !isOver(r) && !r.hidden,
  verified: (r) => isAutoVerified(r),
  guests: (r) => r.reporterKind === "guest",
  all: () => true,
};
// Reports waiting for a decision, each counted once.
export const reportsWaiting = (reports) => reports.filter((r) => QUEUES.review(r) || QUEUES.flagged(r)).length;
