// A note at the top of Admin when something is wrong with the news runner (scripts/news/health.js).
import { AlertTriangle } from "lucide-react";
import { useHealth } from "../lib/useHealth";

export default function HealthNote() {
  const issues = Object.entries(useHealth()?.issues || {}).filter(([, x]) => x.told);
  if (!issues.length) return null;
  return (
    <div role="status" className="bg-amber-50 border border-amber-200 rounded-[18px] p-3.5 text-sm text-amber-900 flex gap-2">
      <AlertTriangle size={18} className="shrink-0 mt-0.5" aria-hidden="true" />
      <ul className="space-y-1 min-w-0">
        {issues.map(([id, x]) => (
          <li key={id}>{x.text}</li>
        ))}
      </ul>
    </div>
  );
}
