// Building blocks shared by the admin Stats sections.
import { Download } from "lucide-react";

export const card = "bg-white border border-slate-200 rounded-[20px] p-4";

export function Tile({ label, value, hint, tone = "text-ink" }) {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl px-3.5 py-3">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-0.5 text-2xl font-bold tabular-nums ${tone}`}>{value}</p>
      {hint && <p className="text-[11px] text-slate-500 leading-snug">{hint}</p>}
    </div>
  );
}

export function ExportButton({ onClick, label = "Export CSV" }) {
  return (
    <button type="button" onClick={onClick} className="h-9 px-3.5 rounded-full border border-slate-200 bg-white text-[13px] font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 disabled:opacity-50">
      <Download size={15} aria-hidden="true" />
      {label}
    </button>
  );
}

export function Section({ title, subtitle, children, action, className = "" }) {
  return (
    <section className={`space-y-3 min-w-0 ${className}`}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold">{title}</h2>
          {subtitle && <p className="text-[13px] text-slate-600">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

// Columns for a day-by-day count (last 30 days).
export function DayBars({ data, color, label, span = "30 days" }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  const total = data.reduce((n, d) => n + d.count, 0);
  return (
    <div className={card}>
      <div className="flex items-baseline justify-between mb-3">
        <p className="text-sm font-semibold">{label}</p>
        <p className="text-xs text-slate-500">{total} in {span}</p>
      </div>
      <div className="flex items-end gap-[3px] h-28" role="img" aria-label={`${label}: ${total} in ${span}`}>
        {data.map((d) => (
          <div key={d.t} className="flex-1 h-full flex items-end" title={`${d.label}: ${d.count}`}>
            <div className="w-full rounded-t-[3px]" style={{ height: `${d.count ? Math.max(4, (d.count / max) * 100) : 0}%`, background: color }} />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-slate-500">
        <span>{data[0]?.label}</span>
        <span>{data[data.length - 1]?.label === "This week" ? "This week" : "Today"}</span>
      </div>
    </div>
  );
}

// Horizontal bars: [{ label, count, color?, hint? }]
export function Bars({ title, rows, color = "#2563eb" }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <div className={card}>
      <p className="text-sm font-semibold mb-3">{title}</p>
      {rows.length === 0 && <p className="text-[13px] text-slate-500">Nothing yet.</p>}
      <ul className="space-y-2">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center gap-2 text-[13px]">
            <span className="w-28 shrink-0 truncate">
              {r.label}
              {r.hint && <span className="block text-[11px] text-slate-500">{r.hint}</span>}
            </span>
            <div className="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div className="h-full rounded-full" style={{ width: `${(r.count / max) * 100}%`, background: r.color || color }} />
            </div>
            <span className="w-8 text-right tabular-nums text-slate-700">{r.count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
