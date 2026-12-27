// After every news-runner run (every 30 minutes, even when the runner itself is switched off):
// 1. recheck older news reports against today's rules, 2. link news with people's reports,
// 3. verify reports with enough proof (verify.js), 4. send phone notifications,
// 5. auto-close: mark quiet reports as Resolved.
import { autoCloseSettings, dueForClose, hoursText, limitHours, closable } from "../../src/lib/autoCloseRule.js";

import { heldQuietHours, stillHeld } from "../../src/lib/heldRule.js";
import { recheckReason } from "./pipeline.js";
import { linkOnce } from "./links.js";
import { pushOnce } from "./push.js";
import { verifyOnce } from "./verify.js";

const HOUR = 3600 * 1000;

// News reports posted under older rules: close the clear mistakes (arrests, quotes, statistics,
// rescues…), once each. Reports an admin has edited, published on request, or that were already
// auto-closed once (and so maybe reopened) are left alone.
export function recheckNews(open) {
  const out = [];
  for (const r of open) {
    if (r.reporterKind !== "news" || r.status !== "unverified" || r.binnedAt) continue;
    if (r.autoClosedAt || r.editedAt || r.source?.requestedBy) continue;
    const why = recheckReason(r.source?.headline, r.typeValue);
    if (why) out.push({ r, text: `Closed by the news runner on a recheck: ${why}. Reopen it if this is wrong.` });
  }
  return out;
}

// store: { getAutoClose(), openReports(), lastNoteMs(id), lastConfirmMs(id), closeReports(items), saveAutoCloseState(s) }
export async function autoCloseOnce({ store, now = Date.now(), log = console.log }) {
  const settings = autoCloseSettings(await store.getAutoClose());
  const all = await store.openReports();
  const rechecked = recheckNews(all);
  if (rechecked.length) {
    await store.closeReports(rechecked);
    for (const { r, text } of rechecked) log(`Recheck: ${r.id} ${text}`);
  }
  const closedIds = new Set(rechecked.map((x) => x.r.id));
  // Link news reports with people's reports about the same thing nearby.
  try {
    await linkOnce({ open: all.filter((r) => !closedIds.has(r.id)), linker: store.linkReports ? store : null, log });
  } catch (err) {
    console.error("Linking failed:", err);
  }
  try {
    const done = await verifyOnce({ open: all.filter((r) => !closedIds.has(r.id)), store, now, log });
    // The steps below see the new statuses.
    for (const { r } of done?.verified || []) r.status = "verified";
    for (const { r } of done?.withdrawn || []) r.status = "unverified";
  } catch (err) {
    console.error("Automatic verification failed:", err);
  }
  // Phone notifications for new urgent reports.
  try {
    await pushOnce({ open: all.filter((r) => !closedIds.has(r.id)), pusher: store.pusher || null, recent: store.allReports || null, now, log });
  } catch (err) {
    console.error("Phone notifications failed:", err);
  }
  // Marks the ones where people are still held after three days, so the app can show them however old.
  try {
    if (store.syncHeld) await store.syncHeld(all.filter((r) => !closedIds.has(r.id) && !r.hidden && stillHeld(r, now)).map((r) => r.id));
  } catch (err) {
    console.error("Still-held marks failed:", err);
  }
  if (!settings.enabled) {
    await store.saveAutoCloseState({ lastRunAt: new Date(now), enabled: false, closed: 0 });
    return { enabled: false, closed: [] };
  }
  const open = all.filter((r) => !closedIds.has(r.id) && closable(r, settings));
  const due = [];
  for (const r of open) {
    // People still held or missing: it stays open for months, whatever the limit for kidnappings is.
    const held = heldQuietHours(r);
    const hours = Math.max(limitHours(settings, r.typeValue), held);
    const limit = hours * HOUR;
    let last = Math.max(r.createdMs || 0, r.updatedMs || 0, r.editedMs || 0);
    // Cheap check first: anything touched recently isn't due, without reading its sub-lists.
    if (now - last < limit) continue;
    last = Math.max(last, await store.lastNoteMs(r.id));
    if (settings.countConfirmations) last = Math.max(last, await store.lastConfirmMs(r.id));
    if (now - last >= limit && dueForClose(r, settings, last, now)) due.push({ r, text: held ? `Closed automatically: no news about it for ${hoursText(hours)}` : `Closed automatically: no activity for ${hoursText(hours)}` });
  }
  if (due.length) await store.closeReports(due);
  await store.saveAutoCloseState({
    lastRunAt: new Date(now),
    enabled: true,
    checked: open.length,
    closed: due.length,
    sample: due.slice(0, 20).map(({ r }) => ({ id: r.id, typeValue: r.typeValue || "other", description: String(r.description || "").slice(0, 120) })),
  });
  log(`Auto-close: checked ${open.length}, closed ${due.length}`);
  return { enabled: true, closed: due.map((d) => d.r.id) };
}
