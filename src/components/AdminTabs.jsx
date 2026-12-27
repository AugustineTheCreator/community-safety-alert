// The small tabs inside an admin section, with how many are in each (left out when there are none).
export default function AdminTabs({ label, tabs, value, onChange }) {
  return (
    <div role="tablist" aria-label={label} className="flex overflow-x-auto [scrollbar-width:none] bg-slate-200 rounded-full p-[3px] w-fit max-w-full">
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          type="button"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={`shrink-0 whitespace-nowrap px-3.5 h-9 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 ${value === t.id ? "bg-white text-ink shadow-sm" : "text-slate-600"}`}
        >
          {t.label}
          {t.n > 0 && <span className={`min-w-5 h-5 px-1.5 rounded-full text-[11px] font-bold inline-flex items-center justify-center ${t.hot ? "bg-rose-600 text-white" : "bg-slate-300/70 text-slate-700"}`}>{t.n}</span>}
        </button>
      ))}
    </div>
  );
}
