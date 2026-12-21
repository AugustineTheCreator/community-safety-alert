// Long lists: show a short preview with "See all (N)", which opens the whole list on its own
// full-screen page with a search box and "Show more". The phone's Back closes the page.
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { useBackToClose } from "../lib/useBackToClose";
import { matchScore, tokens } from "../lib/search";
import { tr } from "../i18n";

const PAGE = 40;

// layer: above the bottom bar (900), under the selection bar (960) and pop-up sheets (1000).
// A list opened from inside a sheet passes a higher layer.
export function FullListPage({
  title,
  subtitle,
  items,
  renderItem,
  searchFields,
  onClose,
  listClass = "divide-y divide-slate-100",
  wrapClass = "bg-white rounded-2xl border border-slate-200 px-4",
  actions = null,
  layer = "z-[940]",
}) {
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(PAGE);
  useBackToClose(onClose);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Escape closes this page, unless a sheet or pop-up is open on top of it.
    const onKey = (e) => e.key === "Escape" && !document.querySelector('[role="presentation"], [aria-modal="true"]:not([data-full-list])') && onClose();
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);
  const list = useMemo(() => {
    const toks = tokens(q);
    if (!toks.length || !searchFields) return items;
    return items.filter((x) => matchScore(searchFields(x), toks) > 0);
  }, [items, q, searchFields]);

  return createPortal(
    <div role="dialog" aria-modal="true" data-full-list="" aria-label={title} className={`fixed inset-0 lg:left-[264px] ${layer} bg-[#F4F6FA] overflow-y-auto overscroll-contain anim-fade`}>
      <div className="max-w-3xl lg:max-w-page mx-auto px-4 lg:px-8 pt-[calc(16px+env(safe-area-inset-top))] pb-[calc(32px+env(safe-area-inset-bottom))] space-y-3">
        <div className="sticky top-0 z-10 -mx-4 px-4 pt-1 pb-3 bg-[#F4F6FA]/95 backdrop-blur-sm">
          <div className="flex items-center gap-3">
            <button type="button" onClick={onClose} aria-label={tr("Back")} className="h-10 w-10 shrink-0 rounded-full bg-white border border-slate-200 flex items-center justify-center">
              <ChevronLeft size={20} aria-hidden="true" />
            </button>
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-bold leading-tight truncate">{tr(title)}</h2>
              <p className="text-xs text-slate-500 truncate">
                {list.length === items.length ? tr("{0} in total", items.length) : tr("{0} of {1}", list.length, items.length)}
                {subtitle ? ` · ${subtitle}` : ""}
              </p>
            </div>
            {actions}
          </div>
          {searchFields && (
            <div className="relative mt-3">
              <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input
                type="search"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setShown(PAGE);
                }}
                placeholder={tr("Search {0}", title.toLowerCase())}
                aria-label={tr("Search {0}", title)}
                className="w-full h-11 rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          )}
        </div>
        {list.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-10">{tr("Nothing matches.")}</p>
        ) : (
          <div className={wrapClass}>
            <ul className={listClass}>{list.slice(0, shown).map((x, i) => renderItem(x, i))}</ul>
          </div>
        )}
        {list.length > shown && (
          <button type="button" onClick={() => setShown((n) => n + PAGE)} className="w-full h-11 rounded-xl border border-slate-300 bg-white text-sm font-semibold">
            {tr("Show more ({0} left)", list.length - shown)}
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}

export function SeeAllButton({ count, onClick, label = "See all" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mt-2 w-full h-10 rounded-xl bg-slate-50 hover:bg-slate-100 text-[13px] font-semibold text-blue-700 inline-flex items-center justify-center gap-1"
    >
      {label} {count}
      <ChevronRight size={15} aria-hidden="true" />
    </button>
  );
}

// A preview of `preview` items; "See all (N)" opens the full page.
export function PreviewList({ title, subtitle, items, preview = 6, renderItem, searchFields, empty = null, listClass = "divide-y divide-slate-100", pageWrapClass, pageActions, layer }) {
  const [open, setOpen] = useState(false);
  if (!items.length) return empty;
  return (
    <>
      <ul className={listClass}>{items.slice(0, preview).map((x, i) => renderItem(x, i))}</ul>
      {items.length > preview && <SeeAllButton count={items.length} onClick={() => setOpen(true)} />}
      {open && (
        <FullListPage
          title={title}
          subtitle={subtitle}
          items={items}
          renderItem={renderItem}
          searchFields={searchFields}
          onClose={() => setOpen(false)}
          listClass={listClass}
          wrapClass={pageWrapClass}
          actions={pageActions}
          {...(layer ? { layer } : {})}
        />
      )}
    </>
  );
}

export function ShowMoreButton({ more, onClick }) {
  if (!more) return null;
  return (
    <button type="button" onClick={onClick} className="w-full h-11 rounded-xl border border-slate-300 bg-white text-sm font-semibold hover:bg-slate-50">
      {tr("Show more ({0} left)", more)}
    </button>
  );
}
