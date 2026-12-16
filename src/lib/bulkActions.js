// Selection state for bulk actions, and the standard action list (see components/BulkBar).
import { useCallback, useMemo, useState } from "react";

// Selected ids, kept only for reports still in `items` (so a report that disappears is dropped).
export function useSelection(items) {
  const [picked, setPicked] = useState(() => new Set());
  const ids = useMemo(() => new Set(items.map((r) => r.id)), [items]);
  const selected = useMemo(() => items.filter((r) => picked.has(r.id)), [items, picked]);
  const toggle = useCallback(
    (id) =>
      setPicked((p) => {
        const n = new Set(p);
        if (n.has(id)) n.delete(id);
        else n.add(id);
        return n;
      }),
    []
  );
  const selectAll = useCallback((list) => setPicked(new Set(list.map((r) => r.id))), []);
  const clear = useCallback(() => setPicked(new Set()), []);
  return { selected, isSelected: (id) => picked.has(id) && ids.has(id), toggle, selectAll, clear, count: selected.length };
}

// The standard set of actions, filtered by role. Pass `only` to pick some.
export function reportActions({ user, isAdmin, bulk, only }) {
  const s = (n) => `${n} report${n === 1 ? "" : "s"}`;
  const list = [
    { id: "resolve", label: "Mark resolved", tone: "primary", title: "Mark as resolved?", text: (n) => `${s(n)} will be marked Resolved (over). Their pins fade on the map and they stop counting as live.`, confirmLabel: (n) => `Resolve ${n}`, run: (sel) => bulk.bulkModerate(user, sel, { status: "resolved" }) },
    { id: "verify", label: "Verify", title: "Mark as verified?", text: (n) => `${s(n)} will be marked Verified.`, confirmLabel: (n) => `Verify ${n}`, run: (sel) => bulk.bulkModerate(user, sel, { status: "verified" }) },
    { id: "false", label: "Mark false", title: "Mark as false and hide?", text: (n) => `${s(n)} will be marked False report and hidden from the public.`, confirmLabel: (n) => `Mark ${n} false`, tone: "danger", run: (sel) => bulk.bulkModerate(user, sel, { status: "false", hidden: true }) },
    { id: "reopen", label: "Reopen", title: "Reopen as unverified?", text: (n) => `${s(n)} go back to Unverified (live).`, confirmLabel: (n) => `Reopen ${n}`, run: (sel) => bulk.bulkModerate(user, sel, { status: "unverified" }) },
    { id: "hide", label: "Hide", title: "Hide from the public?", text: (n) => `${s(n)} will be hidden. Admins and moderators still see them.`, confirmLabel: (n) => `Hide ${n}`, run: (sel) => bulk.bulkModerate(user, sel, { hidden: true }) },
    { id: "unhide", label: "Unhide", title: "Show to the public again?", text: (n) => `${s(n)} will be visible again.`, confirmLabel: (n) => `Unhide ${n}`, run: (sel) => bulk.bulkModerate(user, sel, { hidden: false }) },
    { id: "kind", admin: true, label: "Change kind", fields: "kind", title: "Change kind or seriousness", text: (n) => `Pick what to set on ${s(n)}. Descriptions stay as they are.`, confirmLabel: (n) => `Update ${n}`, run: (sel, v) => bulk.bulkEdit(user, sel, { typeValue: v.typeValue, severity: v.severity }) },
    { id: "bin", admin: true, label: "Move to Bin", tone: "danger", fields: "reason", title: "Move to the Bin?", text: (n) => `${s(n)} will be hidden from everyone but admins. You can restore them from the Bin.`, confirmLabel: (n) => `Bin ${n}`, run: (sel, v) => bulk.bulkBin(user, sel, v.reason) },
  ];
  return list.filter((a) => (isAdmin || !a.admin) && (!only || only.includes(a.id)));
}
