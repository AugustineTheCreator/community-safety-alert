// Auto-close step, run with every news-runner run (every 30 minutes), even when the
// news runner itself is switched off. Marks quiet reports as Resolved.
import { autoCloseSettings, dueForClose, hoursText, limitHours, closable } from "../../src/lib/autoCloseRule.js";

const HOUR = 3600 * 1000;

// store: { getAutoClose(), openReports(), lastNoteMs(id), lastConfirmMs(id), closeReports(items), saveAutoCloseState(s) }
export async function autoCloseOnce({ store, now = Date.now(), log = console.log }) {
  const settings = autoCloseSettings(await store.getAutoClose());
  if (!settings.enabled) {
    await store.saveAutoCloseState({ lastRunAt: new Date(now), enabled: false, closed: 0 });
    return { enabled: false, closed: [] };
  }
  const open = (await store.openReports()).filter((r) => closable(r, settings));
  const due = [];
  for (const r of open) {
    const limit = limitHours(settings, r.typeValue) * HOUR;
    let last = Math.max(r.createdMs || 0, r.updatedMs || 0, r.editedMs || 0);
    // Cheap check first: anything touched recently isn't due, without reading its sub-lists.
    if (now - last < limit) continue;
    last = Math.max(last, await store.lastNoteMs(r.id));
    if (settings.countConfirmations) last = Math.max(last, await store.lastConfirmMs(r.id));
    if (dueForClose(r, settings, last, now)) due.push({ r, text: `Closed automatically: no activity for ${hoursText(limitHours(settings, r.typeValue))}` });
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
