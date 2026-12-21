// Bulk actions: tick boxes on report cards, a bar at the bottom while something is selected,
// and a confirm sheet before anything is changed.
import { useState } from "react";
import { createPortal } from "react-dom";
import { CheckSquare, Loader2, Square, X } from "lucide-react";
import { CATEGORIES, SEVERITIES } from "../constants/categories";
import Sheet from "./shell/Sheet";

// The tick box on a card.
export function SelectBox({ checked, onChange, label = "Select this report" }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onChange();
      }}
      className={`h-8 w-8 shrink-0 rounded-lg flex items-center justify-center ${checked ? "text-blue-600" : "text-slate-400 hover:text-slate-600"}`}
    >
      {checked ? <CheckSquare size={22} aria-hidden="true" /> : <Square size={22} aria-hidden="true" />}
    </button>
  );
}

// "Select all 48 shown" / "Clear selection" under the filters.
export function SelectAllRow({ shown, selection }) {
  if (!shown.length) return null;
  const all = shown.every((r) => selection.isSelected(r.id));
  return (
    <button
      type="button"
      onClick={() => (all ? selection.clear() : selection.selectAll(shown))}
      className="h-9 px-3 rounded-xl border border-slate-300 bg-white text-[13px] font-semibold inline-flex items-center gap-1.5"
    >
      {all ? <CheckSquare size={16} className="text-blue-600" aria-hidden="true" /> : <Square size={16} aria-hidden="true" />}
      {all ? "Clear selection" : `Select all ${shown.length} shown`}
    </button>
  );
}

const TONES = {
  default: "bg-white border border-slate-300 text-slate-800",
  primary: "bg-blue-600 text-white",
  danger: "bg-rose-600 text-white",
};

// actions: [{ id, label, tone?, title, text(n), confirmLabel, fields?: "reason" | "kind", run(selected, values) → count }]
export default function BulkBar({ selection, actions, onDone }) {
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [values, setValues] = useState({ reason: "", typeValue: "", severity: "" });
  const n = selection.count;

  async function confirm() {
    setBusy(true);
    setError("");
    try {
      const done = await open.run(selection.selected, values);
      selection.clear();
      setOpen(null);
      onDone?.(open.doneText ? open.doneText(done) : `Done: ${done} report${done === 1 ? "" : "s"} changed.`);
    } catch (err) {
      console.error(err);
      setError(err.code === "permission-denied" ? "Permission denied. Check your role, or that the latest rules are published." : "Something failed part-way. Some reports may have changed; refresh and check.");
    } finally {
      setBusy(false);
    }
  }

  const kindMissing = open?.fields === "kind" && !values.typeValue && !values.severity;

  return (
    <>
      {n > 0 && <div aria-hidden="true" className="h-32" />}
      {n > 0 &&
        createPortal(
          <div className="fixed-layer fixed inset-x-0 lg:left-[264px] bottom-0 z-[960] px-3 pb-[calc(12px+env(safe-area-inset-bottom))] pointer-events-none">
            <div className="pointer-events-auto max-w-3xl mx-auto bg-slate-900 text-white rounded-[22px] shadow-2xl p-2.5 space-y-2 anim-rise" role="region" aria-label="Bulk actions">
              <div className="flex items-center gap-2 px-1.5">
                <p className="text-sm font-semibold flex-1">{n} selected</p>
                <button type="button" onClick={selection.clear} className="h-8 px-2.5 rounded-lg text-[13px] font-semibold text-slate-300 hover:text-white inline-flex items-center gap-1">
                  <X size={15} aria-hidden="true" />
                  Clear
                </button>
              </div>
              <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                {actions.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => {
                      setValues({ reason: "", typeValue: "", severity: "" });
                      setError("");
                      setOpen(a);
                    }}
                    className={`h-10 px-3.5 rounded-xl text-[13px] font-semibold whitespace-nowrap ${a.tone === "danger" ? "bg-rose-600" : a.tone === "primary" ? "bg-blue-600" : "bg-white/10 hover:bg-white/20"}`}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            </div>
          </div>,
          document.body
        )}

      {open && (
        <Sheet title={open.title} onClose={() => !busy && setOpen(null)}>
          <div className="space-y-3 pt-1">
            <h2 className="text-lg font-bold pr-10">{open.title}</h2>
            <p className="text-sm text-slate-600">{open.text(n)}</p>
            {open.fields === "reason" && (
              <label className="block">
                <span className="text-xs font-semibold text-slate-600">Reason (optional, saved with each report)</span>
                <input
                  value={values.reason}
                  maxLength={200}
                  onChange={(e) => setValues((v) => ({ ...v, reason: e.target.value }))}
                  placeholder="e.g. Old, no longer happening"
                  className="mt-1 w-full h-11 rounded-xl border border-slate-300 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </label>
            )}
            {open.fields === "kind" && (
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-xs font-semibold text-slate-600">Kind</span>
                  <select value={values.typeValue} onChange={(e) => setValues((v) => ({ ...v, typeValue: e.target.value }))} className="mt-1 w-full h-11 rounded-xl border border-slate-300 px-2 text-sm bg-white">
                    <option value="">Keep as is</option>
                    {CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-slate-600">Seriousness</span>
                  <select value={values.severity} onChange={(e) => setValues((v) => ({ ...v, severity: e.target.value }))} className="mt-1 w-full h-11 rounded-xl border border-slate-300 px-2 text-sm bg-white">
                    <option value="">Keep as is</option>
                    {SEVERITIES.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
            {error && <p className="text-sm text-rose-700">{error}</p>}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button type="button" disabled={busy} onClick={() => setOpen(null)} className={`h-12 rounded-2xl font-semibold ${TONES.default}`}>
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || kindMissing}
                onClick={confirm}
                className={`h-12 rounded-2xl font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 ${open.tone === "danger" ? TONES.danger : TONES.primary}`}
              >
                {busy && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}
                {busy ? "Working…" : open.confirmLabel(n)}
              </button>
            </div>
          </div>
        </Sheet>
      )}
    </>
  );
}
