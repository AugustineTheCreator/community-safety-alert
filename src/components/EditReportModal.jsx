import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { CATEGORIES, SEVERITIES, STATUSES, getSeverity, getStatus } from "../constants/categories";
import { adminEditReport, adminModerate, editReportContent, MAX_DESCRIPTION, MAX_LOCATION } from "../lib/reports";
import { useAuth } from "../auth/authContext";
import { inputClass } from "../lib/format";
import { Message } from "./ui";
import { useBackToClose } from "../lib/useBackToClose";
import { tr } from "../i18n";
import { firstProblem } from "../lib/moderationRules";
import { fromInput, timeProblem, toInput } from "../lib/happened";
import { whenMs } from "../lib/happenedAt";

// Edit a report. Owners can change the content; admins can also change status/visibility.
export default function EditReportModal({ report, asAdmin = false, onClose, onSaved }) {
  const { user } = useAuth();
  const [typeValue, setTypeValue] = useState(report.typeValue || "other");
  const [severity, setSeverity] = useState(getSeverity(report.severity).value);
  const [description, setDescription] = useState(report.description || "");
  const [location, setLocation] = useState(report.location || "");
  const [keepGps, setKeepGps] = useState(Boolean(report.coords));
  const [status, setStatus] = useState(getStatus(report.status).value);
  const [hidden, setHidden] = useState(Boolean(report.hidden));
  // When it happened: shown to the minute; only saved if changed.
  const [startWhen] = useState(() => (whenMs(report) ? toInput(whenMs(report)) : ""));
  const [when, setWhen] = useState(startWhen);
  const whenChanged = when !== startWhen && Boolean(when);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Close on Escape or the phone's back gesture
  useBackToClose(onClose);
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && !saving && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, saving]);

  const contentChanged =
    whenChanged ||
    typeValue !== (report.typeValue || "other") ||
    severity !== getSeverity(report.severity).value ||
    description.trim() !== (report.description || "") ||
    location.trim() !== (report.location || "") ||
    keepGps !== Boolean(report.coords);
  const moderationChanged = asAdmin && (status !== getStatus(report.status).value || hidden !== Boolean(report.hidden));

  const handleSave = async (e) => {
    e.preventDefault();
    if (!description.trim() || !location.trim()) {
      setError(tr("Description and location can't be empty."));
      return;
    }
    const problem = contentChanged ? firstProblem(description) : null;
    if (problem) {
      setError(tr(problem));
      return;
    }
    const wrongTime = whenChanged ? timeProblem(fromInput(when), asAdmin ? 3650 : 30) : null;
    if (wrongTime) {
      setError(tr(wrongTime));
      return;
    }
    if (!contentChanged && !moderationChanged) {
      onClose();
      return;
    }
    setSaving(true);
    setError("");
    try {
      const locationChanged = location.trim() !== (report.location || "");
      const fields = {
        typeValue,
        severity,
        description,
        location,
        locationName: locationChanged ? location : report.locationName || location,
        coords: keepGps ? report.coords : null,
        happenedAt: whenChanged ? fromInput(when) : null,
      };
      if (asAdmin) {
        // Admin changes are written together with an activity-log entry.
        if (contentChanged) await adminEditReport(user, report, fields, moderationChanged ? { status, hidden } : null);
        else await adminModerate(user, report, { status, hidden });
      } else {
        await editReportContent(report.id, fields);
      }
      onSaved?.();
      onClose();
    } catch (err) {
      console.error("Saving report failed:", err);
      setError(err.code === "permission-denied" ? tr("You don't have permission to change this report.") : tr("Couldn't save changes. Check your connection and try again."));
      setSaving(false);
    }
  };

  // Rendered into <body> so the dimmed background covers the whole screen.
  return createPortal(
    <div className="fixed inset-0 z-[2000] bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4 lg:pl-[280px]" onMouseDown={(e) => e.target === e.currentTarget && !saving && onClose()}>
      <form
        onSubmit={handleSave}
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-report-title"
        className="bg-white w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl shadow-xl p-5 sm:p-6 space-y-4 max-h-[92vh] sheet-max overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <h3 id="edit-report-title" className="text-lg font-bold text-gray-800">
            {asAdmin ? tr("Edit report (admin)") : tr("Edit your report")}
          </h3>
          <button type="button" onClick={onClose} disabled={saving} aria-label={tr("Close")} className="text-gray-500 hover:text-gray-800">
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        {error && <Message kind="error">{error}</Message>}
        <div>
          <label htmlFor="edit-type" className="block font-semibold text-gray-700 mb-1 text-sm">
            {tr("Incident Type")}
          </label>
          <select id="edit-type" value={typeValue} onChange={(e) => setTypeValue(e.target.value)} className={inputClass} disabled={saving}>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {tr(c.label)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="edit-severity" className="block font-semibold text-gray-700 mb-1 text-sm">
            {tr("Severity")}
          </label>
          <select id="edit-severity" value={severity} onChange={(e) => setSeverity(e.target.value)} className={inputClass} disabled={saving}>
            {SEVERITIES.map((s) => (
              <option key={s.value} value={s.value}>
                {tr(s.label)} — {tr(s.hint)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="edit-description" className="block font-semibold text-gray-700 mb-1 text-sm">
            {tr("Description")}
          </label>
          <textarea id="edit-description" rows={4} maxLength={MAX_DESCRIPTION} value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} disabled={saving} />
        </div>
        <div>
          <label htmlFor="edit-location" className="block font-semibold text-gray-700 mb-1 text-sm">
            {tr("Location")}
          </label>
          <input id="edit-location" type="text" maxLength={MAX_LOCATION} value={location} onChange={(e) => setLocation(e.target.value)} className={inputClass} disabled={saving} />
          {report.coords && asAdmin && (
            <label className="mt-2 flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={keepGps} onChange={(e) => setKeepGps(e.target.checked)} disabled={saving} />
              {tr("Keep the GPS point (shows this report on the map)")}
            </label>
          )}
        </div>
        <div>
          <label htmlFor="edit-when" className="block font-semibold text-gray-700 mb-1 text-sm">
            {tr("When it happened")}
          </label>
          <input id="edit-when" type="datetime-local" value={when} max={toInput(Date.now())} onChange={(e) => setWhen(e.target.value)} className={inputClass} disabled={saving} />
        </div>
        {asAdmin && (
          <div className="rounded-xl bg-gray-50 border border-gray-200 p-4 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{tr("Moderation")}</p>
            <div>
              <label htmlFor="edit-status" className="block font-semibold text-gray-700 mb-1 text-sm">
                {tr("Status")}
              </label>
              <select id="edit-status" value={status} onChange={(e) => setStatus(e.target.value)} className={inputClass} disabled={saving}>
                {STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {tr(s.label)}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} disabled={saving} />
              {tr("Hide from the public dashboard")}
            </label>
          </div>
        )}
        <div className="flex flex-col-reverse sm:flex-row gap-2 sm:justify-end pt-2">
          <button type="button" onClick={onClose} disabled={saving} className="px-4 py-2.5 rounded-lg border border-gray-300 font-medium hover:bg-gray-50">
            {tr("Cancel")}
          </button>
          <button type="submit" disabled={saving} className="px-4 py-2.5 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 disabled:opacity-60">
            {saving ? tr("Saving…") : tr("Save changes")}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
