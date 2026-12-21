import { useEffect, useState } from "react";
import { RefreshCw, WifiOff } from "lucide-react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { tr } from "../i18n";

// "You're offline" bar + "New version available" prompt, shown on every page.
export default function AppStatus() {
  const [online, setOnline] = useState(() => navigator.onLine !== false);
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      // Check for a new version every hour while the app stays open.
      if (registration) setInterval(() => registration.update().catch(() => {}), 60 * 60 * 1000);
    },
  });

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  return (
    <>
      {!online && (
        <div role="status" className="bg-slate-800 text-white text-sm px-4 py-2 pt-[calc(8px+env(safe-area-inset-top))] flex items-center justify-center gap-2">
          <WifiOff size={16} aria-hidden="true" />
          {tr("You're offline. Showing the reports saved on this device.")}
        </div>
      )}
      {needRefresh && (
        <div
          role="status"
          className="fixed top-3 left-1/2 -translate-x-1/2 z-[1100] w-[calc(100%-2rem)] max-w-md rounded-2xl bg-gray-900 text-white shadow-xl px-4 py-3 flex items-center justify-between gap-3"
        >
          <span className="text-sm">{tr("A new version of the app is available.")}</span>
          <span className="flex items-center gap-2 shrink-0">
            <button type="button" onClick={() => setNeedRefresh(false)} className="text-sm text-white/70 hover:text-white">
              {tr("Later")}
            </button>
            <button type="button" onClick={() => updateServiceWorker(true)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-500 text-sm font-semibold hover:bg-blue-400">
              <RefreshCw size={15} aria-hidden="true" />
              {tr("Refresh")}
            </button>
          </span>
        </div>
      )}
    </>
  );
}
