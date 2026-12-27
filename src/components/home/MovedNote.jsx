// Shown only on the older GitHub address, to phones that already use it: the app has a new address.
import { useState } from "react";
import { ArrowUpRight, X } from "lucide-react";
import { disablePush, pushStatus } from "../../lib/push";
import { onOldAddress } from "../../lib/links";
import { readJson, writeJson } from "../../lib/storage";
import { tr } from "../../i18n";

const KEY = "csa.movedNote.v1";
const AGAIN = 3 * 864e5;

export default function MovedNote() {
  const [show, setShow] = useState(() => onOldAddress() && Date.now() - (readJson(KEY, 0) || 0) > AGAIN);
  const [push, setPush] = useState(() => pushStatus() === "on");
  const [off, setOff] = useState(false);
  if (!show) return null;
  const hide = () => {
    writeJson(KEY, Date.now());
    setShow(false);
  };
  return (
    <section aria-labelledby="moved-title" className="relative rounded-[20px] bg-blue-700 text-white p-4 pr-12 lg:mb-6">
      <h2 id="moved-title" className="text-base font-bold">
        {tr("Safety Alert has a new address")}
      </h2>
      <p className="mt-1 text-sm">{tr("It's now {0}. Open it, sign in with the same account, turn on notifications there, and install it again.", <strong>safetyalert.pages.dev</strong>)}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <a href="https://safetyalert.pages.dev/" className="min-h-[44px] px-4 rounded-xl bg-white text-blue-800 text-sm font-semibold inline-flex items-center gap-1.5">
          {tr("Open the new address")}
          <ArrowUpRight size={17} aria-hidden="true" />
        </a>
        {push && (
          <button
            type="button"
            className="min-h-[44px] px-4 rounded-xl border border-white/60 text-sm font-semibold"
            onClick={() => {
              setPush(false);
              setOff(true);
              disablePush();
            }}
          >
            {tr("Turn off notifications here")}
          </button>
        )}
      </div>
      {push && <p className="mt-2 text-[13px]">{tr("Once they work there, turn them off here so you don't get everything twice.")}</p>}
      {off && <p role="status" className="mt-2 text-[13px] font-semibold">{tr("Notifications are off on this address.")}</p>}
      <button type="button" onClick={hide} aria-label={tr("Not now")} className="absolute right-2 top-2 h-10 w-10 rounded-full flex items-center justify-center hover:bg-white/15">
        <X size={18} aria-hidden="true" />
      </button>
    </section>
  );
}
