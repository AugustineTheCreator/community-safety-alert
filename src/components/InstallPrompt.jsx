import { useEffect, useState } from "react";
import { Download, Share, SquarePlus, X } from "lucide-react";
import {
  canPromptInstall,
  dismissInstall,
  installDismissed,
  isInstalled,
  isIos,
  onInstallChange,
  promptInstall,
} from "../lib/install";

// A card offering to install the app: a real "Install" button where the browser supports
// it (Android, desktop Chrome/Edge), step-by-step instructions on iPhone/iPad.
export default function InstallPrompt() {
  const [canPrompt, setCanPrompt] = useState(canPromptInstall);
  const [hidden, setHidden] = useState(() => isInstalled() || installDismissed());
  const [showIosSteps, setShowIosSteps] = useState(false);
  const ios = isIos();

  useEffect(() => onInstallChange(() => setCanPrompt(canPromptInstall())), []);

  if (hidden || (!canPrompt && !ios)) return null;

  const close = () => {
    dismissInstall();
    setHidden(true);
  };

  return (
    <section className="relative rounded-2xl border border-blue-100 bg-blue-50 p-4 pr-10" aria-label="Install the app">
      <button
        type="button"
        onClick={close}
        aria-label="Not now"
        className="absolute top-3 right-3 text-blue-900/50 hover:text-blue-900"
      >
        <X size={18} aria-hidden="true" />
      </button>
      <div className="flex items-start gap-3">
        <img src={`${import.meta.env.BASE_URL}icons/pwa-192.png`} alt="" className="h-11 w-11 rounded-xl shadow-sm" />
        <div className="space-y-2">
          <div>
            <p className="font-bold text-blue-950">Add Safety Alert to your Home Screen</p>
            <p className="text-sm text-blue-900/80">Open it in one tap, like an app. It works on slow networks too.</p>
          </div>
          {canPrompt ? (
            <button
              type="button"
              onClick={async () => {
                if (await promptInstall()) setHidden(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700"
            >
              <Download size={17} aria-hidden="true" />
              Install app
            </button>
          ) : showIosSteps ? (
            <ol className="text-sm text-blue-950 space-y-1.5 list-decimal pl-5">
              <li>
                Open this page in <b>Safari</b>.
              </li>
              <li>
                Tap the <Share size={15} className="inline -mt-1" aria-label="Share" /> <b>Share</b> button.
              </li>
              <li>
                Choose <SquarePlus size={15} className="inline -mt-1" aria-hidden="true" /> <b>Add to Home Screen</b>, then <b>Add</b>.
              </li>
            </ol>
          ) : (
            <button
              type="button"
              onClick={() => setShowIosSteps(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700"
            >
              <SquarePlus size={17} aria-hidden="true" />
              Show me how
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
