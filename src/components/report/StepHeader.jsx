import { ChevronLeft, X } from "lucide-react";
import { tr } from "../../i18n";

export default function StepHeader({ step, title, onBack, onClose }) {
  return (
    <div className="flex items-center gap-2.5">
      <button type="button" onClick={onBack} aria-label={tr("Back")} className="h-10 w-10 shrink-0 rounded-xl bg-white border border-slate-200 flex items-center justify-center">
        <ChevronLeft size={20} aria-hidden="true" />
      </button>
      <div className="flex-1 min-w-0">
        {step && <p className="text-xs font-semibold text-blue-700">{tr("Step {0} of 3", step)}</p>}
        <h1 className="text-xl font-bold leading-tight">{tr(title)}</h1>
      </div>
      {onClose && (
        <button type="button" onClick={onClose} aria-label={tr("Cancel report")} className="h-10 w-10 shrink-0 rounded-xl flex items-center justify-center text-slate-500 hover:bg-white">
          <X size={20} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
