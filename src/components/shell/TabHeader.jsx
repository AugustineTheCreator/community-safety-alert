// Title for the four tab pages: same size, weight and spacing on each.
export default function TabHeader({ title, subtitle }) {
  return (
    <div>
      <h1 className="text-2xl font-bold leading-tight">{title}</h1>
      {subtitle && <p className="mt-0.5 text-[13px] text-slate-600">{subtitle}</p>}
    </div>
  );
}
