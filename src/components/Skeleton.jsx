// Placeholders in the shape of what's coming, shown while it loads, so a page never sits empty or
// jumps. One "Loading…" line says what's happening, on screen and to screen readers.
import { useLocation } from "react-router-dom";
import { tr } from "../i18n";

const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
export const Bone = ({ className = "" }) => <span className={`block rounded-md bg-slate-200 ${className}`} />;

export function LoadingNote({ text, className = "" }) {
  return (
    <p role="status" className={`text-[13px] font-medium text-slate-500 inline-flex items-center gap-2 ${className}`}>
      <span className="live-dot text-blue-600" aria-hidden="true" />
      {text || tr("Loading…")}
    </p>
  );
}

const Row = ({ i }) => (
  <div className="flex gap-3 px-3.5 py-3">
    <Bone className="h-10 w-10 shrink-0 !rounded-xl" />
    <div className="flex-1 space-y-2 py-0.5">
      <Bone className={`h-3.5 ${["w-2/5", "w-1/2", "w-1/3"][i % 3]}`} />
      <Bone className="h-3 w-full" />
      <Bone className={`h-3 ${["w-3/5", "w-2/5", "w-1/2"][i % 3]}`} />
    </div>
  </div>
);

export const RowsSkeleton = ({ rows = 4 }) => (
  <div aria-hidden="true" data-skeleton="rows" className="skeleton divide-y divide-slate-100">
    {many(rows, (i) => (
      <Row key={i} i={i} />
    ))}
  </div>
);

export function ListSkeleton({ rows = 4, note = true, text }) {
  return (
    <div className="space-y-2.5">
      {note && <LoadingNote text={text} />}
      <div className="bg-white border border-slate-200 rounded-[20px] overflow-hidden">
        <RowsSkeleton rows={rows} />
      </div>
    </div>
  );
}

export const StatsSkeleton = () => (
  <div aria-hidden="true" data-skeleton="stats" className="skeleton grid grid-cols-4 gap-3">
    {many(4, (i) => (
      <div key={i} className="bg-white border border-slate-200 rounded-[18px] p-4">
        <Bone className="h-9 w-9 !rounded-xl" />
        <Bone className="mt-3 h-6 w-12" />
        <Bone className="mt-2.5 h-3 w-4/5" />
      </div>
    ))}
  </div>
);

export const CardsSkeleton = ({ cards = 3, className = "" }) => (
  <div aria-hidden="true" data-skeleton="cards" className={`skeleton space-y-3 ${className}`}>
    {many(cards, (i) => (
      <div key={i} className="bg-white border border-slate-200 rounded-[20px] p-4 space-y-2.5">
        <Bone className="h-4 w-2/5" />
        <Bone className="h-3 w-full" />
        <Bone className="h-3 w-3/4" />
      </div>
    ))}
  </div>
);

// One report: the map, then its badges, title and cards. Same places as the real page.
export const ReportSkeleton = () => (
  <div className="max-w-lg md:max-w-2xl mx-auto lg:max-w-page lg:px-8 lg:pt-8 lg:grid lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-8 lg:items-start">
    <div aria-hidden="true" data-skeleton="report" className="skeleton h-[250px] bg-slate-200 lg:order-2 lg:h-[360px] lg:rounded-[20px]" />
    <div className="px-4 pt-4 space-y-4 lg:px-0 lg:pt-0">
      <LoadingNote text={tr("Loading report…")} />
      <div aria-hidden="true" className="skeleton space-y-3">
        <div className="flex gap-1.5">
          <Bone className="h-[26px] w-20 !rounded-full" />
          <Bone className="h-[26px] w-16 !rounded-full" />
        </div>
        <Bone className="h-6 w-full" />
        <Bone className="h-6 w-2/3" />
        <Bone className="h-3 w-1/2" />
      </div>
      <CardsSkeleton cards={2} />
    </div>
  </div>
);

// While a page's own code is still downloading.
export function PageSkeleton() {
  const { pathname } = useLocation();
  if (pathname.startsWith("/report/")) return <ReportSkeleton />;
  if (pathname.startsWith("/nearby"))
    return (
      <div className="fixed inset-0 lg:left-[264px] bg-slate-200">
        <div className="absolute inset-x-0 bottom-0 h-[42vh] rounded-t-[26px] bg-white px-1 pt-6 overflow-hidden lg:top-0 lg:h-auto lg:right-auto lg:w-[360px] xl:w-[408px] lg:rounded-none">
          <LoadingNote className="px-4 pb-1" />
          <RowsSkeleton rows={6} />
        </div>
      </div>
    );
  const list = /^\/(reports|alerts|admin)/.test(pathname);
  return (
    <div className="max-w-lg md:max-w-2xl lg:max-w-page mx-auto px-4 lg:px-8 pt-[calc(20px+env(safe-area-inset-top))] lg:pt-8 pb-nav space-y-4">
      <div aria-hidden="true" className="skeleton space-y-2">
        <Bone className="h-7 w-40" />
        <Bone className="h-3.5 w-56" />
      </div>
      <LoadingNote />
      {list ? <ListSkeleton note={false} rows={6} /> : <CardsSkeleton cards={4} />}
    </div>
  );
}
