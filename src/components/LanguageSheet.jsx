// Choose the app's language. Yoruba, Hausa and Igbo are marked Beta: the words were translated
// for the first version and need checking by native speakers, who can download the full list,
// fill in corrections and send it back.
import { useState } from "react";

import { Check, Download, Languages } from "lucide-react";
import Sheet from "./shell/Sheet";
import { LANGUAGES, availableLanguages, currentLanguage, setLanguage, tr } from "../i18n";
import { downloadWords } from "../lib/useLangSheet";

// Small pills for the welcome screen.
export function LanguagePills() {
  const now = currentLanguage();
  if (availableLanguages().length < 2) return null;
  return (
    <div role="radiogroup" aria-label={tr("Language")} className="flex flex-wrap justify-center gap-1.5">
      {availableLanguages().map((l) => (
        <button
          key={l.code}
          type="button"
          role="radio"
          aria-checked={now === l.code}
          onClick={() => l.code !== now && setLanguage(l.code)}
          className={`h-8 px-3 rounded-full border text-[13px] font-semibold ${now === l.code ? "bg-blue-600 border-blue-600 text-white" : "bg-white border-slate-200 text-slate-700"}`}
        >
          {l.native}
          {l.beta && <span className={`ml-1 text-[9px] font-bold uppercase ${now === l.code ? "text-white/80" : "text-amber-700"}`}>Beta</span>}
        </button>
      ))}
    </div>
  );
}

export function LanguageList({ onChosen }) {
  const [busy, setBusy] = useState(null);
  const now = currentLanguage();
  return (
    <ul role="radiogroup" aria-label={tr("Language")} className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white overflow-hidden">
      {availableLanguages().map((l) => (
        <li key={l.code}>
          <button
            type="button"
            role="radio"
            aria-checked={now === l.code}
            disabled={busy !== null}
            onClick={async () => {
              if (l.code === now) return onChosen?.(l.code);
              setBusy(l.code);
              try {
                await setLanguage(l.code);
                onChosen?.(l.code);
              } finally {
                setBusy(null);
              }
            }}
            className="w-full px-3.5 h-14 flex items-center gap-3 text-left hover:bg-slate-50 disabled:opacity-70"
          >
            <span className="flex-1 min-w-0">
              <span className="block text-[15px] font-semibold">
                {l.native}
                {l.beta && <span className="ml-2 align-middle inline-flex h-5 px-1.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-bold uppercase tracking-wide">Beta</span>}
              </span>
              {l.native !== l.name && <span className="block text-xs text-slate-500">{l.name}</span>}
            </span>
            {busy === l.code ? <span className="text-xs text-slate-500">…</span> : now === l.code && <Check size={20} className="text-blue-600" aria-hidden="true" />}
          </button>
        </li>
      ))}
    </ul>
  );
}

export default function LanguageSheet({ onClose }) {
  const lang = currentLanguage();
  const beta = LANGUAGES.find((l) => l.code === lang)?.beta;
  const [downloading, setDownloading] = useState(false);
  return (
    <Sheet labelledBy="lang-title" onClose={onClose}>
      <h2 id="lang-title" className="text-xl font-bold pr-8 flex items-center gap-2">
        <Languages size={22} className="text-blue-600" aria-hidden="true" />
        {tr("Language")}
      </h2>
      <p className="mt-1 text-sm text-slate-600">{tr("The app's words change straight away. Reports people write stay in the language they were written in.")}</p>
      <div className="mt-3">
        <LanguageList />
      </div>
      {lang !== "en" && (
        <div className={`mt-3 rounded-2xl border p-3 space-y-2 ${beta ? "bg-amber-50 border-amber-200" : "bg-slate-50 border-slate-200"}`}>
          <p className="text-[13px] text-slate-800">
            {beta
              ? tr("This language is in Beta: some words may be wrong or sound unnatural. If you speak it well, please help correct it.")
              : tr("Spot a word that sounds wrong? You can help correct it.")}
          </p>
          <button
            type="button"
            disabled={downloading}
            onClick={async () => {
              setDownloading(true);
              try {
                await downloadWords(lang);
              } finally {
                setDownloading(false);
              }
            }}
            className="w-full h-11 rounded-xl bg-white border border-slate-200 text-sm font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
          >
            <Download size={16} aria-hidden="true" />
            {tr("Download the words to correct")}
          </button>
          <p className="text-[11px] text-slate-500">
            {tr("A spreadsheet with every line in English and in this language. Fill in the last column where it's wrong, then send the file to the app's team.")}
          </p>
        </div>
      )}
      <button type="button" onClick={onClose} className="mt-3 w-full h-12 rounded-2xl bg-slate-900 text-white font-semibold">
        {tr("Done")}
      </button>
    </Sheet>
  );
}
