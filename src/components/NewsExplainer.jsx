// How "From the news" reports work: on the Safety tab and in a pop-up from a news report.
import { Newspaper } from "lucide-react";
import { NEWS_EXPLAINER } from "../constants/safety";
import Sheet from "./shell/Sheet";
import { tr } from "../i18n";

export function NewsExplainerList() {
  return (
    <ol className="space-y-3">
      {NEWS_EXPLAINER.map((g, i) => (
        <li key={g.title} className="flex gap-3">
          <span className="h-7 w-7 shrink-0 rounded-full bg-indigo-100 text-indigo-700 text-sm font-bold flex items-center justify-center">{i + 1}</span>
          <div>
            <p className="text-sm font-semibold">{tr(g.title)}</p>
            <p className="text-[13px] text-slate-600 leading-snug">{tr(g.text)}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export default function NewsExplainerSheet({ onClose }) {
  return (
    <Sheet title={tr("How news reports work")} onClose={onClose}>
      <div className="space-y-4 pt-1">
        <h2 className="text-lg font-bold pr-10 flex items-center gap-2">
          <Newspaper size={20} className="text-indigo-600" aria-hidden="true" />
          {tr("How news reports work")}
        </h2>
        <NewsExplainerList />
        <button type="button" onClick={onClose} className="w-full h-12 rounded-2xl bg-slate-900 text-white font-semibold">
          {tr("Got it")}
        </button>
      </div>
    </Sheet>
  );
}
