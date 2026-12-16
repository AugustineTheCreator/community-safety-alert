import { useState } from "react";
import { X, TriangleAlert } from "lucide-react";
import { getCategory, getSeverity, getStatus } from "../constants/categories";

export function CategoryIcon({ typeValue, size = 16, className = "" }) {
  const Icon = getCategory(typeValue).icon;
  return <Icon size={size} strokeWidth={2.25} aria-hidden="true" className={className} />;
}

export function CategoryBadge({ typeValue }) {
  const meta = getCategory(typeValue);
  return (
    <span
      className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full text-white whitespace-nowrap"
      style={{ background: meta.colorHex }}
    >
      <CategoryIcon typeValue={meta.value} size={14} />
      {meta.label}
    </span>
  );
}

// Severity pill. By default "Low"/"Medium" are hidden on public cards to keep them calm;
// pass showAll to always show it.
export function SeverityBadge({ severity, showAll = false }) {
  const meta = getSeverity(severity);
  if (!showAll && meta.rank < 3) return null;
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full border whitespace-nowrap ${meta.className}`}>
      {meta.rank >= 3 && <TriangleAlert size={12} strokeWidth={2.5} aria-hidden="true" />}
      {meta.label}
    </span>
  );
}

export function StatusBadge({ status, showUnverified = false }) {
  const meta = getStatus(status);
  if (meta.value === "unverified" && !showUnverified) return null;
  return (
    <span
      className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full border whitespace-nowrap ${meta.className}`}
    >
      <meta.icon size={13} strokeWidth={2.25} aria-hidden="true" />
      {meta.label}
    </span>
  );
}

export function Message({ kind = "info", children, onClose }) {
  const styles =
    kind === "error"
      ? "border-red-200 bg-red-50 text-red-800"
      : kind === "success"
      ? "border-green-200 bg-green-50 text-green-800"
      : "border-blue-200 bg-blue-50 text-blue-800";
  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${styles}`}
    >
      <div>{children}</div>
      {onClose && (
        <button type="button" onClick={onClose} aria-label="Dismiss" className="opacity-70 hover:opacity-100">
          <X size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

// Two-step delete button: no browser confirm() pop-ups.
export function ConfirmDeleteButton({ onConfirm, label = "Delete", confirmLabel = "Yes, delete", busyLabel = "Deleting…", disabled }) {
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!armed) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() => setArmed(true)}
        className="px-3 py-1.5 rounded-lg border border-red-200 text-red-700 text-sm font-medium hover:bg-red-50 disabled:opacity-50"
      >
        {label}
      </button>
    );
  }
  return (
    <span className="inline-flex items-center gap-1">
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await onConfirm();
          } finally {
            setBusy(false);
            setArmed(false);
          }
        }}
        className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-sm font-medium hover:bg-red-700 disabled:opacity-60"
      >
        {busy ? busyLabel : confirmLabel}
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => setArmed(false)}
        className="px-3 py-1.5 rounded-lg border border-gray-300 text-sm hover:bg-gray-50"
      >
        Cancel
      </button>
    </span>
  );
}

// Small icon + text on one line, e.g. a location or time row on a card.
export function IconText({ icon, children, className = "", size = 15 }) {
  const Icon = icon;
  return (
    <span className={`inline-flex items-start gap-1.5 ${className}`}>
      <Icon size={size} strokeWidth={2} aria-hidden="true" className="mt-0.5 shrink-0 opacity-70" />
      <span className="min-w-0">{children}</span>
    </span>
  );
}
