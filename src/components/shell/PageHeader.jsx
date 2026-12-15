import { ChevronLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

// Title row for pages that aren't tabs: back button, title, optional subtitle and action.
export default function PageHeader({ title, subtitle, back = -1, action }) {
  const navigate = useNavigate();
  const goBack = () => {
    // If the page was opened directly (no history in this app), go Home instead of leaving.
    if (back === -1 && window.history.state?.idx === 0) navigate("/");
    else navigate(back);
  };
  return (
    <div className="flex items-center gap-2.5">
      {back !== null && (
        <button
          type="button"
          onClick={goBack}
          aria-label="Back"
          className="h-10 w-10 shrink-0 rounded-xl bg-white border border-slate-200 flex items-center justify-center hover:bg-slate-50"
        >
          <ChevronLeft size={20} aria-hidden="true" />
        </button>
      )}
      <div className="flex-1 min-w-0">
        <h1 className="text-xl font-bold leading-tight truncate">{title}</h1>
        {subtitle && <p className="text-[13px] text-slate-600 truncate">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
