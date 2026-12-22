// "Day 12 · 3 still held": kidnappings and missing people after the first three days.
import { stillHeld } from "../lib/heldRule";
import { tr } from "../i18n";

function heldText(h) {
  const day = tr("Day {0}", h.day);
  const who = h.word === "missing" ? (h.n ? tr("{0} still missing", h.n) : tr("Still missing")) : h.n ? tr("{0} still held", h.n) : tr("Still held");
  return `${day} · ${who}`;
}

export default function StillHeldPill({ report, size = "sm" }) {
  const h = stillHeld(report);
  if (!h) return null;
  const box = size === "md" ? "h-[26px] px-2.5 text-xs inline-flex items-center" : "text-[11px] px-2 py-0.5";
  return <span className={`shrink-0 font-semibold rounded-full bg-violet-100 text-violet-800 ${box}`}>{heldText(h)}</span>;
}
