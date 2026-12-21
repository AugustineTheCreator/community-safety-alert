import { Phone } from "lucide-react";
import { EMERGENCY_NUMBERS } from "../constants/safety";
import { tr } from "../i18n";

// Emergency hotlines as equal rows: name and note on the left, a same-size Call button on the right.
export default function EmergencyNumbers() {
  return (
    <section aria-label={tr("Emergency numbers")} className="bg-white border border-red-200 rounded-[20px] overflow-hidden">
      <p className="px-3.5 pt-3 text-sm font-semibold text-red-800">{tr("Emergency numbers")}</p>
      <ul className="divide-y divide-red-100">
        {EMERGENCY_NUMBERS.map((n) => (
          <li key={n.number} className="flex items-center gap-3 px-3.5 py-3">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold">{tr(n.label)}</p>
              <p className="text-xs text-slate-500 leading-snug">{n.note}</p>
            </div>
            <a
              href={`tel:${n.number}`}
              aria-label={tr("Call {0}, {1}", n.number, tr(n.label))}
              className="w-[108px] h-11 shrink-0 rounded-[14px] bg-red-600 text-white text-sm font-semibold flex items-center justify-center gap-1.5 hover:bg-red-700"
            >
              <Phone size={16} aria-hidden="true" />
              {tr("Call {0}", n.number)}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
