import { Award, BadgeCheck } from "lucide-react";
import { BADGES } from "../lib/reputation";
import { tr } from "../i18n";

// Small chip: "Trusted reporter" or "Top reporter this month".
export default function ReporterBadge({ badge, size = "sm" }) {
  const b = BADGES[badge];
  if (!b) return null;
  const Icon = badge === "top" ? Award : BadgeCheck;
  const box = size === "md" ? "h-[26px] px-2.5 text-xs" : "h-[22px] px-2 text-[11px]";
  return (
    <span className={`inline-flex items-center gap-1 rounded-full font-semibold ${box} ${b.className}`}>
      <Icon size={size === "md" ? 14 : 12} aria-hidden="true" />
      {tr(b.label)}
    </span>
  );
}
