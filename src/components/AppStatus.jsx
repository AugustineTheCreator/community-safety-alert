import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";
import { useAutoUpdate } from "../lib/autoUpdate";
import { useOpenFromPush } from "../lib/openFromPush";
import StatusStrip from "./shell/StatusStrip";
import UpdateNote from "./UpdateNote";
import { tr } from "../i18n";

// "You're offline" bar, shown on every page. Also keeps the app up to date (lib/autoUpdate.js).
export default function AppStatus() {
  const [online, setOnline] = useState(() => navigator.onLine !== false);
  const updating = useAutoUpdate();
  useOpenFromPush();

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
      <StatusStrip dark={!online} />
      <UpdateNote updating={updating} />
      {!online && (
        <div role="status" className="bg-slate-800 text-white text-sm px-4 py-2 pt-[calc(8px+env(safe-area-inset-top))] mb-[calc(-1*env(safe-area-inset-top))] flex items-center justify-center gap-2">
          <WifiOff size={16} aria-hidden="true" />
          {tr("You're offline. Showing the reports saved on this device.")}
        </div>
      )}
    </>
  );
}
