import { useAlerts } from "./alertsContext";

export function useUnreadAlerts() {
  return useAlerts().unread;
}
