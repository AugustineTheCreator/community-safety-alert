import { useMemo } from "react";
import { useVisibleReports } from "./useVisibleReports";
import { inArea } from "./area";
import { WEEKS, summarize } from "./areaSummary";

export function useAreaSummary(area) {
  const { reports, status } = useVisibleReports(WEEKS * 7);
  const summary = useMemo(() => (area ? summarize(reports.filter((r) => inArea(r, area))) : null), [reports, area]);
  return { summary, status };
}
