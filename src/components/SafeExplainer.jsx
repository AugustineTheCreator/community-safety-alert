// How "I'm safe" works: a small picture of the flow (alert → I'm safe → message to your people)
// and the steps in words. Used on the Safety tab, in Alerts, on reports and in the I'm safe panel.
import { ArrowDown, CheckCheck, HeartHandshake, TriangleAlert } from "lucide-react";
import { SAFE_EXPLAINER } from "../constants/safety";
import Sheet from "./shell/Sheet";
import { tr } from "../i18n";

// The flow, drawn with the app's own pieces so it looks like what people will see.
export function SafeFlowPicture() {
  return (
    <figure
      aria-label={tr("Picture: an urgent report near you, you tap I'm safe, and your people hear you're okay")}
      className="rounded-2xl bg-gradient-to-b from-green-50 to-white border border-green-100 p-3"
    >
      <div className="space-y-1.5" aria-hidden="true">
        <div className="flex items-center gap-2 rounded-xl bg-orange-50 border border-orange-200 px-2.5 py-2">
          <TriangleAlert size={16} className="text-orange-700 shrink-0" />
          <span className="flex-1 text-[12px] font-semibold text-orange-800 truncate">{tr("Fire near Ikeja · 5 min ago")}</span>
          <span className="h-7 px-2.5 rounded-lg bg-green-600 text-white text-[11px] font-semibold inline-flex items-center gap-1 shadow-sm ring-2 ring-green-300 ring-offset-1">
            <HeartHandshake size={12} />
            {tr("I'm safe")}
          </span>
        </div>
        <div className="flex justify-center text-green-600">
          <ArrowDown size={16} />
        </div>
        <div className="flex items-end gap-2">
          <span className="h-7 w-7 shrink-0 rounded-full bg-blue-100 text-blue-800 text-[11px] font-bold flex items-center justify-center">M</span>
          <div className="flex-1 min-w-0">
            <p className="text-[10px] text-slate-500 mb-0.5">{tr("To Mum · on WhatsApp")}</p>
            <div className="relative rounded-2xl rounded-bl-md bg-[#DCF8C6] px-3 py-2 text-[12px] leading-snug text-slate-800 shadow-sm">
              {tr(
                "I'm safe. There's a report of fire near Ikeja (5 min ago), but I'm okay.{0}",
                <span className="mt-0.5 flex justify-end items-center gap-0.5 text-[10px] text-slate-500">
                  {tr("now")} <CheckCheck size={12} className="text-sky-500" />
                </span>,
              )}
            </div>
          </div>
        </div>
      </div>
      <figcaption className="mt-2 text-center text-[11px] text-green-800/80">{tr("One tap writes it. You choose who gets it and press send.")}</figcaption>
    </figure>
  );
}

export function SafeExplainerList() {
  return (
    <ol className="space-y-3">
      {SAFE_EXPLAINER.map((g, i) => (
        <li key={g.title} className="flex gap-3">
          <span className="h-7 w-7 shrink-0 rounded-full bg-green-100 text-green-700 text-sm font-bold flex items-center justify-center">{i + 1}</span>
          <div>
            <p className="text-sm font-semibold">{tr(g.title)}</p>
            <p className="text-[13px] text-slate-600 leading-snug">{tr(g.text)}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export default function SafeExplainerSheet({ onClose }) {
  return (
    <Sheet title={tr("How “I'm safe” works")} onClose={onClose}>
      <div className="space-y-4 pt-1">
        <h2 className="text-lg font-bold pr-10 flex items-center gap-2">
          <HeartHandshake size={20} className="text-green-600" aria-hidden="true" />
          {tr("How “I'm safe” works")}
        </h2>
        <SafeFlowPicture />
        <SafeExplainerList />
        <button type="button" onClick={onClose} className="w-full h-12 rounded-2xl bg-slate-900 text-white font-semibold">
          {tr("Got it")}
        </button>
      </div>
    </Sheet>
  );
}
