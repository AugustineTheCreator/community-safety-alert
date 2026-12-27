import { onOldAddress } from "../lib/links";
import { useEffect, useState } from "react";
import { Download, MoreVertical, Share, Shield, SquarePlus, X } from "lucide-react";
import { canPromptInstall, dismissInstall, installDismissed, isInstalled, isIos, onInstallChange, promptInstall } from "../lib/install";
import Sheet from "./shell/Sheet";
import { tr } from "../i18n";

function Step({ n, children }) {
  return (
    <li className="flex gap-3 items-start text-sm text-slate-700">
      <span className="h-6 w-6 shrink-0 rounded-full bg-blue-100 text-blue-700 text-xs font-bold flex items-center justify-center">{n}</span>
      <span className="pt-0.5">{children}</span>
    </li>
  );
}

// How to install: a real "Install app" button where the browser offers it (Android, desktop
// Chrome/Edge), otherwise step-by-step instructions for iPhone or Android.
export function InstallSheet({ onClose }) {
  const [canPrompt, setCanPrompt] = useState(canPromptInstall);
  useEffect(() => onInstallChange(() => setCanPrompt(canPromptInstall())), []);
  const ios = isIos();
  const installed = isInstalled();

  return (
    <Sheet labelledBy="install-title" onClose={onClose}>
      <div className="flex items-center gap-3 pr-8">
        <span className="h-14 w-14 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-sm">
          <Shield size={28} fill="currentColor" aria-hidden="true" />
        </span>
        <div>
          <h2 id="install-title" className="text-xl font-bold">
            {tr("Install Safety Alert")}
          </h2>
          <p className="text-sm text-slate-600">{tr("Free. No app store needed.")}</p>
        </div>
      </div>
      <p className="mt-3 text-sm text-slate-600">{tr("Open it in one tap from your Home Screen. It works on slow networks and shows the last reports even offline.")}</p>
      {installed ? (
        <p className="mt-4 rounded-xl bg-green-50 border border-green-200 text-green-800 text-sm px-3 py-2.5">{tr("It's already installed on this phone.")}</p>
      ) : canPrompt ? (
        <button
          type="button"
          onClick={async () => {
            if (await promptInstall()) onClose();
          }}
          className="mt-4 w-full h-[54px] rounded-2xl bg-blue-600 text-white text-base font-semibold flex items-center justify-center gap-2 hover:bg-blue-700"
        >
          <Download size={20} aria-hidden="true" />
          {tr("Install app")}
        </button>
      ) : ios ? (
        <div className="mt-4 rounded-2xl bg-slate-50 border border-slate-200 p-4">
          <p className="text-sm font-semibold mb-3">{tr("On iPhone, in Safari:")}</p>
          <ol className="space-y-2.5">
            <Step n={1}>
              {tr("Tap")} <Share size={15} className="inline -mt-1 text-blue-600" aria-label={tr("Share")} /> {tr("{0} at the bottom of the screen.", <b>{tr("Share")}</b>)}
            </Step>
            <Step n={2}>
              {tr("Choose")} <SquarePlus size={15} className="inline -mt-1" aria-hidden="true" /> <b>{tr("Add to Home Screen")}</b>.
            </Step>
            <Step n={3}>{tr("Tap {0} in the top corner.", <b>{tr("Add")}</b>)}</Step>
          </ol>
        </div>
      ) : (
        <div className="mt-4 rounded-2xl bg-slate-50 border border-slate-200 p-4">
          <p className="text-sm font-semibold mb-3">{tr("On Android, in Chrome:")}</p>
          <ol className="space-y-2.5">
            <Step n={1}>
              {tr("Tap")} <MoreVertical size={15} className="inline -mt-1" aria-label={tr("the menu")} /> {tr("at the top right.")}
            </Step>
            <Step n={2}>{tr("Choose {0} or {1}.", <b>{tr("Add to Home screen")}</b>, <b>{tr("Install app")}</b>)}</Step>
            <Step n={3}>{tr("Tap {0}.", <b>{tr("Install")}</b>)}</Step>
          </ol>
        </div>
      )}
      <button type="button" onClick={onClose} className="mt-3 w-full h-12 rounded-2xl text-slate-600 font-semibold hover:bg-slate-50">
        {canPrompt ? tr("Not now") : tr("Got it")}
      </button>
    </Sheet>
  );
}

// Slim card at the top of Home until installed or dismissed (comes back after 14 days).
export default function InstallStrip() {
  const [hidden, setHidden] = useState(() => isInstalled() || installDismissed() || onOldAddress());
  const [open, setOpen] = useState(false);
  if (hidden) return null;
  return (
    <>
      <section aria-label={tr("Install the app")} className="bg-white border border-blue-200 rounded-2xl py-2 pl-2.5 pr-2 flex items-center gap-2.5">
        <span className="h-[34px] w-[34px] shrink-0 rounded-[10px] bg-blue-600 text-white flex items-center justify-center">
          <Shield size={18} fill="currentColor" aria-hidden="true" />
        </span>
        <p className="flex-1 text-[13px] font-semibold text-blue-900 leading-tight">{tr("Add Safety Alert to your Home Screen")}</p>
        <button type="button" onClick={() => setOpen(true)} className="h-[34px] px-3.5 rounded-full bg-blue-600 text-white text-[13px] font-semibold">
          {tr("Install")}
        </button>
        <button
          type="button"
          aria-label={tr("Not now")}
          onClick={() => {
            dismissInstall();
            setHidden(true);
          }}
          className="h-[30px] w-[30px] flex items-center justify-center text-slate-500"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </section>
      {open && <InstallSheet onClose={() => setOpen(false)} />}
    </>
  );
}
